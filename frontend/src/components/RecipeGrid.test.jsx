// Carte de recette (feat/recipe-durations) : la durée de préparation suit le même format que
// la page recette, et une valeur nulle ne laisse pas de « 0 » à l'écran.

import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithAuth } from '../test/renderWithAuth'
import RecipeGrid from './RecipeGrid'

const recipe = (overrides) => ({ id: 1, title: 'Far breton', prep_time: 20, servings: 6, image: null, ...overrides })

function metaOf(title) {
  return within(screen.getByRole('link', { name: new RegExp(title) })).getByRole('heading').nextElementSibling
}

describe('RecipeGrid — infos de la carte', () => {
  it.each([
    [{ prep_time: 20, servings: 6 }, '20 min · 6 pers.'],
    [{ prep_time: 135, servings: 8 }, '2 h 15 · 8 pers.'],
    [{ prep_time: null, servings: 4 }, '4 pers.'],
    [{ prep_time: 0, servings: 0 }, ''],
    [{ prep_time: 120, servings: null }, '2 h'],
  ])('%j → « %s »', (values, text) => {
    renderWithAuth(<RecipeGrid recipes={[recipe(values)]} />)
    expect(metaOf('Far breton').textContent).toBe(text)
  })
})
