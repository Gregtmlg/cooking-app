// src/pages/admin/GroupDialogs.jsx
// Création d'un groupe (13/12/2026, décisions GR1–GR7). Un dialogue de CONFIRMATION
// (GR6) : sans renommage ni suppression (GR1), une faute de frappe resterait définitive,
// d'où le nom ET l'identifiant relus avant de valider.

import { useState } from 'react'
import { createGroup } from '../../api/admin'
import ActionDialog from './ActionDialog'
import { groupSlugPreview } from './format'
import styles from './Admin.module.css'

// Même borne que le serveur (MAX_GROUP_NAME_LENGTH) : un confort de saisie ; le serveur
// la revérifie et refuse au-delà.
const MAX_NAME_LENGTH = 50

export function CreateGroupDialog({ onClose }) {
  const [name, setName] = useState('')
  const slug = groupSlugPreview(name)

  return (
    <ActionDialog
      title="Créer un groupe"
      submitLabel="Créer le groupe"
      canSubmit={slug !== ''}
      run={async () => {
        const group = await createGroup(name)
        return `Groupe « ${group.name} » créé (identifiant « ${group.slug} »). Ajoutez ses membres sur sa carte.`
      }}
      onClose={onClose}
    >
      <div>
        <label htmlFor="new-group-name">Nom du groupe</label>
        <input
          id="new-group-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          required
          autoFocus
        />
        <p className={styles.hint} aria-live="polite">
          Identifiant : {slug ? <strong>{slug}</strong> : '—'}
        </p>
      </div>
      <p className={styles.hint}>
        Le nom et l'identifiant ne pourront plus être changés. Le groupe naît vide et sans
        thème : ajoutez ensuite ses membres sur sa carte.
      </p>
    </ActionDialog>
  )
}
