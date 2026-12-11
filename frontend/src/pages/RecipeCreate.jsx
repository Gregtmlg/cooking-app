import { useState, useEffect } from 'react'
import { generatePath, useNavigate } from 'react-router-dom'
import { errorMessage } from '../api/client'
import {
  createRecipe,
  getAudienceOptions,
  getIngredients,
  toApiAudience,
} from '../api/recipes'
import AudienceSelect from '../components/AudienceSelect'
import ImageField from '../components/ImageField'
import SubmitStatus from '../components/SubmitStatus'
import { hasImageChange, NO_IMAGE_CHANGE, saveImageChoice } from '../media/imageChoice'
import { ROUTES } from '../routes'
import styles from './RecipeForm.module.css'

function RecipeCreate() {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    title: '',
    description: '',
    instructions: '',
    prep_time: '',
    cook_time: '',
    servings: ''
  })
  const [ingredients, setIngredients] = useState([
    { ingredient_name: '', quantity: '', unit: '' }
  ])
  const [allIngredients, setAllIngredients] = useState([])
  // Audience : « Moi uniquement » pré-sélectionné (même règle que le serveur, mais AFFICHÉE).
  const [audience, setAudience] = useState(['private'])
  const [audienceGroups, setAudienceGroups] = useState([])
  const [error, setError] = useState(null)
  // Image : choisie ici, envoyée seulement au clic sur « Enregistrer » (décision Q2).
  const [imageChoice, setImageChoice] = useState(NO_IMAGE_CHANGE)
  // Envoi en cours : bouton grisé (pas de double envoi) et étape affichée (Q1).
  const [submitting, setSubmitting] = useState(false)
  const [step, setStep] = useState(null) // { label, progress } ou null

  // Au montage : les ingrédients (autocomplétion) et les groupes pour lesquels
  // ce profil peut publier (fournis par le serveur). Deux requêtes indépendantes
  // → lancées en parallèle avec Promise.all.
  useEffect(() => {
    async function fetchData() {
      try {
        const [ingredientsData, groupsData] = await Promise.all([
          getIngredients(),
          getAudienceOptions(),
        ])
        setAllIngredients(ingredientsData)
        setAudienceGroups(groupsData)
      } catch (err) {
        console.error('Impossible de charger les données du formulaire', err)
      }
    }
    fetchData()
  }, [])

  function handleChange(e) {
    const { name, value } = e.target
    setForm({ ...form, [name]: value })
  }

  // Met à jour un champ d'une ligne ingrédient sans modifier le state directement.
  // .map() retourne un nouveau tableau ; seule la ligne à l'index `index` est modifiée.
  function handleIngredientChange(index, e) {
    const { name, value } = e.target
    const updated = ingredients.map((ing, i) =>
      i === index ? { ...ing, [name]: value } : ing
    )
    setIngredients(updated)
  }

  function handleAddIngredient() {
    setIngredients([...ingredients, { ingredient_name: '', quantity: '', unit: '' }])
  }

  function handleRemoveIngredient(index) {
    setIngredients(ingredients.filter((_, i) => i !== index))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    if (!form.title.trim()) {
      setError('Votre recette doit avoir un nom.')
      return
    }
    const data = {
      ...form,
      prep_time: form.prep_time ? parseInt(form.prep_time) : null,
      cook_time: form.cook_time ? parseInt(form.cook_time) : null,
      servings: form.servings ? parseInt(form.servings) : null,
      // Filtre les lignes vides avant envoi, normalise les noms en minuscules
      // et convertit quantity en float (les inputs retournent toujours des strings).
      ingredients: ingredients
        .filter(ing => ing.ingredient_name.trim() !== '')
        .map(ing => ({
          ingredient_name: ing.ingredient_name.trim().toLowerCase(),
          quantity: ing.quantity ? parseFloat(ing.quantity) : null,
          unit: ing.unit.trim() || null
        })),
      // Puces → { visible_to_all, audience } (traduction dans api/recipes.js).
      ...toApiAudience(audience),
    }

    setSubmitting(true)
    setError(null)
    // 1. La recette (JSON). Un échec ici : rien n'a été créé, on reste sur le formulaire.
    let created
    try {
      setStep({ label: 'Enregistrement de la recette…', progress: null })
      created = await createRecipe(data)
    } catch (err) {
      setError(errorMessage(err))
      setSubmitting(false)
      setStep(null)
      return
    }

    // 2. L'image, dans un second temps (une autre route). Si elle échoue, la recette EXISTE
    // déjà : on ne la perd pas, on ouvre sa page de modification avec le message, pour
    // renvoyer l'image sans tout ressaisir.
    if (hasImageChange(imageChoice)) {
      try {
        await saveImageChoice(created.id, imageChoice, (label, progress) => setStep({ label, progress }))
      } catch (err) {
        navigate(generatePath(ROUTES.recipeEdit, { id: created.id }), {
          state: { imageError: errorMessage(err) },
        })
        return
      }
    }
    navigate(generatePath(ROUTES.recipe, { id: created.id }))
  }

  return (
    <div>
      <h2 className={styles.title}>Créer une recette</h2>
      {error && <p className={styles.error}>Erreur : {error}</p>}
      <form
        className={styles.form}
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') e.preventDefault()
        }}
      >
        <div className={styles.field}>
          <label>Nom de la recette</label>
          <input name="title" value={form.title} onChange={handleChange} placeholder="Sauce Jiper" />
        </div>

        <div className={styles.field}>
          <label>Description</label>
          <textarea name="description" value={form.description} onChange={handleChange} />
        </div>

        <div className={styles.field}>
          <label>Image</label>
          <ImageField value={imageChoice} onChange={setImageChoice} disabled={submitting} />
        </div>

        <div className={styles.field}>
          <label>Ingrédients</label>
          <datalist id="ingredients-list">
            {allIngredients.map(ing => (
              <option key={ing.id} value={ing.name.charAt(0).toUpperCase() + ing.name.slice(1)} />
            ))}
          </datalist>
          {ingredients.map((ing, index) => (
            <div key={index} className={styles.ingredientRow}>
              <input
                className={styles.ingredientName}
                list="ingredients-list"
                name="ingredient_name"
                value={ing.ingredient_name}
                onChange={(e) => handleIngredientChange(index, e)}
                placeholder="Tomate"
              />
              <input
                className={styles.ingredientQuantity}
                type="number"
                name="quantity"
                value={ing.quantity}
                onChange={(e) => handleIngredientChange(index, e)}
                placeholder="200"
              />
              <input
                className={styles.ingredientUnit}
                name="unit"
                value={ing.unit}
                onChange={(e) => handleIngredientChange(index, e)}
                placeholder="g"
              />
              <button
                type="button"
                className={styles.removeButton}
                onClick={() => handleRemoveIngredient(index)}
                aria-label="Supprimer l'ingrédient"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 6h18" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  <line x1="10" y1="11" x2="10" y2="17" />
                  <line x1="14" y1="11" x2="14" y2="17" />
                </svg>
              </button>
            </div>
          ))}
          <button type="button" className={styles.addButton} onClick={handleAddIngredient}>
            + Ajouter un ingrédient
          </button>
        </div>

        <div className={styles.field}>
          <label>Instructions</label>
          <textarea name="instructions" value={form.instructions} onChange={handleChange} />
        </div>

        <div className={styles.field}>
          <label>Temps de préparation (min)</label>
          <input type="number" name="prep_time" value={form.prep_time} onChange={handleChange} />
        </div>

        <div className={styles.field}>
          <label>Temps de cuisson (min)</label>
          <input type="number" name="cook_time" value={form.cook_time} onChange={handleChange} />
        </div>

        <div className={styles.field}>
          <label>Portions</label>
          <input type="number" name="servings" value={form.servings} onChange={handleChange} />
        </div>

        <div className={styles.field}>
          <label htmlFor="audience">Visible par</label>
          <AudienceSelect
            id="audience"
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

export default RecipeCreate