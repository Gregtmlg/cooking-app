// Réduction d'une photo dans le navigateur avant l'envoi (décision Q1).
//
// jsdom ne sait ni décoder une image (createImageBitmap) ni dessiner (canvas). On teste
// donc la DÉCISION — réduire ou envoyer l'original, à quelle taille — en remplaçant le
// décodage et le dessin par des doublures. Le rendu réel a été vérifié dans le navigateur.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prepareImage } from './prepareImage'

const MB = 1024 * 1024

function photo(bytes, name = 'IMG_0042.HEIC') {
  return new File([new Uint8Array(bytes)], name, { type: 'image/heic' })
}

// Décodage simulé : une image de `width` × `height` pixels.
function decodesTo(width, height) {
  const bitmap = { width, height, close: vi.fn() }
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap))
  return bitmap
}

// Dessin simulé : on note ce qui est dessiné, et l'encodage JPEG rend `encodedBytes` octets
// (ou null, comme un navigateur qui échoue).
let context
function encodesTo(encodedBytes) {
  context = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
    callback(encodedBytes === null ? null : new Blob([new Uint8Array(encodedBytes)], { type: 'image/jpeg' }))
  })
}

beforeEach(() => {
  encodesTo(MB)
})

describe('prepareImage', () => {
  it('format illisible par ce navigateur (HEIC sous Chrome) : l’original part', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new DOMException('bad')))
    const file = photo(3 * MB)
    expect(await prepareImage(file)).toBe(file)
  })

  it('demande au navigateur d’appliquer l’orientation de la photo', async () => {
    decodesTo(1000, 800)
    const file = photo(MB)
    await prepareImage(file)
    expect(createImageBitmap).toHaveBeenCalledWith(file, { imageOrientation: 'from-image' })
  })

  it('image déjà petite (≤ 2 400 px et ≤ 1,5 Mo) : l’original part, sans dessin', async () => {
    const bitmap = decodesTo(2400, 1600)
    const file = photo(1.5 * MB)
    expect(await prepareImage(file)).toBe(file)
    expect(context.drawImage).not.toHaveBeenCalled()
    expect(bitmap.close).toHaveBeenCalled() // mémoire du décodage libérée
  })

  it('grande photo : réduite à 2 400 px sur le plus grand côté, en JPEG', async () => {
    const bitmap = decodesTo(4000, 3000)
    const result = await prepareImage(photo(9 * MB))

    expect(context.drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 2400, 1800)
    expect(result).toBeInstanceOf(File)
    expect(result.name).toBe('IMG_0042.jpg')
    expect(result.type).toBe('image/jpeg')
    expect(result.size).toBe(MB)
    expect(bitmap.close).toHaveBeenCalled()
  })

  it('photo en portrait : c’est la hauteur qui est ramenée à 2 400 px', async () => {
    const bitmap = decodesTo(3000, 4000)
    await prepareImage(photo(9 * MB))
    expect(context.drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1800, 2400)
  })

  it('petite en pixels mais lourde : ré-encodée sans être agrandie', async () => {
    const bitmap = decodesTo(1200, 900)
    await prepareImage(photo(4 * MB))
    expect(context.drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1200, 900)
  })

  it('fond blanc sous l’image (un PNG transparent ne devient pas noir en JPEG)', async () => {
    decodesTo(4000, 3000)
    await prepareImage(photo(9 * MB, 'logo.png'))
    expect(context.fillStyle).toBe('#fff')
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 2400, 1800)
  })

  it('résultat pas plus léger que l’original : l’original part', async () => {
    decodesTo(4000, 3000)
    encodesTo(3 * MB)
    const file = photo(2 * MB)
    expect(await prepareImage(file)).toBe(file)
  })

  it('encodage refusé par le navigateur : l’original part', async () => {
    decodesTo(4000, 3000)
    encodesTo(null)
    const file = photo(9 * MB)
    expect(await prepareImage(file)).toBe(file)
  })

  it('dessin impossible (pas de contexte 2D) : l’original part, la mémoire est libérée', async () => {
    const bitmap = decodesTo(4000, 3000)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const file = photo(9 * MB)
    expect(await prepareImage(file)).toBe(file)
    expect(bitmap.close).toHaveBeenCalled()
  })
})
