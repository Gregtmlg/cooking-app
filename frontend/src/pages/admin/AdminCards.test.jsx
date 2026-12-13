// Administration sur petit écran (R4c) : les tableaux deviennent des cartes, et les actions
// de chaque carte se replient derrière un bouton « Actions ». La présentation elle-même est
// du CSS (non vérifiable ici) ; on vérifie ce qui change pour l'utilisateur : le bouton
// « Actions », ce qu'il cache et montre, et ce qui n'en a pas.

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAdminRecipes, getInventory } from '../../api/admin'
import { adminInventory, adminRecipes, showAdmin } from '../../test/adminFixtures'
import { setViewportWidth } from '../../test/viewport'

vi.mock('../../api/admin')

beforeEach(() => {
  vi.mocked(getInventory).mockResolvedValue(adminInventory())
  vi.mocked(getAdminRecipes).mockResolvedValue(adminRecipes())
})

function rowOf(text) {
  return screen.getAllByRole('row').find((r) => within(r).queryAllByText(text).length > 0)
}

async function showOnPhone(route) {
  setViewportWidth(390)
  showAdmin(route)
  await screen.findAllByRole('row')
}

describe('Comptes, sur téléphone', () => {
  it('les actions sont repliées derrière « Actions », nommé d’après la carte', async () => {
    await showOnPhone('/admin/comptes')
    const row = rowOf('Raglem')
    const toggle = within(row).getByRole('button', { name: 'Actions : Raglem' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(within(row).queryByRole('button', { name: 'Désactiver' })).not.toBeInTheDocument()
  })

  it('« Actions » déplie la liste ; chaque bouton ouvre toujours son dialogue', async () => {
    await showOnPhone('/admin/comptes')
    const user = userEvent.setup()
    const row = rowOf('Raglem')
    const toggle = within(row).getByRole('button', { name: 'Actions : Raglem' })
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const list = document.getElementById(toggle.getAttribute('aria-controls'))
    expect(within(list).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Réinitialiser le mot de passe',
      'Ajouter un profil',
      'Désactiver',
    ])
    await user.click(within(list).getByRole('button', { name: 'Désactiver' }))
    expect(screen.getByRole('dialog', { name: 'Désactiver le compte « Raglem »' })).toBeInTheDocument()
  })

  it('un second appui replie la liste', async () => {
    await showOnPhone('/admin/comptes')
    const user = userEvent.setup()
    const toggle = within(rowOf('Raglem')).getByRole('button', { name: 'Actions : Raglem' })
    await user.click(toggle)
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(within(rowOf('Raglem')).queryByRole('button', { name: 'Désactiver' })).not.toBeInTheDocument()
  })

  it('chaque carte se déplie indépendamment (C5)', async () => {
    await showOnPhone('/admin/comptes')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Actions : Raglem' }))
    await user.click(screen.getByRole('button', { name: 'Actions : paul' }))
    expect(screen.getByRole('button', { name: 'Actions : Raglem' })).toHaveAttribute('aria-expanded', 'true')
    expect(within(rowOf('paul')).getByRole('button', { name: 'Purger' })).toBeInTheDocument()
  })

  it('compte Système : pas de bouton « Actions », il n’y a rien à déplier', async () => {
    await showOnPhone('/admin/comptes')
    expect(within(rowOf('Système')).queryAllByRole('button')).toEqual([])
  })
})

describe('Profils, sur téléphone', () => {
  it('même pliage, nommé d’après le profil', async () => {
    await showOnPhone('/admin/profils')
    const user = userEvent.setup()
    const row = rowOf('Lou')
    await user.click(within(row).getByRole('button', { name: 'Actions : Lou' }))
    expect(within(row).getByRole('button', { name: 'Réactiver' })).toBeInTheDocument()
  })
})

describe('Réattributions, sur téléphone (C4)', () => {
  it('pas de pliage : la liste et « Réattribuer » restent visibles', async () => {
    await showOnPhone('/admin/reattributions')
    const row = rowOf('Far breton')
    expect(within(row).queryByRole('button', { name: /^Actions/ })).not.toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Réattribuer' })).toBeInTheDocument()
  })
})

describe('Sur ordinateur', () => {
  it('aucun bouton « Actions » : les actions sont dans la ligne', async () => {
    showAdmin('/admin/comptes')
    await screen.findAllByRole('row')
    expect(screen.queryByRole('button', { name: /^Actions/ })).not.toBeInTheDocument()
    expect(within(rowOf('Raglem')).getByRole('button', { name: 'Désactiver' })).toBeInTheDocument()
  })

  it('juste au-dessus du seuil (1 100 px) : encore la présentation en tableau', async () => {
    setViewportWidth(1100)
    showAdmin('/admin/comptes')
    await screen.findAllByRole('row')
    expect(screen.queryByRole('button', { name: /^Actions/ })).not.toBeInTheDocument()
  })
})
