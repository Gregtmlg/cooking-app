// Traductions du formulaire de recette (R3), sans React.

import { describe, expect, it } from 'vitest'
import { emptyRecipeValues, toRecipePayload, valuesFromRecipe } from './recipeFormValues'
import { apiRecipe } from '../test/recipeFormHelpers'

describe('emptyRecipeValues', () => {
  it('formulaire vierge : une ligne d’ingrédient vide, « Moi uniquement »', () => {
    const values = emptyRecipeValues()
    expect(values.ingredients).toEqual([{ ingredient_name: '', quantity: '', unit: '' }])
    expect(values.steps).toEqual([''])
    expect(values.audience).toEqual(['private'])
    expect(Object.values(values.fields).every((value) => value === '')).toBe(true)
    expect(values.durations).toEqual({ prep_time: { hours: '', minutes: '' }, cook_time: { hours: '', minutes: '' } })
  })

  it('chaque appel rend un objet neuf (pas d’état partagé entre deux formulaires)', () => {
    expect(emptyRecipeValues().ingredients).not.toBe(emptyRecipeValues().ingredients)
    expect(emptyRecipeValues().durations.prep_time).not.toBe(emptyRecipeValues().durations.prep_time)
  })
})

describe('valuesFromRecipe (API → formulaire)', () => {
  it('reprend les champs, les ingrédients et l’audience', () => {
    const values = valuesFromRecipe(apiRecipe())
    expect(values.fields).toEqual({
      title: 'Far breton',
      description: 'Le vrai, aux pruneaux.',
      servings: 6,
    })
    // Durées (feat/recipe-durations) : minutes de la base → heures et minutes.
    expect(values.durations).toEqual({
      prep_time: { hours: '', minutes: '20' },
      cook_time: { hours: '', minutes: '45' },
    })
    expect(values.ingredients).toEqual([
      { ingredient_name: 'farine', quantity: 250, unit: 'g' },
      { ingredient_name: 'pruneaux', quantity: '', unit: '' },
    ])
    expect(values.steps).toEqual(['Mélanger, verser, cuire.'])
    expect(values.audience).toEqual(['famille'])
  })

  it('instructions : une étape par ligne (numéros tapés retirés) ; sans instructions → une étape vide', () => {
    expect(valuesFromRecipe(apiRecipe({ instructions: '1. Mélanger\n2. Cuire' })).steps).toEqual(['Mélanger', 'Cuire'])
    expect(valuesFromRecipe(apiRecipe({ instructions: '' })).steps).toEqual([''])
  })

  it('champs absents → chaînes vides ; sans ingrédient → une ligne vide', () => {
    const values = valuesFromRecipe(
      apiRecipe({ description: null, prep_time: null, ingredients: [], visible_to_all: true, audience: [] }),
    )
    expect(values.fields.description).toBe('')
    expect(values.durations.prep_time).toEqual({ hours: '', minutes: '' })
    expect(values.ingredients).toEqual([{ ingredient_name: '', quantity: '', unit: '' }])
    expect(values.audience).toEqual(['all'])
  })
})

describe('toRecipePayload (formulaire → API)', () => {
  const values = {
    fields: { title: 'Far', description: '', servings: '6' },
    durations: { prep_time: { hours: '', minutes: '20' }, cook_time: { hours: '', minutes: '' } },
    steps: ['Mélanger.', '  ', 'Cuire.'],
    ingredients: [
      { ingredient_name: '  Pruneaux ', quantity: '12', unit: ' ' },
      { ingredient_name: '   ', quantity: '3', unit: 'g' },
      { ingredient_name: 'Lait', quantity: '0.5', unit: 'l' },
    ],
    audience: ['famille', 'chuteam'],
  }

  it('nombres convertis, vides à null', () => {
    const payload = toRecipePayload(values)
    expect([payload.prep_time, payload.cook_time, payload.servings]).toEqual([20, null, 6])
  })

  it('durées : heures et minutes additionnées, envoyées en minutes ; aucun champ de saisie en trop', () => {
    const payload = toRecipePayload({
      ...values,
      durations: { prep_time: { hours: '1', minutes: '120' }, cook_time: { hours: '2', minutes: '' } },
    })
    expect([payload.prep_time, payload.cook_time]).toEqual([180, 120])
    expect(payload).not.toHaveProperty('durations')
    expect(payload).not.toHaveProperty('prep_time_hours')
  })

  it('aller-retour d’une durée longue : 150 min → 2 h 30 → 150 min', () => {
    const payload = toRecipePayload(valuesFromRecipe(apiRecipe({ prep_time: 150, cook_time: 180 })))
    expect([payload.prep_time, payload.cook_time]).toEqual([150, 180])
  })

  it('lignes sans nom écartées ; noms nettoyés en minuscules ; quantités en nombre ; unité vide → null', () => {
    expect(toRecipePayload(values).ingredients).toEqual([
      { ingredient_name: 'pruneaux', quantity: 12, unit: null },
      { ingredient_name: 'lait', quantity: 0.5, unit: 'l' },
    ])
  })

  it('étapes recollées en un texte, une par ligne, étapes vides écartées', () => {
    expect(toRecipePayload(values).instructions).toBe('Mélanger.\nCuire.')
  })

  it('audience : toujours les deux champs (règle « tout ou rien »)', () => {
    const payload = toRecipePayload(values)
    expect(payload.visible_to_all).toBe(false)
    expect(payload.audience).toEqual(['famille', 'chuteam'])
  })

  it('aller-retour : une recette rechargée puis renvoyée telle quelle ne change pas', () => {
    const recipe = apiRecipe()
    const payload = toRecipePayload(valuesFromRecipe(recipe))
    expect(payload).toMatchObject({
      title: recipe.title,
      prep_time: recipe.prep_time,
      ingredients: [
        { ingredient_name: 'farine', quantity: 250, unit: 'g' },
        { ingredient_name: 'pruneaux', quantity: null, unit: null },
      ],
      visible_to_all: false,
      audience: ['famille'],
    })
  })
})
