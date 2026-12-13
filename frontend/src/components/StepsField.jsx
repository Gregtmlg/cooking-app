// src/components/StepsField.jsx
// Les instructions d'une recette, saisies ÉTAPE PAR ÉTAPE (13/12/2026, décisions I1–I3).
// Composant CONTRÔLÉ : `value` est la liste des étapes (textes), `onChange(étapes)` signale
// chaque changement ; RecipeForm les recolle en un texte à l'envoi (une ligne par étape).
//
// Gestes de liste (comme une liste à puces dans un traitement de texte) :
//   - Entrée : coupe l'étape au curseur et ouvre une NOUVELLE étape juste dessous (I1) —
//     c'est aussi la façon d'insérer une étape oubliée au milieu (d'où pas de réordonnancement
//     en v1, I2) ;
//   - Retour arrière dans une étape VIDE : la supprime et revient à la précédente ;
//   - coller un texte de plusieurs lignes : une étape par ligne (numéros tapés retirés, I3).

import { useEffect, useRef } from 'react'
import { splitSteps } from '../recipes/steps'
import styles from './StepsField.module.css'

export default function StepsField({ value, onChange }) {
  const fields = useRef([]) // les <textarea>, par position
  // Où placer le curseur APRÈS le prochain affichage : { index, caret } ou null.
  // Une ref et non un état : poser le focus est un effet sur le DOM, pas une donnée affichée.
  const pendingFocus = useRef(null)

  useEffect(() => {
    if (!pendingFocus.current) return
    const { index, caret } = pendingFocus.current
    pendingFocus.current = null
    const field = fields.current[index]
    if (field) {
      field.focus()
      const position = caret === 'end' ? field.value.length : caret
      field.setSelectionRange(position, position)
    }
  })

  function update(steps, focus = null) {
    pendingFocus.current = focus
    onChange(steps.length > 0 ? steps : ['']) // toujours au moins une étape à remplir
  }

  function handleKeyDown(index, event) {
    const field = event.target
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault() // une étape ne contient jamais de saut de ligne
      const before = field.value.slice(0, field.selectionStart)
      const after = field.value.slice(field.selectionEnd)
      update(
        [...value.slice(0, index), before, after, ...value.slice(index + 1)],
        { index: index + 1, caret: 0 },
      )
    } else if (event.key === 'Backspace' && field.value === '' && value.length > 1) {
      event.preventDefault()
      update(
        value.filter((_, i) => i !== index),
        { index: Math.max(index - 1, 0), caret: 'end' },
      )
    }
  }

  function handlePaste(index, event) {
    const pasted = event.clipboardData.getData('text')
    if (!/\r?\n/.test(pasted)) return // une seule ligne : collage ordinaire
    event.preventDefault()
    const field = event.target
    const lines = splitSteps(pasted)
    if (lines.length === 0) return
    const before = field.value.slice(0, field.selectionStart)
    const after = field.value.slice(field.selectionEnd)
    const inserted = [...lines]
    inserted[0] = before + inserted[0]
    const lastIndex = inserted.length - 1
    const caret = inserted[lastIndex].length
    inserted[lastIndex] += after
    update(
      [...value.slice(0, index), ...inserted, ...value.slice(index + 1)],
      { index: index + lastIndex, caret },
    )
  }

  return (
    <div>
      <ol className={styles.list}>
        {value.map((step, index) => {
          const n = index + 1
          return (
            <li key={index} className={styles.step}>
              <span className={styles.number} aria-hidden="true">
                {n}
              </span>
              <textarea
                ref={(element) => {
                  fields.current[index] = element
                }}
                className={styles.text}
                rows={2}
                aria-label={`Étape ${n}`}
                value={step}
                placeholder={index === 0 ? 'Préchauffer le four à 180 °C' : ''}
                onChange={(event) =>
                  update(value.map((current, i) => (i === index ? event.target.value : current)))
                }
                onKeyDown={(event) => handleKeyDown(index, event)}
                onPaste={(event) => handlePaste(index, event)}
              />
              <button
                type="button"
                className={styles.remove}
                aria-label={`Supprimer l'étape ${n}`}
                onClick={() =>
                  update(value.filter((_, i) => i !== index), { index: Math.max(index - 1, 0), caret: 'end' })
                }
              >
                ×
              </button>
            </li>
          )
        })}
      </ol>
      <button
        type="button"
        className={styles.add}
        onClick={() => update([...value, ''], { index: value.length, caret: 0 })}
      >
        + Ajouter une étape
      </button>
      <p className={styles.hint}>Entrée : nouvelle étape. Coller un texte de plusieurs lignes : une étape par ligne.</p>
    </div>
  )
}
