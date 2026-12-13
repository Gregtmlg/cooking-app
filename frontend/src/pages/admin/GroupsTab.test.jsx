// Administration — onglet Groupes (tests de CARACTÉRISATION, R4c). Ajout et retrait
// DIRECTS, sans dialogue : le bandeau en haut de page confirme, l'inventaire est relu.

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addToGroup, getInventory, removeFromGroup } from '../../api/admin'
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
