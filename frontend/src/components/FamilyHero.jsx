// src/components/FamilyHero.jsx
// Hero du thème Famille : l'image couleur des graphistes, révélée par un « coup de gomme »
// (un trait SVG très épais qui se dessine) utilisé comme MASQUE.
//
// Pourquoi l'image est DANS le SVG (et pas une <img> sous un masque) : image et masque
// partagent le même repère (viewBox). Quand l'écran rogne l'image (mobile, « slice »),
// il rogne le masque exactement pareil : le coup de gomme reste aligné sur le dessin.
//
// L'image n'est NI dans le dépôt NI dans l'image Docker (décision D6, 03/12/2026) :
// - prod : déposée sur le serveur (/srv/data/cooking/themes/famille/), servie par Nginx
//   aux seuls visiteurs connectés (auth_request, cf. nginx.conf) ;
// - dev  : frontend/public/themes/famille/, ignoré par Git et par Docker.

import { useEffect, useState } from 'react'
import styles from './FamilyHero.module.css'

const IMAGE_URL = '/themes/famille/hero.webp'

// Dimensions de l'image livrée : le viewBox reprend exactement son repère.
const WIDTH = 2360
const HEIGHT = 1640

// « Une fois par onglet » (D3) : sessionStorage appartient à l'onglet et s'efface à sa fermeture.
const PLAYED_KEY = 'cooking:hero-famille-played'

// Certains navigateurs refusent l'accès au stockage (Safari privé, réglages stricts) :
// dans ce cas on rejoue l'animation plutôt que de planter.
function alreadyPlayed() {
  try {
    return window.sessionStorage.getItem(PLAYED_KEY) === '1'
  } catch {
    return false
  }
}

function markPlayed() {
  try {
    window.sessionStorage.setItem(PLAYED_KEY, '1')
  } catch {
    // stockage indisponible : l'animation sera rejouée, sans gravité
  }
}

// Le tracé de la gomme : des passes en DIAGONALE (du bas-gauche vers le haut-droit),
// ondulées et légèrement irrégulières, parcourues en serpentin du coin haut-gauche vers
// le coin bas-droit. Chaque passe déborde de l'image : ses extrémités (et les virages
// entre deux passes) tombent hors champ.
//
// « Aléatoire » mais REPRODUCTIBLE : un petit générateur pseudo-aléatoire à graine fixe
// donne toujours le même tracé — même rendu chez tout le monde, et plus facile à régler.
// Changer SEED = un autre tirage.
//
// Garantie de couverture (aucune bande non révélée à la fin) : l'écart maximal entre deux
// passes voisines — STEP + 2 × (JITTER + 0,75 × WOBBLE + dérive due à l'angle) — reste
// inférieur à l'épaisseur du trait (stroke-width dans le CSS, 380). Toucher à un réglage
// = refaire ce calcul.
// Réglage modifié : couverture vérifiée par comptage des pixels pour ce tirage ;
// à revérifier si SEED, WOBBLE ou STEP changent
const SEED = 20261203
const ANGLE = 35 // degrés au-dessus de l'horizontale
const ANGLE_JITTER = 1.5 // ± degrés par passe
const STEP = 160 // écart moyen entre deux passes
const JITTER = 20 // ± décalage de chaque passe
const WOBBLE = 300 // ± ondulation (points de contrôle des courbes)
const MARGIN = 120 // débord hors de l'image

// Générateur pseudo-aléatoire « mulberry32 » : renvoie une fonction qui donne un nombre
// dans [-1, 1] à chaque appel, toujours la même suite pour une même graine.
function seededRandom(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1
  }
}

// Portion de la droite (point c, direction d) comprise dans le rectangle agrandi :
// renvoie ses deux extrémités (méthode des « tranches », axe par axe).
function clipToFrame(c, d) {
  const lo = [-MARGIN, -MARGIN]
  const hi = [WIDTH + MARGIN, HEIGHT + MARGIN]
  let tMin = -Infinity
  let tMax = Infinity
  for (const k of [0, 1]) {
    const t1 = (lo[k] - c[k]) / d[k]
    const t2 = (hi[k] - c[k]) / d[k]
    tMin = Math.max(tMin, Math.min(t1, t2))
    tMax = Math.min(tMax, Math.max(t1, t2))
  }
  const at = (t) => [c[0] + t * d[0], c[1] + t * d[1]]
  return [at(tMin), at(tMax)]
}

function buildScribble() {
  const rand = seededRandom(SEED)
  const fmt = ([x, y]) => `${Math.round(x)} ${Math.round(y)}`
  const rad = (ANGLE * Math.PI) / 180
  // n : perpendiculaire aux passes ; on avance le long de n d'une passe à la suivante.
  const n = [Math.sin(rad), Math.cos(rad)]
  const corners = [
    [-MARGIN, -MARGIN],
    [WIDTH + MARGIN, -MARGIN],
    [-MARGIN, HEIGHT + MARGIN],
    [WIDTH + MARGIN, HEIGHT + MARGIN],
  ]
  const proj = corners.map(([x, y]) => x * n[0] + y * n[1])
  const vMin = Math.min(...proj)
  const vMax = Math.max(...proj)

  const parts = []
  for (let i = 0, v = vMin + STEP / 2; v < vMax; i += 1, v += STEP) {
    const a = ((ANGLE + rand() * ANGLE_JITTER) * Math.PI) / 180
    const d = [Math.cos(a), -Math.sin(a)] // vers le haut-droit
    const off = v + rand() * JITTER
    const c = [n[0] * off, n[1] * off]
    let [start, end] = clipToFrame(c, d)
    if (i % 2 === 1) [start, end] = [end, start] // serpentin : une passe sur deux à l'envers
    // Deux points de contrôle (au tiers et aux deux tiers) écartés au hasard de la droite :
    // la passe devient une courbe qui ondule.
    const ctrl = (f) => {
      const w = rand() * WOBBLE
      return [start[0] + (end[0] - start[0]) * f + n[0] * w, start[1] + (end[1] - start[1]) * f + n[1] * w]
    }
    parts.push(`${i === 0 ? 'M' : 'L'}${fmt(start)} C${fmt(ctrl(1 / 3))} ${fmt(ctrl(2 / 3))} ${fmt(end)}`)
  }
  return parts.join(' ')
}

const SCRIBBLE = buildScribble()

function FamilyHero() {
  // 'loading' → 'ready' (image reçue et décodée) | 'error' (introuvable, refusée, réseau).
  const [status, setStatus] = useState('loading')
  // Figé au montage : si le drapeau s'écrit pendant que la page est affichée,
  // l'image ne doit pas « sauter » à un autre état.
  const [shouldAnimate] = useState(() => !alreadyPlayed())

  // Attendre l'image SANS bloquer le rendu (Q4) : on la fait charger par le navigateur,
  // puis on écoute la réponse. ⚠️ React ne relaie pas l'événement `load` d'une balise
  // <image> SVG (constaté au test) : on précharge donc avec un objet Image classique ;
  // la balise <image> réutilise ensuite la copie déjà en cache.
  useEffect(() => {
    let ignore = false
    const img = new Image()
    img.src = IMAGE_URL
    img
      .decode() // résolue quand l'image est prête à être peinte ; rejetée si 401/404/réseau
      .then(() => {
        if (!ignore) setStatus('ready')
      })
      .catch(() => {
        if (!ignore) setStatus('error')
      })
    return () => {
      ignore = true // composant démonté avant la réponse : on ignore celle-ci
    }
  }, [])

  // Pas encore là, ou en erreur : on n'affiche rien, le fond du thème reste visible ;
  // titre et menu restent utilisables dans tous les cas.
  if (status !== 'ready') return null

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      // « slice » ⇔ object-fit: cover — remplit l'écran, rogne ce qui dépasse, centré.
      preserveAspectRatio="xMidYMid slice"
      className={styles.hero}
      aria-hidden="true" // décoratif : rien à lire pour un lecteur d'écran
    >
      <defs>
        {/* Masque : BLANC = visible, noir / vide = caché. */}
        <mask id="family-hero-gomme" maskUnits="userSpaceOnUse" x="0" y="0" width={WIDTH} height={HEIGHT}>
          <path
            d={SCRIBBLE}
            pathLength="1"
            className={`${styles.gomme} ${shouldAnimate ? styles.playing : ''}`}
            // Drapeau écrit à la FIN (Q5) : quitter l'accueil avant la fin = animation rejouée.
            onAnimationEnd={markPlayed}
          />
        </mask>
      </defs>
      <image href={IMAGE_URL} width={WIDTH} height={HEIGHT} mask="url(#family-hero-gomme)" />
    </svg>
  )
}

export default FamilyHero
