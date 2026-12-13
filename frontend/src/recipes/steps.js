// src/recipes/steps.js
// Instructions d'une recette = une liste d'ÉTAPES (13/12/2026, décisions I1–I3).
// Rien ne change en base : la colonne `instructions` reste un texte, et la convention est
// « UNE LIGNE = UNE ÉTAPE ». Le formulaire découpe le texte en étapes et les recolle à
// l'enregistrement ; la page recette les affiche en liste numérotée. Une vraie table
// d'étapes ne servirait que si chaque étape portait ses propres données (minuterie,
// photo) : ce serait une migration additive, en v2.

// Numéro ou puce tapés à la main en début de ligne (« 1. », « 2) », « - », « • », « * ») :
// retirés, sinon l'affichage numéroté donnerait « 1. 1. Mélanger » (I3).
const LEADING_MARKER = /^(?:\d+\s*[.)]|[-•*])\s+/

// Texte → étapes : une par ligne non vide, sans espaces de bord ni numéro tapé à la main.
export function splitSteps(text) {
  return (text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim().replace(LEADING_MARKER, '').trim())
    .filter((line) => line !== '')
}

// Étapes → texte : une par ligne ; les étapes vides sont écartées. Une étape ne peut pas
// contenir de saut de ligne (il en ferait deux) : on les remplace par des espaces.
export function joinSteps(steps) {
  return steps
    .map((step) => step.replace(/\s*\r?\n\s*/g, ' ').trim())
    .filter((step) => step !== '')
    .join('\n')
}
