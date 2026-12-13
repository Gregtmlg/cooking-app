// src/components/ServingsStepper.jsx
// Réglage du nombre de personnes sur la page recette (R4b, décisions Q1 et Q3) : « − » et
// « + » autour du nombre plutôt qu'un champ à remplir (gros boutons, pas de clavier à
// ouvrir sur téléphone). Composant CONTRÔLÉ : la page garde la valeur et recalcule les
// quantités (recipes/servings.js).

import { MAX_SERVINGS, MIN_SERVINGS, personsLabel } from '../recipes/servings'
import styles from './ServingsStepper.module.css'

export default function ServingsStepper({ value, original, onChange }) {
  return (
    <div className={styles.wrap}>
      <div className={styles.stepper} role="group" aria-label="Nombre de personnes">
        <button
          type="button"
          className={styles.step}
          aria-label="Une personne de moins"
          disabled={value <= MIN_SERVINGS}
          onClick={() => onChange(value - 1)}
        >
          −
        </button>
        {/* role="status" : le nouveau nombre est annoncé par les lecteurs d'écran. */}
        <span className={styles.value} role="status">
          {personsLabel(value)}
        </span>
        <button
          type="button"
          className={styles.step}
          aria-label="Une personne de plus"
          disabled={value >= MAX_SERVINGS}
          onClick={() => onChange(value + 1)}
        >
          +
        </button>
      </div>
      {/* Q3 : le rappel n'apparaît qu'une fois le nombre changé. */}
      {value !== original && (
        <p className={styles.reminder}>
          Recette prévue pour {personsLabel(original)} ·{' '}
          <button type="button" className={styles.reset} onClick={() => onChange(original)}>
            revenir à {original}
          </button>
        </p>
      )}
    </div>
  )
}
