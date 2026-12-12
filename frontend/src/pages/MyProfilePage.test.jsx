// « Mon profil » : le choix du thème (R1) et « Mes recettes » (R2). La photo suit le
// déroulé déjà testé ailleurs (imageChoice).

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getRecipes } from '../api/recipes'
import { authState, renderWithAuth } from '../test/renderWithAuth'
import MyProfilePage from './MyProfilePage'

vi.mock('../api/profiles', () => ({ uploadMyPhoto: vi.fn(), removeMyPhoto: vi.fn() }))
vi.mock('../api/recipes', () => ({ getRecipes: vi.fn() }))

beforeEach(() => {
  vi.mocked(getRecipes).mockResolvedValue([])
})

const FAMILLE = { slug: 'famille', key: 'famille', brand: 'Dingé Kitchen' }
const CHUTEAM = { slug: 'chuteam', key: 'chuteam', brand: 'KitChuTeam' }

describe('MyProfilePage — thème', () => {
  it('un seul thème possible : pas de section Thème', () => {
    renderWithAuth(<MyProfilePage />, { auth: authState({ theme: FAMILLE, themeOptions: [FAMILLE] }) })
    expect(screen.queryByRole('heading', { name: 'Thème' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Thème de l'application")).not.toBeInTheDocument()
  })

  it('plusieurs groupes : le thème actif est présélectionné', () => {
    renderWithAuth(<MyProfilePage />, {
      auth: authState({ theme: CHUTEAM, themeOptions: [FAMILLE, CHUTEAM] }),
    })
    expect(screen.getByRole('heading', { name: 'Thème' })).toBeInTheDocument()
    expect(screen.getByLabelText("Thème de l'application")).toHaveValue('chuteam')
  })

  it('changer de thème le demande au serveur (par le contexte)', async () => {
    const auth = authState({ theme: FAMILLE, themeOptions: [FAMILLE, CHUTEAM] })
    renderWithAuth(<MyProfilePage />, { auth })
    await userEvent.setup().selectOptions(screen.getByLabelText("Thème de l'application"), 'chuteam')
    expect(auth.chooseTheme).toHaveBeenCalledWith('chuteam')
  })

  it('un refus du serveur s’affiche sous le sélecteur', async () => {
    const auth = authState({ theme: FAMILLE, themeOptions: [FAMILLE, CHUTEAM] })
    auth.chooseTheme.mockRejectedValue({ response: { status: 422, data: { detail: 'Thème inconnu.' } } })
    renderWithAuth(<MyProfilePage />, { auth })
    await userEvent.setup().selectOptions(screen.getByLabelText("Thème de l'application"), 'chuteam')
    expect(await screen.findByRole('alert')).toHaveTextContent('Thème inconnu.')
  })
})

describe('MyProfilePage — Mes recettes (L3)', () => {
  const author = (id, name) => ({ id, display_name: name, photo_url: null, thumbnail_url: null })
  const RECIPES = [
    { id: 1, title: 'Far breton', prep_time: 20, servings: 6, image: null, author: author(10, 'Louise') },
    { id: 2, title: 'Paella', prep_time: 45, servings: 8, image: null, author: author(11, 'Léo') },
    { id: 3, title: 'Crêpes', prep_time: 15, servings: 4, image: null, author: author(10, 'Louise') },
    { id: 4, title: 'Recette héritée', prep_time: null, servings: null, image: null, author: null },
  ]

  it('seulement les recettes dont le profil est l’auteur, avec leur nombre', async () => {
    vi.mocked(getRecipes).mockResolvedValue(RECIPES)
    renderWithAuth(<MyProfilePage />) // profil n° 10, « Louise »
    const section = (await screen.findByRole('heading', { name: 'Mes recettes (2)' })).closest('section')
    const links = within(section).getAllByRole('link').map((link) => link.getAttribute('href'))
    expect(links).toEqual(['/recipes/1', '/recipes/3'])
  })

  it('aucune recette publiée : une invitation à en créer une', async () => {
    vi.mocked(getRecipes).mockResolvedValue(RECIPES.filter((recipe) => recipe.author?.id !== 10))
    renderWithAuth(<MyProfilePage />)
    expect(await screen.findByText(/Vous n'avez encore publié aucune recette/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Créer une recette' })).toHaveAttribute('href', '/recipes/new')
  })

  it('échec du chargement : un message, la page reste utilisable', async () => {
    vi.mocked(getRecipes).mockRejectedValue(new Error('Network Error'))
    renderWithAuth(<MyProfilePage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Vos recettes n’ont pas pu être chargées.')
    expect(screen.getByRole('heading', { name: 'Photo' })).toBeInTheDocument()
  })
})
