// src/components/ImageField.jsx
// Champ « image de couverture » des formulaires de recette (T4d J4a).
//
// Composant CONTRÔLÉ (comme AudienceSelect) : il n'envoie rien. Il décrit seulement ce que
// l'utilisateur a choisi, et c'est la page qui agit au clic sur « Enregistrer » (décision Q2) :
//   value = { file: File | null, remove: boolean }
//   - file   : une nouvelle image choisie (aperçu local, pas encore envoyée) ;
//   - remove : retirer l'image actuelle (seulement en modification).
// Avant « Enregistrer », tout n'est qu'un aperçu : quitter la page n'a rien changé.

import { useEffect, useId, useRef, useState } from 'react'
import { NO_IMAGE_CHANGE } from '../media/imageChoice'
import styles from './ImageField.module.css'

export default function ImageField({ currentUrl = null, value, onChange, disabled = false }) {
  const inputId = useId()
  const inputRef = useRef(null)
  // Aperçu d'un fichier local : une adresse « blob: » créée par le navigateur AU MOMENT DU
  // CHOIX (dans le gestionnaire d'événement), puis libérée quand un autre fichier la remplace
  // ou que le champ disparaît — sinon la mémoire de l'image n'est jamais rendue.
  const [preview, setPreview] = useState(null) // { file, url } ou null
  useEffect(() => {
    if (!preview) return undefined
    return () => URL.revokeObjectURL(preview.url)
  }, [preview])

  const localUrl = value.file && preview?.file === value.file ? preview.url : null
  const shown = value.file ? localUrl : value.remove ? null : currentUrl

  function handleFile(event) {
    const file = event.target.files?.[0]
    if (file) {
      setPreview({ file, url: URL.createObjectURL(file) })
      onChange({ file, remove: false })
    }
    event.target.value = '' // permet de re-choisir le même fichier après un « Annuler »
  }

  return (
    <div className={styles.field}>
      <div className={styles.preview}>
        {shown ? (
          <img src={shown} alt="Aperçu de l'image de la recette" className={styles.image} />
        ) : (
          <span className={styles.placeholder}>Pas d'image</span>
        )}
      </div>

      <div className={styles.actions}>
        {/* accept="image/*" : sur iPhone, laisse le sélecteur de photos convertir en JPEG. */}
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/*"
          className={styles.hiddenInput}
          onChange={handleFile}
          disabled={disabled}
        />
        <button
          type="button"
          className={styles.button}
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
        >
          {shown ? "Changer l'image" : 'Choisir une image'}
        </button>
        {value.file && (
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => onChange(NO_IMAGE_CHANGE)}
            disabled={disabled}
          >
            Annuler ce choix
          </button>
        )}
        {!value.file && currentUrl && !value.remove && (
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => onChange({ file: null, remove: true })}
            disabled={disabled}
          >
            Retirer l'image
          </button>
        )}
        {value.remove && (
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => onChange(NO_IMAGE_CHANGE)}
            disabled={disabled}
          >
            Garder l'image
          </button>
        )}
      </div>
      <p className={styles.hint}>
        JPEG, PNG, WebP ou HEIC (photo d'iPhone). Appliqué au clic sur « Enregistrer ».
      </p>
    </div>
  )
}
