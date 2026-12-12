// src/search/textSearch.js
// Recherche de texte côté navigateur (relooking R2, décisions L4 et L5 du 12/12/2026).
// MÉCANISME PROVISOIRE ASSUMÉ (§7.3) : l'épopée B (v2) le remplacera par la recherche
// serveur (PostgreSQL : full-text + unaccent). On ne filtre que ce qui est déjà chargé,
// donc déjà autorisé par le serveur : aucun risque de fuite.
//
// Même règle pour la barre de recherche (R2) et pour les suggestions du combobox (T5) :
// la casse, les accents et les ligatures « œ » / « æ » ne comptent pas.

// Ligatures : Unicode ne les décompose PAS (« œ » n'est pas « o » + accent). Sans cette
// table, « boeuf » ne trouverait jamais « Bœuf bourguignon ».
const LIGATURES = { œ: 'oe', æ: 'ae', ß: 'ss' }

// Forme comparable d'un texte : minuscules, sans accents, ligatures dépliées, espaces
// simplifiés. « Crêpes  de la CHANDELEUR » → « crepes de la chandeleur ».
export function normalizeText(text) {
  return (text ?? '')
    .toLowerCase()
    .normalize('NFD') // « é » → « e » + accent combinant…
    .replace(/\p{Mark}/gu, '') // …puis on retire les signes combinants
    .replace(/[œæß]/g, (letter) => LIGATURES[letter])
    .replace(/\s+/g, ' ')
    .trim()
}

// Le texte contient-il CHAQUE mot de la recherche, dans n'importe quel ordre ?
// « bourguignon boeuf » trouve « Bœuf bourguignon » ; une recherche vide trouve tout.
export function matchesSearch(text, query) {
  const haystack = normalizeText(text)
  return normalizeText(query)
    .split(' ')
    .every((word) => haystack.includes(word))
}
