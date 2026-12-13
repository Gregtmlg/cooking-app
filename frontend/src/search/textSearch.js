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

// --- Suggestions du combobox (T5, décisions L5 et X3 du 12–13/12/2026) -------------------

// Les `limit` meilleures suggestions pour `query` : celles qui CONTIENNENT le texte tapé ;
// d'abord celles qui COMMENCENT par lui, puis ordre alphabétique français. Rien tant que
// rien n'est tapé (X2 : la liste s'ouvre au premier caractère).
export function suggest(options, query, limit = 8) {
  const q = normalizeText(query)
  if (q === '') return []
  return options
    .map((option) => ({ option, normalized: normalizeText(option) }))
    .filter(({ normalized }) => normalized.includes(q))
    .sort(
      (a, b) =>
        Number(b.normalized.startsWith(q)) - Number(a.normalized.startsWith(q)) ||
        a.option.localeCompare(b.option, 'fr'),
    )
    .slice(0, limit)
    .map(({ option }) => option)
}

// Où se trouve `query` dans `text`, en positions du texte ORIGINAL : [début, fin] ou null.
// Sert à mettre en gras la partie trouvée. Délicat : la forme normalisée n'a pas toujours
// la même longueur (« œ » → « oe ») ; on garde donc, pour chaque caractère normalisé, la
// position du caractère d'origine dont il vient.
export function matchRange(text, query) {
  const q = normalizeText(query)
  if (q === '') return null
  let normalized = ''
  const origin = [] // origin[i] = position dans `text` du i-ème caractère normalisé
  ;[...text].forEach((char, index) => {
    for (const piece of normalizeText(char) || '') {
      normalized += piece
      origin.push(index)
    }
  })
  const start = normalized.indexOf(q)
  if (start === -1) return null
  return [origin[start], origin[start + q.length - 1] + 1]
}
