// Adapter les quantités au nombre de personnes (R4b).

import { describe, expect, it } from 'vitest'
import { displayQuantity, formatQuantity, personsLabel, roundQuantity, scaleQuantity } from './servings'

describe('scaleQuantity — règle de 3', () => {
  it('quantité × personnes voulues ÷ personnes de la recette', () => {
    expect(scaleQuantity(200, 4, 6)).toBe(300)
    expect(scaleQuantity(3, 6, 2)).toBe(1)
  })

  it('une quantité absente reste absente', () => {
    expect(scaleQuantity(null, 4, 8)).toBeNull()
  })
})

describe('roundQuantity — décision Q2', () => {
  it.each([
    [1.4999, 1.5], // < 10 : une décimale
    [0.53, 0.5],
    [9.96, 10],
    [13.33, 13], // 10 à 100 : entier
    [99.6, 100],
    [266.67, 265], // ≥ 100 : multiple de 5
    [333.3, 335],
    [1250, 1250],
  ])('%s → %s', (value, rounded) => {
    expect(roundQuantity(value)).toBe(rounded)
  })

  it('une toute petite quantité ne devient jamais 0', () => {
    expect(roundQuantity(0.04)).toBe(0.04)
  })
})

describe('formatQuantity', () => {
  it('écrit à la française, avec une virgule', () => {
    expect(formatQuantity(1.2)).toBe('1,2')
    expect(formatQuantity(250)).toBe('250')
  })
})

describe('displayQuantity', () => {
  it('au nombre d’origine : la quantité saisie, sans arrondi', () => {
    expect(displayQuantity(0.25, 6, 6)).toBe('0,25')
    expect(displayQuantity(333, 6, 6)).toBe('333')
  })

  it('recalculée puis arrondie', () => {
    expect(displayQuantity(200, 6, 8)).toBe('265') // 266,67 → 265
    expect(displayQuantity(4, 6, 8)).toBe('5,3')
  })

  it('sans nombre de personnes connu : rien à recalculer', () => {
    expect(displayQuantity(200, null, 8)).toBe('200')
  })

  it('sans quantité : null', () => {
    expect(displayQuantity(null, 6, 8)).toBeNull()
  })
})

describe('personsLabel', () => {
  it('accorde « personne »', () => {
    expect(personsLabel(1)).toBe('1 personne')
    expect(personsLabel(2)).toBe('2 personnes')
  })
})
