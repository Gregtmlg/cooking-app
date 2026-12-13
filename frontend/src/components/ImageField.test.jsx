// ImageField (T6b) : choisir, annuler, retirer, garder. Le champ ne fait qu'exprimer un
// CHOIX ({ file, remove }) ; l'envoi se fait ailleurs (imageChoice). On le monte dans un petit
// parent qui garde la valeur, comme le font les formulaires.

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { NO_IMAGE_CHANGE } from '../media/imageChoice'
import ImageField from './ImageField'

function Harness({ onChoice = () => {}, ...props }) {
  const [value, setValue] = useState(NO_IMAGE_CHANGE)
  return (
    <ImageField
      {...props}
      value={value}
      onChange={(next) => {
        setValue(next)
        onChoice(next)
      }}
    />
  )
}

const photo = (name = 'far.jpg') => new File(['x'], name, { type: 'image/jpeg' })
const fileInput = (container) => container.querySelector('input[type="file"]')

describe('ImageField', () => {
  it('sans image : « Pas d’image » et « Choisir une image » (vocabulaire de la recette)', () => {
    render(<Harness />)
    expect(screen.getByText("Pas d'image")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Choisir une image' })).toBeInTheDocument()
  })

  it('choisir un fichier : aperçu immédiat, puis « Annuler ce choix » revient à l’image actuelle', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:apercu')
    const onChoice = vi.fn()
    const { container } = render(<Harness currentUrl="/media/7.webp" onChoice={onChoice} />)
    const user = userEvent.setup()
    const file = photo()
    await user.upload(fileInput(container), file)
    expect(onChoice).toHaveBeenLastCalledWith({ file, remove: false })
    expect(screen.getByRole('img', { name: "Aperçu de l'image de la recette" })).toHaveAttribute(
      'src',
      'blob:apercu',
    )
    await user.click(screen.getByRole('button', { name: 'Annuler ce choix' }))
    expect(onChoice).toHaveBeenLastCalledWith(NO_IMAGE_CHANGE)
    expect(screen.getByRole('img')).toHaveAttribute('src', '/media/7.webp')
  })

  it('retirer l’image actuelle, puis « Garder l’image » annule le retrait', async () => {
    const onChoice = vi.fn()
    render(<Harness currentUrl="/media/7.webp" onChoice={onChoice} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: "Retirer l'image" }))
    expect(onChoice).toHaveBeenLastCalledWith({ file: null, remove: true })
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText("Pas d'image")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: "Garder l'image" }))
    expect(onChoice).toHaveBeenLastCalledWith(NO_IMAGE_CHANGE)
    expect(screen.getByRole('img')).toHaveAttribute('src', '/media/7.webp')
  })

  it('canRemove={false} (admin) : pas de « Retirer » dans le champ', () => {
    render(<Harness kind="profile" currentUrl="/media/p.webp" canRemove={false} />)
    expect(screen.getByRole('button', { name: 'Changer la photo' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Retirer la photo' })).not.toBeInTheDocument()
  })

  it('l’aperçu précédent est libéré de la mémoire quand on choisit un autre fichier', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValueOnce('blob:a').mockReturnValueOnce('blob:b')
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    const { container } = render(<Harness />)
    const user = userEvent.setup()
    await user.upload(fileInput(container), photo('a.jpg'))
    expect(revoke).not.toHaveBeenCalled()
    await user.upload(fileInput(container), photo('b.jpg'))
    expect(revoke).toHaveBeenCalledWith('blob:a')
    expect(revoke).not.toHaveBeenCalledWith('blob:b') // celui affiché reste valide
  })

  it('pendant un envoi (disabled) : aucun bouton utilisable', () => {
    render(<Harness currentUrl="/media/7.webp" disabled />)
    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled()
  })
})
