// src/media/imageChoice.js
// Ce que l'utilisateur a choisi dans <ImageField>, et son application au clic sur
// « Enregistrer » (décision Q2 du 11/12/2026). Les pages n'appellent que saveImageChoice.

import { removeRecipeImage, uploadRecipeImage } from '../api/recipes'
import { prepareImage } from './prepareImage'

// Aucun changement : ni nouvelle image, ni retrait.
export const NO_IMAGE_CHANGE = { file: null, remove: false }

export function hasImageChange(choice) {
  return Boolean(choice.file) || choice.remove
}

// Applique le choix à une recette qui EXISTE déjà (créée ou modifiée juste avant).
// onStep(texte, progression 0–1 ou null) informe la page de l'avancement.
export async function saveImageChoice(recipeId, choice, onStep = () => {}) {
  if (choice.file) {
    onStep("Préparation de l'image…", null)
    const file = await prepareImage(choice.file) // réduite dans le navigateur (Q1)
    onStep("Envoi de l'image…", 0)
    return uploadRecipeImage(recipeId, file, (progress) => onStep("Envoi de l'image…", progress))
  }
  if (choice.remove) {
    onStep("Retrait de l'image…", null)
    await removeRecipeImage(recipeId)
  }
  return null
}
