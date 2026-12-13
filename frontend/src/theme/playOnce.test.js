// « Une animation d'accueil par onglet » (T6b) : mémorisée dans sessionStorage, et sans
// planter quand le navigateur refuse le stockage (Safari en navigation privée…).

import { describe, expect, it, vi } from 'vitest'
import { hasPlayedThisTab, markPlayedThisTab } from './playOnce'

describe('playOnce', () => {
  it('pas encore jouée, puis jouée une fois marquée', () => {
    expect(hasPlayedThisTab('hero-famille')).toBe(false)
    markPlayedThisTab('hero-famille')
    expect(hasPlayedThisTab('hero-famille')).toBe(true)
    expect(hasPlayedThisTab('hero-chuteam')).toBe(false) // une clé par hero
  })

  it('stockage refusé : on rejoue l’animation, sans erreur', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('refusé', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('refusé', 'SecurityError')
    })
    expect(() => markPlayedThisTab('hero-famille')).not.toThrow()
    expect(hasPlayedThisTab('hero-famille')).toBe(false)
  })
})
