// src/pages/RecipeForm.jsx
// LE formulaire de recette, commun à la création et à la modification (relooking R3).
// Avant R3, RecipeCreate et RecipeEdit en portaient chacun une copie (~200 lignes) : le
// combobox de T5 aurait dû être branché deux fois.
//
// Partage des rôles :
//   - le formulaire possède la SAISIE (champs, ingrédients, audience, image), le contrôle
//     du nom, l'état d'envoi (bouton grisé, étape affichée) et l'affichage des erreurs ;
//   - la page possède le CHARGEMENT et ce que veut dire « enregistrer » : créer ou modifier,
//     où aller ensuite, quoi dire si l'image échoue. Elle le fournit par `onSave`.
//
// Contrat de onSave({ data, imageChoice, onStep }) :
//   - data       : le corps prêt pour l'API (toRecipePayload) ;
//   - imageChoice: le choix d'image, à appliquer APRÈS la recette (décision Q2) ;
//   - onStep     : (label, progress) → met à jour l'étape affichée (barre de progression) ;
//   - renvoie un MESSAGE d'erreur à afficher (on reste sur le formulaire), ou rien si la
//     page a pris la suite (elle navigue ailleurs).
//
// Chaque libellé est relié à son champ (htmlFor / id) : un lecteur d'écran annonce le nom
// du champ, un clic sur le libellé y place le curseur, et les tests trouvent les champs
// comme un utilisateur. Les groupes (Image, Ingrédients) sont des <fieldset> légendés.

import { useId, useMemo, useState } from 'react'
import AudienceSelect from '../components/AudienceSelect'
import Combobox from '../components/Combobox'
import DurationField from '../components/DurationField'
import ImageField from '../components/ImageField'
import StepsField from '../components/StepsField'
import SubmitStatus from '../components/SubmitStatus'
import { NO_IMAGE_CHANGE } from '../media/imageChoice'
import { normalizeText } from '../search/textSearch'
import { emptyIngredient, toRecipePayload } from './recipeFormValues'
import styles from './RecipeForm.module.css'

export default function RecipeForm({
  title,
  initialValues,
  ingredientOptions = [],
  audienceGroups = [],
  currentImage = null,
  initialError = null,
  onSave,
}) {
  const id = useId()
  const fieldId = (name) => `${id}-${name}`

  // `initialValues` n'est lu qu'au premier affichage : la page ne monte le formulaire
  // qu'une fois ses données chargées (modification), ou vierge (création).
  const [fields, setFields] = useState(initialValues.fields)
  const [durations, setDurations] = useState(initialValues.durations)
  const [ingredients, setIngredients] = useState(initialValues.ingredients)
  const [steps, setSteps] = useState(initialValues.steps)
  const [audience, setAudience] = useState(initialValues.audience)
  const [imageChoice, setImageChoice] = useState(NO_IMAGE_CHANGE)
  const [error, setError] = useState(initialError)
  const [submitting, setSubmitting] = useState(false)
  const [step, setStep] = useState(null) // { label, progress } ou null

  // Noms des ingrédients connus (suggestions du combobox), et leurs formes normalisées pour
  // reconnaître un NOUVEL ingrédient (X1) sans tenir compte de la casse ni des accents.
  const ingredientNames = useMemo(() => ingredientOptions.map((option) => option.name), [ingredientOptions])
  const knownNames = useMemo(() => new Set(ingredientNames.map(normalizeText)), [ingredientNames])
  const isNewIngredient = (name) => normalizeText(name) !== '' && !knownNames.has(normalizeText(name))

  function handleChange(event) {
    const { name, value } = event.target
    setFields({ ...fields, [name]: value })
  }

  // Une ligne d'ingrédient change : nouveau tableau, seule la ligne `index` est remplacée.
  function setIngredientField(index, name, value) {
    setIngredients(ingredients.map((line, i) => (i === index ? { ...line, [name]: value } : line)))
  }

  function handleIngredientChange(index, event) {
    setIngredientField(index, event.target.name, event.target.value)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return
    if (!fields.title.trim()) {
      setError('Votre recette doit avoir un nom.')
      return
    }
    setSubmitting(true)
    setError(null)
    setStep({ label: 'Enregistrement de la recette…', progress: null })
    const failure = await onSave({
      data: toRecipePayload({ fields, durations, ingredients, steps, audience }),
      imageChoice,
      onStep: (label, progress) => setStep({ label, progress }),
    })
    if (failure) {
      setError(failure)
      setSubmitting(false)
      setStep(null)
    }
  }

  return (
    <div>
      <h2 className={styles.title}>{title}</h2>
      {error && <p className={styles.error}>Erreur : {error}</p>}
      <form
        className={styles.form}
        onSubmit={handleSubmit}
        onKeyDown={(event) => {
          // Entrée dans un champ ne doit pas envoyer la recette à moitié remplie.
          if (event.key === 'Enter' && event.target.tagName !== 'TEXTAREA') event.preventDefault()
        }}
      >
        <div className={styles.field}>
          <label htmlFor={fieldId('title')}>Nom de la recette</label>
          <input
            id={fieldId('title')}
            name="title"
            value={fields.title}
            onChange={handleChange}
            placeholder="Sauce Jiper"
          />
        </div>

        <div className={styles.field}>
          <label htmlFor={fieldId('description')}>Description</label>
          <textarea
            id={fieldId('description')}
            name="description"
            value={fields.description}
            onChange={handleChange}
            placeholder="Une sauce délicieuse pour accompagner vos pâtes."
          />
        </div>

        <fieldset className={styles.group}>
          <legend className={styles.legend}>Image</legend>
          <ImageField
            currentUrl={currentImage}
            value={imageChoice}
            onChange={setImageChoice}
            disabled={submitting}
          />
        </fieldset>

        <fieldset className={styles.group}>
          <legend className={styles.legend}>Ingrédients</legend>
          {ingredients.map((line, index) => {
            const n = index + 1 // numéro lu par les lecteurs d'écran : « Ingrédient 2 »
            const hintId = fieldId(`new-ingredient-${index}`)
            const isNew = isNewIngredient(line.ingredient_name)
            return (
              <div key={index} className={styles.ingredientLine}>
                <div className={styles.ingredientRow}>
                  {/* Combobox (T5) : suggestions des ingrédients connus, saisie libre permise. */}
                  <Combobox
                    className={styles.ingredientName}
                    name="ingredient_name"
                    aria-label={`Ingrédient ${n}`}
                    aria-describedby={isNew ? hintId : undefined}
                    value={line.ingredient_name}
                    onChange={(text) => setIngredientField(index, 'ingredient_name', text)}
                    options={ingredientNames}
                    placeholder="Tomate"
                  />
                  <input
                    className={styles.ingredientQuantity}
                    type="number"
                    name="quantity"
                    aria-label={`Quantité de l'ingrédient ${n}`}
                    value={line.quantity}
                    onChange={(event) => handleIngredientChange(index, event)}
                    placeholder="200"
                  />
                  <input
                    className={styles.ingredientUnit}
                    name="unit"
                    aria-label={`Unité de l'ingrédient ${n}`}
                    value={line.unit}
                    onChange={(event) => handleIngredientChange(index, event)}
                    placeholder="g"
                  />
                  <button
                    type="button"
                    className={styles.removeButton}
                    onClick={() => setIngredients(ingredients.filter((_, i) => i !== index))}
                    aria-label={`Supprimer l'ingrédient ${n}`}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M3 6h18" />
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                      <line x1="10" y1="11" x2="10" y2="17" />
                      <line x1="14" y1="11" x2="14" y2="17" />
                    </svg>
                  </button>
                </div>
                {/* X1 : un nom inconnu sera créé à l'enregistrement — le signaler aide à
                    repérer une faute de frappe (« farinne ») avant de créer un doublon. */}
                {isNew && (
                  <p id={hintId} className={styles.newIngredient}>
                    « {line.ingredient_name.trim()} » sera ajouté comme nouvel ingrédient.
                  </p>
                )}
              </div>
            )
          })}
          <button
            type="button"
            className={styles.addButton}
            onClick={() => setIngredients([...ingredients, emptyIngredient()])}
          >
            + Ajouter un ingrédient
          </button>
        </fieldset>

        {/* Instructions en étapes (13/12/2026) : une étape par champ, recollées en un texte
            (une ligne par étape) à l'envoi. */}
        <fieldset className={styles.group}>
          <legend className={styles.legend}>Instructions</legend>
          <StepsField value={steps} onChange={setSteps} />
        </fieldset>

        {/* Durées en heures ET minutes (13/12/2026) ; converties en minutes à l'envoi. */}
        <DurationField
          legend="Temps de préparation"
          name="prep_time"
          value={durations.prep_time}
          onChange={(value) => setDurations({ ...durations, prep_time: value })}
        />
        <DurationField
          legend="Temps de cuisson"
          name="cook_time"
          value={durations.cook_time}
          onChange={(value) => setDurations({ ...durations, cook_time: value })}
        />

        <div className={styles.field}>
          <label htmlFor={fieldId('servings')}>Portions</label>
          <input
            id={fieldId('servings')}
            type="number"
            name="servings"
            value={fields.servings}
            onChange={handleChange}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor={fieldId('audience')}>Visible par</label>
          <AudienceSelect
            id={fieldId('audience')}
            value={audience}
            onChange={setAudience}
            groups={audienceGroups}
          />
        </div>

        <SubmitStatus step={step} />
        <button type="submit" className={styles.submitButton} disabled={submitting}>
          Enregistrer la recette
        </button>
      </form>
    </div>
  )
}
