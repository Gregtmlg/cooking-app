// Administration — l'INTÉRIEUR des dialogues (T6b). Les onglets (quel bouton ouvre quel
// dialogue) sont couverts par les tests de caractérisation de R4c ; ici, ce qui se passe
// une fois le dialogue ouvert : validation locale, appel au serveur avec les bonnes valeurs,
// relecture de l'inventaire, message, fermeture — ou refus affiché DANS le dialogue.
// Le cycle est écrit une fois (ActionDialog) ; on le vérifie en détail sur une action, puis
// on vérifie ce que chaque dialogue envoie et annonce.

import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addProfile,
  createAccount,
  deactivateAccount,
  deactivateProfile,
  getInventory,
  purgeAccount,
  purgeProfile,
  reactivateProfile,
  removeProfilePhoto,
  resetPassword,
} from '../../api/admin'
import { applyImageChoice } from '../../media/imageChoice'
import { adminInventory, showAdmin } from '../../test/adminFixtures'

vi.mock('../../api/admin')
vi.mock('../../media/imageChoice', async (importOriginal) => ({
  ...(await importOriginal()),
  applyImageChoice: vi.fn(),
}))

beforeEach(() => {
  vi.mocked(getInventory).mockResolvedValue(adminInventory())
})

function rowOf(text) {
  return screen.getAllByRole('row').find((r) => within(r).queryAllByText(text).length > 0)
}

// Ouvre l'onglet, puis le dialogue du bouton `button` sur la ligne `name`.
async function openDialog(tab, name, button, title) {
  const view = showAdmin(tab)
  await screen.findAllByRole('row')
  const user = userEvent.setup()
  await user.click(within(rowOf(name)).getByRole('button', { name: button }))
  return { ...view, user, dialog: screen.getByRole('dialog', { name: title }) }
}

const submitIn = (dialog, name) => within(dialog).getByRole('button', { name })

describe('Cycle d’une action (ActionDialog)', () => {
  it('succès : appel au serveur, inventaire relu, dialogue fermé, PUIS le message', async () => {
    vi.mocked(deactivateAccount).mockResolvedValue({})
    const { user, dialog } = await openDialog('/admin/comptes', 'Raglem', 'Désactiver', 'Désactiver le compte « Raglem »')
    await user.click(submitIn(dialog, 'Désactiver'))
    expect(deactivateAccount).toHaveBeenCalledWith(2)
    expect(await screen.findByRole('status')).toHaveTextContent('Compte « Raglem » désactivé.')
    expect(getInventory).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('refus du serveur : son message DANS le dialogue, qui reste ouvert ; on peut réessayer', async () => {
    vi.mocked(deactivateAccount).mockRejectedValue({
      response: { status: 409, data: { detail: 'Impossible : dernier compte administrateur.' } },
    })
    const { user, dialog } = await openDialog('/admin/comptes', 'Raglem', 'Désactiver', 'Désactiver le compte « Raglem »')
    await user.click(submitIn(dialog, 'Désactiver'))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Impossible : dernier compte administrateur.')
    expect(submitIn(dialog, 'Désactiver')).toBeEnabled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(getInventory).toHaveBeenCalledTimes(1) // rien n'a changé : pas de relecture
  })

  it('pendant l’envoi : « En cours… », et Annuler inactif (on ne ferme pas une action en vol)', async () => {
    vi.mocked(deactivateAccount).mockReturnValue(new Promise(() => {}))
    const { user, dialog } = await openDialog('/admin/comptes', 'Raglem', 'Désactiver', 'Désactiver le compte « Raglem »')
    await user.click(submitIn(dialog, 'Désactiver'))
    expect(submitIn(dialog, 'En cours…')).toBeDisabled()
    expect(submitIn(dialog, 'Annuler')).toBeDisabled()
    // Échap (événement « cancel » du <dialog>, que jsdom ne produit pas seul) : ignoré.
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('Échap hors envoi : le dialogue se ferme, rien n’est envoyé', async () => {
    const { dialog } = await openDialog('/admin/comptes', 'Raglem', 'Désactiver', 'Désactiver le compte « Raglem »')
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(deactivateAccount).not.toHaveBeenCalled()
  })
})

describe('Dialogues des comptes', () => {
  async function openCreate() {
    showAdmin('/admin/comptes')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Créer un compte' }))
    return { user, dialog: screen.getByRole('dialog', { name: 'Créer un compte' }) }
  }

  async function fillPasswords(user, dialog, password, confirmation = password) {
    await user.type(within(dialog).getByLabelText('Mot de passe provisoire'), password)
    await user.type(within(dialog).getByLabelText('Confirmer le mot de passe'), confirmation)
  }

  it('créer : mots de passe différents → message immédiat, rien n’est envoyé', async () => {
    const { user, dialog } = await openCreate()
    await user.type(within(dialog).getByLabelText('Identifiant de connexion'), 'zoe')
    await fillPasswords(user, dialog, 'provisoire1', 'provisoire2')
    await user.click(submitIn(dialog, 'Créer le compte'))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Les deux mots de passe ne correspondent pas.')
    expect(createAccount).not.toHaveBeenCalled()
  })

  it('créer : identifiant, nom du profil, groupe et mot de passe envoyés (pas la confirmation)', async () => {
    vi.mocked(createAccount).mockResolvedValue({ id: 6, username: 'zoe' })
    const { user, dialog } = await openCreate()
    await user.type(within(dialog).getByLabelText('Identifiant de connexion'), 'zoe')
    await user.type(within(dialog).getByLabelText('Nom du premier profil (facultatif)'), 'Zoé')
    await user.selectOptions(within(dialog).getByLabelText('Groupe'), 'Famille')
    await fillPasswords(user, dialog, 'provisoire1')
    await user.click(submitIn(dialog, 'Créer le compte'))
    expect(createAccount).toHaveBeenCalledWith({
      username: 'zoe',
      password: 'provisoire1',
      displayName: 'Zoé',
      group: 'famille',
    })
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Compte « zoe » créé. Mot de passe provisoire à transmettre.',
    )
  })

  it.each([
    [true, 'Mot de passe de « Raglem » réinitialisé : changement forcé à la prochaine connexion.'],
    [false, 'Mot de passe de « Raglem » réinitialisé : définitif (compte partagé).'],
  ])('réinitialiser : le serveur décide si le changement est forcé (%s)', async (forced, message) => {
    vi.mocked(resetPassword).mockResolvedValue({ id: 2, username: 'Raglem', must_change_password: forced })
    const { user, dialog } = await openDialog(
      '/admin/comptes',
      'Raglem',
      'Réinitialiser le mot de passe',
      'Réinitialiser le mot de passe de « Raglem »',
    )
    await fillPasswords(user, dialog, 'provisoire1')
    await user.click(submitIn(dialog, 'Réinitialiser'))
    expect(resetPassword).toHaveBeenCalledWith(2, 'provisoire1')
    expect(await screen.findByRole('status')).toHaveTextContent(message)
  })

  it('ajouter un profil : nom et groupe (vide = sans groupe)', async () => {
    vi.mocked(addProfile).mockResolvedValue({ id: 31, display_name: 'Zoé' })
    const { user, dialog } = await openDialog(
      '/admin/comptes',
      'Raglem',
      'Ajouter un profil',
      'Ajouter un profil au compte « Raglem »',
    )
    await user.type(within(dialog).getByLabelText('Nom du profil'), 'Zoé')
    await user.click(submitIn(dialog, 'Ajouter le profil'))
    expect(addProfile).toHaveBeenCalledWith(2, { displayName: 'Zoé', group: '' })
    expect(await screen.findByRole('status')).toHaveTextContent('Profil « Zoé » ajouté au compte « Raglem ».')
  })
})

describe('Purge : retaper le nom pour confirmer', () => {
  async function openPurge() {
    return openDialog('/admin/comptes', 'paul', 'Purger', 'Purger le compte « paul »')
  }

  it('« Purger définitivement » reste inactif tant que le nom n’est pas exactement retapé', async () => {
    const { user, dialog } = await openPurge()
    const confirm = within(dialog).getByLabelText(/Pour confirmer, tapez exactement/)
    expect(submitIn(dialog, 'Purger définitivement')).toBeDisabled()
    await user.type(confirm, 'Paul') // la casse compte
    expect(submitIn(dialog, 'Purger définitivement')).toBeDisabled()
    await user.clear(confirm)
    await user.type(confirm, '  paul ') // espaces autour : tolérés, comme par le serveur
    expect(submitIn(dialog, 'Purger définitivement')).toBeEnabled()
  })

  it('confirmée : le nom tapé part au serveur, qui revérifie ; message avec les recettes transférées', async () => {
    vi.mocked(purgeAccount).mockResolvedValue({ recipes_reassigned: 2, account_deleted: true })
    const { user, dialog } = await openPurge()
    await user.type(within(dialog).getByLabelText(/Pour confirmer/), ' paul ')
    await user.click(submitIn(dialog, 'Purger définitivement'))
    expect(purgeAccount).toHaveBeenCalledWith(3, ' paul ') // tel quel : le serveur juge
    // Purge d'un compte : « le compte a été supprimé » serait redondant, il n'est pas répété.
    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('Compte « paul » purgé : 2 recette(s) transférée(s) à Système.')
    expect(status).not.toHaveTextContent('devenu vide')
  })

  it('purge d’un profil qui vide son compte : le message le dit', async () => {
    vi.mocked(purgeProfile).mockResolvedValue({ recipes_reassigned: 0, account_deleted: true })
    const { user, dialog } = await openDialog('/admin/profils', 'Lou', 'Purger', 'Purger le profil « Lou »')
    await user.type(within(dialog).getByLabelText(/Pour confirmer/), 'Lou')
    await user.click(submitIn(dialog, 'Purger définitivement'))
    expect(purgeProfile).toHaveBeenCalledWith(11, 'Lou')
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Profil « Lou » purgé : 0 recette(s) transférée(s) à Système. Le compte, devenu vide, a été supprimé.',
    )
  })
})

describe('Dialogues des profils', () => {
  it.each([
    ['Désactiver', 'Léo', 'Désactiver le profil « Léo »', deactivateProfile, 10, 'Profil « Léo » désactivé.'],
    ['Réactiver', 'Lou', 'Réactiver le profil « Lou »', reactivateProfile, 11, 'Profil « Lou » réactivé.'],
  ])('%s %s : appel avec l’identifiant du profil, puis message', async (button, name, title, api, id, message) => {
    vi.mocked(api).mockResolvedValue({})
    const { user, dialog } = await openDialog('/admin/profils', name, button, title)
    await user.click(submitIn(dialog, button))
    expect(api).toHaveBeenCalledWith(id)
    expect(await screen.findByRole('status')).toHaveTextContent(message)
  })

  it('retirer la photo d’un AUTRE profil : pas de relecture de la session', async () => {
    vi.mocked(removeProfilePhoto).mockResolvedValue({})
    const { user, dialog, auth } = await openDialog(
      '/admin/profils',
      'Léo',
      'Retirer la photo',
      'Retirer la photo de « Léo »',
    )
    await user.click(submitIn(dialog, 'Retirer la photo'))
    expect(removeProfilePhoto).toHaveBeenCalledWith(10)
    expect(await screen.findByRole('status')).toHaveTextContent('Photo de « Léo » retirée.')
    expect(auth.refresh).not.toHaveBeenCalled()
  })

  it('photo : « Enregistrer » inactif sans fichier ; avec, l’envoi passe par applyImageChoice', async () => {
    vi.mocked(applyImageChoice).mockResolvedValue(undefined)
    const { user, dialog, auth } = await openDialog('/admin/profils', 'Léo', 'Changer la photo', 'Photo de « Léo »')
    expect(submitIn(dialog, 'Enregistrer')).toBeDisabled()
    const photo = new File(['x'], 'leo.jpg', { type: 'image/jpeg' })
    await user.upload(dialog.querySelector('input[type="file"]'), photo)
    await user.click(submitIn(dialog, 'Enregistrer'))
    expect(vi.mocked(applyImageChoice).mock.calls[0][0]).toEqual({ file: photo, remove: false })
    expect(await screen.findByRole('status')).toHaveTextContent('Photo de « Léo » enregistrée.')
    expect(auth.refresh).not.toHaveBeenCalled()
  })

  it('photo de SON PROPRE profil : la session est relue (l’en-tête montre la nouvelle photo)', async () => {
    vi.mocked(applyImageChoice).mockResolvedValue(undefined)
    const { user, dialog, auth } = await openDialog(
      '/admin/profils',
      'Grégoire',
      'Ajouter une photo',
      'Photo de « Grégoire »',
    )
    await user.upload(dialog.querySelector('input[type="file"]'), new File(['x'], 'g.jpg', { type: 'image/jpeg' }))
    await user.click(submitIn(dialog, 'Enregistrer'))
    await screen.findByRole('status')
    expect(auth.refresh).toHaveBeenCalled()
  })
})
