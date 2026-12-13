// Règle de comparaison partagée par la recherche (R2) et, demain, le combobox (T5).

import { describe, expect, it } from 'vitest'
import { matchesSearch, matchRange, normalizeText, suggest } from './textSearch'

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

describe('suggest (combobox, T5)', () => {
  const options = ['pomme de terre', 'compote de pommes', 'pomme', 'beurre', 'bœuf', 'bouillon de bœuf', 'crème']

  it('rien tant que rien n’est tapé', () => {
    expect(suggest(options, '')).toEqual([])
    expect(suggest(options, '  ')).toEqual([])
  })

  it('« commence par » d’abord, puis « contient », chacun par ordre alphabétique', () => {
    expect(suggest(options, 'pom')).toEqual(['pomme', 'pomme de terre', 'compote de pommes'])
  })

  it('accents et ligatures ignorés', () => {
    expect(suggest(options, 'boeuf')).toEqual(['bœuf', 'bouillon de bœuf'])
    expect(suggest(options, 'creme')).toEqual(['crème'])
  })

  it('au plus `limit` suggestions (8 par défaut)', () => {
    const many = Array.from({ length: 12 }, (_, i) => `sel ${i}`)
    expect(suggest(many, 'sel')).toHaveLength(8)
    expect(suggest(many, 'sel', 3)).toHaveLength(3)
  })

  it('rien ne correspond : liste vide', () => {
    expect(suggest(options, 'safran')).toEqual([])
  })
})

describe('matchRange (partie à mettre en gras)', () => {
  it('positions dans le texte d’origine', () => {
    expect(matchRange('Compote de pommes', 'pomme')).toEqual([11, 16])
  })

  it('accents : même longueur, positions justes', () => {
    expect(matchRange('Crème fraîche', 'fraiche')).toEqual([6, 13])
  })

  it('ligatures : « oe » tapé, « œ » surligné entier', () => {
    expect(matchRange('Bouillon de bœuf', 'boeuf')).toEqual([12, 16])
    expect('Bouillon de bœuf'.slice(12, 16)).toBe('bœuf')
  })

  it('pas de correspondance, ou rien de tapé : null', () => {
    expect(matchRange('Beurre', 'sel')).toBeNull()
    expect(matchRange('Beurre', '')).toBeNull()
  })
})
