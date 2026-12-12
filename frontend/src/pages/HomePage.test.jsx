// Page d'accueil : son menu (décision L2 — « Recettes » et « Mon profil »). Le hero animé
// est remplacé par un vide : il a son propre rendu et pèse lourd (croquis de 500 Ko).

import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { authState, renderWithAuth } from '../test/renderWithAuth'
import HomePage from './HomePage'

vi.mock('../components/HomeHero.jsx', () => ({ default: () => null }))

describe('HomePage', () => {
  it('affiche la marque du thème', () => {
    renderWithAuth(<HomePage />, {
      auth: authState({ theme: { slug: 'famille', key: 'famille', brand: 'Dingé Kitchen' } }),
    })
    expect(screen.getByRole('heading', { level: 1, name: 'Dingé Kitchen' })).toBeInTheDocument()
  })

  it('le menu mène aux recettes et à « Mon profil », sans entrée grisée', () => {
    renderWithAuth(<HomePage />)
    const menu = screen.getByRole('navigation')
    expect(within(menu).getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Recettes', '/recipes'],
      ['Mon profil', '/profil'],
    ])
    expect(within(menu).queryByText('bientôt')).not.toBeInTheDocument()
  })
})
