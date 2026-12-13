// Administration — onglet Comptes (tests de CARACTÉRISATION, R4c). Écrits sur le tableau
// actuel ; ils doivent rester verts, sans modification, après la présentation en cartes.
// On cherche la LIGNE d'un compte (rôle « row »), puis ses boutons par leur nom.

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getInventory } from '../../api/admin'
import { adminInventory, showAdmin } from '../../test/adminFixtures'

vi.mock('../../api/admin')

beforeEach(() => {
  vi.mocked(getInventory).mockResolvedValue(adminInventory())
})

// La ligne qui contient ce texte (exactement, dans un de ses éléments).
function rowOf(text) {
  const row = screen.getAllByRole('row').find((r) => within(r).queryAllByText(text).length > 0)
  if (!row) throw new Error(`Aucune ligne ne contient « ${text} »`)
  return row
}

const buttonNames = (row) => within(row).queryAllByRole('button').map((b) => b.textContent)

async function showAccounts() {
  showAdmin('/admin/comptes')
  await screen.findByRole('button', { name: 'Créer un compte' })
}

describe('Onglet Comptes', () => {
  it('une ligne par compte : identifiant, état, profils actifs, sessions, date de création', async () => {
    await showAccounts()
    const raglem = rowOf('Raglem')
    expect(within(raglem).getByText('mdp provisoire')).toBeInTheDocument()
    expect(within(raglem).getByText('1 / 2')).toBeInTheDocument() // Lou est désactivée
    expect(within(raglem).getByText('19/10/2026')).toBeInTheDocument()
    expect(within(rowOf('Gregoire')).getByText('admin')).toBeInTheDocument()
    expect(within(rowOf('paul')).getByText('désactivé')).toBeInTheDocument()
  })

  it('compte actif : réinitialiser, ajouter un profil, désactiver — pas de purge', async () => {
    await showAccounts()
    const row = rowOf('Raglem')
    for (const name of ['Réinitialiser le mot de passe', 'Ajouter un profil', 'Désactiver']) {
      expect(within(row).getByRole('button', { name })).toBeInTheDocument()
    }
    expect(within(row).queryByRole('button', { name: 'Purger' })).not.toBeInTheDocument()
  })

  it('compte désactivé : la purge remplace « Désactiver »', async () => {
    await showAccounts()
    const row = rowOf('paul')
    expect(within(row).getByRole('button', { name: 'Purger' })).toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: 'Désactiver' })).not.toBeInTheDocument()
  })

  it('compte Système : aucune action (drapeau du serveur)', async () => {
    await showAccounts()
    expect(buttonNames(rowOf('Système'))).toEqual([])
  })

  it.each([
    ['Réinitialiser le mot de passe', 'Raglem', 'Réinitialiser le mot de passe de « Raglem »'],
    ['Ajouter un profil', 'Raglem', 'Ajouter un profil au compte « Raglem »'],
    ['Désactiver', 'Raglem', 'Désactiver le compte « Raglem »'],
    ['Purger', 'paul', 'Purger le compte « paul »'],
  ])('« %s » sur %s ouvre le dialogue « %s »', async (button, username, title) => {
    await showAccounts()
    const user = userEvent.setup()
    await user.click(within(rowOf(username)).getByRole('button', { name: button }))
    const dialog = screen.getByRole('dialog', { name: title })
    await user.click(within(dialog).getByRole('button', { name: 'Annuler' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('« Créer un compte » ouvre son dialogue', async () => {
    await showAccounts()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Créer un compte' }))
    expect(screen.getByRole('dialog', { name: 'Créer un compte' })).toBeInTheDocument()
  })
})
