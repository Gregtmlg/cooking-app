import { Link } from 'react-router-dom'
import HomeHero from '../components/HomeHero.jsx'
import { useAuth } from '../auth/AuthContext'
import { brandOf } from '../theme/theme'
import { ROUTES } from '../routes'
import styles from './HomePage.module.css'

const navItems = [
    {label: 'Recettes', to: ROUTES.recipes, available: true},
    // Destinations futures : pas encore des routes, `to` ne sert que de clé de liste.
    {label: 'Favoris', to: '/favorites', available: false},
    {label: 'Recommendations', to: '/recommendations', available: false},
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