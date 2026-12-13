// « Mon profil » — la photo (T6b). Le déroulé de l'envoi (réduction, progression) est testé
// dans imageChoice ; ici, ce que fait la page : quoi envoyer, relire la session (l'en-tête
// montre la photo), annoncer le résultat, afficher un refus.

import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { removeMyPhoto, uploadMyPhoto } from '../api/profiles'
import { getRecipes } from '../api/recipes'
import { applyImageChoice } from '../media/imageChoice'
import { authState, renderWithAuth } from '../test/renderWithAuth'
import MyProfilePage from './MyProfilePage'

vi.mock('../api/profiles', () => ({ uploadMyPhoto: vi.fn(), removeMyPhoto: vi.fn() }))
vi.mock('../api/recipes', () => ({ getRecipes: vi.fn() }))
vi.mock('../media/imageChoice', async (importOriginal) => ({
  ...(await importOriginal()),
  applyImageChoice: vi.fn(),
}))

beforeEach(() => {
  vi.mocked(getRecipes).mockResolvedValue([])
  vi.mocked(applyImageChoice).mockResolvedValue(undefined)
})

function show(profile = {}) {
  const auth = authState({ profile: { id: 10, display_name: 'Louise', photo_url: null, thumbnail_url: null, ...profile } })
  const view = renderWithAuth(<MyProfilePage />, { auth, route: '/profil' })
  return { ...view, auth, user: userEvent.setup() }
}

const save = () => screen.getByRole('button', { name: 'Enregistrer' })

describe('MyProfilePage — photo', () => {
  it('rien à enregistrer tant qu’aucun changement n’est choisi', () => {
    show()
    expect(save()).toBeDisabled()
  })

  it('nouvelle photo : envoyée vers « ma photo », session relue, puis « Photo enregistrée. »', async () => {
    const { container, auth, user } = show()
    const file = new File(['x'], 'moi.jpg', { type: 'image/jpeg' })
    await user.upload(container.querySelector('input[type="file"]'), file)
    await user.click(save())
    const [choice, target] = vi.mocked(applyImageChoice).mock.calls[0]
    expect(choice).toEqual({ file, remove: false })
    expect(target).toEqual({ upload: uploadMyPhoto, remove: removeMyPhoto })
    expect(auth.refresh).toHaveBeenCalled()
    expect(await screen.findByRole('status')).toHaveTextContent('Photo enregistrée.')
    expect(save()).toBeDisabled() // le choix est remis à zéro
  })

  it('retirer sa photo : « Photo retirée. »', async () => {
    const { user } = show({ photo_url: '/media/profiles/10.webp' })
    await user.click(screen.getByRole('button', { name: 'Retirer la photo' }))
    await user.click(save())
    expect(vi.mocked(applyImageChoice).mock.calls[0][0]).toEqual({ file: null, remove: true })
    expect(await screen.findByRole('status')).toHaveTextContent('Photo retirée.')
  })

  it('refus du serveur : son message, pas d’annonce de succès, on peut réessayer', async () => {
    vi.mocked(applyImageChoice).mockRejectedValue({ response: { status: 413 } })
    const { auth, user } = show({ photo_url: '/media/profiles/10.webp' })
    await user.click(screen.getByRole('button', { name: 'Retirer la photo' }))
    await user.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent('Fichier trop lourd : 25 Mo au plus.')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(auth.refresh).not.toHaveBeenCalled()
    expect(save()).toBeEnabled()
  })

  it('un nouveau choix efface l’annonce précédente', async () => {
    const { container, user } = show({ photo_url: '/media/profiles/10.webp' })
    await user.click(screen.getByRole('button', { name: 'Retirer la photo' }))
    await user.click(save())
    await screen.findByRole('status')
    await user.upload(container.querySelector('input[type="file"]'), new File(['x'], 'b.jpg', { type: 'image/jpeg' }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
