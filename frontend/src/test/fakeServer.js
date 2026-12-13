// src/test/fakeServer.js
// Pour tester les modules api/* (T6b) : remplace l'ADAPTATEUR d'Axios — la pièce qui envoie
// vraiment la requête — par une fonction qui NOTE chaque requête et répond « 200 ». Tout le
// reste est le vrai code d'Axios (mise en JSON du corps, intercepteurs) : on vérifie donc ce
// qui partirait vraiment sur le réseau. Même principe que client.test.js (décision V2).
//
//   const server = fakeServer({ id: 3 })   // corps de la réponse (facultatif)
//   await createRecipe({ title: 'Far' })
//   server.requests[0]  →  { method: 'post', url: '/api/v1/recipes/', body: { title: 'Far' } }
//   server.restore()

import api from '../api/client'

export function fakeServer(responseData = { ok: true }) {
  const previous = api.defaults.adapter
  const requests = []

  api.defaults.adapter = async (config) => {
    let body = config.data
    if (typeof body === 'string') body = JSON.parse(body) // Axios a mis l'objet en JSON
    requests.push({ method: config.method, url: config.url, body })
    // Envoi d'un fichier : on simule la moitié du chemin, pour la barre de progression.
    config.onUploadProgress?.({ loaded: 50, total: 100 })
    return { status: 200, statusText: 'OK', data: responseData, headers: {}, config }
  }

  return {
    requests,
    restore() {
      api.defaults.adapter = previous
    },
  }
}
