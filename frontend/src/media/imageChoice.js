// src/media/imageChoice.js
// Ce que l'utilisateur a choisi dans <ImageField>, et son application au clic sur
// « Enregistrer » (décision Q2 du 11/12/2026). Les pages n'appellent que ces fonctions.

import { removeRecipeImage, uploadRecipeImage } from '../api/recipes'
import { prepareImage } from './prepareImage'

// Aucun changement : ni nouvelle image, ni retrait.
export const NO_IMAGE_CHANGE = { file: null, remove: false }

export function hasImageChange(choice) {
  return Boolean(choice.file) || choice.remove
}

// Applique un choix, QUELLE QUE SOIT l'image (recette, ma photo, photo par l'admin) :
// préparer (réduction dans le navigateur, Q1) → envoyer, ou retirer. `target` dit comment :
//   { upload(file, onProgress), remove() }
// onStep(texte, progression 0–1 ou null) informe la page de l'avancement.
export async function applyImageChoice(choice, target, onStep = () => {}) {
  if (choice.file) {
    onStep("Préparation de l'image…", null)
    const file = await prepareImage(choice.file)
    onStep("Envoi de l'image…", 0)
    return target.upload(file, (progress) => onStep("Envoi de l'image…", progress))
  }
  if (choice.remove) {
    onStep("Retrait de l'image…", null)
    await target.remove()
  }
  return null
}

// Image de couverture d'une recette qui EXISTE déjà (créée ou modifiée juste avant).
export function saveImageChoice(recipeId, choice, onStep) {
  return applyImageChoice(
    choice,
    {
      upload: (file, onProgress) => uploadRecipeImage(recipeId, file, onProgress),
      remove: () => removeRecipeImage(recipeId),
    },
    onStep,
  )
}
