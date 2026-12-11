import { useState, useEffect } from 'react'
import { getRecipes } from '../api/recipes'
import { generatePath, Link } from 'react-router-dom'
import { ROUTES } from '../routes'
import styles from './RecipeList.module.css'

function RecipeList() {
  const [recipes, setRecipes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    async function fetchRecipes() {
      try {
        const data = await getRecipes()
        setRecipes(data)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }

    fetchRecipes()
  }, [])

  if (loading) return <p>Chargement...</p>
  if (error) return <p>Erreur : {error}</p>

  return (
    <div>
      <h2 className={styles.title}>Recettes</h2>
      {recipes.length === 0 ? (
        <p>Aucune recette pour le moment.</p>
      ) : (
        <div className={styles.grid}>
          {recipes.map((recipe) => (
            <Link to={generatePath(ROUTES.recipe, { id: recipe.id })} className={styles.card} key={recipe.id}>
              {/* Vignette fournie par le serveur (480 px) ; sinon, le bloc coloré d'avant.
                  alt="" : décorative, le titre juste dessous dit déjà de quelle recette il s'agit.
                  loading="lazy" : seules les vignettes visibles à l'écran sont téléchargées. */}
              <div className={styles.cardImage}>
                {recipe.image && (
                  <img
                    className={styles.cardThumb}
                    src={recipe.image.thumbnail_url}
                    alt=""
                    loading="lazy"
                  />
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
      )}
    </div>
  )
}

export default RecipeList