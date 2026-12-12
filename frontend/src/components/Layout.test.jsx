// L'en-tête de l'application (relooking R1). Ces tests fixent CE QU'IL OFFRE, pas sa forme :
// les liens sont cherchés par leur nom, comme un utilisateur. Depuis R1, les entrées du
// profil sont dans le menu de l'avatar : on l'ouvre d'abord (le détail du menu est testé
// dans AvatarMenu.test.jsx).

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

async function openProfileMenu() {
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: /^Menu de / }))
  return user
}

describe('Layout', () => {
  it('affiche la page demandée dans la zone principale', () => {
    show()
    expect(within(screen.getByRole('main')).getByText('Contenu de la page')).toBeInTheDocument()
  })

  it('la marque est le titre principal et mène à l’accueil ; neutre sans thème', () => {
    show()
    const brand = screen.getByRole('link', { name: 'La cuisine des copains' })
    expect(brand).toHaveAttribute('href', '/')
    expect(screen.getByRole('heading', { level: 1 })).toContainElement(brand)
  })

  it('la marque vient du thème choisi par le serveur', () => {
    show(authState({ theme: { slug: 'famille', key: 'famille', brand: 'Dingé Kitchen' } }))
    expect(screen.getByRole('link', { name: 'Dingé Kitchen' })).toBeInTheDocument()
  })

  it('liens directs vers les recettes et la création (« + »)', () => {
    show()
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' })
    expect(within(nav).getByRole('link', { name: 'Recettes' })).toHaveAttribute('href', '/recipes')
    expect(within(nav).getByRole('link', { name: 'Créer une recette' })).toHaveAttribute(
      'href',
      '/recipes/new',
    )
  })

  it('le menu de l’avatar porte le nom du profil et mène à « Mon profil »', async () => {
    show()
    await openProfileMenu()
    expect(screen.getByRole('link', { name: 'Mon profil' })).toHaveAttribute('href', '/profil')
  })

  it('« Administration » seulement pour l’admin (drapeau du serveur)', async () => {
    show()
    await openProfileMenu()
    expect(screen.queryByRole('link', { name: 'Administration' })).not.toBeInTheDocument()
  })

  it('« Administration » visible pour l’admin', async () => {
    show(
      authState({ account: { id: 2, username: 'Gregoire', is_admin: true, must_change_password: false } }),
    )
    await openProfileMenu()
    expect(screen.getByRole('link', { name: 'Administration' })).toHaveAttribute('href', '/admin')
  })

  it('« Changer de profil » seulement si le serveur le permet (can_switch_profile)', async () => {
    show()
    await openProfileMenu()
    expect(screen.queryByRole('link', { name: 'Changer de profil' })).not.toBeInTheDocument()
  })

  it('« Changer de profil » visible sur un compte à plusieurs profils actifs', async () => {
    show(authState({ canSwitchProfile: true }))
    await openProfileMenu()
    expect(screen.getByRole('link', { name: 'Changer de profil' })).toHaveAttribute(
      'href',
      '/select-profile',
    )
  })

  it('le sélecteur de thème n’est plus dans l’en-tête (déplacé dans « Mon profil »)', () => {
    const famille = { slug: 'famille', key: 'famille', brand: 'Dingé Kitchen' }
    const chuteam = { slug: 'chuteam', key: 'chuteam', brand: 'KitChuTeam' }
    show(authState({ theme: famille, themeOptions: [famille, chuteam] }))
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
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

  it('largeur du contenu selon la page : large pour la liste des recettes', () => {
    show()
    expect(screen.getByRole('main')).toHaveAttribute('data-width', 'wide')
  })

  it('« Se déconnecter » (dans le menu) appelle logout du contexte', async () => {
    const auth = authState()
    show(auth)
    const user = await openProfileMenu()
    await user.click(screen.getByRole('button', { name: 'Se déconnecter' }))
    expect(auth.logout).toHaveBeenCalledTimes(1)
  })
})
