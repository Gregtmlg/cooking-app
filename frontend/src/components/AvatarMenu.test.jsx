// Menu du profil (R1) : un bouton qui déplie une liste de liens. On vérifie son
// comportement au clavier et à la souris, tel qu'un utilisateur le vit.

import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { authState, renderWithAuth } from '../test/renderWithAuth'
import AvatarMenu from './AvatarMenu'

function show(auth = authState()) {
  renderWithAuth(
    <Routes>
      <Route
        path="/recipes"
        element={
          <>
            <AvatarMenu />
            <p>Ailleurs sur la page</p>
          </>
        }
      />
      <Route path="/profil" element={<p>Page Mon profil</p>} />
    </Routes>,
    { auth, route: '/recipes' },
  )
  return { user: userEvent.setup(), button: screen.getByRole('button', { name: 'Menu de Louise' }) }
}

describe('AvatarMenu', () => {
  it('fermé au départ : le bouton le dit, aucune entrée n’est affichée', () => {
    const { button } = show()
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('link', { name: 'Mon profil' })).not.toBeInTheDocument()
  })

  it('un clic l’ouvre ; le bouton désigne la liste qu’il contrôle', async () => {
    const { user, button } = show()
    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const panel = document.getElementById(button.getAttribute('aria-controls'))
    expect(panel).toContainElement(screen.getByRole('link', { name: 'Mon profil' }))
    expect(panel).toHaveTextContent('Louise')
  })

  it('un second clic le referme', async () => {
    const { user, button } = show()
    await user.click(button)
    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'false')
  })

  it('Échap le referme et rend le focus au bouton', async () => {
    const { user, button } = show()
    await user.click(button)
    await user.tab() // focus sur « Mon profil »
    await user.keyboard('{Escape}')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
  })

  it('un clic ailleurs sur la page le referme', async () => {
    const { user, button } = show()
    await user.click(button)
    fireEvent.pointerDown(screen.getByText('Ailleurs sur la page'))
    expect(button).toHaveAttribute('aria-expanded', 'false')
  })

  it('le focus qui sort du menu (Tab après la dernière entrée) le referme', async () => {
    const { user, button } = show()
    await user.click(button)
    await user.tab() // Mon profil
    await user.tab() // Se déconnecter
    await user.tab() // hors du menu
    expect(button).toHaveAttribute('aria-expanded', 'false')
  })

  it('choisir une entrée mène à la page et referme le menu', async () => {
    const { user, button } = show()
    await user.click(button)
    await user.click(screen.getByRole('link', { name: 'Mon profil' }))
    expect(screen.getByText('Page Mon profil')).toBeInTheDocument()
  })

  it('entrées conditionnelles : rien de plus pour un profil simple', async () => {
    const { user, button } = show()
    await user.click(button)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Mon profil',
      'Se déconnecter',
    ])
  })

  it('entrées conditionnelles : admin et compte partagé, dans l’ordre', async () => {
    const { user, button } = show(
      authState({
        canSwitchProfile: true,
        account: { id: 2, username: 'Gregoire', is_admin: true, must_change_password: false },
      }),
    )
    await user.click(button)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Mon profil',
      'Changer de profil',
      'Administration',
      'Se déconnecter',
    ])
  })
})
