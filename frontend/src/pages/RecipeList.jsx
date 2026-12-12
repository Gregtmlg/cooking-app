// src/pages/RecipeList.jsx
// Liste des recettes visibles par le profil (le serveur a déjà filtré : visible_recipes),
// avec la barre de recherche par titre (relooking R2, décision L4 du 12/12/2026).
//
// Le texte cherché vit dans l'ADRESSE (?q=…) et non dans un état local : ouvrir une
// recette puis revenir en arrière retrouve la recherche, et une recherche se partage.
// Chaque frappe REMPLACE l'adresse (replace) au lieu d'ajouter une page à l'historique :
// sinon le bouton retour défilerait lettre par lettre.

import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getRecipes } from '../api/recipes'
import RecipeGrid from '../components/RecipeGrid'
import { matchesSearch, normalizeText } from '../search/textSearch'
import styles from './RecipeList.module.css'

function RecipeList() {
  const [recipes, setRecipes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('q') ?? ''

  useEffect(() => {
    // Drapeau `ignore` : une réponse arrivée après qu'on a quitté la page est ignorée.
    let ignore = false
    getRecipes()
      .then((data) => {
        if (!ignore) setRecipes(data)
      })
      .catch((err) => {
        if (!ignore) setError(err.message)
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [])

  function handleSearch(event) {
    const value = event.target.value
    setSearchParams(value ? { q: value } : {}, { replace: true })
  }

  if (loading) return <p>Chargement...</p>
  if (error) return <p>Erreur : {error}</p>

  const searching = normalizeText(query) !== ''
  const shown = searching ? recipes.filter((recipe) => matchesSearch(recipe.title, query)) : recipes

  return (
    <div>
      <h2 className={styles.title}>Recettes</h2>
      {recipes.length === 0 ? (
        <p>Aucune recette pour le moment.</p>
      ) : (
        <>
          <div className={styles.search} role="search">
            <label className={styles.srOnly} htmlFor="recipe-search">
              Rechercher une recette
            </label>
            <input
              id="recipe-search"
              className={styles.searchInput}
              type="search"
              placeholder="Rechercher une recette"
              autoComplete="off"
              value={query}
              onChange={handleSearch}
            />
          </div>
          {/* Annoncé aux lecteurs d'écran à chaque changement (role="status"). */}
          <p className={styles.status} role="status">
            {searching &&
              (shown.length === 0
                ? `Aucune recette ne correspond à « ${query.trim()} ».`
                : `${shown.length} recette${shown.length > 1 ? 's' : ''} sur ${recipes.length}`)}
          </p>
          <RecipeGrid recipes={shown} />
        </>
      )}
    </div>
  )
}

export default RecipeList
