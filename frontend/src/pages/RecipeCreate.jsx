// src/pages/RecipeCreate.jsx
// Création d'une recette. La saisie est dans RecipeForm (commun avec la modification, R3) ;
// cette page charge ce que le formulaire propose et décide de ce qu'« enregistrer » veut dire.

import { useEffect, useState } from 'react'
import { generatePath, useNavigate } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { createRecipe, getAudienceOptions, getIngredients } from '../api/recipes'
import { hasImageChange, saveImageChoice } from '../media/imageChoice'
import { ROUTES } from '../routes'
import RecipeForm from './RecipeForm'
import { emptyRecipeValues } from './recipeFormValues'

function RecipeCreate() {
  const navigate = useNavigate()
  const [ingredientOptions, setIngredientOptions] = useState([])
  const [audienceGroups, setAudienceGroups] = useState([])

  // Les ingrédients connus (suggestions) et les groupes pour lesquels ce profil peut
  // publier (fournis par le serveur). Le formulaire s'affiche sans les attendre.
  useEffect(() => {
    let ignore = false
    Promise.all([getIngredients(), getAudienceOptions()])
      .then(([ingredients, groups]) => {
        if (ignore) return
        setIngredientOptions(ingredients)
        setAudienceGroups(groups)
      })
      .catch((err) => console.error('Impossible de charger les données du formulaire', err))
    return () => {
      ignore = true
    }
  }, [])

  async function handleSave({ data, imageChoice, onStep }) {
    // 1. La recette. Un échec ici : rien n'a été créé, on reste sur le formulaire.
    let created
    try {
      created = await createRecipe(data)
    } catch (err) {
      return errorMessage(err)
    }
    // 2. L'image, dans un second temps (une autre route). Si elle échoue, la recette EXISTE
    // déjà : on ouvre sa page de modification avec la raison, pour renvoyer l'image sans
    // tout ressaisir.
    if (hasImageChange(imageChoice)) {
      try {
        await saveImageChoice(created.id, imageChoice, onStep)
      } catch (err) {
        navigate(generatePath(ROUTES.recipeEdit, { id: created.id }), {
          state: { imageError: errorMessage(err) },
        })
        return null
      }
    }
    navigate(generatePath(ROUTES.recipe, { id: created.id }))
    return null
  }

  return (
    <RecipeForm
      title="Créer une recette"
      initialValues={emptyRecipeValues()}
      ingredientOptions={ingredientOptions}
      audienceGroups={audienceGroups}
      onSave={handleSave}
    />
  )
}

export default RecipeCreate
