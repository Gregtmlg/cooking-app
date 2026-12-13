// api/auth.js (T6b) : l'adresse, la méthode et le corps de chaque requête d'authentification.
// La conversion camelCase → snake_case (old_password…) n'est faite qu'ici.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fakeServer } from '../test/fakeServer'
import * as auth from './auth'

let server
beforeEach(() => {
  server = fakeServer({ account: { id: 1 } })
})
afterEach(() => server.restore())

const AUTH = '/api/v1/auth'

describe('api/auth', () => {
  it.each([
    ['login', () => auth.login('louise', 'secret'), 'post', `${AUTH}/login`, { username: 'louise', password: 'secret' }],
    ['logout', () => auth.logout(), 'post', `${AUTH}/logout`, undefined],
    ['getMe', () => auth.getMe(), 'get', `${AUTH}/me`, undefined],
    ['getProfiles', () => auth.getProfiles(), 'get', `${AUTH}/profiles`, undefined],
    ['selectProfile', () => auth.selectProfile(11), 'post', `${AUTH}/select-profile`, { profile_id: 11 }],
    [
      'changePassword',
      () => auth.changePassword('ancien', 'nouveau-mdp'),
      'post',
      `${AUTH}/change-password`,
      { old_password: 'ancien', new_password: 'nouveau-mdp' },
    ],
    ['setTheme (groupe)', () => auth.setTheme('famille'), 'put', `${AUTH}/theme`, { group: 'famille' }],
    ['setTheme (par défaut)', () => auth.setTheme(null), 'put', `${AUTH}/theme`, { group: null }],
  ])('%s → %s %s', async (_, call, method, url, body) => {
    await call()
    expect(server.requests).toEqual([{ method, url, body }])
  })

  it('renvoie le corps de la réponse (la session, le compte…)', async () => {
    await expect(auth.login('louise', 'secret')).resolves.toEqual({ account: { id: 1 } })
  })
})
