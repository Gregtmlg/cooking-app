// Règle de comparaison partagée par la recherche (R2) et, demain, le combobox (T5).

import { describe, expect, it } from 'vitest'
import { matchesSearch, normalizeText } from './textSearch'

describe('normalizeText', () => {
  it('ignore la casse et les accents', () => {
    expect(normalizeText('Crêpes de la CHANDELEUR')).toBe('crepes de la chandeleur')
    expect(normalizeText('Pâte à choux, crème brûlée')).toBe('pate a choux, creme brulee')
  })

  it('déplie les ligatures, que Unicode ne décompose pas', () => {
    expect(normalizeText('Bœuf')).toBe('boeuf')
    expect(normalizeText('ŒUF')).toBe('oeuf')
    expect(normalizeText('Æble')).toBe('aeble')
  })

  it('simplifie les espaces', () => {
    expect(normalizeText('  far   breton  ')).toBe('far breton')
  })

  it('accepte un texte absent', () => {
    expect(normalizeText(null)).toBe('')
    expect(normalizeText(undefined)).toBe('')
  })
})

describe('matchesSearch', () => {
  const title = 'Bœuf bourguignon'

  it('trouve sans tenir compte des accents ni des ligatures, dans les deux sens', () => {
    expect(matchesSearch(title, 'boeuf')).toBe(true)
    expect(matchesSearch(title, 'BŒUF')).toBe(true)
    expect(matchesSearch('Crêpes', 'crepe')).toBe(true)
    expect(matchesSearch('Crepes', 'crêpe')).toBe(true)
  })

  it('cherche à l’intérieur des mots (« contient », pas « commence par »)', () => {
    expect(matchesSearch('Compote de pommes', 'pomme')).toBe(true)
    expect(matchesSearch(title, 'guignon')).toBe(true)
  })

  it('exige chaque mot, dans n’importe quel ordre', () => {
    expect(matchesSearch(title, 'bourguignon boeuf')).toBe(true)
    expect(matchesSearch(title, 'boeuf carottes')).toBe(false)
  })

  it('une recherche vide (ou d’espaces) trouve tout', () => {
    expect(matchesSearch(title, '')).toBe(true)
    expect(matchesSearch(title, '   ')).toBe(true)
  })

  it('ne trouve pas ce qui n’y est pas', () => {
    expect(matchesSearch(title, 'poulet')).toBe(false)
  })
})
