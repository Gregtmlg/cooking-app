// src/pages/admin/ProfilesTab.jsx
// Tous les profils, à plat. Désactiver / réactiver / purger : seuls les profils portent
// un état (J5a) — c'est aussi ici qu'on « réactive un compte » (décision E2).
// Photos (T4d J4b) : l'admin voit toutes les photos (P2), les change et les retire.
// R4c : en cartes sous 1 100 px — rôles ARIA explicites et classes `cell…` (cf. AccountsTab).

import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import Avatar from '../../components/Avatar'
import { Badge, ProfileBadge } from './Badges'
import { formatDate, groupNames } from './format'
import RowActions from './RowActions'
import {
  DeactivateProfileDialog,
  ProfilePhotoDialog,
  PurgeProfileDialog,
  ReactivateProfileDialog,
  RemoveProfilePhotoDialog,
} from './ProfileDialogs'
import styles from './Admin.module.css'

const DIALOGS = {
  deactivate: DeactivateProfileDialog,
  reactivate: ReactivateProfileDialog,
  purge: PurgeProfileDialog,
  photo: ProfilePhotoDialog,
  removePhoto: RemoveProfilePhotoDialog,
}

export default function ProfilesTab() {
  const { inventory } = useOutletContext()
  const [dialog, setDialog] = useState(null) // { kind, profile } ou null
  const close = () => setDialog(null)
  const OpenDialog = dialog ? DIALOGS[dialog.kind] : null

  // Aplatit comptes → profils en gardant le compte de chacun (simple mise en forme).
  const rows = inventory.accounts.flatMap((account) =>
    account.profiles.map((profile) => ({ account, profile })),
  )

  return (
    <div>
      <div className={styles.tableWrap}>
        <table className={styles.table} role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader">Photo</th>
              <th role="columnheader">#</th>
              <th role="columnheader">Nom</th>
              <th role="columnheader">Compte</th>
              <th role="columnheader">Groupes</th>
              <th role="columnheader">Thème</th>
              <th role="columnheader">État</th>
              <th role="columnheader">Actions</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {rows.map(({ account, profile }) => (
              <tr key={profile.id} role="row" className={account.is_system ? styles.muted : undefined}>
                <td role="cell" className={styles.cellPhoto}>
                  <Avatar name={profile.display_name} src={profile.thumbnail_url} size="sm" />
                </td>
                <td role="cell" className={styles.cellId}>{profile.id}</td>
                <td role="cell" className={styles.cellTitle}>{profile.display_name}</td>
                <td role="cell" className={styles.cellMeta} data-label="Compte">
                  {account.username}
                  {account.is_system && <> <Badge kind="system">Système</Badge></>}
                </td>
                <td role="cell" className={styles.cellMeta} data-label="Groupes">
                  {groupNames(profile.groups, inventory.groups)}
                </td>
                <td role="cell" className={styles.cellMeta} data-label="Thème">{profile.theme ?? 'neutre'}</td>
                <td role="cell" className={styles.cellBadges}>
                  <ProfileBadge profile={profile} />
                  {profile.deactivated_at && (
                    <span className={styles.meta}> depuis le {formatDate(profile.deactivated_at)}</span>
                  )}
                </td>
                <td role="cell" className={styles.cellActions}>
                  {!account.is_system && (
                    <RowActions label={profile.display_name}>
                      {profile.deactivated_at ? (
                        <>
                          <button type="button" className={styles.actionButton} onClick={() => setDialog({ kind: 'reactivate', profile })}>
                            Réactiver
                          </button>
                          <button type="button" className={styles.dangerButton} onClick={() => setDialog({ kind: 'purge', profile })}>
                            Purger
                          </button>
                        </>
                      ) : (
                        <button type="button" className={styles.actionButton} onClick={() => setDialog({ kind: 'deactivate', profile })}>
                          Désactiver
                        </button>
                      )}
                      <button type="button" className={styles.actionButton} onClick={() => setDialog({ kind: 'photo', profile })}>
                        {profile.photo_url ? 'Changer la photo' : 'Ajouter une photo'}
                      </button>
                      {profile.photo_url && (
                        <button type="button" className={styles.dangerButton} onClick={() => setDialog({ kind: 'removePhoto', profile })}>
                          Retirer la photo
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

      {OpenDialog && <OpenDialog profile={dialog.profile} onClose={close} />}
    </div>
  )
}
