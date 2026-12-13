// Administration — onglet Groupes (tests de CARACTÉRISATION, R4c). Ajout et retrait
// DIRECTS, sans dialogue : le bandeau en haut de page confirme, l'inventaire est relu.

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addToGroup, createGroup, getInventory, removeFromGroup } from '../../api/admin'
import { adminInventory, showAdmin } from '../../test/adminFixtures'

vi.mock('../../api/admin')

beforeEach(() => {
  vi.mocked(getInventory).mockResolvedValue(adminInventory())
})

// La carte d'un groupe, retrouvée par la liste « Profil à ajouter au groupe … ».
async function groupCard(name) {
  const select = await screen.findByLabelText(`Profil à ajouter au groupe ${name}`)
  return select.closest('li')
}

describe('Onglet Groupes', () => {
  it('chaque groupe avec ses membres (et leur compte), un « Retirer » par membre', async () => {
    showAdmin('/admin/groupes')
    const famille = await groupCard('Famille')
    expect(within(famille).getByText(/Léo \(#10\) — compte Raglem/)).toBeInTheDocument()
    expect(within(famille).getByText(/Lou \(#11\) — compte Raglem/)).toBeInTheDocument()
    expect(within(famille).getAllByRole('button', { name: 'Retirer' })).toHaveLength(2)
  })

  it('proposés à l’ajout : profils actifs, hors admin et Système, pas déjà membres', async () => {
    showAdmin('/admin/groupes')
    const famille = await groupCard('Famille')
    const options = within(famille).getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['Ajouter un profil…', 'Marie (compte marie)'])
  })

  it('ajouter : appel au serveur, inventaire relu, puis message de confirmation', async () => {
    vi.mocked(addToGroup).mockResolvedValue({})
    showAdmin('/admin/groupes')
    const famille = await groupCard('Famille')
    const user = userEvent.setup()
    await user.selectOptions(within(famille).getByRole('combobox'), 'Marie (compte marie)')
    await user.click(within(famille).getByRole('button', { name: 'Ajouter' }))
    expect(addToGroup).toHaveBeenCalledWith(30, 'famille')
    expect(await screen.findByRole('status')).toHaveTextContent('« Marie » ajouté au groupe Famille.')
    expect(getInventory).toHaveBeenCalledTimes(2) // chargement + relecture après l'action
  })

  it('retirer : refus du serveur affiché dans le bandeau (il n’y a pas de dialogue)', async () => {
    vi.mocked(removeFromGroup).mockRejectedValue({ response: { status: 409, data: { detail: 'Refus du serveur.' } } })
    showAdmin('/admin/groupes')
    const famille = await groupCard('Famille')
    const leo = within(famille).getByText(/Léo \(#10\)/).closest('li')
    await userEvent.setup().click(within(leo).getByRole('button', { name: 'Retirer' }))
    expect(removeFromGroup).toHaveBeenCalledWith(10, 'famille')
    expect(await screen.findByRole('alert')).toHaveTextContent('Refus du serveur.')
  })
})

// Création d'un groupe (13/12/2026, GR6) : un dialogue de confirmation qui montre le nom
// ET l'identifiant. Ajouté APRÈS les tests de caractérisation ci-dessus, inchangés.
describe('Onglet Groupes — créer un groupe', () => {
  async function openCreate() {
    showAdmin('/admin/groupes')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Créer un groupe' }))
    return { user, dialog: screen.getByRole('dialog', { name: 'Créer un groupe' }) }
  }

  it('aperçu de l’identifiant pendant la frappe ; « Créer » inactif tant qu’il est vide', async () => {
    const { user, dialog } = await openCreate()
    const submit = within(dialog).getByRole('button', { name: 'Créer le groupe' })
    expect(submit).toBeDisabled()
    expect(within(dialog).getByText(/Identifiant :/)).toHaveTextContent('Identifiant : —')

    await user.type(within(dialog).getByLabelText('Nom du groupe'), '!!!')
    expect(submit).toBeDisabled() // aucun caractère utilisable

    await user.clear(within(dialog).getByLabelText('Nom du groupe'))
    await user.type(within(dialog).getByLabelText('Nom du groupe'), 'Œufs & Cie')
    expect(within(dialog).getByText(/Identifiant :/)).toHaveTextContent('Identifiant : oeufs-cie')
    expect(submit).toBeEnabled()
  })

  it('créer : le nom TAPÉ part au serveur, l’inventaire est relu, puis le message (identifiant du serveur)', async () => {
    // Le serveur renvoie VOLONTAIREMENT un identifiant différent de l'aperçu : le message
    // doit annoncer le sien (c'est lui qui crée), pas celui calculé dans le navigateur.
    vi.mocked(createGroup).mockResolvedValue({ slug: 'cousins-du-serveur', name: 'Cousins Bretons', members: 0 })
    const { user, dialog } = await openCreate()
    await user.type(within(dialog).getByLabelText('Nom du groupe'), ' Cousins Bretons')
    await user.click(within(dialog).getByRole('button', { name: 'Créer le groupe' }))

    expect(createGroup).toHaveBeenCalledWith(' Cousins Bretons') // le serveur nettoie
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Groupe « Cousins Bretons » créé (identifiant « cousins-du-serveur »). Ajoutez ses membres sur sa carte.',
    )
    expect(getInventory).toHaveBeenCalledTimes(2) // chargement + relecture
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('refus du serveur (doublon, nom réservé) : message DANS le dialogue, qui reste ouvert', async () => {
    vi.mocked(createGroup).mockRejectedValue({
      response: { status: 409, data: { detail: 'Le groupe « Famille » existe déjà (identifiant « famille »).' } },
    })
    const { user, dialog } = await openCreate()
    await user.type(within(dialog).getByLabelText('Nom du groupe'), 'famille')
    await user.click(within(dialog).getByRole('button', { name: 'Créer le groupe' }))

    expect(await within(dialog).findByText(/existe déjà/)).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Créer un groupe' })).toBeInTheDocument()
    expect(getInventory).toHaveBeenCalledTimes(1) // pas de relecture : rien n'a changé
  })
})
