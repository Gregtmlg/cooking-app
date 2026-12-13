// src/recipes/servings.js
// Adapter les quantités au nombre de personnes (R4b, 13/12/2026). Tout se calcule ici, dans
// le navigateur : c'est un réglage d'AFFICHAGE, rien n'est envoyé ni enregistré. Fonctions
// pures (aucun état, aucun DOM) : testées seules, comme recipes/steps.js.

export const MIN_SERVINGS = 1
export const MAX_SERVINGS = 50

const frenchNumber = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 })

// Règle de 3. Une quantité absente (« bouquet garni ») reste absente.
export function scaleQuantity(quantity, fromServings, toServings) {
  if (quantity === null || quantity === undefined) return null
  return (quantity * toServings) / fromServings
}

// Arrondi d'une quantité RECALCULÉE (décision Q2) :
//   - en dessous de 10 : une décimale au plus (1,5 œuf, 0,5 c. à soupe) ;
//   - de 10 à 100     : un entier (13,3 cl → 13 cl) ;
//   - à partir de 100 : au multiple de 5 le plus proche (333 g → 335 g).
// Une toute petite quantité ne devient jamais « 0 » : deux décimales dans ce cas.
export function roundQuantity(value) {
  if (value >= 100) return Math.round(value / 5) * 5
  if (value >= 10) return Math.round(value)
  const oneDecimal = Math.round(value * 10) / 10
  if (oneDecimal === 0 && value > 0) return Math.round(value * 100) / 100
  return oneDecimal
}

// Écriture à la française : virgule décimale (1,2 kg).
export function formatQuantity(value) {
  return frenchNumber.format(value)
}

// La quantité à afficher. Au nombre de personnes d'origine, la quantité saisie est
// montrée telle quelle (pas d'arrondi : ce serait modifier la recette).
export function displayQuantity(quantity, fromServings, toServings) {
  if (quantity === null || quantity === undefined) return null
  if (!fromServings || toServings === fromServings) return formatQuantity(quantity)
  return formatQuantity(roundQuantity(scaleQuantity(quantity, fromServings, toServings)))
}

export function personsLabel(count) {
  return count > 1 ? `${count} personnes` : `${count} personne`
}
