// Administration — la page et l'onglet Inventaire (tests de CARACTÉRISATION, R4c).
// Écrits sur le code tel qu'il est, AVANT la présentation en cartes : ils doivent rester
// verts, sans modification, après la refonte. Ils décrivent ce que voit et fait l'admin,
// pas la forme (tableau ou cartes) : on cherche par rôle et par nom, comme un utilisateur.

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getInventory } from '../../api/admin'
import { adminInventory, showAdmin } from '../../test/adminFixtures'

vi.mock('../../api/admin') // toutes les fonctions remplacées par des doublures vides

beforeEach(() => {
  vi.mocked(getInventory).mockResolvedValue(adminInventory())
})

describe('AdminPage', () => {
  it('« /admin » ouvre l’onglet Inventaire ; les cinq onglets sont des liens', async () => {
    showAdmin('/admin')
    const tabs = screen.getByRole('navigation', { name: "Onglets d'administration" })
    expect(within(tabs).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Inventaire',
      'Comptes',
      'Profils',
      'Groupes',
      'Réattributions',
    ])
    expect(await screen.findByRole('heading', { name: 'Comptes (5)' })).toBeInTheDocument()
    expect(within(tabs).getByRole('link', { name: 'Inventaire' })).toHaveAttribute('aria-current', 'page')
  })

  it('l’inventaire est chargé UNE fois, puis partagé par les onglets', async () => {
    showAdmin('/admin/inventaire')
    await screen.findByRole('heading', { name: 'Comptes (5)' })
    const tabs = screen.getByRole('navigation', { name: "Onglets d'administration" })
    await userEvent.setup().click(within(tabs).getByRole('link', { name: 'Comptes' }))
    expect(await screen.findByRole('button', { name: 'Créer un compte' })).toBeInTheDocument()
    expect(getInventory).toHaveBeenCalledTimes(1)
  })

  it('échec du chargement : un message, aucun onglet affiché', async () => {
    vi.mocked(getInventory).mockRejectedValue({ response: { status: 500 } })
    showAdmin('/admin/comptes')
    expect(await screen.findByRole('alert')).toHaveTextContent("Impossible de charger l'inventaire.")
    expect(screen.queryByRole('button', { name: 'Créer un compte' })).not.toBeInTheDocument()
  })
})

describe('Onglet Inventaire (lecture seule)', () => {
  it('chaque compte avec ses profils, leurs groupes et leur thème ; les groupes et leurs membres', async () => {
    showAdmin('/admin/inventaire')
    expect(await screen.findByText('#2 Raglem')).toBeInTheDocument()
    expect(screen.getByText(/Léo \(#10\) — Famille, ChuTeam — thème : famille/)).toBeInTheDocument()
    expect(screen.getByText(/Grégoire \(#1\) — sans groupe — thème : neutre/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Groupes (2)' })).toBeInTheDocument()
    expect(screen.getByText('Famille (famille) — 2 membre(s)')).toBeInTheDocument()
    // Lecture seule : aucun bouton d'action.
    expect(screen.queryByRole('button', { name: /Désactiver|Purger|Réinitialiser/ })).not.toBeInTheDocument()
  })
})
