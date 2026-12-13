// src/pages/recipeFormValues.js
// Les valeurs du formulaire de recette et leurs deux traductions (R3) :
//   recette de l'API  → valeurs du formulaire (modification)
//   valeurs du formulaire → corps envoyé à l'API (création et modification)
// Fonctions pures, sans React : testées seules (recipeFormValues.test.js).

import { fromApiAudience, toApiAudience } from '../api/recipes'
import { joinSteps, splitSteps } from '../recipes/steps'

const EMPTY_INGREDIENT = { ingredient_name: '', quantity: '', unit: '' }

// Formulaire vierge (création). Audience : « Moi uniquement » présélectionné — la même règle
// que le serveur, mais AFFICHÉE. Instructions : une étape vide, prête à remplir.
export function emptyRecipeValues() {
  return {
    fields: { title: '', description: '', prep_time: '', cook_time: '', servings: '' },
    ingredients: [{ ...EMPTY_INGREDIENT }],
    steps: [''],
    audience: ['private'],
  }
}

export function emptyIngredient() {
  return { ...EMPTY_INGREDIENT }
}

// Recette de l'API → valeurs du formulaire. Les champs absents deviennent des chaînes vides
// (un <input> contrôlé n'accepte pas null) ; une recette sans ingrédient reçoit une ligne vide.
export function valuesFromRecipe(recipe) {
  return {
    fields: {
      title: recipe.title,
      description: recipe.description ?? '',
      prep_time: recipe.prep_time ?? '',
      cook_time: recipe.cook_time ?? '',
      servings: recipe.servings ?? '',
    },
    // Format API { ingredient: { name }, quantity, unit } → format du formulaire.
    ingredients:
      recipe.ingredients?.length > 0
        ? recipe.ingredients.map((line) => ({
            ingredient_name: line.ingredient.name,
            quantity: line.quantity ?? '',
            unit: line.unit ?? '',
          }))
        : [{ ...EMPTY_INGREDIENT }],
    // Instructions : une étape par ligne (recipes/steps.js) ; sans instructions, une étape vide.
    steps: splitSteps(recipe.instructions).length > 0 ? splitSteps(recipe.instructions) : [''],
    audience: fromApiAudience(recipe), // API → puces
  }
}

// Valeurs du formulaire → corps de la requête. Les puces d'audience sont traduites par
// api/recipes.js, seule couche qui connaît la forme JSON de l'audience.
export function toRecipePayload(values) {
  const { fields, ingredients, steps, audience } = values
  return {
    ...fields,
    // Étapes → texte, une par ligne ; aucune étape → '' (accepté par le serveur).
    instructions: joinSteps(steps),
    prep_time: fields.prep_time ? parseInt(fields.prep_time) : null,
    cook_time: fields.cook_time ? parseInt(fields.cook_time) : null,
    servings: fields.servings ? parseInt(fields.servings) : null,
    // Lignes vides écartées ; noms nettoyés et en minuscules ; quantité en nombre
    // (un <input> rend toujours du texte) ; unité vide → null.
    ingredients: ingredients
      .filter((line) => line.ingredient_name.trim() !== '')
      .map((line) => ({
        ingredient_name: line.ingredient_name.trim().toLowerCase(),
        quantity: line.quantity ? parseFloat(line.quantity) : null,
        unit: line.unit.trim() || null,
      })),
    // Toujours les DEUX champs d'audience (règle « tout ou rien » du PATCH).
    ...toApiAudience(audience),
  }
}
