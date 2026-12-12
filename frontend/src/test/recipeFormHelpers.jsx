// src/test/recipeFormHelpers.jsx
// Outils communs aux tests des pages de création et de modification d'une recette (R3).

import { useLocation } from 'react-router-dom'
import { userEvent } from '@testing-library/user-event'

// Une recette telle que l'API la renvoie (RecipeRead).
export function apiRecipe(overrides = {}) {
  return {
    id: 7,
    title: 'Far breton',
    description: 'Le vrai, aux pruneaux.',
    instructions: 'Mélanger, verser, cuire.',
    prep_time: 20,
    cook_time: 45,
    servings: 6,
    ingredients: [
      { ingredient: { id: 1, name: 'farine' }, quantity: 250, unit: 'g' },
      { ingredient: { id: 2, name: 'pruneaux' }, quantity: null, unit: null },
    ],
    visible_to_all: false,
    audience: [{ slug: 'famille', name: 'Famille' }],
    can_edit: true,
    image: null,
    author: { id: 10, display_name: 'Louise', photo_url: null, thumbnail_url: null },
    ...overrides,
  }
}

// Page d'arrivée après l'envoi : affiche l'adresse et le message transmis, s'il y en a.
export function LandingProbe() {
  const location = useLocation()
  return (
    <p>
      Arrivé sur {location.pathname}
      {location.state?.imageError ? ` (erreur image : ${location.state.imageError})` : ''}
    </p>
  )
}

// Remplace la valeur d'un champ (clear puis type).
export async function fill(user, element, text) {
  await user.clear(element)
  if (text !== '') await user.type(element, text)
}

export function setupUser() {
  return userEvent.setup()
}
