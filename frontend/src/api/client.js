// src/api/client.js
// Instance Axios UNIQUE de l'application : tous les appels API passent par elle.
// Elle porte l'intercepteur qui détecte un changement d'état d'authentification
// côté serveur (session perdue, profil manquant, mot de passe à changer) et
// demande au contexte de se resynchroniser. Il ne navigue JAMAIS lui-même :
// ce sont les gardes de route qui décident où aller.

import axios from 'axios'

const api = axios.create({
  baseURL: '', // dev : proxy Vite ; prod : Nginx — même origine dans les deux cas
})

// Codes machine des 403 « état intermédiaire » — miroir de backend/app/api/deps.py.
// Un 403 sans l'un de ces codes (ex. compte partagé sur /change-password) est ignoré.
const STATE_CODES = ['PROFILE_REQUIRED', 'PASSWORD_CHANGE_REQUIRED']

// Requêtes dont le 401 ne signifie PAS « session perdue » :
// - login : mauvais identifiants → la page affiche son message ;
// - me    : c'est l'appel de resynchronisation lui-même → sinon boucle infinie.
const IGNORED_401 = ['/api/v1/auth/login', '/api/v1/auth/me']

// « Boîte aux lettres » : AuthProvider y dépose sa fonction refresh au démarrage.
// client.js n'a ainsi aucune dépendance vers React.
let onAuthStateChanged = null

export function setAuthStateChangedHandler(handler) {
  onAuthStateChanged = handler
}

// Cette erreur signale-t-elle que l'état d'authentification a changé ?
function signalsAuthChange(error) {
  const status = error.response?.status
  if (status === 401) {
    return !IGNORED_401.includes(error.config?.url)
  }
  if (status === 403) {
    return STATE_CODES.includes(error.response.data?.detail?.code)
  }
  return false
}

api.interceptors.response.use(
  // Réponse OK : on la laisse passer telle quelle.
  (response) => response,
  // Réponse en erreur : on prévient le contexte si besoin, puis on RE-LANCE l'erreur
  // pour que la page appelante la reçoive quand même (arrêt du chargement, message…).
  (error) => {
    if (onAuthStateChanged && signalsAuthChange(error)) {
      onAuthStateChanged()
    }
    return Promise.reject(error)
  },
)

export default api

// Envoi d'UN fichier (champ « file ») en « multipart » (FormData), avec suivi de l'envoi
// (T4d). Axios pose lui-même l'en-tête Content-Type et sa frontière. onProgress(0–1) nourrit
// la barre de progression. Partagé par l'image de recette et les photos de profil.
export async function putFile(url, file, onProgress) {
  const body = new FormData()
  body.append('file', file)
  const response = await api.put(url, body, {
    onUploadProgress: (event) => {
      if (onProgress && event.total) onProgress(event.loaded / event.total)
    },
  })
  return response.data
}
// Message lisible pour l'utilisateur à partir d'une erreur Axios.
// Le backend renvoie `detail` sous forme de TEXTE pour ses erreurs métier
// (403 « Vous ne pouvez pas publier pour… », 404, 422 groupe inconnu).
// Les 422 de validation Pydantic renvoient une LISTE d'objets, et les 403 d'état
// un objet {code, message} (gérés par l'intercepteur) → message générique.
// Exception : un 413 renvoyé par NGINX (corps trop gros, avant même le backend) arrive en
// HTML, sans `detail` — on le traduit ici, une fois pour toutes les pages.
export function errorMessage(err, fallback = 'Une erreur est survenue. Réessayez.') {
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (err.response?.status === 413) return 'Fichier trop lourd : 25 Mo au plus.'
  return fallback
}

// « Il n'y a rien à cette adresse » (R4b) — pour afficher la page « introuvable » :
//   - 404 : recette supprimée, ou invisible pour ce profil (le serveur ne distingue pas,
//           exprès : il ne révèle pas qu'une recette existe) ;
//   - 422 : identifiant qui n'est pas un nombre (« /recipes/abc »), refusé par FastAPI.
// À n'utiliser que pour une requête qui LIT une ressource désignée par l'adresse : ailleurs,
// un 422 veut dire « formulaire invalide ».
export function isNotFoundError(err) {
  const status = err.response?.status
  return status === 404 || status === 422
}
