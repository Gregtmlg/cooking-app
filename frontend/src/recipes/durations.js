// src/recipes/durations.js
// Durées de préparation et de cuisson (13/12/2026, décisions D1–D3). La base ne stocke que
// des MINUTES : rien ne change côté serveur ni en base. Le formulaire offre deux champs
// (heures, minutes) et l'affichage passe en heures au-delà de 90 minutes. Fonctions pures,
// testées seules, comme steps.js et servings.js.

// D1 — jusqu'à 90 min : « 45 min », « 90 min » ; au-delà : « 1 h 31 », « 2 h », « 2 h 05 ».
// Rien à afficher (null) pour une durée absente, nulle ou négative (D3 : 0 = pas de durée).
export function formatDuration(minutes) {
  if (!Number.isFinite(minutes) || minutes <= 0) return null
  if (minutes <= 90) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, '0')}`
}

// Base → formulaire : 150 → { hours: '2', minutes: '30' } ; 45 → { hours: '', minutes: '45' } ;
// 180 → { hours: '3', minutes: '0' }. Chaînes : un <input> contrôlé n'accepte pas null.
export function splitMinutes(total) {
  if (!Number.isFinite(total) || total <= 0) return { hours: '', minutes: '' }
  const hours = Math.floor(total / 60)
  return { hours: hours > 0 ? String(hours) : '', minutes: String(total % 60) }
}

// Lecture d'un champ : vide ou illisible → 0 ; jamais négatif ; pas de décimale.
function wholeNumber(text) {
  const value = parseInt(text, 10)
  return Number.isFinite(value) && value > 0 ? value : 0
}

// Formulaire → base (D2, D3). Les deux champs s'ADDITIONNENT, sans se contrôler l'un
// l'autre : 1 h + 120 min = 180 min. Les deux vides, ou un total nul → null (pas de durée).
export function joinMinutes(hours, minutes) {
  const total = wholeNumber(hours) * 60 + wholeNumber(minutes)
  return total > 0 ? total : null
}
