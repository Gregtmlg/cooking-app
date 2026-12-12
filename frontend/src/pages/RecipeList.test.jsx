// Liste des recettes et sa barre de recherche (R2). L'API est remplacée par un faux
// (décision V2) : on choisit ce que « le serveur » renvoie.

import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router-dom'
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

// --- Recherche par titre (R2, décision L4) ------------------------------------------------

const RECIPES = [
  { id: 1, title: 'Bœuf bourguignon', prep_time: 30, servings: 6, image: null },
  { id: 2, title: 'Crêpes de la Chandeleur', prep_time: 15, servings: 4, image: null },
  { id: 3, title: 'Compote de pommes', prep_time: 10, servings: 4, image: null },
]

// L'adresse courante, affichée pour vérifier ce que la recherche y écrit.
function AddressProbe() {
  const location = useLocation()
  return <div aria-label="Adresse">{location.pathname + location.search}</div>
}

function showAt(route) {
  renderWithAuth(
    <Routes>
      <Route
        path="/recipes"
        element={
          <>
            <RecipeList />
            <AddressProbe />
          </>
        }
      />
    </Routes>,
    { route },
  )
}

function titles() {
  return screen.queryAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
}

describe('RecipeList — recherche', () => {
  beforeEach(() => {
    vi.mocked(getRecipes).mockResolvedValue(RECIPES)
  })

  it('un champ de recherche nommé, vide au départ : tout s’affiche', async () => {
    showAt('/recipes')
    expect(await screen.findByRole('searchbox', { name: 'Rechercher une recette' })).toHaveValue('')
    expect(titles()).toHaveLength(3)
  })

  it('filtre au fil de la frappe, sans tenir compte des accents ni de « œ »', async () => {
    showAt('/recipes')
    const user = userEvent.setup()
    await user.type(await screen.findByRole('searchbox'), 'boeuf')
    expect(titles()).toEqual(['Bœuf bourguignon'])
    expect(screen.getByRole('status')).toHaveTextContent('1 recette sur 3')
  })

  it('cherche à l’intérieur du titre (« pomme » trouve « Compote de pommes »)', async () => {
    showAt('/recipes')
    await userEvent.setup().type(await screen.findByRole('searchbox'), 'pomme')
    expect(titles()).toEqual(['Compote de pommes'])
  })

  it('écrit la recherche dans l’adresse (?q=), et l’en retire quand on efface', async () => {
    showAt('/recipes')
    const user = userEvent.setup()
    const box = await screen.findByRole('searchbox')
    await user.type(box, 'crêpe')
    expect(screen.getByLabelText('Adresse')).toHaveTextContent(`/recipes?q=${encodeURIComponent('crêpe').replace(/%20/g, '+')}`)
    await user.clear(box)
    expect(screen.getByLabelText('Adresse')).toHaveTextContent(/^\/recipes$/)
    expect(titles()).toHaveLength(3)
  })

  it('arrive avec ?q= dans l’adresse (retour depuis une recette) : la recherche est rétablie', async () => {
    showAt('/recipes?q=crepe')
    expect(await screen.findByRole('searchbox')).toHaveValue('crepe')
    expect(titles()).toEqual(['Crêpes de la Chandeleur'])
  })

  it('aucun résultat : un message qui reprend la recherche', async () => {
    showAt('/recipes')
    await userEvent.setup().type(await screen.findByRole('searchbox'), 'poulet')
    expect(titles()).toEqual([])
    expect(screen.getByRole('status')).toHaveTextContent('Aucune recette ne correspond à « poulet ».')
  })

  it('sans aucune recette visible, pas de champ de recherche', async () => {
    vi.mocked(getRecipes).mockResolvedValue([])
    showAt('/recipes')
    expect(await screen.findByText('Aucune recette pour le moment.')).toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })
})
