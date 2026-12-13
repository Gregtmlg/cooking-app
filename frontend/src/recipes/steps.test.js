// Instructions en étapes : « une ligne = une étape » (I1–I3).

import { describe, expect, it } from 'vitest'
import { joinSteps, splitSteps } from './steps'

describe('splitSteps (texte → étapes)', () => {
  it('une étape par ligne', () => {
    expect(splitSteps('Mélanger.\nVerser.\nCuire 45 min.')).toEqual(['Mélanger.', 'Verser.', 'Cuire 45 min.'])
  })

  it('lignes vides et espaces de bord ignorés ; fins de ligne Windows acceptées', () => {
    expect(splitSteps('  Mélanger. \r\n\r\n\n  Cuire. ')).toEqual(['Mélanger.', 'Cuire.'])
  })

  it('retire les numéros et puces tapés à la main (I3)', () => {
    expect(splitSteps('1. Mélanger\n2) Verser\n- Cuire\n• Servir\n* Déguster')).toEqual([
      'Mélanger',
      'Verser',
      'Cuire',
      'Servir',
      'Déguster',
    ])
  })

  it('ne retire pas un nombre qui fait partie de l’étape', () => {
    expect(splitSteps('200 g de farine dans un saladier\n3 œufs battus')).toEqual([
      '200 g de farine dans un saladier',
      '3 œufs battus',
    ])
  })

  it('pas d’instructions : aucune étape', () => {
    expect(splitSteps('')).toEqual([])
    expect(splitSteps(null)).toEqual([])
  })
})

describe('joinSteps (étapes → texte)', () => {
  it('une étape par ligne, étapes vides écartées', () => {
    expect(joinSteps(['Mélanger.', '  ', 'Cuire. '])).toBe('Mélanger.\nCuire.')
  })

  it('un saut de ligne DANS une étape devient une espace (sinon deux étapes)', () => {
    expect(joinSteps(['Mélanger la farine\n  et le sucre'])).toBe('Mélanger la farine et le sucre')
  })

  it('aucune étape : texte vide (accepté par le serveur)', () => {
    expect(joinSteps([])).toBe('')
    expect(joinSteps([''])).toBe('')
  })

  it('aller-retour stable', () => {
    const steps = ['Mélanger.', 'Verser.', 'Cuire.']
    expect(splitSteps(joinSteps(steps))).toEqual(steps)
  })
})
