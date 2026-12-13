import { useEffect, useId, useState } from 'react'
import { generatePath, useParams, useNavigate, Link } from 'react-router-dom'
import { errorMessage, isNotFoundError } from '../api/client'
import { getRecipe, deleteRecipe } from '../api/recipes'
import Avatar from '../components/Avatar'
import Dialog from '../components/Dialog'
import NotFound from '../components/NotFound'
import ServingsStepper from '../components/ServingsStepper'
import { formatDuration } from '../recipes/durations'
import { displayQuantity, personsLabel } from '../recipes/servings'
import { splitSteps } from '../recipes/steps'
import { ROUTES } from '../routes'
import styles from './RecipeDetail.module.css'

// Capitalise la première lettre d'un nom d'ingrédient pour l'affichage.
// Les noms sont stockés en minuscules en base (normalisés à la création).
function capitalize(str) {
  if (!str) return ''
  return str.charAt(0).toUpperCase() + str.slice(1)
}

// Phrase « Visible par … » à partir de la recette renvoyée par l'API.
function audienceLabel(recipe) {
  if (recipe.visible_to_all) return 'Tous'
  if (recipe.audience.length === 0) return 'Son auteur uniquement'
  return recipe.audience.map((group) => group.name).join(', ')
}

// « 250 g de Farine », « 2 Oignon », « Bouquet garni ». La quantité est adaptée au nombre
// de personnes choisi (recipes/servings.js) ; l'unité et le nom ne changent pas.
function ingredientLabel(ing, fromServings, toServings) {
  const name = capitalize(ing.ingredient.name)
  const quantity = displayQuantity(ing.quantity, fromServings, toServings)
  if (quantity === null) return name
  if (ing.unit === null) return `${quantity} ${name}`
  return `${quantity} ${ing.unit} de ${name}`
}

function RecipeDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [recipe, setRecipe] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notFound, setNotFound] = useState(false)
  // Nombre de personnes choisi (R4b) ; null = celui de la recette. Rien n'est gardé (Q4) :
  // rouvrir la recette la remet à son nombre d'origine.
  const [servings, setServings] = useState(null)
  const headingId = useId() // relie chaque partie (section) à son titre
  // Suppression (R4a, décision P6) : le dialogue du site plutôt que window.confirm (fenêtre
  // grise du navigateur, hors thème). Un refus du serveur s'affiche DANS le dialogue : la
  // page reste là, on peut annuler.
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState(null)

  useEffect(() => {
    // Drapeau `ignore` : une réponse arrivée après qu'on a quitté la page (ou changé de
    // recette) est ignorée. Dette notée le 18/10/2026, soldée ici.
    let ignore = false
    getRecipe(id)
      .then((data) => {
        if (!ignore) setRecipe(data)
      })
      .catch((err) => {
        if (ignore) return
        if (isNotFoundError(err)) setNotFound(true)
        else setError(errorMessage(err))
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [id])

  if (loading) return <p>Chargement...</p>
  if (notFound) return <NotFound />
  if (error) return <p>Erreur : {error}</p>

  const steps = splitSteps(recipe.instructions)

  function openDeleteDialog() {
    setDeleteError(null)
    setConfirmingDelete(true)
  }

  async function confirmDelete() {
    setDeleting(true)
    try {
      await deleteRecipe(id)
      navigate(ROUTES.recipes)
    } catch (err) {
      setDeleteError(errorMessage(err))
      setDeleting(false)
    }
  }

  // Deux colonnes sur grand écran (R4b) : ingrédients à gauche, étapes à droite. Sans
  // étapes, une seule colonne (sinon les ingrédients resteraient dans un tiers de page).
  const twoColumns = steps.length > 0
  const prepTime = formatDuration(recipe.prep_time)
  const cookTime = formatDuration(recipe.cook_time)

  // Le réglage des personnes n'a de sens qu'avec un nombre de personnes ET au moins une
  // quantité à recalculer. Sinon, le nombre (s'il existe) reste dans la ligne d'infos.
  const original = recipe.servings
  const canScale = Boolean(original) && recipe.ingredients.some((ing) => ing.quantity !== null)
  const shownServings = canScale ? (servings ?? original) : original
  const scaled = shownServings !== original

  return (
    <div className={styles.page}>
      <Link to={ROUTES.recipes} className={styles.backLink}>← Retour à la liste</Link>
      <div className={styles.card}>
        {recipe.image && (
          <img className={styles.image} src={recipe.image.url} alt={`Photo de la recette « ${recipe.title} »`} />
        )}
        <div className={styles.heading}>
          <div>
            <h2 className={styles.title}>{recipe.title}</h2>
            <p className={styles.description}>{recipe.description}</p>
          </div>
          {/* L'auteur : avatar, le nom dessous (D3). Photo seulement si le serveur en donne
              l'adresse (can_see_photo) ; sinon l'initiale. Le nom, lui, est toujours là. */}
          {recipe.author && (
            <p className={styles.author}>
              <Avatar
                name={recipe.author.display_name}
                src={recipe.author.thumbnail_url}
                size="md"
              />
              <span className={styles.authorName}>
                <span className={styles.authorLabel}>Par </span>
                {recipe.author.display_name}
              </span>
            </p>
          )}
        </div>

        <div className={styles.meta}>
          {/* Durées (13/12/2026) : en heures au-delà de 90 min ; une durée nulle n'est pas
              affichée (avant, `0 && …` laissait un « 0 » isolé à l'écran). */}
          {prepTime && <span>Préparation : {prepTime}</span>}
          {cookTime && <span>Cuisson : {cookTime}</span>}
          {original && !canScale && <span>{personsLabel(original)}</span>}
        </div>

        <p className={styles.audience}>Visible par : {audienceLabel(recipe)}</p>

        {/* Deux colonnes sur grand écran (CSS) ; chaque partie est une région nommée par
            son titre, que les lecteurs d'écran listent comme repère. */}
        <div className={twoColumns ? `${styles.body} ${styles.twoColumns}` : styles.body}>
          <section className={styles.ingredients} aria-labelledby={`${headingId}-ingredients`}>
            <h3 id={`${headingId}-ingredients`} className={styles.sectionTitle}>
              Ingrédients
            </h3>
            {canScale && (
              <ServingsStepper value={shownServings} original={original} onChange={setServings} />
            )}
            {recipe.ingredients.length === 0 ? (
              <p>Aucun ingrédient n'a été listé.</p>
            ) : (
              <ul className={styles.ingredientGrid}>
                {recipe.ingredients.map((ing, index) => (
                  <li key={index} className={styles.ingredientItem}>
                    {ingredientLabel(ing, original, shownServings)}
                  </li>
                ))}
              </ul>
            )}
            {/* Q5 : les étapes sont du texte libre, on ne les recalcule pas. On le dit
                honnêtement, sans affirmer qu'elles sont fausses (« la moitié de la farine »). */}
            {scaled && steps.length > 0 && (
              <p className={styles.scaleNote}>
                Les quantités mentionnées dans les instructions devront peut-être être adaptées.
              </p>
            )}
          </section>

          {/* Instructions en étapes : une ligne du texte = une étape (recipes/steps.js).
              Sans instructions, la section n'apparaît pas. */}
          {steps.length > 0 && (
            <section aria-labelledby={`${headingId}-steps`}>
              <h3 id={`${headingId}-steps`} className={styles.sectionTitle}>
                Instructions
              </h3>
              <ol className={styles.steps}>
                {steps.map((step, index) => (
                  <li key={index} className={styles.stepItem}>
                    <span className={styles.stepNumber} aria-hidden="true">
                      {index + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        {/* Droits calculés par le SERVEUR (can_edit) : le front n'en recalcule aucun. */}
        {recipe.can_edit && (
          <div className={styles.actions}>
            <Link to={generatePath(ROUTES.recipeEdit, { id })} className={styles.editButton}>Modifier</Link>
            <button type="button" onClick={openDeleteDialog} className={styles.deleteButton}>
              Supprimer
            </button>
          </div>
        )}

        {confirmingDelete && (
          <Dialog
            title="Supprimer la recette ?"
            error={deleteError}
            onSubmit={confirmDelete}
            onCancel={() => setConfirmingDelete(false)}
            submitLabel="Supprimer"
            busy={deleting}
            danger
          >
            <p>« {recipe.title} » sera supprimée définitivement.</p>
          </Dialog>
        )}
      </div>
    </div>
  )
}

export default RecipeDetail
