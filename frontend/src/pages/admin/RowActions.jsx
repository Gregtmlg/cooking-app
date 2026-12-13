// src/pages/admin/RowActions.jsx
// Les boutons d'action d'une ligne de tableau de l'admin (R4c, décisions P2-a, C2, C5).
//   - Grand écran : les boutons, à leur place dans la ligne, comme avant.
//   - Sous 1 100 px, le tableau est présenté en CARTES (Admin.module.css) ; les actions
//     sont alors repliées derrière un bouton « Actions » qui les déplie (aria-expanded,
//     même modèle que le menu de l'avatar). Chaque carte se déplie indépendamment.
//
// Pourquoi du JS et pas seulement du CSS : un bouton « Actions » caché par le CSS sur
// grand écran resterait dans la page (et dans les tests de caractérisation, qui comptent
// les boutons d'une ligne). Ici, il n'existe que lorsqu'il sert.
//
// Le seuil est écrit DEUX fois — ici et dans Admin.module.css (@media) — le CSS ne
// pouvant pas lire une constante JS. Les deux doivent rester égaux.

import { useId, useState } from 'react'
import useMediaQuery from '../../components/useMediaQuery'
import styles from './Admin.module.css'

export const ADMIN_CARDS_QUERY = '(max-width: 1099.98px)'

export default function RowActions({ label, children }) {
  const cards = useMediaQuery(ADMIN_CARDS_QUERY)
  const [open, setOpen] = useState(false)
  const listId = useId()

  if (!cards) return <span className={styles.rowActions}>{children}</span>

  return (
    <>
      {/* Nom accessible « Actions : Raglem » (il contient le texte visible « Actions ») :
          dans la liste des boutons d'un lecteur d'écran, on sait de quelle carte il s'agit. */}
      <button
        type="button"
        className={styles.actionsToggle}
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Actions : ${label}`}
        onClick={() => setOpen((value) => !value)}
      >
        Actions
        <span className={styles.chevron} aria-hidden="true">
          {open ? '▴' : '▾'}
        </span>
      </button>
      <span id={listId} className={styles.rowActionsStacked} hidden={!open}>
        {children}
      </span>
    </>
  )
}
