// src/test/renderWithAuth.jsx
// Affiche un composant comme dans l'application : sous un routeur (en mémoire, sans barre
// d'adresse) et sous un contexte d'authentification FACTICE dont le test choisit l'état.
//
// On ne monte PAS le vrai AuthProvider : il appellerait /api/v1/auth/me au démarrage.
// Les composants testés ne lisent l'état que par useAuth() : leur donner un état connu
// suffit, et c'est exactement ce que le serveur leur aurait transmis (SessionRead).

import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { AuthContext } from '../auth/AuthContext'

// Un utilisateur connecté, mono-profil, sans groupe ni droit admin. Chaque test ne
// change que ce qui l'intéresse : authState({ canSwitchProfile: true }).
export function authState(overrides = {}) {
  return {
    status: 'authenticated',
    account: { id: 1, username: 'louise', is_admin: false, must_change_password: false },
    profile: { id: 10, display_name: 'Louise', photo_url: null, thumbnail_url: null },
    theme: null,
    themeOptions: [],
    canSwitchProfile: false,
    login: vi.fn(),
    logout: vi.fn(),
    selectProfile: vi.fn(),
    changePassword: vi.fn(),
    chooseTheme: vi.fn(),
    refresh: vi.fn(),
    ...overrides,
  }
}

// `ui` est en général un <Routes> ; `route` est l'adresse de départ.
export function renderWithAuth(ui, { auth = authState(), route = '/' } = {}) {
  return render(
    <AuthContext value={auth}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </AuthContext>,
  )
}
