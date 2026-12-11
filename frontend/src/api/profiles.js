// src/api/profiles.js
// « Ma photo » (T4d J4b) : la photo du profil CHOISI dans la session. Le serveur exige un
// profil choisi (403 PROFILE_REQUIRED sinon) ; les adresses de LECTURE des photos, elles,
// arrivent toutes faites dans les réponses (photo_url / thumbnail_url) — jamais construites ici.

import api, { putFile } from './client'

export async function uploadMyPhoto(file, onProgress) {
  return putFile('/api/v1/profiles/me/photo', file, onProgress) // { photo_url, thumbnail_url }
}

export async function removeMyPhoto() {
  await api.delete('/api/v1/profiles/me/photo')
}
