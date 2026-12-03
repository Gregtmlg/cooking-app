// src/components/HomeHero.jsx
// Emplacement thémé de la page d'accueil (décision du 03/12/2026) : chaque thème a SON hero.
// Le front n'arbitre rien : le thème actif vient du serveur (theme_for → session.theme).
// Ce composant ne fait que traduire « clé de thème » → « composant à afficher ».
//
// Chargement À LA DEMANDE (React.lazy) : chaque hero est un fichier JS séparé dans le build,
// téléchargé seulement s'il est affiché. Un profil Famille ne télécharge donc jamais le
// croquis neutre (≈ 500 Ko), et inversement.

import { lazy, Suspense } from 'react'
import { useAuth } from '../auth/AuthContext'

const FamilyHero = lazy(() => import('./FamilyHero.jsx'))
const ChuTeamHero = lazy(() => import('./ChuTeamHero.jsx'))
const KitchenSketch = lazy(() => import('./KitchenSketch.jsx'))

// Thème → hero. Un thème absent de la table (neutre, futur groupe sans visuel) retombe
// sur le croquis. Ajouter le hero d'un nouveau groupe = une ligne ici.
const HEROES = {
  famille: FamilyHero,
  chuteam: ChuTeamHero,
}

function HomeHero() {
  const { theme } = useAuth()
  const Hero = HEROES[theme?.key] ?? KitchenSketch
  // fallback={null} : pendant le téléchargement, on voit le fond du thème (.hub).
  return (
    <Suspense fallback={null}>
      <Hero />
    </Suspense>
  )
}

export default HomeHero
