// Page recette : les instructions s'affichent en étapes numérotées (13/12/2026) ; la
// suppression passe par le dialogue du site (R4a).

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { deleteRecipe, getRecipe } from '../api/recipes'
import { apiRecipe } from '../test/recipeFormHelpers'
import { renderWithAuth } from '../test/renderWithAuth'
import RecipeDetail from './RecipeDetail'

vi.mock('../api/recipes', () => ({ getRecipe: vi.fn(), deleteRecipe: vi.fn() }))

function show(recipe) {
  vi.mocked(getRecipe).mockResolvedValue(recipe)
  renderWithAuth(
    <Routes>
      <Route path="/recipes/:id" element={<RecipeDetail />} />
    </Routes>,
    { route: '/recipes/7' },
  )
}

describe('RecipeDetail — instructions', () => {
  it('une étape par ligne, en liste numérotée, numéros tapés à la main retirés', async () => {
    show(apiRecipe({ instructions: '1. Mélanger la farine\n\n2. Ajouter le lait\nCuire 45 min' }))
    const heading = await screen.findByRole('heading', { name: 'Instructions' })
    const list = heading.nextElementSibling
    expect(list.tagName).toBe('OL')
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '1Mélanger la farine',
      '2Ajouter le lait',
      '3Cuire 45 min',
    ])
  })

  it('ingrédients et instructions sont deux régions nommées par leur titre (repères)', async () => {
    show(apiRecipe({ instructions: 'Mélanger\nCuire' }))
    const ingredients = await screen.findByRole('region', { name: 'Ingrédients' })
    expect(within(ingredients).getByText('250 g de Farine')).toBeInTheDocument()
    const steps = screen.getByRole('region', { name: 'Instructions' })
    expect(within(steps).getAllByRole('listitem')).toHaveLength(2)
  })

  it('sans instructions : pas de section vide', async () => {
    show(apiRecipe({ instructions: '' }))
    await screen.findByRole('heading', { name: 'Far breton' })
    expect(screen.queryByRole('heading', { name: 'Instructions' })).not.toBeInTheDocument()
  })
})

// Suppression (R4a, P6) : le dialogue du site, plus la fenêtre native window.confirm.
describe('RecipeDetail — suppression', () => {
  function showWithList(recipe = apiRecipe()) {
    vi.mocked(getRecipe).mockResolvedValue(recipe)
    renderWithAuth(
      <Routes>
        <Route path="/recipes/:id" element={<RecipeDetail />} />
        <Route path="/recipes" element={<p>Liste des recettes</p>} />
      </Routes>,
      { route: '/recipes/7' },
    )
  }

  async function openDialog() {
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Supprimer' }))
    return { user, dialog: screen.getByRole('dialog', { name: 'Supprimer la recette ?' }) }
  }

  it('ouvre le dialogue du site, qui nomme la recette', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm')
    showWithList()
    const { dialog } = await openDialog()
    expect(dialog).toHaveTextContent('« Far breton » sera supprimée définitivement.')
    expect(confirmSpy).not.toHaveBeenCalled()
  })

  it('Annuler ferme le dialogue sans rien supprimer', async () => {
    showWithList()
    const { user, dialog } = await openDialog()
    await user.click(within(dialog).getByRole('button', { name: 'Annuler' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(deleteRecipe).not.toHaveBeenCalled()
  })

  it('confirmer supprime la recette puis ramène à la liste', async () => {
    vi.mocked(deleteRecipe).mockResolvedValue(undefined)
    showWithList()
    const { user, dialog } = await openDialog()
    await user.click(within(dialog).getByRole('button', { name: 'Supprimer' }))
    expect(deleteRecipe).toHaveBeenCalledWith('7')
    expect(await screen.findByText('Liste des recettes')).toBeInTheDocument()
  })

  it('un refus du serveur s’affiche dans le dialogue ; la recette reste à l’écran', async () => {
    vi.mocked(deleteRecipe).mockRejectedValue({ response: { status: 403, data: { detail: 'Action interdite.' } } })
    showWithList()
    const { user, dialog } = await openDialog()
    await user.click(within(dialog).getByRole('button', { name: 'Supprimer' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Action interdite.')
    expect(screen.getByRole('heading', { name: 'Far breton' })).toBeInTheDocument()
    // On peut réessayer : le bouton n'est pas resté bloqué sur « En cours… ».
    expect(within(dialog).getByRole('button', { name: 'Supprimer' })).toBeEnabled()
  })
})

// Nombre de personnes (R4b, Q1–Q5) : règle de 3 dans le navigateur, rien n'est envoyé.
describe('RecipeDetail — nombre de personnes', () => {
  async function showRecipe(overrides = {}) {
    show(apiRecipe(overrides))
    return screen.findByRole('group', { name: 'Nombre de personnes' })
  }

  const ingredientTexts = () =>
    within(screen.getByRole('region', { name: 'Ingrédients' }))
      .getAllByRole('listitem')
      .map((item) => item.textContent)

  it('au départ : le nombre de la recette et les quantités saisies', async () => {
    const group = await showRecipe()
    expect(within(group).getByRole('status')).toHaveTextContent('6 personnes')
    expect(ingredientTexts()).toEqual(['250 g de Farine', 'Pruneaux'])
    expect(screen.queryByText(/Recette prévue pour/)).not.toBeInTheDocument()
  })

  it('« + » recalcule les quantités (arrondies) ; une quantité absente ne bouge pas', async () => {
    const group = await showRecipe()
    const user = userEvent.setup()
    await user.click(within(group).getByRole('button', { name: 'Une personne de plus' }))
    await user.click(within(group).getByRole('button', { name: 'Une personne de plus' }))
    expect(within(group).getByRole('status')).toHaveTextContent('8 personnes')
    expect(ingredientTexts()).toEqual(['335 g de Farine', 'Pruneaux']) // 333,3 → 335
    expect(deleteRecipe).not.toHaveBeenCalled()
  })

  it('une fois changé : le rappel, la mention sur les instructions, et « revenir à »', async () => {
    const group = await showRecipe()
    const user = userEvent.setup()
    await user.click(within(group).getByRole('button', { name: 'Une personne de moins' }))
    expect(screen.getByText(/Recette prévue pour 6 personnes/)).toBeInTheDocument()
    expect(
      screen.getByText('Les quantités mentionnées dans les instructions devront peut-être être adaptées.'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'revenir à 6' }))
    expect(within(group).getByRole('status')).toHaveTextContent('6 personnes')
    expect(ingredientTexts()).toEqual(['250 g de Farine', 'Pruneaux'])
    expect(screen.queryByText(/devront peut-être être adaptées/)).not.toBeInTheDocument()
  })

  it('bornes : « − » inactif à 1 personne', async () => {
    const group = await showRecipe({ servings: 2 })
    const user = userEvent.setup()
    const minus = within(group).getByRole('button', { name: 'Une personne de moins' })
    await user.click(minus)
    expect(within(group).getByRole('status')).toHaveTextContent('1 personne')
    expect(minus).toBeDisabled()
  })

  it('sans nombre de personnes : pas de réglage', async () => {
    show(apiRecipe({ servings: null }))
    await screen.findByRole('heading', { name: 'Far breton' })
    expect(screen.queryByRole('group', { name: 'Nombre de personnes' })).not.toBeInTheDocument()
  })

  it('sans aucune quantité : pas de réglage, le nombre reste dans les infos', async () => {
    show(apiRecipe({ ingredients: [{ ingredient: { id: 2, name: 'pruneaux' }, quantity: null, unit: null }] }))
    await screen.findByRole('heading', { name: 'Far breton' })
    expect(screen.queryByRole('group', { name: 'Nombre de personnes' })).not.toBeInTheDocument()
    expect(screen.getByText('6 personnes')).toBeInTheDocument()
  })

  it('quantité décimale écrite avec une virgule', async () => {
    await showRecipe({ ingredients: [{ ingredient: { id: 3, name: 'bœuf' }, quantity: 1.2, unit: 'kg' }] })
    expect(ingredientTexts()).toEqual(['1,2 kg de Bœuf'])
  })
})

describe('RecipeDetail — recette introuvable', () => {
  it('404 du serveur : la page « introuvable », pas « Erreur : … »', async () => {
    vi.mocked(getRecipe).mockRejectedValue({ response: { status: 404, data: { detail: 'Recette introuvable.' } } })
    renderWithAuth(
      <Routes>
        <Route path="/recipes/:id" element={<RecipeDetail />} />
      </Routes>,
      { route: '/recipes/999' },
    )
    expect(await screen.findByRole('heading', { name: 'Page introuvable' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Revenir à l’accueil' })).toHaveAttribute('href', '/')
    expect(screen.queryByText(/Erreur/)).not.toBeInTheDocument()
  })

  it('une autre erreur reste affichée comme une erreur', async () => {
    vi.mocked(getRecipe).mockRejectedValue({ response: { status: 500 } })
    renderWithAuth(
      <Routes>
        <Route path="/recipes/:id" element={<RecipeDetail />} />
      </Routes>,
      { route: '/recipes/7' },
    )
    expect(await screen.findByText(/^Erreur :/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Page introuvable' })).not.toBeInTheDocument()
  })
})

// Durées (feat/recipe-durations) : en heures au-delà de 90 min ; une durée nulle est cachée.
describe('RecipeDetail — durées', () => {
  it('en heures et minutes au-delà de 90 min, en minutes en deçà', async () => {
    show(apiRecipe({ prep_time: 45, cook_time: 150 }))
    expect(await screen.findByText('Préparation : 45 min')).toBeInTheDocument()
    expect(screen.getByText('Cuisson : 2 h 30')).toBeInTheDocument()
  })

  it('une durée de 0 n’est pas affichée (ni « 0 » isolé)', async () => {
    show(apiRecipe({ prep_time: 0, cook_time: null }))
    await screen.findByRole('heading', { name: 'Far breton' })
    expect(screen.queryByText(/Préparation/)).not.toBeInTheDocument()
    expect(screen.queryByText('0')).not.toBeInTheDocument()
  })
})
