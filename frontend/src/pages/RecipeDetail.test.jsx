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
