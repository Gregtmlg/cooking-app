// src/components/SubmitStatus.jsx
// Étape d'un envoi en cours (« Envoi de l'image… 42 % »), sous le bouton d'un formulaire.
// step = { label, progress } — progress entre 0 et 1, ou null quand on ne sait pas mesurer.
// role="status" : un lecteur d'écran annonce le changement d'étape sans voler le focus.

import styles from './SubmitStatus.module.css'

export default function SubmitStatus({ step }) {
  if (!step) return null
  const percent = step.progress == null ? null : Math.round(step.progress * 100)
  return (
    <p className={styles.status} role="status">
      <span>{step.label}</span>
      {percent != null && (
        <>
          <progress className={styles.bar} value={percent} max="100" />
          <span>{percent} %</span>
        </>
      )}
    </p>
  )
}
