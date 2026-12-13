// src/components/DurationField.jsx
// Une durée saisie en heures ET minutes (13/12/2026, D2). Composant CONTRÔLÉ : la valeur est
// { hours, minutes } (texte des deux champs) ; la conversion en minutes se fait à l'envoi
// (recipes/durations.js). Les deux champs ne se contrôlent pas l'un l'autre : « 1 h 120 min »
// est accepté et vaut 3 h.

import { useId } from 'react'
import styles from './DurationField.module.css'

export default function DurationField({ legend, name, value, onChange }) {
  const id = useId()
  const update = (part) => (event) => onChange({ ...value, [part]: event.target.value })

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.parts}>
        <div className={styles.part}>
          <input
            id={`${id}-hours`}
            type="number"
            name={`${name}_hours`}
            min="0"
            inputMode="numeric"
            value={value.hours}
            onChange={update('hours')}
          />
          <label htmlFor={`${id}-hours`} className={styles.unit}>
            heures
          </label>
        </div>
        <div className={styles.part}>
          <input
            id={`${id}-minutes`}
            type="number"
            name={`${name}_minutes`}
            min="0"
            inputMode="numeric"
            value={value.minutes}
            onChange={update('minutes')}
          />
          <label htmlFor={`${id}-minutes`} className={styles.unit}>
            minutes
          </label>
        </div>
      </div>
    </fieldset>
  )
}
