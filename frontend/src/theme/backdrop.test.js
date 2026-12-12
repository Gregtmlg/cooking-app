// Fond des pages par thème (F1–F3) : quelle image, et sous quelle forme.

import { describe, expect, it } from 'vitest'
import { backdropOf, CHUTEAM_POSTER_URL, FAMILLE_HERO_URL } from './backdrop'

describe('backdropOf', () => {
  it('Famille : la photo de son accueil', () => {
    expect(backdropOf('famille')).toEqual({ kind: 'photo', url: FAMILLE_HERO_URL })
    expect(FAMILLE_HERO_URL).toBe('/themes/famille/hero.webp') // adresse servie par Nginx (C5)
  })

  it('ChuTeam : l’affiche de sa vidéo', () => {
    expect(backdropOf('chuteam')).toEqual({ kind: 'photo', url: CHUTEAM_POSTER_URL })
    expect(CHUTEAM_POSTER_URL).toBe('/themes/chuteam/poster.webp')
  })

  it.each([null, undefined, 'groupe-futur'])('thème %s : le croquis, en pochoir', (key) => {
    const backdrop = backdropOf(key)
    expect(backdrop.kind).toBe('sketch')
    expect(backdrop.url).toMatch(/kitchen-sketch.*\.svg/)
  })
})
