// Changement de mot de passe forcé (T6b). Vérifications locales = confort ; le serveur
// reste l'autorité (ses refus 400 / 403 sont affichés).

import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { authState, renderWithAuth } from '../test/renderWithAuth'
import ChangePasswordPage from './ChangePasswordPage'

const MUST_CHANGE = { id: 1, username: 'louise', is_admin: false, must_change_password: true }

function show(overrides = {}) {
  const auth = authState({ account: MUST_CHANGE, ...overrides })
  renderWithAuth(
    <Routes>
      <Route path="/change-password" element={<ChangePasswordPage />} />
      <Route path="/" element={<p>Accueil</p>} />
    </Routes>,
    { auth, route: '/change-password' },
  )
  return auth
}

async function fill({ old = 'provisoire', next = 'nouveau-mdp', confirm = next } = {}) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Mot de passe actuel'), old)
  await user.type(screen.getByLabelText('Nouveau mot de passe'), next)
  await user.type(screen.getByLabelText('Confirmer le nouveau mot de passe'), confirm)
  await user.click(screen.getByRole('button', { name: 'Changer le mot de passe' }))
  return user
}

describe('ChangePasswordPage', () => {
  it('mot de passe déjà choisi : rien à faire ici, retour à l’accueil', () => {
    show({ account: { ...MUST_CHANGE, must_change_password: false } })
    expect(screen.getByText('Accueil')).toBeInTheDocument()
  })

  it('succès : l’ancien et le nouveau partent au serveur (pas la confirmation), puis l’accueil', async () => {
    const changePassword = vi.fn().mockResolvedValue(undefined)
    show({ changePassword })
    await fill()
    expect(changePassword).toHaveBeenCalledWith('provisoire', 'nouveau-mdp')
    expect(await screen.findByText('Accueil')).toBeInTheDocument()
  })

  it.each([
    [{ next: 'nouveau-mdp', confirm: 'nouveau-mdx' }, 'Les deux mots de passe ne correspondent pas.'],
    [{ next: 'court', confirm: 'court' }, 'Le mot de passe doit contenir entre 8 et 128 caractères.'],
  ])('vérification locale %j : message immédiat, rien n’est envoyé', async (values, message) => {
    const changePassword = vi.fn()
    show({ changePassword })
    await fill(values)
    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(changePassword).not.toHaveBeenCalled()
  })

  it.each([
    [{ status: 400, data: { detail: 'Mot de passe actuel incorrect.' } }, 'Mot de passe actuel incorrect.'],
    [{ status: 403, data: {} }, "Changement impossible : seul l'administrateur peut modifier ce mot de passe."],
    [{ status: 500, data: {} }, 'Changement impossible pour le moment. Réessayez plus tard.'],
  ])('refus du serveur %j : message affiché, on reste sur la page', async (response, message) => {
    show({ changePassword: vi.fn().mockRejectedValue({ response }) })
    await fill()
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('button', { name: 'Changer le mot de passe' })).toBeEnabled()
    expect(screen.queryByText('Accueil')).not.toBeInTheDocument()
  })

  it('« Se déconnecter » reste possible', async () => {
    const auth = show()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Se déconnecter' }))
    expect(auth.logout).toHaveBeenCalled()
  })
})
