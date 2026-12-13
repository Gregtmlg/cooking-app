// Page recette : les instructions s'affichent en étapes numérotées (13/12/2026).

import { screen, within } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { getRecipe } from '../api/recipes'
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

  it('sans instructions : pas de section vide', async () => {
    show(apiRecipe({ instructions: '' }))
    await screen.findByRole('heading', { name: 'Far breton' })
    expect(screen.queryByRole('heading', { name: 'Instructions' })).not.toBeInTheDocument()
  })
})
