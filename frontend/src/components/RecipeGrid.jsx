// src/components/RecipeGrid.jsx
// Grille de cartes de recettes, partagée par la liste (« Recettes ») et par « Mon profil »
// (« Mes recettes », R2) : une seule écriture de la carte.

import { generatePath, Link } from 'react-router-dom'
import { ROUTES } from '../routes'
import styles from './RecipeGrid.module.css'

export default function RecipeGrid({ recipes }) {
  return (
    <div className={styles.grid}>
      {recipes.map((recipe) => (
        <Link
          to={generatePath(ROUTES.recipe, { id: recipe.id })}
          className={styles.card}
          key={recipe.id}
        >
          {/* Vignette fournie par le serveur (480 px) ; sinon, le bloc coloré.
              alt="" : décorative, le titre juste dessous dit déjà de quelle recette il s'agit.
              loading="lazy" : seules les vignettes visibles à l'écran sont téléchargées. */}
          <div className={styles.cardImage}>
            {recipe.image && (
              <img className={styles.cardThumb} src={recipe.image.thumbnail_url} alt="" loading="lazy" />
            )}
          </div>
          <h3 className={styles.cardTitle}>{recipe.title}</h3>
          <p className={styles.cardMeta}>
            {recipe.prep_time && <span>{recipe.prep_time} min</span>}
            {recipe.prep_time && recipe.servings && <span> · </span>}
            {recipe.servings && <span>{recipe.servings} pers.</span>}
          </p>
        </Link>
      ))}
    </div>
  )
}
