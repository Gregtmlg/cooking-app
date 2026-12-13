// src/components/useMediaQuery.js
// Vrai quand l'écran correspond à la requête CSS donnée, et suivi en direct (rotation du
// téléphone, fenêtre redimensionnée). À réserver à ce que le CSS ne sait pas faire seul :
// ici, AJOUTER ou RETIRER un élément de la page (R4c : le bouton « Actions » des cartes
// de l'admin n'existe que sur petit écran). Pour l'apparence, une @media CSS suffit.
//
// useSyncExternalStore : la façon React de lire une source extérieure qui change (ici le
// navigateur) sans état à synchroniser à la main. Sans matchMedia (tests, jsdom) : faux.

import { useCallback, useSyncExternalStore } from 'react'

export default function useMediaQuery(query) {
  const subscribe = useCallback(
    (onChange) => {
      if (!window.matchMedia) return () => {}
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    [query],
  )
  const getSnapshot = () => window.matchMedia?.(query).matches ?? false
  return useSyncExternalStore(subscribe, getSnapshot, () => false)
}
