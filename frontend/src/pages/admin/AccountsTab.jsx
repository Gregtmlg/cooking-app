// src/pages/admin/AccountsTab.jsx
// Comptes. Les boutons ne recalculent AUCUNE règle de droit : ils lisent des champs
// fournis par le serveur (is_system, is_active) ; les refus (anti-verrouillage,
// mot de passe provisoire…) viennent du serveur et s'affichent dans le dialogue.
//
// R4c : sous 1 100 px, le tableau est présenté en cartes par le CSS. Les rôles ARIA sont
// écrits en clair (table, row, cell…) : Safari cesse sinon d'annoncer un tableau dont le
// CSS change l'affichage. `data-label` donne au CSS le nom de la colonne à afficher dans
// la carte ; les classes `cell…` y placent chaque cellule (titre, infos, actions).

import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import {
  AddProfileDialog,
  CreateAccountDialog,
  DeactivateAccountDialog,
  PurgeAccountDialog,
  ResetPasswordDialog,
} from './AccountDialogs'
import { AccountBadges } from './Badges'
import { formatDate } from './format'
import RowActions from './RowActions'
import styles from './Admin.module.css'

const DIALOGS = {
  reset: ResetPasswordDialog,
  addProfile: AddProfileDialog,
  deactivate: DeactivateAccountDialog,
  purge: PurgeAccountDialog,
}

export default function AccountsTab() {
  const { inventory } = useOutletContext()
  // Quel dialogue est ouvert, et sur QUEL compte : c'est l'onglet qui le sait.
  // null = aucun ; { kind: 'create' } ; { kind: 'reset', account } …
  const [dialog, setDialog] = useState(null)
  const close = () => setDialog(null)
  const OpenDialog = dialog && dialog.kind !== 'create' ? DIALOGS[dialog.kind] : null

  return (
    <div>
      <div className={styles.toolbar}>
        <button type="button" className={styles.primaryButton} onClick={() => setDialog({ kind: 'create' })}>
          Créer un compte
        </button>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table} role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader">#</th>
              <th role="columnheader">Identifiant</th>
              <th role="columnheader">État</th>
              <th role="columnheader">Profils actifs</th>
              <th role="columnheader">Sessions</th>
              <th role="columnheader">Créé le</th>
              <th role="columnheader">Actions</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {inventory.accounts.map((account) => (
              <tr key={account.id} role="row" className={account.is_system ? styles.muted : undefined}>
                <td role="cell" className={styles.cellId}>{account.id}</td>
                <td role="cell" className={styles.cellTitle}>{account.username}</td>
                <td role="cell" className={styles.cellBadges}><AccountBadges account={account} /></td>
                <td role="cell" className={styles.cellMeta} data-label="Profils actifs">
                  {account.profiles.filter((p) => !p.deactivated_at).length} / {account.profiles.length}
                </td>
                <td role="cell" className={styles.cellMeta} data-label="Sessions">{account.active_sessions}</td>
                <td role="cell" className={styles.cellMeta} data-label="Créé le">{formatDate(account.created_at)}</td>
                <td role="cell" className={styles.cellActions}>
                  {/* Compte Système : aucune action (drapeau fourni par le serveur) — donc
                      pas non plus de bouton « Actions » sur sa carte. */}
                  {!account.is_system && (
                    <RowActions label={account.username}>
                      <button type="button" className={styles.actionButton} onClick={() => setDialog({ kind: 'reset', account })}>
                        Réinitialiser le mot de passe
                      </button>
                      <button type="button" className={styles.actionButton} onClick={() => setDialog({ kind: 'addProfile', account })}>
                        Ajouter un profil
                      </button>
                      {account.is_active ? (
                        <button type="button" className={styles.actionButton} onClick={() => setDialog({ kind: 'deactivate', account })}>
                          Désactiver
                        </button>
                      ) : (
                        // Purge réservée aux comptes inactifs (le serveur l'exige — 409 sinon).
                        <button type="button" className={styles.dangerButton} onClick={() => setDialog({ kind: 'purge', account })}>
                          Purger
                        </button>
                      )}
                    </RowActions>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {dialog?.kind === 'create' && <CreateAccountDialog onClose={close} />}
      {OpenDialog && <OpenDialog account={dialog.account} onClose={close} />}
    </div>
  )
}
