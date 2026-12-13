// src/test/viewport.js
// Largeur d'écran des tests (R4c). jsdom répond aux requêtes CSS (matchMedia) comme pour
// un écran de 1 024 px, sans moyen de la changer. Or l'admin change de présentation sous
// 1 100 px (cartes, bouton « Actions ») : un test doit pouvoir CHOISIR son écran.
//
//   - par défaut : 1 280 px, un écran d'ordinateur (remis à chaque test, cf. setup.js) ;
//   - setViewportWidth(390) : un téléphone, pour le test qui le demande.
//
// Seules les requêtes de LARGEUR sont simulées — « (max-width: …px) », « (min-width: …px) »,
// reliées par « and ». Les autres (prefers-reduced-motion…) restent celles de jsdom.
// Les changements en direct (rotation) ne sont pas simulés : on fixe la largeur AVANT
// d'afficher le composant.

export const DEFAULT_VIEWPORT_WIDTH = 1280

let width = DEFAULT_VIEWPORT_WIDTH

export function setViewportWidth(px) {
  width = px
}

const WIDTH_QUERY = /^\(\s*(min|max)-width\s*:\s*([\d.]+)px\s*\)$/

// true / false si la requête ne parle que de largeur ; null sinon (on laisse jsdom juger).
function matchesWidth(query) {
  const parts = query.split(/\s+and\s+/)
  const results = parts.map((part) => {
    const match = WIDTH_QUERY.exec(part.trim())
    if (!match) return null
    const limit = Number(match[2])
    return match[1] === 'min' ? width >= limit : width <= limit
  })
  return results.includes(null) ? null : results.every(Boolean)
}

export function installViewport() {
  const jsdomMatchMedia = window.matchMedia?.bind(window)
  window.matchMedia = (query) => {
    const matches = matchesWidth(query)
    if (matches === null && jsdomMatchMedia) return jsdomMatchMedia(query)
    return {
      matches: Boolean(matches),
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }
  }
}
