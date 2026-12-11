// src/pages/admin/ProfileDialogs.jsx
// Dialogues des actions sur les PROFILS (seuls les profils portent un état — J5a),
// et sur leur PHOTO (T4d J4b) : l'admin voit et contrôle toutes les photos (P2).

import { useState } from 'react'
import {
  deactivateProfile,
  purgeProfile,
  reactivateProfile,
  removeProfilePhoto,
  setProfilePhoto,
} from '../../api/admin'
import { useAuth } from '../../auth/AuthContext'
import Avatar from '../../components/Avatar'
import ImageField from '../../components/ImageField'
import SubmitStatus from '../../components/SubmitStatus'
import { applyImageChoice, NO_IMAGE_CHANGE } from '../../media/imageChoice'
import ActionDialog, { PurgeDialog } from './ActionDialog'
import { purgeMessage } from './format'
import styles from './Admin.module.css'

export function DeactivateProfileDialog({ profile, onClose }) {
  return (
    <ActionDialog
      title={`Désactiver le profil « ${profile.display_name} »`}
      submitLabel="Désactiver"
      danger
      run={async () => {
        await deactivateProfile(profile.id)
        return `Profil « ${profile.display_name} » désactivé.`
      }}
      onClose={onClose}
    >
      <p>
        Il disparaît de la sélection de profil et les sessions où il est actif sont fermées.
        Ses recettes restent en place. Réversible.
      </p>
    </ActionDialog>
  )
}

export function ReactivateProfileDialog({ profile, onClose }) {
  return (
    <ActionDialog
      title={`Réactiver le profil « ${profile.display_name} »`}
      submitLabel="Réactiver"
      run={async () => {
        await reactivateProfile(profile.id)
        return `Profil « ${profile.display_name} » réactivé.`
      }}
      onClose={onClose}
    >
      <p>Il réapparaît dans la sélection de profil (et son compte redevient actif).</p>
    </ActionDialog>
  )
}

export function PurgeProfileDialog({ profile, onClose }) {
  return (
    <PurgeDialog
      what="le profil"
      name={profile.display_name}
      consequence="Le profil est supprimé (et son compte aussi s'il n'en a plus aucun)."
      run={async (confirm) => purgeMessage(`Profil « ${profile.display_name} »`, await purgeProfile(profile.id, confirm))}
      onClose={onClose}
    />
  )
}

// --- Photo (T4d J4b) -----------------------------------------------------------------
// Si l'admin agit sur SON propre profil, l'en-tête doit suivre : la session porte l'adresse
// de sa photo, on la relit. (Pour les autres profils, relire l'inventaire suffit.)
function useRefreshIfMine(profile) {
  const { profile: current, refresh } = useAuth()
  return () => (profile.id === current.id ? refresh() : undefined)
}

export function ProfilePhotoDialog({ profile, onClose }) {
  const refreshIfMine = useRefreshIfMine(profile)
  const [choice, setChoice] = useState(NO_IMAGE_CHANGE)
  const [step, setStep] = useState(null) // { label, progress } ou null
  return (
    <ActionDialog
      title={`Photo de « ${profile.display_name} »`}
      submitLabel="Enregistrer"
      canSubmit={Boolean(choice.file)}
      run={async () => {
        try {
          await applyImageChoice(
            choice,
            { upload: (file, onProgress) => setProfilePhoto(profile.id, file, onProgress) },
            (label, progress) => setStep({ label, progress }),
          )
        } finally {
          setStep(null) // en cas de refus, le dialogue reste ouvert avec le message
        }
        await refreshIfMine()
        return `Photo de « ${profile.display_name} » enregistrée.`
      }}
      onClose={onClose}
    >
      {/* Pas de « Retirer » ici : le retrait a son propre dialogue de confirmation (Q5). */}
      <ImageField
        kind="profile"
        currentUrl={profile.photo_url}
        value={choice}
        onChange={setChoice}
        canRemove={false}
        disabled={step !== null}
      />
      <SubmitStatus step={step} />
    </ActionDialog>
  )
}

export function RemoveProfilePhotoDialog({ profile, onClose }) {
  const refreshIfMine = useRefreshIfMine(profile)
  return (
    <ActionDialog
      title={`Retirer la photo de « ${profile.display_name} »`}
      submitLabel="Retirer la photo"
      danger
      run={async () => {
        await removeProfilePhoto(profile.id)
        await refreshIfMine()
        return `Photo de « ${profile.display_name} » retirée.`
      }}
      onClose={onClose}
    >
      <div className={styles.photoConfirm}>
        <Avatar name={profile.display_name} src={profile.photo_url} size="lg" />
        <p>
          La photo est supprimée du serveur ; l'initiale la remplace partout. Pour en remettre
          une, il faudra l'envoyer à nouveau.
        </p>
      </div>
    </ActionDialog>
  )
}
