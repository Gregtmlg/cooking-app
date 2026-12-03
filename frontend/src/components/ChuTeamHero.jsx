// src/components/ChuTeamHero.jsx
// Hero du thème ChuTeam : une courte vidéo (5 s, muette) — la table vide, la bande arrive et
// finit en photo de groupe. Jouée UNE fois (C1), puis figée sur sa dernière image ; l'affiche
// (poster.webp) EST cette dernière image : elle sert d'état final et de repli.
//
// Fichiers hors dépôt et hors image Docker (D6), réservés aux MEMBRES du groupe (C5) :
// - prod : /srv/data/cooking/themes/chuteam/{hero.webm, hero.mp4, poster.webp}, servis par
//   Nginx après vérification par le backend (auth_request → /api/v1/themes/chuteam/access) ;
// - dev  : frontend/public/themes/chuteam/, ignoré par Git et par Docker.

import { useEffect, useRef, useState } from 'react'
import { hasPlayedThisTab, markPlayedThisTab } from '../theme/playOnce'
import styles from './ChuTeamHero.module.css'

const BASE = '/themes/chuteam/'
const PLAYED_KEY = 'cooking:hero-chuteam-played'

function prefersReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

function ChuTeamHero() {
  // 'video' : on tente la lecture ; 'poster' : image fixe ; 'none' : rien (fond du thème).
  // Décidé au montage : mouvement réduit ou déjà vue dans cet onglet → directement l'affiche.
  const [mode, setMode] = useState(() =>
    prefersReducedMotion() || hasPlayedThisTab(PLAYED_KEY) ? 'poster' : 'video',
  )
  // La vidéo reste invisible jusqu'à sa première image réellement jouée : pas de cadre noir.
  const [playing, setPlaying] = useState(false)
  const videoRef = useRef(null)

  // Lancer la lecture nous-mêmes, pour SAVOIR si elle est refusée : play() renvoie une
  // promesse, rejetée par la politique de lecture automatique (iOS en économie d'énergie…).
  // Refus → l'affiche. setState seulement dans le rappel, avec le drapeau `ignore` habituel.
  useEffect(() => {
    if (mode !== 'video') return undefined
    let ignore = false
    videoRef.current?.play().catch(() => {
      if (!ignore) setMode('poster')
    })
    return () => {
      ignore = true
    }
  }, [mode])

  if (mode === 'none') return null

  if (mode === 'poster') {
    // Affiche refusée ou absente (401/403/404) : on n'affiche rien, le menu reste utilisable.
    return (
      <img
        src={`${BASE}poster.webp`}
        alt=""
        className={`${styles.hero} ${styles.shown}`}
        onError={() => setMode('none')}
      />
    )
  }

  return (
    <video
      ref={videoRef}
      className={`${styles.hero} ${playing ? styles.shown : ''}`}
      // muted : condition de toute lecture automatique (le fichier n'a pas de son de toute façon).
      // playsInline : sur iPhone, lire dans la page et non en plein écran.
      muted
      playsInline
      preload="auto"
      disablePictureInPicture
      aria-hidden="true" // décoratif
      onPlaying={() => setPlaying(true)}
      // Pas de boucle : la vidéo s'arrête sur sa dernière image (≤ 5 s → pas de bouton pause requis).
      // Drapeau écrit à la FIN : quitter l'accueil avant = vidéo rejouée au prochain passage.
      onEnded={() => markPlayedThisTab(PLAYED_KEY)}
    >
      {/* Le navigateur prend la première source qu'il sait lire : WebM (plus léger), sinon MP4. */}
      <source src={`${BASE}hero.webm`} type="video/webm" />
      {/* Si la dernière source échoue (refus, absente…), aucune n'est lisible : l'affiche. */}
      <source src={`${BASE}hero.mp4`} type="video/mp4" onError={() => setMode('poster')} />
    </video>
  )
}

export default ChuTeamHero
