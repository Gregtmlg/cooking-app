// src/components/Avatar.jsx
// Le rond d'un profil (T4d J4b) : sa photo si le serveur a donné une adresse, sinon son
// INITIALE (décision R2). Un seul composant pour tous les endroits : « Qui cuisine ? »,
// l'en-tête, l'auteur d'une recette, « Mon profil » et l'admin.
//
// Le front ne décide pas qui voit quelle photo : le serveur envoie une adresse ou `null`
// (règle can_see_photo). Il ne construit jamais d'adresse lui-même.
//
// DÉCORATIF (aria-hidden, alt="") : le nom est toujours écrit à côté ; le lire deux fois
// n'apprendrait rien à un lecteur d'écran.
//
// Si l'image ne se charge pas (photo retirée entre-temps, réseau…), on retombe sur
// l'initiale. On retient l'adresse en échec, pas un simple booléen : une NOUVELLE adresse
// (nouvelle photo, `?v=` différent) est retentée d'elle-même, sans effet ni remise à zéro.

import { useState } from 'react'
import styles from './Avatar.module.css'

function initial(name) {
  return name?.trim().charAt(0).toUpperCase() || '?'
}

export default function Avatar({ name, src = null, size = 'md', className }) {
  const [failedSrc, setFailedSrc] = useState(null)
  const showPhoto = Boolean(src) && src !== failedSrc
  const classes = [styles.avatar, styles[size], className].filter(Boolean).join(' ')

  return (
    <span className={classes} aria-hidden="true">
      {showPhoto ? (
        <img className={styles.photo} src={src} alt="" onError={() => setFailedSrc(src)} />
      ) : (
        initial(name)
      )}
    </span>
  )
}
