// src/pages/admin/format.js
// Petites fonctions d'AFFICHAGE du back-office (aucune règle métier ici).

import { normalizeText } from '../../search/textSearch'

// Le backend stocke des dates naïves en UTC (dette notée en T4a J3) : sans « Z »,
// le navigateur les lirait comme une heure locale, avec une heure d'écart.
export function formatDate(iso) {
  if (!iso) return ''
  const hasZone = /[zZ]|[+-]\d\d:\d\d$/.test(iso)
  return new Date(hasZone ? iso : `${iso}Z`).toLocaleDateString('fr-FR')
}

// Nom lisible d'un groupe à partir de son slug (repli sur le slug s'il est inconnu).
export function groupNames(slugs, groups) {
  if (slugs.length === 0) return 'sans groupe'
  const bySlug = Object.fromEntries(groups.map((g) => [g.slug, g.name]))
  return slugs.map((slug) => bySlug[slug] ?? slug).join(', ')
}

// Message après une purge, à partir de la réponse du serveur (PurgeRead : des ids et
// des compteurs, aucun nom — le nom vient de ce que l'admin a sous les yeux).
// `mentionAccount` : faux pour la purge d'un compte (sa suppression va de soi).
export function purgeMessage(subject, result, mentionAccount = true) {
  const recipes = `${result.recipes_reassigned} recette(s) transférée(s) à Système`
  const account =
    mentionAccount && result.account_deleted ? ' Le compte, devenu vide, a été supprimé.' : ''
  return `${subject} purgé : ${recipes}.${account}`
}

// APERÇU de l'identifiant d'un nouveau groupe, montré dans le dialogue de création (GR6).
// Copie de group_service.group_slug (serveur) : minuscules, sans accents, ligatures
// dépliées (normalizeText), puis tout ce qui n'est pas [a-z0-9] devient un tiret.
// Le SERVEUR reste seul juge : c'est lui qui crée, refuse un doublon ou un nom réservé,
// et le message final affiche l'identifiant qu'IL a renvoyé. Les mêmes exemples sont
// testés des deux côtés (format.test.js, test_group_creation.py).
export function groupSlugPreview(name) {
  return normalizeText(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
