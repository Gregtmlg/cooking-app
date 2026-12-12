// src/components/AvatarMenu.jsx
// Menu du profil, ouvert par l'avatar de l'en-tête (relooking R1, décision L2 du 12/12/2026).
//
// Modèle « bouton qui DÉPLIE une liste de liens » (disclosure), pas un vrai menu ARIA
// (role="menu") : ce dernier impose de piloter le clavier aux flèches et lit chaque entrée
// comme une commande. Ici ce sont de simples liens, parcourus avec Tab, comme partout.
//   - le bouton dit s'il est ouvert (aria-expanded) et ce qu'il ouvre (aria-controls) ;
//   - Échap referme et rend le focus au bouton ;
//   - un clic ailleurs, ou le focus qui sort du menu, referme ;
//   - choisir une entrée referme (et Layout remonte le menu à chaque changement de page).
//
// Ce qui apparaît (Administration, Changer de profil) vient du serveur (SessionRead) : le
// menu affiche ou masque, il ne décide rien (principe 8).

import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ROUTES } from '../routes'
import Avatar from './Avatar'
import styles from './AvatarMenu.module.css'

export default function AvatarMenu() {
  // Sous RequireProfile (via Layout) : account et profile ne sont jamais null.
  const { account, profile, canSwitchProfile, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef(null)
  const buttonRef = useRef(null)
  const panelId = useId()

  // Écoute du document SEULEMENT quand le menu est ouvert. L'effet s'abonne et se
  // désabonne ; l'état ne change que dans les gestionnaires d'événements.
  useEffect(() => {
    if (!open) return undefined
    function handlePointerDown(event) {
      if (!wrapperRef.current?.contains(event.target)) setOpen(false)
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus() // le focus ne se perd pas dans un menu disparu
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  // Le focus quitte le menu (Tab après la dernière entrée) : on referme.
  function handleBlur(event) {
    if (!wrapperRef.current?.contains(event.relatedTarget)) setOpen(false)
  }

  const close = () => setOpen(false)

  return (
    <div className={styles.wrapper} ref={wrapperRef} onBlur={handleBlur}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Menu de ${profile.display_name}`}
        onClick={() => setOpen((value) => !value)}
      >
        <Avatar name={profile.display_name} src={profile.thumbnail_url} size="sm" />
        <span className={styles.chevron} aria-hidden="true" />
      </button>

      {open && (
        <div id={panelId} className={styles.panel}>
          <p className={styles.identity}>
            <Avatar name={profile.display_name} src={profile.thumbnail_url} size="sm" />
            <span className={styles.name}>{profile.display_name}</span>
          </p>
          <ul className={styles.list}>
            <li>
              <Link className={styles.item} to={ROUTES.myProfile} onClick={close}>
                Mon profil
              </Link>
            </li>
            {canSwitchProfile && (
              <li>
                <Link className={styles.item} to={ROUTES.selectProfile} onClick={close}>
                  Changer de profil
                </Link>
              </li>
            )}
            {account.is_admin && (
              <li>
                <Link className={styles.item} to={ROUTES.admin} onClick={close}>
                  Administration
                </Link>
              </li>
            )}
            <li className={styles.separated}>
              {/* Les gardes redirigent d'elles-mêmes vers le login une fois l'état anonyme. */}
              <button type="button" className={styles.item} onClick={logout}>
                Se déconnecter
              </button>
            </li>
          </ul>
        </div>
      )}
    </div>
  )
}
