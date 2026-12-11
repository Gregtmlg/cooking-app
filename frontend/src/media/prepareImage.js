// src/media/prepareImage.js
// Réduit une photo DANS LE NAVIGATEUR avant l'envoi (T4d J4a, décision Q1/M6 du 11/12/2026).
//
// Pourquoi : une photo de téléphone pèse 3 à 15 Mo. Ramenée à 2 400 px de côté, elle pèse
// ≈ 1 Mo : l'envoi est bien plus rapide en 4G, et le serveur décode moins de pixels.
// Ce n'est qu'un CONFORT : le serveur revérifie tout (format, 25 Mo, 50 Mpx) et ré-encode
// de toute façon (WebP, 1 600 / 480 px). Si le navigateur ne sait pas lire l'image (un HEIC
// dans Chrome sur PC, par exemple), on envoie l'original : le serveur, lui, sait le lire.
//
// 2 400 px > 1 600 px (taille servie) : on garde de la marge pour que le serveur réduise
// à partir d'une image encore nette.

const MAX_SIDE = 2400
const JPEG_QUALITY = 0.9
// En dessous de cette taille, une image déjà petite part telle quelle (rien à gagner).
const SMALL_ENOUGH_BYTES = 1.5 * 1024 * 1024

export async function prepareImage(file) {
  let bitmap
  try {
    // imageOrientation 'from-image' : la rotation EXIF du téléphone est appliquée ICI,
    // avant de dessiner (sinon une photo prise debout partirait couchée).
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return file // format que ce navigateur ne sait pas décoder : le serveur s'en chargera
  }

  try {
    const longest = Math.max(bitmap.width, bitmap.height)
    if (longest <= MAX_SIDE && file.size <= SMALL_ENOUGH_BYTES) return file

    const scale = Math.min(1, MAX_SIDE / longest)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const context = canvas.getContext('2d')
    // JPEG n'a pas de transparence : fond blanc plutôt que noir pour un PNG transparent.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
    // Échec de l'encodage, ou résultat pas plus léger : l'original reste le meilleur choix.
    if (!blob || blob.size >= file.size) return file
    const name = file.name.replace(/\.[^.]*$/, '') + '.jpg'
    return new File([blob], name, { type: 'image/jpeg' })
  } catch {
    return file
  } finally {
    bitmap.close()
  }
}
