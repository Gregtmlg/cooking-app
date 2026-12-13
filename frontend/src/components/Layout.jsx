import { Link, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ROUTES } from '../routes'
import { backdropOf } from '../theme/backdrop'
import { brandOf } from '../theme/theme'
import AvatarMenu from './AvatarMenu'
import ErrorBoundary from './ErrorBoundary'
import { pageWidthFor } from './pageWidth'
import styles from './Layout.module.css'

// En-tête des pages (relooking R1, décision L2) : la marque, « Recettes », « + » pour
// créer une recette, et l'avatar qui ouvre le menu du profil (Mon profil, Changer de
// profil, Administration, Se déconnecter). Le sélecteur de thème est parti dans « Mon profil ».
function Layout() {
  // Layout est sous RequireProfile : profile n'est jamais null ici.
  const { theme } = useAuth()
  const { pathname } = useLocation()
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
        <nav className={styles.nav} aria-label="Navigation principale">
          <Link className={styles.navLink} to={ROUTES.recipes}>
            Recettes
          </Link>
          {/* « + » seul sur téléphone, « + Nouvelle recette » sur ordinateur ; le nom
              accessible, lui, ne change pas. */}
          <Link className={styles.newLink} to={ROUTES.recipeNew} aria-label="Créer une recette">
            <span aria-hidden="true">+</span>
            <span className={styles.newLabel} aria-hidden="true">
              Nouvelle recette
            </span>
          </Link>
          {/* key = l'adresse : changer de page (même par le bouton retour) remonte le menu,
              donc le referme, sans effet ni état à synchroniser. */}
          <AvatarMenu key={pathname} />
        </nav>
      </header>
      {/* Largeur du contenu selon la page : lecture, large ou pleine (pageWidth.js).
          Filet de sécurité (R4a) : une erreur d'affichage ne remplace que le contenu,
          l'en-tête reste utilisable ; key = l'adresse, donc changer de page l'efface. */}
      <main className={styles.main} data-width={pageWidthFor(pathname)}>
        <ErrorBoundary key={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  )
}

export default Layout
