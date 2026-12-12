// L'en-tête de l'application. Le relooking va le transformer (menu sur l'avatar) : ces
// tests fixent CE QU'IL OFFRE, pas sa forme. Ils cherchent les liens par leur nom, comme
// un utilisateur ; ils resteront vrais si les liens passent dans un menu déroulant… à
// condition que le menu soit ouvert dans le test, ce qui sera alors à ajouter.

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { authState, renderWithAuth } from '../test/renderWithAuth'
import Layout from './Layout'

function show(auth = authState()) {
  return renderWithAuth(
    <Routes>
      <Route element={<Layout />}>
        <Route path="/recipes" element={<p>Contenu de la page</p>} />
      </Route>
    </Routes>,
    { auth, route: '/recipes' },
  )
}

describe('Layout', () => {
  it('affiche la page demandée dans la zone principale', () => {
    show()
    expect(within(screen.getByRole('main')).getByText('Contenu de la page')).toBeInTheDocument()
  })

  it('la marque du thème mène à l’accueil ; neutre sans thème', () => {
    show()
    expect(screen.getByRole('link', { name: 'La cuisine des copains' })).toHaveAttribute('href', '/')
  })

  it('la marque vient du thème choisi par le serveur', () => {
    show(authState({ theme: { slug: 'famille', key: 'famille', brand: 'Dingé Kitchen' } }))
    expect(screen.getByRole('link', { name: 'Dingé Kitchen' })).toBeInTheDocument()
  })

  it('liens vers les recettes et la création', () => {
    show()
    expect(screen.getByRole('link', { name: 'Recettes' })).toHaveAttribute('href', '/recipes')
    expect(screen.getByRole('link', { name: 'Créer une recette' })).toHaveAttribute(
      'href',
      '/recipes/new',
    )
  })

  it('« Administration » seulement pour l’admin (drapeau du serveur)', () => {
    show()
    expect(screen.queryByRole('link', { name: 'Administration' })).not.toBeInTheDocument()
  })

  it('« Administration » visible pour l’admin', () => {
    show(
      authState({ account: { id: 2, username: 'Gregoire', is_admin: true, must_change_password: false } }),
    )
    expect(screen.getByRole('link', { name: 'Administration' })).toHaveAttribute('href', '/admin')
  })

  it('« Changer de profil » seulement si le serveur le permet (can_switch_profile)', () => {
    show()
    expect(screen.queryByRole('link', { name: 'Changer de profil' })).not.toBeInTheDocument()
  })

  it('« Changer de profil » visible sur un compte à plusieurs profils actifs', () => {
    show(authState({ canSwitchProfile: true }))
    expect(screen.getByRole('link', { name: 'Changer de profil' })).toHaveAttribute(
      'href',
      '/select-profile',
    )
  })

  it('l’avatar et le nom du profil mènent à « Mon profil »', () => {
    show()
    const link = screen.getByRole('link', { name: 'Mon profil : Louise' })
    expect(link).toHaveAttribute('href', '/profil')
    expect(link).toHaveTextContent('Louise')
  })

  it('fond des pages : la photo du thème, décorative (F1–F3)', () => {
    const { container } = show(
      authState({ theme: { slug: 'famille', key: 'famille', brand: 'Dingé Kitchen' } }),
    )
    const backdrop = container.querySelector('[data-backdrop]')
    expect(backdrop).toHaveAttribute('data-backdrop', 'photo')
    expect(backdrop).toHaveAttribute('aria-hidden', 'true')
    expect(backdrop.style.getPropertyValue('--backdrop-image')).toBe('url("/themes/famille/hero.webp")')
  })

  it('fond des pages : le croquis pour le thème neutre', () => {
    const { container } = show()
    expect(container.querySelector('[data-backdrop]')).toHaveAttribute('data-backdrop', 'sketch')
  })

  it('« Se déconnecter » appelle logout du contexte (les gardes redirigent ensuite)', async () => {
    const auth = authState()
    show(auth)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Se déconnecter' }))
    expect(auth.logout).toHaveBeenCalledTimes(1)
  })
})
