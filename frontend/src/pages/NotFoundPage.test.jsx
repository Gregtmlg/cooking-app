// Adresse inconnue (R4b, N1) : la même page pour tout le monde, connecté ou non. On monte
// la VRAIE table des routes (App) : c'est elle qui décide, pas la page.

import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { authState, renderWithAuth } from '../test/renderWithAuth'

function showApp(route, auth = authState()) {
  renderWithAuth(<App />, { auth, route })
}

describe('Adresse inconnue', () => {
  it.each([
    ['connecté', authState()],
    ['déconnecté', authState({ status: 'anonymous', account: null, profile: null })],
  ])('%s : « Page introuvable » et un lien vers l’accueil', (_, auth) => {
    showApp('/une-adresse-qui-n-existe-pas', auth)
    expect(screen.getByRole('heading', { level: 1, name: 'Page introuvable' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Revenir à l’accueil' })).toHaveAttribute('href', '/')
  })

  it('une sous-page de l’admin mal tapée aussi (« /admin/accounts » au lieu de « /admin/comptes »)', () => {
    showApp('/admin/accounts', authState({ account: { ...authState().account, is_admin: true } }))
    expect(screen.getByRole('heading', { name: 'Page introuvable' })).toBeInTheDocument()
  })

  it('une vraie page n’est jamais interceptée', () => {
    showApp('/login', authState({ status: 'anonymous', account: null, profile: null }))
    expect(screen.queryByRole('heading', { name: 'Page introuvable' })).not.toBeInTheDocument()
  })
})
