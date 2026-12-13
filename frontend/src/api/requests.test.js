// api/recipes.js et api/profiles.js (T6b) : l'adresse, la méthode et le corps de chaque
// requête. (La traduction de l'audience, elle, est dans recipes.test.js.)

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fakeServer } from '../test/fakeServer'
import * as profiles from './profiles'
import * as recipes from './recipes'

let server
beforeEach(() => {
  server = fakeServer({ id: 7 })
})
afterEach(() => server.restore())

const R = '/api/v1/recipes'

describe('api/recipes', () => {
  it.each([
    ['getRecipes', () => recipes.getRecipes(), 'get', `${R}/`, undefined],
    ['getRecipe', () => recipes.getRecipe(7), 'get', `${R}/7`, undefined],
    ['createRecipe', () => recipes.createRecipe({ title: 'Far' }), 'post', `${R}/`, { title: 'Far' }],
    ['updateRecipe (PATCH)', () => recipes.updateRecipe(7, { title: 'Far' }), 'patch', `${R}/7`, { title: 'Far' }],
    ['deleteRecipe', () => recipes.deleteRecipe(7), 'delete', `${R}/7`, undefined],
    ['removeRecipeImage', () => recipes.removeRecipeImage(7), 'delete', `${R}/7/image`, undefined],
    ['getIngredients', () => recipes.getIngredients(), 'get', '/api/v1/ingredients/', undefined],
    // Sans barre finale : l'adresse canonique de la route (dette redirect_slashes).
    ['getAudienceOptions', () => recipes.getAudienceOptions(), 'get', `${R}/audience-options`, undefined],
  ])('%s → %s %s', async (_, call, method, url, body) => {
    await call()
    expect(server.requests).toEqual([{ method, url, body }])
  })

  it('uploadRecipeImage : le fichier en multipart, sur la bonne recette', async () => {
    const file = new File(['x'], 'far.jpg', { type: 'image/jpeg' })
    await recipes.uploadRecipeImage(7, file, () => {})
    const [request] = server.requests
    expect([request.method, request.url]).toEqual(['put', `${R}/7/image`])
    expect(request.body.get('file')).toBe(file)
  })
})

describe('api/profiles (« ma photo »)', () => {
  it('uploadMyPhoto : PUT multipart sur /profiles/me/photo', async () => {
    const file = new File(['x'], 'moi.jpg', { type: 'image/jpeg' })
    await profiles.uploadMyPhoto(file, () => {})
    const [request] = server.requests
    expect([request.method, request.url]).toEqual(['put', '/api/v1/profiles/me/photo'])
    expect(request.body.get('file')).toBe(file)
  })

  it('removeMyPhoto : DELETE /profiles/me/photo', async () => {
    await profiles.removeMyPhoto()
    expect(server.requests).toEqual([{ method: 'delete', url: '/api/v1/profiles/me/photo', body: undefined }])
  })
})
