// AuthProvider (T6b) : le VRAI fournisseur d'authentification. Tous les autres tests le
// remplacent par un état factice (renderWithAuth) ; ici, on vérifie ce qu'il fait lui-même :
// lire /me au démarrage, traduire chaque réponse du serveur en état, poser le thème et le
// titre de l'onglet, et s'abonner à l'intercepteur Axios. Le serveur est simulé (api/auth).

import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '../api/auth'
import { setAuthStateChangedHandler } from '../api/client'
import { useAuth } from './AuthContext'
import AuthProvider from './AuthProvider'

vi.mock('../api/auth')
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal()),
  setAuthStateChangedHandler: vi.fn(),
}))

// Réponse SessionRead du serveur.
function session(overrides = {}) {
  return {
    account: { id: 1, username: 'louise', is_admin: false, must_change_password: false },
    profile: { id: 10, display_name: 'Louise' },
    theme: null,
    theme_options: [],
    can_switch_profile: false,
    ...overrides,
  }
}

const FAMILLE = { slug: 'famille', key: 'famille', brand: 'Dingé Kitchen' }

// Affiche l'état du contexte, et des boutons pour appeler ses fonctions. Une fonction qui
// échoue (login refusé…) affiche son erreur, comme le ferait une page.
function Probe() {
  const auth = useAuth()
  const [failure, setFailure] = useState(null)
  const call = (fn) => () => fn().catch((err) => setFailure(err.message))
  return (
    <div>
      <p data-testid="status">{auth.status}</p>
      <p data-testid="profile">{auth.profile?.display_name ?? '—'}</p>
      <p data-testid="theme">{auth.theme?.key ?? 'neutre'}</p>
      <p data-testid="switch">{String(auth.canSwitchProfile)}</p>
      <p data-testid="must-change">{String(auth.account?.must_change_password)}</p>
      {failure && <p role="alert">{failure}</p>}
      <button onClick={call(() => auth.login('louise', 'secret'))}>login</button>
      <button onClick={call(auth.logout)}>logout</button>
      <button onClick={call(() => auth.selectProfile(11))}>select</button>
      <button onClick={call(() => auth.chooseTheme('famille'))}>theme</button>
      <button onClick={call(() => auth.changePassword('ancien', 'nouveau-mdp'))}>password</button>
    </div>
  )
}

function renderProvider() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
}

const text = (id) => screen.getByTestId(id).textContent

// Palette et titre de l'onglet sont posés par des EFFETS (useEffect), qui s'exécutent APRÈS
// l'affichage. Attendre que l'écran dise « connecté » ne suffit donc pas : selon la machine,
// l'effet n'a pas encore tourné (échec vu en CI le 13/12/2026, jamais en local). On attend
// l'effet lui-même.
const waitForTheme = (key) => waitFor(() => expect(document.documentElement.dataset.theme).toBe(key))
const waitForTitle = (title) => waitFor(() => expect(document.title).toBe(title))

beforeEach(() => {
  vi.mocked(authApi.getMe).mockResolvedValue(session())
})

afterEach(() => {
  // Le thème est posé sur <html>, hors de ce que démonte Testing Library.
  delete document.documentElement.dataset.theme
})

describe('AuthProvider — démarrage', () => {
  it('« loading » tant que /me n’a pas répondu (aucune redirection possible avant)', async () => {
    renderProvider()
    expect(text('status')).toBe('loading')
    await waitFor(() => expect(text('status')).toBe('authenticated'))
  })

  it('/me répond : connecté, avec ce que décide le serveur (profil, thème, changement de profil)', async () => {
    vi.mocked(authApi.getMe).mockResolvedValue(session({ theme: FAMILLE, can_switch_profile: true }))
    renderProvider()
    await waitFor(() => expect(text('status')).toBe('authenticated'))
    expect(text('profile')).toBe('Louise')
    expect(text('switch')).toBe('true')
    await waitForTheme('famille')
    await waitForTitle('Dingé Kitchen')
  })

  it('/me refuse (pas de cookie, serveur injoignable) : anonyme, palette et marque neutres', async () => {
    document.documentElement.dataset.theme = 'chuteam' // reste d'une session précédente
    vi.mocked(authApi.getMe).mockRejectedValue({ response: { status: 401 } })
    renderProvider()
    await waitFor(() => expect(text('status')).toBe('anonymous'))
    await waitForTheme(undefined)
    await waitForTitle('La cuisine des copains')
  })
})

describe('AuthProvider — actions', () => {
  async function ready(response = session()) {
    vi.mocked(authApi.getMe).mockResolvedValue(response)
    renderProvider()
    await waitFor(() => expect(text('status')).not.toBe('loading'))
    return userEvent.setup()
  }

  it('connexion : la session renvoyée par le serveur devient l’état', async () => {
    vi.mocked(authApi.getMe).mockRejectedValue({ response: { status: 401 } })
    vi.mocked(authApi.login).mockResolvedValue(session({ theme: FAMILLE }))
    renderProvider()
    await waitFor(() => expect(text('status')).toBe('anonymous'))
    await userEvent.setup().click(screen.getByRole('button', { name: 'login' }))
    expect(authApi.login).toHaveBeenCalledWith('louise', 'secret')
    await waitFor(() => expect(text('status')).toBe('authenticated'))
    await waitForTheme('famille')
  })

  it('connexion refusée : l’erreur remonte à la page, on reste anonyme', async () => {
    vi.mocked(authApi.getMe).mockRejectedValue({ response: { status: 401 } })
    vi.mocked(authApi.login).mockRejectedValue(new Error('401'))
    renderProvider()
    await waitFor(() => expect(text('status')).toBe('anonymous'))
    await userEvent.setup().click(screen.getByRole('button', { name: 'login' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('401')
    expect(text('status')).toBe('anonymous')
  })

  it('déconnexion : appel au serveur, puis anonyme', async () => {
    vi.mocked(authApi.logout).mockResolvedValue(undefined)
    const user = await ready()
    await user.click(screen.getByRole('button', { name: 'logout' }))
    expect(authApi.logout).toHaveBeenCalled()
    await waitFor(() => expect(text('status')).toBe('anonymous'))
  })

  it('déconnexion : anonyme même si le serveur ne répond pas', async () => {
    vi.mocked(authApi.logout).mockRejectedValue(new Error('réseau'))
    const user = await ready(session({ theme: FAMILLE }))
    await user.click(screen.getByRole('button', { name: 'logout' }))
    await waitFor(() => expect(text('status')).toBe('anonymous'))
    await waitForTheme(undefined)
  })

  it('choix du profil : appel au serveur, puis relecture complète de /me (le thème en dépend)', async () => {
    const user = await ready()
    vi.mocked(authApi.selectProfile).mockResolvedValue({})
    vi.mocked(authApi.getMe).mockResolvedValue(session({ profile: { id: 11, display_name: 'Léo' }, theme: FAMILLE }))
    await user.click(screen.getByRole('button', { name: 'select' }))
    expect(authApi.selectProfile).toHaveBeenCalledWith(11)
    await waitFor(() => expect(text('profile')).toBe('Léo'))
    expect(text('theme')).toBe('famille')
  })

  it('choix du thème : la session renvoyée par PUT /auth/theme devient l’état', async () => {
    const user = await ready()
    vi.mocked(authApi.setTheme).mockResolvedValue(session({ theme: FAMILLE }))
    await user.click(screen.getByRole('button', { name: 'theme' }))
    expect(authApi.setTheme).toHaveBeenCalledWith('famille')
    await waitFor(() => expect(text('theme')).toBe('famille'))
  })

  it('changement de mot de passe : seul le compte est remplacé, le profil reste', async () => {
    const user = await ready(session({ account: { id: 1, username: 'louise', must_change_password: true } }))
    vi.mocked(authApi.changePassword).mockResolvedValue({ id: 1, username: 'louise', must_change_password: false })
    await user.click(screen.getByRole('button', { name: 'password' }))
    expect(authApi.changePassword).toHaveBeenCalledWith('ancien', 'nouveau-mdp')
    await waitFor(() => expect(text('must-change')).toBe('false'))
    expect(text('profile')).toBe('Louise')
  })
})

describe('AuthProvider — intercepteur Axios', () => {
  it('confie sa relecture de /me à l’intercepteur, et la reprend en disparaissant', async () => {
    const view = renderProvider()
    await waitFor(() => expect(text('status')).toBe('authenticated'))
    const handler = vi.mocked(setAuthStateChangedHandler).mock.calls.at(-1)[0]
    expect(handler).toBeTypeOf('function')

    // Le serveur a fermé la session (401 vu par l'intercepteur) : la relecture rend anonyme.
    vi.mocked(authApi.getMe).mockRejectedValue({ response: { status: 401 } })
    await act(() => handler())
    expect(text('status')).toBe('anonymous')

    view.unmount()
    expect(setAuthStateChangedHandler).toHaveBeenLastCalledWith(null)
  })
})
