import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ROUTES } from '../routes'
import { backdropOf } from '../theme/backdrop'
import { brandOf } from '../theme/theme'
import Avatar from './Avatar'
import ThemeSelect from './ThemeSelect'
import styles from './Layout.module.css'

function Layout() {
  // Layout est sous RequireProfile : profile n'est jamais null ici.
  // is_admin et canSwitchProfile viennent du serveur (SessionRead) : l'en-tête
  // ne décide rien, il affiche ou masque (principe 8).
  const { account, profile, theme, canSwitchProfile, logout } = useAuth()
  const backdrop = backdropOf(theme?.key)

  return (
    <div>
      {/* Fond des pages (F1–F3) : l'image d'accueil du thème derrière un voile. Décoratif.
          L'adresse passe par une variable CSS : le CSS choisit image ou pochoir. */}
      <div
        className={`${styles.backdrop} ${backdrop.kind === 'sketch' ? styles.backdropSketch : styles.backdropPhoto}`}
        style={{ '--backdrop-image': `url("${backdrop.url}")` }}
        data-backdrop={backdrop.kind}
        aria-hidden="true"
      >
        <div className={styles.backdropLayer} />
      </div>
      <header className={styles.header}>
        <h1 className={styles.logo}>
          <Link to={ROUTES.home}>{brandOf(theme)}</Link>
        </h1>
        <nav className={styles.nav}>
          <Link className={styles.navLink} to={ROUTES.recipes}>Recettes</Link>
          <Link className={styles.navLink} to={ROUTES.recipeNew}>Créer une recette</Link>
          {account.is_admin && (
            <Link className={styles.navLink} to={ROUTES.admin}>Administration</Link>
          )}
        </nav>
        <div className={styles.session}>
          <ThemeSelect />
          {canSwitchProfile && (
            <Link className={styles.navLink} to={ROUTES.selectProfile}>Changer de profil</Link>
          )}
          {/* Accès à « Mon profil » par l'avatar (R1). Le nom visible fait partie du nom
              accessible du lien (aria-label le reprend) : ce qu'on lit = ce qu'on entend. */}
          <Link
            className={styles.profileLink}
            to={ROUTES.myProfile}
            aria-label={`Mon profil : ${profile.display_name}`}
          >
            <Avatar name={profile.display_name} src={profile.thumbnail_url} size="sm" />
            <span className={styles.profileName}>{profile.display_name}</span>
          </Link>
          <button className={styles.logoutButton} type="button" onClick={logout}>
            Se déconnecter
          </button>
        </div>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  )
}

export default Layout
