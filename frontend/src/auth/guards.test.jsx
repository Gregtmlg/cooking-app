// Les quatre gardes de route, montées comme dans App.jsx (miroir de la cascade deps.py).
// On vérifie OÙ arrive l'utilisateur selon l'état de sa session — jamais l'apparence.

import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Route, Routes, useLocation } from 'react-router-dom'
import { ROUTES } from '../routes'
import { authState, renderWithAuth } from '../test/renderWithAuth'
import { RequireAdmin, RequireAuth, RequirePasswordChanged, RequireProfile } from './guards'

// La page de connexion affiche d'où l'on venait (state.from), pour vérifier qu'il est transmis.
function LoginProbe() {
  const location = useLocation()
  return <p>Page de connexion (depuis {location.state?.from?.pathname ?? 'nulle part'})</p>
}

// Même imbrication que App.jsx.
const tree = (
  <Routes>
    <Route path={ROUTES.login} element={<LoginProbe />} />
    <Route element={<RequireAuth />}>
      <Route path={ROUTES.changePassword} element={<p>Page changement de mot de passe</p>} />
      <Route element={<RequirePasswordChanged />}>
        <Route path={ROUTES.selectProfile} element={<p>Page qui cuisine</p>} />
        <Route element={<RequireProfile />}>
          <Route path={ROUTES.home} element={<p>Page accueil</p>} />
          <Route path={ROUTES.recipes} element={<p>Page recettes</p>} />
          <Route element={<RequireAdmin />}>
            <Route path={ROUTES.admin} element={<p>Page admin</p>} />
          </Route>
        </Route>
      </Route>
    </Route>
  </Routes>
)

const ANONYMOUS = { status: 'anonymous', account: null, profile: null }

function visit(route, auth) {
  return renderWithAuth(tree, { route, auth })
}

describe('RequireAuth', () => {
  it('pendant la vérification du cookie (/me en vol) : n’affiche rien et ne redirige pas', () => {
    const { container } = visit(ROUTES.recipes, authState({ status: 'loading', account: null, profile: null }))
    expect(container).toBeEmptyDOMElement()
  })

  it('anonyme : envoie au login en retenant la page demandée', () => {
    visit(ROUTES.recipes, authState(ANONYMOUS))
    expect(screen.getByText('Page de connexion (depuis /recipes)')).toBeInTheDocument()
  })
})

describe('RequirePasswordChanged', () => {
  const provisional = authState({
    account: { id: 1, username: 'louise', is_admin: false, must_change_password: true },
  })

  it('mot de passe provisoire : envoie au changement de mot de passe', () => {
    visit(ROUTES.recipes, provisional)
    expect(screen.getByText('Page changement de mot de passe')).toBeInTheDocument()
  })

  it('la page de changement reste accessible (pas de boucle de redirection)', () => {
    visit(ROUTES.changePassword, provisional)
    expect(screen.getByText('Page changement de mot de passe')).toBeInTheDocument()
  })

  it('le changement passe AVANT le choix du profil', () => {
    visit(ROUTES.recipes, { ...provisional, profile: null })
    expect(screen.getByText('Page changement de mot de passe')).toBeInTheDocument()
  })
})

describe('RequireProfile', () => {
  it('aucun profil choisi : envoie à « Qui cuisine ? »', () => {
    visit(ROUTES.recipes, authState({ profile: null }))
    expect(screen.getByText('Page qui cuisine')).toBeInTheDocument()
  })

  it('« Qui cuisine ? » reste accessible sans profil', () => {
    visit(ROUTES.selectProfile, authState({ profile: null }))
    expect(screen.getByText('Page qui cuisine')).toBeInTheDocument()
  })

  it('session complète : la page demandée s’affiche', () => {
    visit(ROUTES.recipes, authState())
    expect(screen.getByText('Page recettes')).toBeInTheDocument()
  })
})

describe('RequireAdmin', () => {
  it('un non-admin connecté est renvoyé à l’accueil, pas au login', () => {
    visit(ROUTES.admin, authState())
    expect(screen.getByText('Page accueil')).toBeInTheDocument()
  })

  it('l’admin voit le back-office', () => {
    const admin = authState({
      account: { id: 2, username: 'Gregoire', is_admin: true, must_change_password: false },
    })
    visit(ROUTES.admin, admin)
    expect(screen.getByText('Page admin')).toBeInTheDocument()
  })
})
