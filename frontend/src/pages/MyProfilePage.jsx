// src/pages/MyProfilePage.jsx
// « Mon profil » (T4d J4b, décision R1) : ouverte par le menu de l'avatar et par la page
// d'accueil. La photo du profil CHOISI, le thème (déplacé de l'en-tête au relooking R1) et
// « Mes recettes » (R2). Plus tard : code PIN, préférences, favoris.
//
// « Mes recettes » (décision L3) : la liste déjà renvoyée par le serveur (recettes VISIBLES
// par ce profil), filtrée ici sur l'auteur. Complet, car un propriétaire voit toujours ses
// propres recettes ; provisoire, comme la recherche, jusqu'à l'épopée B.
//
// Même déroulé que l'image d'une recette (J4a) : ImageField décrit le choix, rien ne part
// avant « Enregistrer » (Q2) ; la photo est réduite dans le navigateur puis envoyée (Q1).
// Après l'envoi, on RELIT la session : c'est elle qui porte l'adresse de la photo, et
// l'en-tête la lit là. Nouvelle photo = nouvelle adresse (`?v=`) : l'avatar se recharge.

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { removeMyPhoto, uploadMyPhoto } from '../api/profiles'
import { getRecipes } from '../api/recipes'
import { useAuth } from '../auth/AuthContext'
import Avatar from '../components/Avatar'
import ImageField from '../components/ImageField'
import RecipeGrid from '../components/RecipeGrid'
import SubmitStatus from '../components/SubmitStatus'
import ThemeSelect from '../components/ThemeSelect'
import { applyImageChoice, hasImageChange, NO_IMAGE_CHANGE } from '../media/imageChoice'
import { ROUTES } from '../routes'
import styles from './MyProfilePage.module.css'

const MY_PHOTO = { upload: uploadMyPhoto, remove: removeMyPhoto }

export default function MyProfilePage() {
  // Sous RequireProfile : profile n'est jamais null ici.
  const { profile, themeOptions, refresh } = useAuth()
  const [choice, setChoice] = useState(NO_IMAGE_CHANGE)
  const [submitting, setSubmitting] = useState(false)
  const [step, setStep] = useState(null) // { label, progress } ou null
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  // Mes recettes : null tant que la liste n'est pas arrivée.
  const [myRecipes, setMyRecipes] = useState(null)
  const [recipesError, setRecipesError] = useState(null)

  useEffect(() => {
    let ignore = false
    getRecipes()
      .then((recipes) => {
        if (!ignore) setMyRecipes(recipes.filter((recipe) => recipe.author?.id === profile.id))
      })
      .catch((err) => {
        if (!ignore) setRecipesError(errorMessage(err, 'Vos recettes n’ont pas pu être chargées.'))
      })
    return () => {
      ignore = true
    }
  }, [profile.id])

  function handleChange(next) {
    setChoice(next)
    setNotice(null) // un nouveau choix efface le « Photo enregistrée » précédent
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!hasImageChange(choice)) return
    setError(null)
    setNotice(null)
    setSubmitting(true)
    try {
      await applyImageChoice(choice, MY_PHOTO, (label, progress) => setStep({ label, progress }))
      await refresh()
      setNotice(choice.file ? 'Photo enregistrée.' : 'Photo retirée.')
      setChoice(NO_IMAGE_CHANGE)
    } catch (err) {
      setError(errorMessage(err, "La photo n'a pas pu être enregistrée. Réessayez."))
    } finally {
      setSubmitting(false)
      setStep(null)
    }
  }

  return (
    <div>
      <div className={styles.identity}>
        <Avatar name={profile.display_name} src={profile.photo_url} size="lg" />
        <div>
          <h2 className={styles.title}>Mon profil</h2>
          <p className={styles.name}>{profile.display_name}</p>
        </div>
      </div>

      <section className={styles.card} aria-labelledby="my-photo-title">
        <h3 id="my-photo-title" className={styles.sectionTitle}>
          Photo
        </h3>
        <p className={styles.hint}>
          Visible par les membres de vos groupes, par les personnes qui partagent votre compte
          et par l'administrateur.
        </p>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <form className={styles.form} onSubmit={handleSubmit}>
          <ImageField
            kind="profile"
            currentUrl={profile.photo_url}
            value={choice}
            onChange={handleChange}
            disabled={submitting}
          />
          <div>
            <button
              type="submit"
              className={styles.submitButton}
              disabled={submitting || !hasImageChange(choice)}
            >
              {submitting ? 'Enregistrement…' : 'Enregistrer'}
            </button>
            <SubmitStatus step={step} />
            {notice && (
              <p className={styles.notice} role="status">
                {notice}
              </p>
            )}
          </div>
        </form>
      </section>

      {/* Un seul thème possible (un groupe, ou aucun) : rien à choisir, rien à afficher. */}
      {themeOptions.length >= 2 && (
        <section className={styles.card} aria-labelledby="my-theme-title">
          <h3 id="my-theme-title" className={styles.sectionTitle}>
            Thème
          </h3>
          <p className={styles.hint}>
            Vous faites partie de plusieurs groupes : choisissez les couleurs et le fond que
            vous préférez.
          </p>
          <ThemeSelect id="my-theme" />
        </section>
      )}

      <section className={styles.recipes} aria-labelledby="my-recipes-title">
        <h3 id="my-recipes-title" className={styles.sectionTitle}>
          Mes recettes{myRecipes && myRecipes.length > 0 ? ` (${myRecipes.length})` : ''}
        </h3>
        {recipesError && (
          <p className={styles.error} role="alert">
            {recipesError}
          </p>
        )}
        {!recipesError && myRecipes === null && <p className={styles.hint}>Chargement…</p>}
        {myRecipes?.length === 0 && (
          <p className={styles.hint}>
            Vous n'avez encore publié aucune recette.{' '}
            <Link className={styles.inlineLink} to={ROUTES.recipeNew}>
              Créer une recette
            </Link>
          </p>
        )}
        {myRecipes?.length > 0 && <RecipeGrid recipes={myRecipes} />}
      </section>
    </div>
  )
}
