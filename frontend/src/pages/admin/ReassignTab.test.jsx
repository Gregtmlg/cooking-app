// Administration — onglet Réattributions (tests de CARACTÉRISATION, R4c). Écrits sur le
// tableau actuel ; ils doivent rester verts, sans modification, après la présentation en
// cartes.

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAdminRecipes, getInventory, reassignRecipe } from '../../api/admin'
import { adminInventory, adminRecipes, showAdmin } from '../../test/adminFixtures'

vi.mock('../../api/admin')

beforeEach(() => {
  vi.mocked(getInventory).mockResolvedValue(adminInventory())
  vi.mocked(getAdminRecipes).mockResolvedValue(adminRecipes())
})

function rowOf(text) {
  const row = screen.getAllByRole('row').find((r) => within(r).queryAllByText(text).length > 0)
  if (!row) throw new Error(`Aucune ligne ne contient « ${text} »`)
  return row
}

const optionsOf = (title) =>
  within(screen.getByLabelText(`Nouveau propriétaire de « ${title} »`))
    .getAllByRole('option')
    .map((o) => o.textContent)

async function showReassign() {
  showAdmin('/admin/reattributions')
  await screen.findByText('Far breton')
}

describe('Onglet Réattributions', () => {
  it('par défaut, seulement les recettes de Système (filtre coché, avec le compte)', async () => {
    await showReassign()
    expect(screen.getByRole('checkbox', { name: 'Recettes de Système seulement (2 / 3)' })).toBeChecked()
    expect(screen.getByText('Kouign-amann')).toBeInTheDocument()
    expect(screen.queryByText('Crêpes')).not.toBeInTheDocument()
  })

  it('décocher le filtre montre toutes les recettes, avec leur propriétaire', async () => {
    await showReassign()
    await userEvent.setup().click(screen.getByRole('checkbox'))
    expect(within(rowOf('Crêpes')).getByText('Léo (compte Raglem)')).toBeInTheDocument()
  })

  it('le titre mène à la recette', async () => {
    await showReassign()
    expect(screen.getByRole('link', { name: 'Far breton' })).toHaveAttribute('href', '/recipes/4')
  })

  it('nouveaux propriétaires possibles : Système et les profils actifs hors admin, sauf l’actuel', async () => {
    await showReassign()
    expect(optionsOf('Far breton')).toEqual(['Nouveau propriétaire…', 'Léo (compte Raglem)', 'Marie (compte marie)'])
    await userEvent.setup().click(screen.getByRole('checkbox'))
    expect(optionsOf('Crêpes')).toEqual(['Nouveau propriétaire…', 'Marie (compte marie)', 'Système'])
  })

  it('réattribuer : appel au serveur, recettes et inventaire relus, puis message', async () => {
    vi.mocked(reassignRecipe).mockResolvedValue({})
    await showReassign()
    const user = userEvent.setup()
    const row = rowOf('Far breton')
    await user.selectOptions(within(row).getByRole('combobox'), 'Marie (compte marie)')
    await user.click(within(row).getByRole('button', { name: 'Réattribuer' }))
    expect(reassignRecipe).toHaveBeenCalledWith(4, 30)
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Recette « Far breton » réattribuée à « Marie (compte marie) ».',
    )
    expect(getAdminRecipes).toHaveBeenCalledTimes(2)
    expect(getInventory).toHaveBeenCalledTimes(2)
  })

  it('échec du chargement des recettes : un message', async () => {
    vi.mocked(getAdminRecipes).mockRejectedValue({ response: { status: 500 } })
    showAdmin('/admin/reattributions')
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger les recettes.')
  })
})
