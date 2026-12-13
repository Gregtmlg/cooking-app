// Choix du profil (T6b) : la liste vient du serveur (GET /auth/profiles), le choix passe
// par selectProfile() du contexte, puis l'accueil.

import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getProfiles } from '../api/auth'
import { authState, renderWithAuth } from '../test/renderWithAuth'
import SelectProfilePage from './SelectProfilePage'

vi.mock('../api/auth')

beforeEach(() => {
  vi.mocked(getProfiles).mockResolvedValue([
    { id: 10, display_name: 'Louise', photo_url: null },
    { id: 11, display_name: 'Léo', photo_url: '/media/profiles/11.webp' },
  ])
})

function show(overrides = {}) {
  const auth = authState({ profile: null, canSwitchProfile: true, ...overrides })
  renderWithAuth(
    <Routes>
      <Route path="/profils" element={<SelectProfilePage />} />
      <Route path="/" element={<p>Accueil</p>} />
    </Routes>,
    { auth, route: '/profils' },
  )
  return auth
}

describe('SelectProfilePage', () => {
  it('un bouton par profil du compte, avec son nom', async () => {
    show()
    expect(await screen.findByRole('button', { name: /Louise/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Léo/ })).toBeInTheDocument()
  })

  it('choisir un profil : selectProfile(id), puis l’accueil', async () => {
    const auth = show({ selectProfile: vi.fn().mockResolvedValue(undefined) })
    await userEvent.setup().click(await screen.findByRole('button', { name: /Léo/ }))
    expect(auth.selectProfile).toHaveBeenCalledWith(11)
    expect(await screen.findByText('Accueil')).toBeInTheDocument()
  })

  it('profil refusé par le serveur : un message, on peut en choisir un autre', async () => {
    show({ selectProfile: vi.fn().mockRejectedValue({ response: { status: 403 } }) })
    await userEvent.setup().click(await screen.findByRole('button', { name: /Léo/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Ce profil n'est pas disponible.")
    expect(screen.getByRole('button', { name: /Louise/ })).toBeEnabled()
  })

  it('échec du chargement de la liste : un message', async () => {
    vi.mocked(getProfiles).mockRejectedValue({ response: { status: 500 } })
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger les profils.')
  })

  it('« Se déconnecter »', async () => {
    const auth = show()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Se déconnecter' }))
    expect(auth.logout).toHaveBeenCalled()
  })
})
