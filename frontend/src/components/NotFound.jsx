// src/components/NotFound.jsx
// « Introuvable » (R4b, décisions N1–N3). Le MÊME message partout :
//   - adresse inconnue : NotFoundPage, route « * » de App.jsx, hors des pages protégées
//     (même page pour tout le monde, connecté ou non ; la palette suit le thème) ;
//   - recette introuvable (le serveur répond 404) : sur la page recette et sur sa page
//     de modification, à la place de « Erreur : … », sans changer l'adresse.
// Le serveur répond 404 aussi bien pour une recette supprimée que pour une recette que
// le profil ne peut pas voir (recipe_service : « on ne révèle rien ») : le texte ne
// distingue donc pas les deux.

import { Link } from 'react-router-dom'
import { ROUTES } from '../routes'
import styles from './NotFound.module.css'

export default function NotFound({ headingLevel = 2 }) {
  const Heading = `h${headingLevel}`
  return (
    <div className={styles.box}>
      <Heading className={styles.title}>Page introuvable</Heading>
      <p className={styles.text}>
        Cette adresse ne mène à aucune page : elle a peut-être changé, ou ce qu’elle montrait
        n’existe plus.
      </p>
      <Link className={styles.home} to={ROUTES.home}>
        Revenir à l’accueil
      </Link>
    </div>
  )
}
