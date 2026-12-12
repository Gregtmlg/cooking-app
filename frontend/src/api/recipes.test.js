// Traduction de l'audience entre l'écran (clés des puces) et l'API (cahier §7.2).
// Seule api/recipes.js connaît la forme du JSON : si elle dérive, une recette peut partir
// avec une autre audience que celle affichée. Ces tests fixent les trois formes exclusives.

import { describe, expect, it } from 'vitest'
import { fromApiAudience, toApiAudience } from './recipes'

describe('toApiAudience (écran → API)', () => {
  it('« Tous » devient le drapeau visible_to_all, sans groupe', () => {
    expect(toApiAudience(['all'])).toEqual({ visible_to_all: true, audience: [] })
  })

  it('« Moi uniquement » ne pose ni drapeau ni groupe', () => {
    expect(toApiAudience(['private'])).toEqual({ visible_to_all: false, audience: [] })
  })

  it('des groupes partent sous forme de slugs', () => {
    expect(toApiAudience(['famille', 'chuteam'])).toEqual({
      visible_to_all: false,
      audience: ['famille', 'chuteam'],
    })
  })

  it('une sélection vide retombe sur « Moi uniquement »', () => {
    expect(toApiAudience([])).toEqual({ visible_to_all: false, audience: [] })
  })
})

describe("fromApiAudience (API → écran)", () => {
  it('le drapeau visible_to_all redonne « Tous »', () => {
    expect(fromApiAudience({ visible_to_all: true, audience: [] })).toEqual(['all'])
  })

  it('ni drapeau ni groupe redonne « Moi uniquement »', () => {
    expect(fromApiAudience({ visible_to_all: false, audience: [] })).toEqual(['private'])
  })

  it('les groupes reviennent par leur slug, dans l’ordre du serveur', () => {
    const recipe = {
      visible_to_all: false,
      audience: [
        { slug: 'chuteam', name: 'ChuTeam' },
        { slug: 'famille', name: 'Famille' },
      ],
    }
    expect(fromApiAudience(recipe)).toEqual(['chuteam', 'famille'])
  })

  it('un aller-retour écran → API → écran ne change rien', () => {
    for (const selection of [['all'], ['private'], ['famille'], ['famille', 'chuteam']]) {
      const sent = toApiAudience(selection)
      const received = {
        visible_to_all: sent.visible_to_all,
        audience: sent.audience.map((slug) => ({ slug, name: slug })),
      }
      expect(fromApiAudience(received)).toEqual(selection)
    }
  })
})
