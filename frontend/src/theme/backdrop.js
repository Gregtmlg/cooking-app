// src/theme/backdrop.js
// Fond des pages qui ont l'en-tête (relooking, décisions F1–F3 du 12/12/2026) : l'image
// d'accueil de chaque thème, derrière un voile de la couleur de fond (85 %, cf. Layout).
// Le front n'arbitre rien : la clé du thème vient du serveur (session.theme).
//
// Deux sortes de fond :
// - 'photo'  : une image ordinaire (Famille : l'image du hero ; ChuTeam : l'affiche de sa
//              vidéo). Ces fichiers ne sont NI dans le dépôt NI dans l'image Docker (D6-C) :
//              servis par Nginx aux seuls membres du groupe (C5). Seul un membre peut avoir
//              ce thème, donc le fond s'affiche toujours pour lui.
// - 'sketch' : le croquis neutre, en POCHOIR (mask-image) — la couleur vient de la palette.
//              Fichier fixe tiré de KitchenSketch.jsx : le composant animé pèse 500 Ko de JS,
//              le fichier est mis en cache par le navigateur après la première page.

import sketchUrl from '../assets/kitchen-sketch.svg?url'

// Adresses des visuels d'accueil, partagées avec les heros (une seule écriture).
export const FAMILLE_HERO_URL = '/themes/famille/hero.webp'
export const CHUTEAM_DIR = '/themes/chuteam/'
export const CHUTEAM_POSTER_URL = `${CHUTEAM_DIR}poster.webp`

const BACKDROPS = {
  famille: { kind: 'photo', url: FAMILLE_HERO_URL },
  chuteam: { kind: 'photo', url: CHUTEAM_POSTER_URL },
}

// Thème → fond. Neutre (null) ou thème sans visuel : le croquis.
export function backdropOf(themeKey) {
  return BACKDROPS[themeKey] ?? { kind: 'sketch', url: sketchUrl }
}
