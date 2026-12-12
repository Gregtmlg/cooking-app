// src/components/pageWidth.js
// Largeur du contenu selon la page (décision du 12/12/2026, branche style/page-widths).
// Sur un grand écran, une seule largeur ne convient pas à tout :
//   - 'reading' : texte et formulaires — des lignes de longueur confortable (≈ 60 à 80
//                 caractères) ; au-delà, l'œil se perd en revenant à la ligne ;
//   - 'wide'    : la liste des recettes — la grille gagne des colonnes, avec une limite
//                 haute (sinon une dizaine de vignettes minuscules sur un écran 4K) ;
//   - 'full'    : l'administration — ses tableaux prennent toute la largeur, sans
//                 défilement horizontal sur ordinateur.
// Valeurs dans index.css (--width-reading, --width-wide). Sur téléphone, rien ne change :
// l'écran est plus étroit que toutes ces largeurs.
//
// La règle est écrite ICI, au même endroit pour toutes les pages (comme ROUTES) : même les
// états « Chargement… » et les messages d'erreur sont placés comme leur page.

import { matchPath } from 'react-router-dom'
import { ROUTES } from '../routes'

export function pageWidthFor(pathname) {
  if (matchPath({ path: ROUTES.admin, end: false }, pathname)) return 'full'
  if (matchPath(ROUTES.recipes, pathname)) return 'wide'
  return 'reading'
}
