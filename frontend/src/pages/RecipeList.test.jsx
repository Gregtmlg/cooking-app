// Liste des recettes. Le relooking y ajoutera la barre de recherche : ces tests fixent ce
// que la liste montre déjà. L'API est remplacée par un faux (décision V2) : on choisit ce
// que « le serveur » renvoie.

import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getRecipes } from '../api/recipes'
import { renderWithAuth } from '../test/renderWithAuth'
import RecipeList from './RecipeList'

vi.mock('../api/recipes', () => ({ getRecipes: vi.fn() }))

const TARTE = {
  id: 1,
  title: 'Tarte aux pommes',
  prep_time: 30,
  servings: 4,
  image: { url: '/media/recipes/a.webp', thumbnail_url: '/media/recipes/a.thumb.webp' },
}
const SOUPE = { id: 2, title: 'Soupe', prep_time: null, servings: 2, image: null }

beforeEach(() => {
  vi.mocked(getRecipes).mockResolvedValue([TARTE, SOUPE])
})

describe('RecipeList', () => {
  it('affiche « Chargement… » puis une carte par recette, liée à sa page', async () => {
    renderWithAuth(<RecipeList />)
    expect(screen.getByText('Chargement...')).toBeInTheDocument()

    const tarte = await screen.findByRole('link', { name: /Tarte aux pommes/ })
    expect(tarte).toHaveAttribute('href', '/recipes/1')
    expect(screen.getByRole('link', { name: /Soupe/ })).toHaveAttribute('href', '/recipes/2')
    expect(screen.getByRole('heading', { name: 'Recettes' })).toBeInTheDocument()
  })

  it('montre la vignette fournie par le serveur, et rien pour une recette sans image', async () => {
    renderWithAuth(<RecipeList />)
    const tarte = await screen.findByRole('link', { name: /Tarte aux pommes/ })
    expect(tarte.querySelector('img')).toHaveAttribute('src', '/media/recipes/a.thumb.webp')
    expect(screen.getByRole('link', { name: /Soupe/ }).querySelector('img')).toBeNull()
  })

  it('durée et nombre de personnes, séparateur seulement si les deux existent', async () => {
    renderWithAuth(<RecipeList />)
    const tarte = await screen.findByRole('link', { name: /Tarte aux pommes/ })
    expect(tarte).toHaveTextContent('30 min · 4 pers.')
    expect(screen.getByRole('link', { name: /Soupe/ })).toHaveTextContent(/^Soupe2 pers\.$/)
  })

  it('aucune recette visible : un message', async () => {
    vi.mocked(getRecipes).mockResolvedValue([])
    renderWithAuth(<RecipeList />)
    expect(await screen.findByText('Aucune recette pour le moment.')).toBeInTheDocument()
  })

  it('échec du chargement : un message d’erreur', async () => {
    vi.mocked(getRecipes).mockRejectedValue(new Error('Network Error'))
    renderWithAuth(<RecipeList />)
    expect(await screen.findByText('Erreur : Network Error')).toBeInTheDocument()
  })
})
