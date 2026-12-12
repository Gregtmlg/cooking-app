// src/components/ThemeSelect.jsx
// Choix du thème pour un profil MULTI-GROUPES (décision J6, 22/10/2026). Depuis le
// relooking (R1), il vit sur la page « Mon profil », qui ne l'affiche qu'avec au moins
// deux thèmes possibles. Les options et le thème actif viennent du serveur ; ce composant
// ne décide rien.

import { useState } from 'react'
import { errorMessage } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { brandOf } from '../theme/theme'
import styles from './ThemeSelect.module.css'

export default function ThemeSelect({ id }) {
  const { theme, themeOptions, chooseTheme } = useAuth()
  const [error, setError] = useState(null)

  async function handleChange(e) {
    setError(null)
    try {
      await chooseTheme(e.target.value) // la session relue applique palette et fond
    } catch (err) {
      setError(errorMessage(err, "Le thème n'a pas pu être changé. Réessayez."))
    }
  }

  return (
    <div>
      <label className={styles.label} htmlFor={id}>
        Thème de l'application
      </label>
      <select id={id} className={styles.select} value={theme?.slug ?? ''} onChange={handleChange}>
        {themeOptions.map((option) => (
          <option key={option.slug} value={option.slug}>
            {brandOf(option)}
          </option>
        ))}
      </select>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
