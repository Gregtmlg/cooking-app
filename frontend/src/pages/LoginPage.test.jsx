// Page de connexion (T6b). L'état d'authentification est factice (renderWithAuth) : la
// page n'appelle que login() du contexte, et redirige quand l'état devient « connecté ».

import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { authState, renderWithAuth } from '../test/renderWithAuth'
import LoginPage from './LoginPage'

const ANONYMOUS = { status: 'anonymous', account: null, profile: null }

function show({ auth = authState(ANONYMOUS), route = '/login' } = {}) {
  renderWithAuth(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<p>Accueil</p>} />
      <Route path="/recipes" element={<p>Liste des recettes</p>} />
    </Routes>,
    { auth, route },
  )
}

async function submit(username = 'louise', password = 'secret') {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Identifiant'), username)
  await user.type(screen.getByLabelText('Mot de passe'), password)
  await user.click(screen.getByRole('button', { name: 'Se connecter' }))
}

describe('LoginPage', () => {
  it('envoie l’identifiant et le mot de passe saisis', async () => {
    const login = vi.fn().mockResolvedValue(undefined)
    show({ auth: authState({ ...ANONYMOUS, login }) })
    await submit()
    expect(login).toHaveBeenCalledWith('louise', 'secret')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it.each([
    [401, 'Identifiant ou mot de passe incorrect.'],
    [429, 'Trop de tentatives. Réessayez dans une minute.'],
    [500, 'Connexion impossible pour le moment. Réessayez plus tard.'],
  ])('refus %s : un message rédigé pour l’humain, jamais le détail brut du serveur', async (status, message) => {
    const login = vi.fn().mockRejectedValue({ response: { status, data: { detail: 'value_error.missing' } } })
    show({ auth: authState({ ...ANONYMOUS, login }) })
    await submit()
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.queryByText(/value_error/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Se connecter' })).toBeEnabled() // on peut réessayer
  })

  it('pendant l’envoi : bouton « Connexion… » inactif (pas de double envoi)', async () => {
    const login = vi.fn(() => new Promise(() => {})) // ne répond jamais
    show({ auth: authState({ ...ANONYMOUS, login }) })
    await submit()
    expect(screen.getByRole('button', { name: 'Connexion…' })).toBeDisabled()
  })

  it('déjà connecté : renvoyé vers la page demandée avant la connexion', () => {
    show({ auth: authState(), route: { pathname: '/login', state: { from: { pathname: '/recipes' } } } })
    expect(screen.getByText('Liste des recettes')).toBeInTheDocument()
  })

  it('déjà connecté, sans page demandée : l’accueil', () => {
    show({ auth: authState() })
    expect(screen.getByText('Accueil')).toBeInTheDocument()
  })

  it('pendant la vérification du cookie (« loading ») : rien, ni formulaire ni redirection', () => {
    show({ auth: authState({ ...ANONYMOUS, status: 'loading' }) })
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByText('Accueil')).not.toBeInTheDocument()
  })
})
