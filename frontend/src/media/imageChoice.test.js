// Application du choix d'image au clic sur « Enregistrer » (décision Q2), pour les trois
// cibles (recette, ma photo, photo par l'admin). La réduction dans le navigateur est
// remplacée par un faux : elle a ses propres tests (prepareImage.test.js).

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { removeRecipeImage, uploadRecipeImage } from '../api/recipes'
import { applyImageChoice, hasImageChange, NO_IMAGE_CHANGE, saveImageChoice } from './imageChoice'
import { prepareImage } from './prepareImage'

vi.mock('./prepareImage', () => ({ prepareImage: vi.fn() }))
vi.mock('../api/recipes', () => ({ uploadRecipeImage: vi.fn(), removeRecipeImage: vi.fn() }))

const original = new File(['xxxx'], 'photo.heic', { type: 'image/heic' })
const prepared = new File(['xx'], 'photo.jpg', { type: 'image/jpeg' })

function fakeTarget() {
  return {
    upload: vi.fn(async (file, onProgress) => {
      onProgress(0.5)
      onProgress(1)
      return { uploaded: file.name }
    }),
    remove: vi.fn(async () => {}),
  }
}

beforeEach(() => {
  vi.mocked(prepareImage).mockResolvedValue(prepared)
})

describe('hasImageChange', () => {
  it('rien de choisi : aucun changement', () => {
    expect(hasImageChange(NO_IMAGE_CHANGE)).toBe(false)
  })

  it('un fichier ou un retrait est un changement', () => {
    expect(hasImageChange({ file: original, remove: false })).toBe(true)
    expect(hasImageChange({ file: null, remove: true })).toBe(true)
  })
})

describe('applyImageChoice', () => {
  it('un fichier est PRÉPARÉ puis envoyé, et la page suit chaque étape', async () => {
    const target = fakeTarget()
    const onStep = vi.fn()

    const result = await applyImageChoice({ file: original, remove: false }, target, onStep)

    expect(prepareImage).toHaveBeenCalledWith(original)
    expect(target.upload).toHaveBeenCalledWith(prepared, expect.any(Function)) // l'image réduite
    expect(target.remove).not.toHaveBeenCalled()
    expect(result).toEqual({ uploaded: 'photo.jpg' })
    expect(onStep.mock.calls).toEqual([
      ["Préparation de l'image…", null],
      ["Envoi de l'image…", 0],
      ["Envoi de l'image…", 0.5],
      ["Envoi de l'image…", 1],
    ])
  })

  it('un retrait appelle remove() et rend null', async () => {
    const target = fakeTarget()
    const onStep = vi.fn()

    const result = await applyImageChoice({ file: null, remove: true }, target, onStep)

    expect(target.remove).toHaveBeenCalledTimes(1)
    expect(target.upload).not.toHaveBeenCalled()
    expect(result).toBeNull()
    expect(onStep).toHaveBeenCalledWith("Retrait de l'image…", null)
  })

  it('sans changement, rien n’est envoyé', async () => {
    const target = fakeTarget()
    expect(await applyImageChoice(NO_IMAGE_CHANGE, target)).toBeNull()
    expect(target.upload).not.toHaveBeenCalled()
    expect(target.remove).not.toHaveBeenCalled()
    expect(prepareImage).not.toHaveBeenCalled()
  })

  it('un nouveau fichier l’emporte sur un retrait demandé', async () => {
    const target = fakeTarget()
    await applyImageChoice({ file: original, remove: true }, target)
    expect(target.upload).toHaveBeenCalledTimes(1)
    expect(target.remove).not.toHaveBeenCalled()
  })

  it('un échec de l’envoi remonte à la page (message « recette enregistrée, pas l’image »)', async () => {
    const target = fakeTarget()
    target.upload.mockRejectedValue(new Error('413'))
    await expect(applyImageChoice({ file: original, remove: false }, target)).rejects.toThrow('413')
  })
})

describe('saveImageChoice (image d’une recette existante)', () => {
  it('envoie vers la recette indiquée', async () => {
    vi.mocked(uploadRecipeImage).mockResolvedValue({ id: 7 })
    await saveImageChoice(7, { file: original, remove: false })
    expect(uploadRecipeImage).toHaveBeenCalledWith(7, prepared, expect.any(Function))
  })

  it('retire l’image de la recette indiquée', async () => {
    await saveImageChoice(7, { file: null, remove: true })
    expect(removeRecipeImage).toHaveBeenCalledWith(7)
  })
})
