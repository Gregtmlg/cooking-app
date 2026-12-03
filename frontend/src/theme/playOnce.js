// src/theme/playOnce.js
// « Une animation d'accueil par onglet » (décisions D3 Famille / C2 ChuTeam, 03/12/2026).
// sessionStorage appartient à l'ONGLET et s'efface à sa fermeture (≠ localStorage, durable ;
// ≠ la session de connexion). Partagé par les heros pour que la règle n'existe qu'une fois.
//
// Certains navigateurs refusent l'accès au stockage (Safari privé, réglages stricts) :
// on rejoue alors l'animation plutôt que de planter.

export function hasPlayedThisTab(key) {
  try {
    return window.sessionStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

export function markPlayedThisTab(key) {
  try {
    window.sessionStorage.setItem(key, '1')
  } catch {
    // stockage indisponible : l'animation sera rejouée, sans gravité
  }
}
