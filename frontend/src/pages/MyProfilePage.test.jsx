// « Mon profil » : depuis R1, la page porte aussi le choix du thème (sorti de l'en-tête).
// Seul le thème est testé ici ; la photo suit le déroulé déjà testé (imageChoice).

import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { authState, renderWithAuth } from '../test/renderWithAuth'
import MyProfilePage from './MyProfilePage'

vi.mock('../api/profiles', () => ({ uploadMyPhoto: vi.fn(), removeMyPhoto: vi.fn() }))

const FAMILLE = { slug: 'famille', key: 'famille', brand: 'Dingé Kitchen' }
const CHUTEAM = { slug: 'chuteam', key: 'chuteam', brand: 'KitChuTeam' }

describe('MyProfilePage — thème', () => {
  it('un seul thème possible : pas de section Thème', () => {
    renderWithAuth(<MyProfilePage />, { auth: authState({ theme: FAMILLE, themeOptions: [FAMILLE] }) })
    expect(screen.queryByRole('heading', { name: 'Thème' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Thème de l'application")).not.toBeInTheDocument()
  })

  it('plusieurs groupes : le thème actif est présélectionné', () => {
    renderWithAuth(<MyProfilePage />, {
      auth: authState({ theme: CHUTEAM, themeOptions: [FAMILLE, CHUTEAM] }),
    })
    expect(screen.getByRole('heading', { name: 'Thème' })).toBeInTheDocument()
    expect(screen.getByLabelText("Thème de l'application")).toHaveValue('chuteam')
  })

  it('changer de thème le demande au serveur (par le contexte)', async () => {
    const auth = authState({ theme: FAMILLE, themeOptions: [FAMILLE, CHUTEAM] })
    renderWithAuth(<MyProfilePage />, { auth })
    await userEvent.setup().selectOptions(screen.getByLabelText("Thème de l'application"), 'chuteam')
    expect(auth.chooseTheme).toHaveBeenCalledWith('chuteam')
  })

  it('un refus du serveur s’affiche sous le sélecteur', async () => {
    const auth = authState({ theme: FAMILLE, themeOptions: [FAMILLE, CHUTEAM] })
    auth.chooseTheme.mockRejectedValue({ response: { status: 422, data: { detail: 'Thème inconnu.' } } })
    renderWithAuth(<MyProfilePage />, { auth })
    await userEvent.setup().selectOptions(screen.getByLabelText("Thème de l'application"), 'chuteam')
    expect(await screen.findByRole('alert')).toHaveTextContent('Thème inconnu.')
  })
})
