// Création d'une recette. Ces tests décrivent le comportement de la page AVANT et APRÈS
// la mise en commun du formulaire (R3) : ce qui part au serveur, où l'on arrive, quels
// messages s'affichent. Ils doivent rester verts sans être modifiés par la refonte.

import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createRecipe, getAudienceOptions, getIngredients } from '../api/recipes'
import { saveImageChoice } from '../media/imageChoice'
import { LandingProbe, fill, setupUser } from '../test/recipeFormHelpers'
import { renderWithAuth } from '../test/renderWithAuth'
import RecipeCreate from './RecipeCreate'

vi.mock('../api/recipes', async (importOriginal) => ({
  ...(await importOriginal()), // toApiAudience / fromApiAudience : les vraies
  createRecipe: vi.fn(),
  getIngredients: vi.fn(),
  getAudienceOptions: vi.fn(),
}))
vi.mock('../media/imageChoice', async (importOriginal) => ({
  ...(await importOriginal()),
  saveImageChoice: vi.fn(),
}))

beforeEach(() => {
  vi.mocked(getIngredients).mockResolvedValue([{ id: 1, name: 'farine' }])
  vi.mocked(getAudienceOptions).mockResolvedValue([{ slug: 'famille', name: 'Famille' }])
  vi.mocked(createRecipe).mockResolvedValue({ id: 42 })
})

function show() {
  const view = renderWithAuth(
    <Routes>
      <Route path="/recipes/new" element={<RecipeCreate />} />
      <Route path="/recipes/:id" element={<LandingProbe />} />
      <Route path="/recipes/:id/edit" element={<LandingProbe />} />
    </Routes>,
    { route: '/recipes/new' },
  )
  const field = (name) => view.container.querySelector(`[name="${name}"]`)
  const all = (name) => [...view.container.querySelectorAll(`[name="${name}"]`)]
  return { ...view, field, all, user: setupUser() }
}

const submit = (user) => user.click(screen.getByRole('button', { name: 'Enregistrer la recette' }))

describe('RecipeCreate', () => {
  it('sans nom : un message, rien n’est envoyé', async () => {
    const { user } = show()
    await screen.findByRole('heading', { name: 'Créer une recette' })
    await submit(user)
    expect(screen.getByText('Erreur : Votre recette doit avoir un nom.')).toBeInTheDocument()
    expect(createRecipe).not.toHaveBeenCalled()
  })

  it('envoie une recette complète, nettoyée (nombres, lignes vides, minuscules, audience)', async () => {
    const { user, field, all } = show()
    await screen.findByRole('heading', { name: 'Créer une recette' })
    await fill(user, field('title'), 'Kouign-amann')
    await fill(user, field('description'), 'Beurre et sucre.')
    // Instructions en étapes (feat/recipe-steps) : la 1re étape remplace l'ancien champ unique.
    await fill(user, screen.getByRole('textbox', { name: 'Étape 1' }), 'Feuilleter.')
    // Durées en heures et minutes (feat/recipe-durations) : 1 h 10 et 35 min.
    await fill(user, field('prep_time_hours'), '1')
    await fill(user, field('prep_time_minutes'), '10')
    await fill(user, field('cook_time_minutes'), '35')
    await fill(user, field('servings'), '8')
    // 1re ligne : complète ; on en ajoute deux, la 3e reste vide (filtrée à l'envoi).
    await fill(user, all('ingredient_name')[0], '  Beurre Demi-Sel ')
    await fill(user, all('quantity')[0], '250.5')
    await fill(user, all('unit')[0], ' g ')
    await user.click(screen.getByRole('button', { name: '+ Ajouter un ingrédient' }))
    await user.click(screen.getByRole('button', { name: '+ Ajouter un ingrédient' }))
    await fill(user, all('ingredient_name')[1], 'Sucre')
    await submit(user)

    expect(createRecipe).toHaveBeenCalledWith({
      title: 'Kouign-amann',
      description: 'Beurre et sucre.',
      instructions: 'Feuilleter.',
      prep_time: 70, // envoyé en minutes
      cook_time: 35,
      servings: 8,
      ingredients: [
        { ingredient_name: 'beurre demi-sel', quantity: 250.5, unit: 'g' },
        { ingredient_name: 'sucre', quantity: null, unit: null },
      ],
      visible_to_all: false, // « Moi uniquement » par défaut
      audience: [],
    })
    expect(await screen.findByText('Arrivé sur /recipes/42')).toBeInTheDocument()
  })

  it('les champs numériques vides partent à null', async () => {
    const { user, field } = show()
    await screen.findByRole('heading', { name: 'Créer une recette' })
    await fill(user, field('title'), 'Soupe')
    await submit(user)
    expect(createRecipe).toHaveBeenCalledWith(
      expect.objectContaining({ prep_time: null, cook_time: null, servings: null, ingredients: [] }),
    )
  })

  it('« Moi uniquement » est présélectionné ; les groupes viennent du serveur', async () => {
    const { user, field } = show()
    await screen.findByRole('heading', { name: 'Créer une recette' })
    expect(screen.getByRole('button', { name: 'Retirer « Moi uniquement »' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Retirer « Moi uniquement »' }))
    await user.selectOptions(screen.getByLabelText('Visible par'), 'famille')
    await fill(user, field('title'), 'Crêpes')
    await submit(user)
    expect(createRecipe).toHaveBeenCalledWith(
      expect.objectContaining({ visible_to_all: false, audience: ['famille'] }),
    )
  })

  it('supprimer une ligne d’ingrédient la retire de l’envoi', async () => {
    const { user, field, all } = show()
    await screen.findByRole('heading', { name: 'Créer une recette' })
    await fill(user, all('ingredient_name')[0], 'Farine')
    await user.click(screen.getByRole('button', { name: '+ Ajouter un ingrédient' }))
    await fill(user, all('ingredient_name')[1], 'Œufs')
    await user.click(screen.getAllByRole('button', { name: /Supprimer l'ingrédient/ })[0])
    expect(all('ingredient_name').map((input) => input.value)).toEqual(['Œufs'])
    await fill(user, field('title'), 'Omelette')
    await submit(user)
    expect(createRecipe.mock.calls[0][0].ingredients).toEqual([
      { ingredient_name: 'œufs', quantity: null, unit: null },
    ])
  })

  it('Entrée dans un champ n’envoie pas le formulaire', async () => {
    const { user, field } = show()
    await screen.findByRole('heading', { name: 'Créer une recette' })
    await user.type(field('title'), 'Far{Enter}')
    expect(createRecipe).not.toHaveBeenCalled()
  })

  it('refus du serveur : le message s’affiche, on reste sur le formulaire, saisie conservée', async () => {
    vi.mocked(createRecipe).mockRejectedValue({ response: { status: 403, data: { detail: 'Groupe interdit.' } } })
    const { user, field } = show()
    await screen.findByRole('heading', { name: 'Créer une recette' })
    await fill(user, field('title'), 'Paella')
    await submit(user)
    expect(await screen.findByText('Erreur : Groupe interdit.')).toBeInTheDocument()
    expect(field('title')).toHaveValue('Paella')
    expect(screen.getByRole('button', { name: 'Enregistrer la recette' })).toBeEnabled()
  })

  it('avec une image : envoyée APRÈS la recette, puis arrivée sur la recette', async () => {
    vi.mocked(saveImageChoice).mockResolvedValue({ id: 42 })
    const { user, field, container } = show()
    await screen.findByRole('heading', { name: 'Créer une recette' })
    await fill(user, field('title'), 'Far')
    const photo = new File(['x'], 'far.jpg', { type: 'image/jpeg' })
    await user.upload(container.querySelector('input[type="file"]'), photo)
    await submit(user)
    expect(saveImageChoice).toHaveBeenCalledWith(42, { file: photo, remove: false }, expect.any(Function))
    expect(createRecipe.mock.invocationCallOrder[0]).toBeLessThan(saveImageChoice.mock.invocationCallOrder[0])
    expect(await screen.findByText('Arrivé sur /recipes/42')).toBeInTheDocument()
  })

  it('image refusée : la recette existe déjà → page de modification, avec la raison', async () => {
    vi.mocked(saveImageChoice).mockRejectedValue({ response: { status: 413, data: '<html>' } })
    const { user, field, container } = show()
    await screen.findByRole('heading', { name: 'Créer une recette' })
    await fill(user, field('title'), 'Far')
    await user.upload(container.querySelector('input[type="file"]'), new File(['x'], 'far.jpg', { type: 'image/jpeg' }))
    await submit(user)
    expect(
      await screen.findByText('Arrivé sur /recipes/42/edit (erreur image : Fichier trop lourd : 25 Mo au plus.)'),
    ).toBeInTheDocument()
  })

  it('les ingrédients connus (chargés par la page) sont proposés en suggestion', async () => {
    // Remplace le test de la liste native <datalist> (R3) : le combobox de T5 l'a remplacée.
    const { user, all } = show()
    await screen.findByRole('heading', { name: 'Créer une recette' })
    await vi.waitFor(() => expect(getIngredients).toHaveBeenCalled())
    await user.type(all('ingredient_name')[0], 'far')
    expect(await screen.findByRole('option', { name: 'Farine' })).toBeInTheDocument()
  })
})
