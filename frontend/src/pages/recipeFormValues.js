// src/pages/recipeFormValues.js
// Les valeurs du formulaire de recette et leurs deux traductions (R3) :
//   recette de l'API  → valeurs du formulaire (modification)
//   valeurs du formulaire → corps envoyé à l'API (création et modification)
// Fonctions pures, sans React : testées seules (recipeFormValues.test.js).

import { fromApiAudience, toApiAudience } from '../api/recipes'
import { joinMinutes, splitMinutes } from '../recipes/durations'
import { joinSteps, splitSteps } from '../recipes/steps'

const EMPTY_INGREDIENT = { ingredient_name: '', quantity: '', unit: '' }
const EMPTY_DURATION = { hours: '', minutes: '' }

// Formulaire vierge (création). Audience : « Moi uniquement » présélectionné — la même règle
// que le serveur, mais AFFICHÉE. Instructions : une étape vide, prête à remplir.
export function emptyRecipeValues() {
  return {
    fields: { title: '', description: '', servings: '' },
    // Durées (13/12/2026) : saisies en heures ET minutes, envoyées en minutes.
    durations: { prep_time: { ...EMPTY_DURATION }, cook_time: { ...EMPTY_DURATION } },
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
      servings: recipe.servings ?? '',
    },
    // Minutes de la base → heures et minutes (150 → 2 h 30).
    durations: {
      prep_time: splitMinutes(recipe.prep_time),
      cook_time: splitMinutes(recipe.cook_time),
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
  const { fields, durations, ingredients, steps, audience } = values
  return {
    ...fields,
    // Étapes → texte, une par ligne ; aucune étape → '' (accepté par le serveur).
    instructions: joinSteps(steps),
    // Heures + minutes → minutes (D2 : les deux champs s'additionnent) ; rien → null (D3).
    prep_time: joinMinutes(durations.prep_time.hours, durations.prep_time.minutes),
    cook_time: joinMinutes(durations.cook_time.hours, durations.cook_time.minutes),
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
