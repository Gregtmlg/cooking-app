// Administration — onglet Profils (tests de CARACTÉRISATION, R4c). Écrits sur le tableau
// actuel ; ils doivent rester verts, sans modification, après la présentation en cartes.

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getInventory } from '../../api/admin'
import { adminInventory, showAdmin } from '../../test/adminFixtures'

vi.mock('../../api/admin')

beforeEach(() => {
  vi.mocked(getInventory).mockResolvedValue(adminInventory())
})

function rowOf(text) {
  const row = screen.getAllByRole('row').find((r) => within(r).queryAllByText(text).length > 0)
  if (!row) throw new Error(`Aucune ligne ne contient « ${text} »`)
  return row
}

const buttonNames = (row) => within(row).queryAllByRole('button').map((b) => b.textContent)

async function showProfiles() {
  showAdmin('/admin/profils')
  await screen.findByText('Léo')
}

describe('Onglet Profils', () => {
  it('tous les profils, à plat, avec leur compte, leurs groupes et leur thème', async () => {
    await showProfiles()
    const leo = rowOf('Léo')
    expect(within(leo).getByText('Raglem')).toBeInTheDocument()
    expect(within(leo).getByText('Famille, ChuTeam')).toBeInTheDocument()
    expect(within(leo).getByText('famille')).toBeInTheDocument()
    expect(within(leo).getByText('actif')).toBeInTheDocument()
    const greg = rowOf('Grégoire')
    expect(within(greg).getByText('sans groupe')).toBeInTheDocument()
    expect(within(greg).getByText('neutre')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(1 + 6) // en-tête + 6 profils
  })

  it('profil actif sans photo : désactiver, ajouter une photo', async () => {
    await showProfiles()
    expect(buttonNames(rowOf('Grégoire'))).toEqual(['Désactiver', 'Ajouter une photo'])
  })

  it('profil actif avec photo : désactiver, changer la photo, retirer la photo', async () => {
    await showProfiles()
    expect(buttonNames(rowOf('Léo'))).toEqual(['Désactiver', 'Changer la photo', 'Retirer la photo'])
  })

  it('profil désactivé : réactiver, purger (et la date de désactivation)', async () => {
    await showProfiles()
    const lou = rowOf('Lou')
    expect(buttonNames(lou)).toEqual(['Réactiver', 'Purger', 'Changer la photo', 'Retirer la photo'])
    expect(within(lou).getByText(/depuis le 01\/12\/2026/)).toBeInTheDocument()
  })

  it('profil du compte Système : aucune action', async () => {
    await showProfiles()
    expect(buttonNames(rowOf('99'))).toEqual([]) // identifiant du profil Système
  })

  it.each([
    ['Désactiver', 'Léo', 'Désactiver le profil « Léo »'],
    ['Réactiver', 'Lou', 'Réactiver le profil « Lou »'],
    ['Purger', 'Lou', 'Purger le profil « Lou »'],
    ['Changer la photo', 'Léo', 'Photo de « Léo »'],
    ['Ajouter une photo', 'Grégoire', 'Photo de « Grégoire »'],
    ['Retirer la photo', 'Léo', 'Retirer la photo de « Léo »'],
  ])('« %s » sur %s ouvre le dialogue « %s »', async (button, name, title) => {
    await showProfiles()
    const user = userEvent.setup()
    await user.click(within(rowOf(name)).getByRole('button', { name: button }))
    const dialog = screen.getByRole('dialog', { name: title })
    await user.click(within(dialog).getByRole('button', { name: 'Annuler' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
