// src/pages/RecipeEdit.jsx
// Modification d'une recette. La saisie est dans RecipeForm (commun avec la création, R3) ;
// cette page charge la recette, vérifie qu'on peut la modifier, et décide de ce
// qu'« enregistrer » veut dire.

import { useEffect, useState } from 'react'
import { generatePath, useLocation, useNavigate, useParams } from 'react-router-dom'
import { errorMessage, isNotFoundError } from '../api/client'
import { getAudienceOptions, getIngredients, getRecipe, updateRecipe } from '../api/recipes'
import NotFound from '../components/NotFound'
import { hasImageChange, saveImageChoice } from '../media/imageChoice'
import { ROUTES } from '../routes'
import RecipeForm from './RecipeForm'
import { valuesFromRecipe } from './recipeFormValues'

function RecipeEdit() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  // Ce que le formulaire reçoit, une fois tout chargé : { values, ingredientOptions,
  // audienceGroups, currentImage }. null pendant le chargement.
  const [loaded, setLoaded] = useState(null)
  // L'erreur de CHARGEMENT remplace la page (rien à modifier) ; celles de l'ENVOI sont
  // affichées par le formulaire, sans perdre la saisie.
  const [loadError, setLoadError] = useState(null)
  // Recette introuvable : même page que partout (R4b).
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    let ignore = false
    // Trois requêtes indépendantes, lancées en parallèle.
    Promise.all([getRecipe(id), getIngredients(), getAudienceOptions()])
      .then(([recipe, ingredients, groups]) => {
        if (ignore) return
        // Arrivé ici par l'adresse sans en avoir le droit : le serveur refuserait l'envoi,
        // inutile d'afficher un formulaire voué à l'échec.
        if (!recipe.can_edit) {
          setLoadError('Vous ne pouvez pas modifier cette recette : seul son auteur le peut.')
          return
        }
        // Groupes affichables = ceux où l'on peut publier + ceux DÉJÀ sur la recette
        // (un groupe quitté reste conservable, règle J4b). Map → pas de doublon par slug.
        const bySlug = new Map(groups.map((group) => [group.slug, group]))
        recipe.audience.forEach((group) => bySlug.set(group.slug, group))
        setLoaded({
          values: valuesFromRecipe(recipe),
          ingredientOptions: ingredients,
          audienceGroups: [...bySlug.values()],
          currentImage: recipe.image?.url ?? null,
        })
      })
      .catch((err) => {
        if (ignore) return
        if (isNotFoundError(err)) setNotFound(true)
        else setLoadError(errorMessage(err, 'Impossible de charger la recette.'))
      })
    return () => {
      ignore = true
    }
  }, [id])

  async function handleSave({ data, imageChoice, onStep }) {
    try {
      await updateRecipe(id, data)
    } catch (err) {
      return errorMessage(err)
    }
    // L'image, appliquée seulement maintenant (Q2). Si elle échoue, le texte est DÉJÀ
    // enregistré : on le dit, et on reste sur la page avec le choix d'image intact
    // (« Enregistrer » à nouveau renvoie l'image ; renvoyer le texte est sans effet).
    if (hasImageChange(imageChoice)) {
      try {
        await saveImageChoice(id, imageChoice, onStep)
      } catch (err) {
        return imageFailedMessage(errorMessage(err))
      }
    }
    navigate(generatePath(ROUTES.recipe, { id }))
    return null
  }

  if (notFound) return <NotFound />
  if (loadError) return <p>{loadError}</p>
  if (!loaded) return <p>Chargement...</p>

  return (
    <RecipeForm
      title="Modifier la recette"
      initialValues={loaded.values}
      ingredientOptions={loaded.ingredientOptions}
      audienceGroups={loaded.audienceGroups}
      currentImage={loaded.currentImage}
      // Arrivée depuis la création, quand l'image a échoué alors que la recette existe.
      initialError={
        location.state?.imageError ? imageFailedMessage(location.state.imageError) : null
      }
      onSave={handleSave}
    />
  )
}

export default RecipeEdit

// La recette est enregistrée, mais pas l'image : deux opérations, deux routes (T4d J4a).
function imageFailedMessage(reason) {
  return `La recette est enregistrée, mais pas l'image : ${reason}`
}
