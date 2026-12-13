// src/components/Combobox.jsx
// Champ de saisie avec suggestions (tâche 5, décisions L5 et X1–X3 du 12–13/12/2026).
// Remplace la liste native <datalist>, dont l'apparence et le filtrage échappent à
// l'application (accents, « œ »), et qui s'affiche à peine sur iPhone.
//
// Modèle ARIA « combobox » (liste de suggestions), que les lecteurs d'écran connaissent :
//   - le champ : role="combobox", aria-expanded (liste ouverte ?), aria-controls (laquelle) ;
//   - la liste : role="listbox", chaque suggestion role="option" ;
//   - le CURSEUR RESTE DANS LE CHAMP : la suggestion en surbrillance est seulement désignée
//     (aria-activedescendant), on peut continuer à taper à tout moment.
// Clavier : ↓ / ↑ parcourent (en boucle), Entrée choisit, Échap ferme, Tab sort.
//
// Composant CONTRÔLÉ (comme AudienceSelect, ImageField) : `value` est le texte du champ,
// `onChange(texte)` signale chaque changement — frappe ou choix d'une suggestion. La saisie
// libre reste permise : une suggestion n'est qu'une aide.
// Les autres props (name, placeholder, aria-label, aria-describedby…) vont au <input>.

import { useId, useState } from 'react'
import { matchRange, suggest } from '../search/textSearch'
import styles from './Combobox.module.css'

// Les options sont stockées en minuscules (ingrédients) : on les affiche avec une majuscule.
const display = (option) => option.charAt(0).toUpperCase() + option.slice(1)

export default function Combobox({ value, onChange, options, className, ...inputProps }) {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1) // suggestion en surbrillance (-1 : aucune)

  const suggestions = open ? suggest(options, value) : []
  const expanded = suggestions.length > 0
  const optionId = (index) => `${listId}-option-${index}`

  function choose(index) {
    onChange(display(suggestions[index]))
    setOpen(false)
    setActive(-1)
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault() // pas de déplacement du curseur dans le texte
      const list = expanded ? suggestions : suggest(options, value)
      if (list.length === 0) return
      setOpen(true)
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((current) => (current === -1 && step === -1 ? list.length - 1 : (current + step + list.length) % list.length))
    } else if (event.key === 'Enter' && expanded && active >= 0) {
      event.preventDefault() // Entrée choisit la suggestion, n'envoie pas le formulaire
      choose(active)
    } else if (event.key === 'Escape' && expanded) {
      event.preventDefault()
      setOpen(false)
      setActive(-1)
    }
  }

  return (
    <div className={`${styles.wrapper} ${className ?? ''}`}>
      <input
        {...inputProps}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
        autoComplete="off"
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
          setOpen(true) // X2 : la liste s'ouvre dès le premier caractère tapé
          setActive(-1)
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          setOpen(false)
          setActive(-1)
        }}
      />
      {/* La liste existe toujours (aria-controls doit désigner un élément présent) ;
          elle n'est affichée que s'il y a des suggestions. */}
      <ul
        id={listId}
        role="listbox"
        className={styles.list}
        hidden={!expanded}
        // Empêche le champ de perdre le focus quand on clique ou touche une suggestion :
        // sinon la liste se fermerait (onBlur) AVANT que le clic soit pris en compte.
        onMouseDown={(event) => event.preventDefault()}
      >
        {suggestions.map((option, index) => (
          <li
            key={option}
            id={optionId(index)}
            role="option"
            aria-selected={index === active}
            className={index === active ? `${styles.option} ${styles.active}` : styles.option}
            onClick={() => choose(index)}
          >
            {/* Un <span> : la suggestion est un conteneur flex, qui supprimerait les espaces
                au bord du texte en gras (« Compote de pommes » deviendrait « Compote depommes »). */}
            <span>
              <Highlighted text={display(option)} query={value} />
            </span>
          </li>
        ))}
      </ul>
      {/* Annonce discrète du nombre de suggestions : complète aria-activedescendant, mal
          suivi par VoiceOver sur iPhone. */}
      <span className={styles.srOnly} role="status">
        {expanded ? `${suggestions.length} suggestion${suggestions.length > 1 ? 's' : ''}` : ''}
      </span>
    </div>
  )
}

// La partie trouvée en gras (X3).
function Highlighted({ text, query }) {
  const range = matchRange(text, query)
  if (!range) return text
  const [start, end] = range
  return (
    <>
      {text.slice(0, start)}
      <b className={styles.match}>{text.slice(start, end)}</b>
      {text.slice(end)}
    </>
  )
}
