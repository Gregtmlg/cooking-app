// src/test/setup.js
// Exécuté avant CHAQUE fichier de test (vite.config.js → test.setupFiles).
// Il prépare le navigateur simulé (jsdom) et remet tout à zéro entre deux tests.

import '@testing-library/jest-dom/vitest' // ajoute toBeInTheDocument(), toHaveAttribute()…
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { DEFAULT_VIEWPORT_WIDTH, installViewport, setViewportWidth } from './viewport'

afterEach(() => {
  // Démonte ce que le test a affiché. Testing Library le fait seule… seulement quand les
  // fonctions de test sont des globales : on les importe explicitement, donc on le fait ici.
  cleanup()
  // Le stockage de l'onglet survivrait sinon d'un test à l'autre (playOnce des heros).
  window.sessionStorage.clear()
  window.localStorage.clear()
  // Un test qui a choisi un écran de téléphone ne le laisse pas au suivant.
  setViewportWidth(DEFAULT_VIEWPORT_WIDTH)
})

// Largeur d'écran choisie par les tests (ordinateur par défaut) : cf. viewport.js.
installViewport()

// --- Ce que jsdom ne sait pas faire -----------------------------------------------------------
// Doublures minimales, posées seulement si jsdom ne fournit pas la fonction (une version
// future pourrait l'apporter). Elles imitent le contrat, pas le rendu.

// <dialog> : jsdom connaît l'élément mais pas showModal() / close() (utilisés par Dialog.jsx).
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function close() {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
}

// Aperçu d'image (ImageField.jsx) : adresses blob: du navigateur.
if (!URL.createObjectURL) {
  URL.createObjectURL = () => 'blob:aperçu-de-test'
  URL.revokeObjectURL = () => {}
}

// Ramener un élément à l'écran (AdminPage : le bandeau de retour d'action). jsdom n'a pas
// de mise en page, donc pas de défilement : une doublure qui ne fait rien suffit.
if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = function scrollIntoView() {}
}
