// Modification d'une recette. Comme RecipeCreate.test.jsx : décrit le comportement AVANT
// et APRÈS la mise en commun du formulaire (R3), sans être modifié par la refonte.

import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAudienceOptions, getIngredients, getRecipe, updateRecipe } from '../api/recipes'
import { saveImageChoice } from '../media/imageChoice'
import { apiRecipe, fill, LandingProbe, setupUser } from '../test/recipeFormHelpers'
import { renderWithAuth } from '../test/renderWithAuth'
import RecipeEdit from './RecipeEdit'

vi.mock('../api/recipes', async (importOriginal) => ({
  ...(await importOriginal()),
  getRecipe: vi.fn(),
  updateRecipe: vi.fn(),
  getIngredients: vi.fn(),
  getAudienceOptions: vi.fn(),
}))
vi.mock('../media/imageChoice', async (importOriginal) => ({
  ...(await importOriginal()),
  saveImageChoice: vi.fn(),
}))

beforeEach(() => {
  vi.mocked(getRecipe).mockResolvedValue(apiRecipe())
  vi.mocked(getIngredients).mockResolvedValue([])
  vi.mocked(getAudienceOptions).mockResolvedValue([
    { slug: 'famille', name: 'Famille' },
    { slug: 'chuteam', name: 'ChuTeam' },
  ])
  vi.mocked(updateRecipe).mockResolvedValue({})
})

// `state` : ce que la page de création transmet quand l'image a échoué.
function show({ state } = {}) {
  const view = renderWithAuth(
    <Routes>
      <Route path="/recipes/:id/edit" element={<RecipeEdit />} />
      <Route path="/recipes/:id" element={<LandingProbe />} />
    </Routes>,
    { route: state ? { pathname: '/recipes/7/edit', state } : '/recipes/7/edit' },
  )
  const field = (name) => view.container.querySelector(`[name="${name}"]`)
  const all = (name) => [...view.container.querySelectorAll(`[name="${name}"]`)]
  return { ...view, field, all, user: setupUser() }
}

const ready = () => screen.findByRole('heading', { name: 'Modifier la recette' })
const submit = (user) => user.click(screen.getByRole('button', { name: 'Enregistrer la recette' }))

describe('RecipeEdit', () => {
  it('charge la recette demandée et remplit le formulaire', async () => {
    const { field, all } = show()
    await ready()
    expect(getRecipe).toHaveBeenCalledWith('7')
    expect(field('title')).toHaveValue('Far breton')
    expect(field('description')).toHaveValue('Le vrai, aux pruneaux.')
    // Instructions en étapes (feat/recipe-steps) : une ligne du texte = une étape.
    expect(screen.getByRole('textbox', { name: 'Étape 1' })).toHaveValue('Mélanger, verser, cuire.')
    // Durées en heures et minutes (feat/recipe-durations) : 20 et 45 min → 0 h vide + minutes.
    expect(field('prep_time_hours')).toHaveValue(null)
    expect(field('prep_time_minutes')).toHaveValue(20)
    expect(field('cook_time_minutes')).toHaveValue(45)
    expect(field('servings')).toHaveValue(6)
    expect(all('ingredient_name').map((input) => input.value)).toEqual(['farine', 'pruneaux'])
    expect(all('quantity').map((input) => input.value)).toEqual(['250', ''])
    expect(all('unit').map((input) => input.value)).toEqual(['g', ''])
    expect(screen.getByRole('button', { name: 'Retirer « Famille »' })).toBeInTheDocument()
  })

  it('recette sans ingrédient : une ligne vide à remplir ; champs absents → vides', async () => {
    vi.mocked(getRecipe).mockResolvedValue(
      apiRecipe({ ingredients: [], description: null, prep_time: null, cook_time: null, servings: null }),
    )
    const { field, all } = show()
    await ready()
    expect(all('ingredient_name').map((input) => input.value)).toEqual([''])
    expect(field('description')).toHaveValue('')
    expect(field('prep_time_minutes')).toHaveValue(null)
  })

  it('recette d’autrui (can_edit faux, calculé par le serveur) : pas de formulaire', async () => {
    vi.mocked(getRecipe).mockResolvedValue(apiRecipe({ can_edit: false }))
    show()
    expect(
      await screen.findByText('Vous ne pouvez pas modifier cette recette : seul son auteur le peut.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enregistrer la recette' })).not.toBeInTheDocument()
  })

  // Modifié volontairement en R4b : l'exemple était un 404, qui mène désormais à la page
  // « introuvable » (test suivant). Le cas général reste vérifié avec une autre erreur.
  it('échec du chargement : un message à la place du formulaire', async () => {
    vi.mocked(getRecipe).mockRejectedValue({ response: { status: 503, data: { detail: 'Service indisponible.' } } })
    show()
    expect(await screen.findByText('Service indisponible.')).toBeInTheDocument()
  })

  it('recette introuvable (404) : la page « introuvable », pas de formulaire (R4b)', async () => {
    vi.mocked(getRecipe).mockRejectedValue({ response: { status: 404, data: { detail: 'Recette introuvable.' } } })
    show()
    expect(await screen.findByRole('heading', { name: 'Page introuvable' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('envoie toute la recette (audience comprise, « tout ou rien ») puis revient sur la recette', async () => {
    const { user, field } = show()
    await ready()
    await fill(user, field('title'), 'Far breton de mamie')
    await submit(user)
    expect(updateRecipe).toHaveBeenCalledWith('7', {
      title: 'Far breton de mamie',
      description: 'Le vrai, aux pruneaux.',
      instructions: 'Mélanger, verser, cuire.',
      prep_time: 20,
      cook_time: 45,
      servings: 6,
      ingredients: [
        { ingredient_name: 'farine', quantity: 250, unit: 'g' },
        { ingredient_name: 'pruneaux', quantity: null, unit: null },
      ],
      visible_to_all: false,
      audience: ['famille'],
    })
    expect(await screen.findByText('Arrivé sur /recipes/7')).toBeInTheDocument()
  })

  it('un groupe quitté, encore sur la recette, reste affiché par son nom (règle « conserver »)', async () => {
    vi.mocked(getRecipe).mockResolvedValue(apiRecipe({ audience: [{ slug: 'amis', name: 'Les amis' }] }))
    show()
    await ready()
    expect(screen.getByRole('button', { name: 'Retirer « Les amis »' })).toBeInTheDocument()
  })

  it('sans nom : un message, rien n’est envoyé', async () => {
    const { user, field } = show()
    await ready()
    await fill(user, field('title'), '')
    await submit(user)
    expect(screen.getByText('Erreur : Votre recette doit avoir un nom.')).toBeInTheDocument()
    expect(updateRecipe).not.toHaveBeenCalled()
  })

  it('refus du serveur : le message s’affiche, on reste sur le formulaire', async () => {
    vi.mocked(updateRecipe).mockRejectedValue({ response: { status: 403, data: { detail: 'Interdit.' } } })
    const { user } = show()
    await ready()
    await submit(user)
    expect(await screen.findByText('Erreur : Interdit.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enregistrer la recette' })).toBeEnabled()
  })

  it('image refusée après le texte : on reste, avec « recette enregistrée, mais pas l’image »', async () => {
    vi.mocked(saveImageChoice).mockRejectedValue({ response: { status: 422, data: { detail: 'Format non reconnu.' } } })
    const { user, container } = show()
    await ready()
    const photo = new File(['x'], 'far.gif', { type: 'image/gif' })
    await user.upload(container.querySelector('input[type="file"]'), photo)
    await submit(user)
    expect(saveImageChoice).toHaveBeenCalledWith('7', { file: photo, remove: false }, expect.any(Function))
    expect(
      await screen.findByText("Erreur : La recette est enregistrée, mais pas l'image : Format non reconnu."),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Modifier la recette' })).toBeInTheDocument()
  })

  it('arrivée depuis la création après un échec d’image : le message est affiché', async () => {
    show({ state: { imageError: 'Fichier trop lourd : 25 Mo au plus.' } })
    await ready()
    expect(
      screen.getByText("Erreur : La recette est enregistrée, mais pas l'image : Fichier trop lourd : 25 Mo au plus."),
    ).toBeInTheDocument()
  })

  it('l’image actuelle est montrée et peut être retirée (appliqué à l’enregistrement)', async () => {
    vi.mocked(getRecipe).mockResolvedValue(
      apiRecipe({ image: { url: '/media/recipes/a.webp', thumbnail_url: '/media/recipes/a.thumb.webp' } }),
    )
    vi.mocked(saveImageChoice).mockResolvedValue(null)
    const { user } = show()
    await ready()
    expect(screen.getByAltText("Aperçu de l'image de la recette")).toHaveAttribute('src', '/media/recipes/a.webp')
    await user.click(screen.getByRole('button', { name: "Retirer l'image" }))
    await submit(user)
    expect(saveImageChoice).toHaveBeenCalledWith('7', { file: null, remove: true }, expect.any(Function))
  })
})
