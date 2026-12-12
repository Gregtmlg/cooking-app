import { Link } from 'react-router-dom'
import HomeHero from '../components/HomeHero.jsx'
import { useAuth } from '../auth/AuthContext'
import { brandOf } from '../theme/theme'
import { ROUTES } from '../routes'
import styles from './HomePage.module.css'

// Entrées du menu d'accueil (décision L2 du 12/12/2026 : « Mon profil » remplace les
// entrées grisées « Favoris » et « Recommandations »). Le mécanisme `available: false`
// (entrée grisée, badge « bientôt ») reste prêt pour une destination future.
const navItems = [
    {label: 'Recettes', to: ROUTES.recipes, available: true},
    {label: 'Mon profil', to: ROUTES.myProfile, available: true},
]


function HomePage() {
  const { theme } = useAuth()
  return (
    <div className={styles.hub}>
        {/* Emplacement thémé : le hero dépend du thème actif (cf. HomeHero). */}
        <HomeHero />
        <div className={styles.content}>
            <h1 className={styles.brand}>{brandOf(theme)}</h1>
            <nav className={styles.menu}>
                {navItems.map((item) =>
                    item.available ? (
                        <Link
                        key={item.to}
                        to={item.to}
                        className={`${styles.item} ${styles.itemLink}`}
                        >
                        {item.label}
                        </Link>
                    ) : (
                        <span
                        key={item.to}
                        className={`${styles.item} ${styles.itemDisabled}`}
                        aria-disabled="true"
                        >
                        {item.label}
                        <span className={styles.soon}>bientôt</span>
                        </span>
                    )
                    )}
            </nav>
        </div>
    </div>

    
  )
}

export default HomePage