// L'instance Axios unique : son intercepteur et la traduction des erreurs en messages.
//
// Pas de serveur : chaque requête reçoit un ADAPTATEUR factice (décision V2). L'adaptateur
// est la pièce d'Axios qui envoie vraiment la requête ; on le remplace par une fonction qui
// rend la réponse voulue. Tout le reste (intercepteurs, erreurs) est le vrai code d'Axios.

import { AxiosError } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import api, { errorMessage, isNotFoundError, setAuthStateChangedHandler } from './client'

// Adaptateur qui répond `status` / `data`. Un vrai adaptateur rejette pour tout code hors
// 2xx : on fait pareil, avec la même forme d'erreur.
function reply(status, data = null) {
  return (config) => {
    const response = { status, statusText: '', data, headers: {}, config }
    if (status >= 200 && status < 300) return Promise.resolve(response)
    return Promise.reject(
      new AxiosError(`HTTP ${status}`, AxiosError.ERR_BAD_RESPONSE, config, null, response),
    )
  }
}

// Panne réseau : aucune réponse du tout.
function networkDown() {
  return (config) => Promise.reject(new AxiosError('Network Error', AxiosError.ERR_NETWORK, config))
}

function get(url, adapter) {
  return api.get(url, { adapter })
}

describe("intercepteur : prévenir le contexte quand l'état d'authentification change", () => {
  afterEach(() => setAuthStateChangedHandler(null))

  function listen() {
    const handler = vi.fn()
    setAuthStateChangedHandler(handler)
    return handler
  }

  it('un 401 sur une route métier → refresh(), et la page reçoit quand même l’erreur', async () => {
    const handler = listen()
    await expect(get('/api/v1/recipes/', reply(401))).rejects.toMatchObject({
      response: { status: 401 },
    })
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it.each(['/api/v1/auth/login', '/api/v1/auth/me'])(
    'un 401 sur %s ne déclenche rien (mauvais identifiants / anti-boucle)',
    async (url) => {
      const handler = listen()
      await expect(get(url, reply(401))).rejects.toBeInstanceOf(AxiosError)
      expect(handler).not.toHaveBeenCalled()
    },
  )

  it.each(['PROFILE_REQUIRED', 'PASSWORD_CHANGE_REQUIRED'])(
    'un 403 avec le code %s → refresh()',
    async (code) => {
      const handler = listen()
      const body = { detail: { code, message: '…' } }
      await expect(get('/api/v1/recipes/', reply(403, body))).rejects.toBeInstanceOf(AxiosError)
      expect(handler).toHaveBeenCalledTimes(1)
    },
  )

  it('un 403 de DROIT (sans code, ex. recette d’autrui) ne déclenche rien', async () => {
    const handler = listen()
    const body = { detail: 'Vous ne pouvez pas modifier cette recette.' }
    await expect(get('/api/v1/recipes/1', reply(403, body))).rejects.toBeInstanceOf(AxiosError)
    expect(handler).not.toHaveBeenCalled()
  })

  it('un 403 avec un code inconnu ne déclenche rien', async () => {
    const handler = listen()
    const body = { detail: { code: 'AUTRE_CHOSE', message: '…' } }
    await expect(get('/api/v1/recipes/', reply(403, body))).rejects.toBeInstanceOf(AxiosError)
    expect(handler).not.toHaveBeenCalled()
  })

  it.each([404, 422, 500])('un %i ne concerne pas l’authentification', async (status) => {
    const handler = listen()
    await expect(get('/api/v1/recipes/', reply(status))).rejects.toBeInstanceOf(AxiosError)
    expect(handler).not.toHaveBeenCalled()
  })

  it('une panne réseau (aucune réponse) ne déclenche rien', async () => {
    const handler = listen()
    await expect(get('/api/v1/recipes/', networkDown())).rejects.toBeInstanceOf(AxiosError)
    expect(handler).not.toHaveBeenCalled()
  })

  it('une réponse correcte passe telle quelle', async () => {
    const handler = listen()
    const response = await get('/api/v1/recipes/', reply(200, [{ id: 1 }]))
    expect(response.data).toEqual([{ id: 1 }])
    expect(handler).not.toHaveBeenCalled()
  })

  it('sans contexte abonné (boîte aux lettres vide), l’erreur est simplement relayée', async () => {
    await expect(get('/api/v1/recipes/', reply(401))).rejects.toBeInstanceOf(AxiosError)
  })
})

describe('errorMessage : un message lisible à partir d’une erreur', () => {
  function errorWith(status, data) {
    return { response: { status, data } }
  }

  it('reprend le texte métier du serveur (detail en texte)', () => {
    expect(errorMessage(errorWith(403, { detail: 'Vous ne pouvez pas publier pour ce groupe.' }))).toBe(
      'Vous ne pouvez pas publier pour ce groupe.',
    )
  })

  it('remplace une liste de validation Pydantic (422) par le message générique', () => {
    const pydantic = { detail: [{ loc: ['body', 'title'], msg: 'Field required' }] }
    expect(errorMessage(errorWith(422, pydantic))).toBe('Une erreur est survenue. Réessayez.')
  })

  it('traduit le 413 de Nginx (page HTML, sans detail)', () => {
    expect(errorMessage(errorWith(413, '<html>413 Request Entity Too Large</html>'))).toBe(
      'Fichier trop lourd : 25 Mo au plus.',
    )
  })

  it('sans réponse (réseau), utilise le message de repli fourni', () => {
    expect(errorMessage(new Error('Network Error'), 'Chargement impossible.')).toBe(
      'Chargement impossible.',
    )
  })
})

describe('isNotFoundError', () => {
  it('404 et 422 : rien à cette adresse', () => {
    expect(isNotFoundError({ response: { status: 404 } })).toBe(true)
    expect(isNotFoundError({ response: { status: 422 } })).toBe(true)
  })

  it('les autres erreurs, et l’absence de réponse (réseau), non', () => {
    expect(isNotFoundError({ response: { status: 403 } })).toBe(false)
    expect(isNotFoundError({ response: { status: 500 } })).toBe(false)
    expect(isNotFoundError(new Error('Network Error'))).toBe(false)
  })
})
