// Durées : la base en minutes, l'écran en heures et minutes (13/12/2026, D1–D3).

import { describe, expect, it } from 'vitest'
import { formatDuration, joinMinutes, splitMinutes } from './durations'

describe('formatDuration (D1)', () => {
  it.each([
    [45, '45 min'],
    [90, '90 min'], // jusqu'à 90 compris : en minutes
    [91, '1 h 31'],
    [120, '2 h'],
    [125, '2 h 05'], // minutes sur deux chiffres
    [180, '3 h'],
    [1500, '25 h'],
  ])('%s min → « %s »', (minutes, text) => {
    expect(formatDuration(minutes)).toBe(text)
  })

  it.each([null, undefined, 0, -5])('%s → rien à afficher', (minutes) => {
    expect(formatDuration(minutes)).toBeNull()
  })
})

describe('splitMinutes (base → formulaire)', () => {
  it.each([
    [150, { hours: '2', minutes: '30' }],
    [45, { hours: '', minutes: '45' }],
    [180, { hours: '3', minutes: '0' }],
    [null, { hours: '', minutes: '' }],
    [0, { hours: '', minutes: '' }],
  ])('%s → %j', (total, fields) => {
    expect(splitMinutes(total)).toEqual(fields)
  })
})

describe('joinMinutes (formulaire → base)', () => {
  it.each([
    ['2', '30', 150],
    ['', '45', 45], // un seul champ rempli : l'autre compte pour 0 (D3)
    ['3', '', 180],
    ['1', '120', 180], // D2 : les champs s'additionnent, 1 h + 120 min = 3 h
    ['0', '90', 90],
    ['2', '-30', 120], // un champ négatif compte pour 0, il ne retranche rien
    ['1.5', '', 60], // pas de décimale : la partie entière
  ])('%s h + %s min → %s', (hours, minutes, total) => {
    expect(joinMinutes(hours, minutes)).toBe(total)
  })

  it.each([
    ['', ''],
    ['0', '0'],
    ['-1', '-30'], // jamais négatif
  ])('%j h %j min → pas de durée (null)', (hours, minutes) => {
    expect(joinMinutes(hours, minutes)).toBeNull()
  })

  it('aller-retour : la base, coupée puis recollée, est inchangée', () => {
    for (const total of [1, 45, 90, 91, 150, 180, 1500]) {
      const { hours, minutes } = splitMinutes(total)
      expect(joinMinutes(hours, minutes)).toBe(total)
    }
  })
})
