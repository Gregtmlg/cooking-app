// Fonctions d'affichage du back-office. Le fuseau des tests est fixé à Europe/Paris
// (vite.config.js) : le résultat est le même sur le PC et en CI.

import { describe, expect, it } from 'vitest'
import { formatDate, groupNames, groupSlugPreview, purgeMessage } from './format'

describe('formatDate', () => {
  it('lit une date SANS fuseau comme de l’UTC (dette des dates naïves du backend)', () => {
    // 23 h 30 UTC = 0 h 30 à Paris le lendemain : lue comme une heure locale, elle
    // afficherait le 12 au lieu du 13.
    expect(formatDate('2026-12-12T23:30:00')).toBe('13/12/2026')
  })

  it('respecte un fuseau explicite', () => {
    expect(formatDate('2026-12-12T23:30:00Z')).toBe('13/12/2026')
    expect(formatDate('2026-12-12T23:30:00+05:00')).toBe('12/12/2026')
  })

  it('rend une chaîne vide sans date', () => {
    expect(formatDate(null)).toBe('')
    expect(formatDate('')).toBe('')
  })
})

describe('groupNames', () => {
  const groups = [
    { slug: 'famille', name: 'Famille' },
    { slug: 'chuteam', name: 'ChuTeam' },
  ]

  it('affiche les noms dans l’ordre donné', () => {
    expect(groupNames(['chuteam', 'famille'], groups)).toBe('ChuTeam, Famille')
  })

  it('retombe sur le slug pour un groupe inconnu', () => {
    expect(groupNames(['amis'], groups)).toBe('amis')
  })

  it('dit « sans groupe » quand il n’y en a aucun', () => {
    expect(groupNames([], groups)).toBe('sans groupe')
  })
})

describe('purgeMessage', () => {
  it('annonce les recettes transférées et le compte supprimé', () => {
    expect(purgeMessage('Profil « Léo »', { recipes_reassigned: 2, account_deleted: true })).toBe(
      'Profil « Léo » purgé : 2 recette(s) transférée(s) à Système. Le compte, devenu vide, a été supprimé.',
    )
  })

  it('ne parle pas du compte quand il reste', () => {
    expect(purgeMessage('Profil « Léo »', { recipes_reassigned: 0, account_deleted: false })).toBe(
      'Profil « Léo » purgé : 0 recette(s) transférée(s) à Système.',
    )
  })

  it('ne répète pas la suppression pour la purge d’un compte', () => {
    expect(
      purgeMessage('Compte « leo »', { recipes_reassigned: 1, account_deleted: true }, false),
    ).toBe('Compte « leo » purgé : 1 recette(s) transférée(s) à Système.')
  })
})

// ⚠️ Même table que backend/tests/test_group_creation.py (SLUG_CASES) : l'aperçu doit
// annoncer l'identifiant que le serveur créera.
describe('groupSlugPreview', () => {
  it.each([
    ['Cousins Bretons', 'cousins-bretons'],
    ['Œufs & Cie', 'oeufs-cie'],
    ['  Les   Copains  ', 'les-copains'],
    ['Équipe n°2', 'equipe-n-2'],
    ['Straße', 'strasse'],
    ['Cousîns', 'cousins'],
    ['!!!', ''],
  ])('« %s » → « %s »', (name, slug) => {
    expect(groupSlugPreview(name)).toBe(slug)
  })
})
