// HomeHero (T6b) : la clé du thème (décidée par le serveur) choisit le hero de l'accueil.
// Les heros eux-mêmes (animations) sont remplacés par des étiquettes : on teste l'AIGUILLAGE,
// et le croquis de 514 Ko n'est pas chargé.

import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { authState, renderWithAuth } from '../test/renderWithAuth'
import HomeHero from './HomeHero'

vi.mock('./FamilyHero.jsx', () => ({ default: () => <p>hero Famille</p> }))
vi.mock('./ChuTeamHero.jsx', () => ({ default: () => <p>hero ChuTeam</p> }))
vi.mock('./KitchenSketch.jsx', () => ({ default: () => <p>croquis neutre</p> }))

describe('HomeHero', () => {
  it.each([
    [{ slug: 'famille', key: 'famille', brand: 'Dingé Kitchen' }, 'hero Famille'],
    [{ slug: 'chuteam', key: 'chuteam', brand: 'KitChuTeam' }, 'hero ChuTeam'],
    [null, 'croquis neutre'],
    [{ slug: 'nouveau', key: 'nouveau', brand: 'Nouveau groupe' }, 'croquis neutre'], // pas encore de visuel
  ])('thème %j → %s', async (theme, hero) => {
    renderWithAuth(<HomeHero />, { auth: authState({ theme }) })
    expect(await screen.findByText(hero)).toBeInTheDocument()
  })
})
