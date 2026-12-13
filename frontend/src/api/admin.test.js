// api/admin.js (T6b) : l'adresse, la méthode et le CORPS de chaque requête. Les autres tests
// remplacent ce module par des doublures : une faute ici (mauvais chemin, champ mal nommé,
// champ en trop que le serveur refuserait — extra="forbid") passerait sinon inaperçue.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fakeServer } from '../test/fakeServer'
import * as admin from './admin'

let server
beforeEach(() => {
  server = fakeServer({ id: 1 })
})
afterEach(() => server.restore())

const A = '/api/v1/admin'

describe('api/admin', () => {
  it.each([
    ['getInventory', () => admin.getInventory(), 'get', `${A}/inventory`, undefined],
    ['resetPassword', () => admin.resetPassword(2, 'provisoire1'), 'post', `${A}/accounts/2/reset-password`, { password: 'provisoire1' }],
    ['deactivateAccount', () => admin.deactivateAccount(2), 'post', `${A}/accounts/2/deactivate`, undefined],
    ['purgeAccount', () => admin.purgeAccount(3, ' paul '), 'post', `${A}/accounts/3/purge`, { confirm: ' paul ' }],
    ['createGroup', () => admin.createGroup('Cousins Bretons'), 'post', `${A}/groups`, { name: 'Cousins Bretons' }],
    ['addToGroup', () => admin.addToGroup(10, 'famille'), 'put', `${A}/profiles/10/groups/famille`, undefined],
    ['removeFromGroup', () => admin.removeFromGroup(10, 'famille'), 'delete', `${A}/profiles/10/groups/famille`, undefined],
    ['getAdminRecipes', () => admin.getAdminRecipes(), 'get', `${A}/recipes`, undefined],
    ['reassignRecipe', () => admin.reassignRecipe(4, 30), 'put', `${A}/recipes/4/owner`, { profile_id: 30 }],
    ['deactivateProfile', () => admin.deactivateProfile(10), 'post', `${A}/profiles/10/deactivate`, undefined],
    ['reactivateProfile', () => admin.reactivateProfile(11), 'post', `${A}/profiles/11/reactivate`, undefined],
    ['purgeProfile', () => admin.purgeProfile(11, ' Lou '), 'post', `${A}/profiles/11/purge`, { confirm: ' Lou ' }],
    ['removeProfilePhoto', () => admin.removeProfilePhoto(10), 'delete', `${A}/profiles/10/photo`, undefined],
  ])('%s → %s %s', async (_, call, method, url, body) => {
    await call()
    expect(server.requests).toEqual([{ method, url, body }])
  })

  it('createAccount : noms du serveur (display_name), champs vides envoyés comme null', async () => {
    await admin.createAccount({ username: 'zoe', password: 'provisoire1', displayName: '', group: '' })
    expect(server.requests[0]).toEqual({
      method: 'post',
      url: `${A}/accounts`,
      body: { username: 'zoe', password: 'provisoire1', display_name: null, group: null },
    })
  })

  it('createAccount : nom de profil et groupe renseignés', async () => {
    await admin.createAccount({ username: 'zoe', password: 'provisoire1', displayName: 'Zoé', group: 'famille' })
    expect(server.requests[0].body).toEqual({ username: 'zoe', password: 'provisoire1', display_name: 'Zoé', group: 'famille' })
  })

  it('addProfile : nom du profil, groupe vide → null', async () => {
    await admin.addProfile(2, { displayName: 'Zoé', group: '' })
    expect(server.requests[0]).toEqual({
      method: 'post',
      url: `${A}/accounts/2/profiles`,
      body: { display_name: 'Zoé', group: null },
    })
  })

  it('setProfilePhoto : le fichier part en multipart (champ « file »), progression suivie', async () => {
    const file = new File(['x'], 'leo.jpg', { type: 'image/jpeg' })
    const progress = []
    await admin.setProfilePhoto(10, file, (value) => progress.push(value))
    const [request] = server.requests
    expect([request.method, request.url]).toEqual(['put', `${A}/profiles/10/photo`])
    expect(request.body).toBeInstanceOf(FormData)
    expect(request.body.get('file')).toBe(file)
    expect(progress).toEqual([0.5])
  })

  it('renvoie le corps de la réponse du serveur', async () => {
    await expect(admin.getInventory()).resolves.toEqual({ id: 1 })
  })
})
