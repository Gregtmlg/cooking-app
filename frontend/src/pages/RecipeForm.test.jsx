// Le formulaire commun (R3) : chaque champ se trouve par son LIBELLÉ, comme le ferait un
// lecteur d'écran. Impossible avant R3 (libellés non reliés à leurs champs).

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import RecipeForm from './RecipeForm'
import { emptyRecipeValues } from './recipeFormValues'

function show(props = {}) {
  const onSave = props.onSave ?? vi.fn().mockResolvedValue(null)
  render(
    <RecipeForm
      title="Créer une recette"
      initialValues={emptyRecipeValues()}
      audienceGroups={[{ slug: 'famille', name: 'Famille' }]}
      {...props}
      onSave={onSave}
    />,
  )
  return { onSave, user: userEvent.setup() }
}

describe('RecipeForm — libellés reliés', () => {
  it.each([
    ['Nom de la recette', 'textbox'],
    ['Description', 'textbox'],
    ['Instructions', 'textbox'],
    ['Temps de préparation (min)', 'spinbutton'],
    ['Temps de cuisson (min)', 'spinbutton'],
    ['Portions', 'spinbutton'],
  ])('« %s » désigne son champ', (label, role) => {
    show()
    expect(screen.getByLabelText(label)).toBe(screen.getByRole(role, { name: label }))
  })

  it('« Visible par » désigne le sélecteur d’audience', () => {
    show({ initialValues: { ...emptyRecipeValues(), audience: [] } })
    expect(screen.getByLabelText('Visible par')).toBeInTheDocument()
  })

  it('les groupes Image et Ingrédients sont nommés par leur légende', () => {
    show()
    expect(screen.getByRole('group', { name: 'Image' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Ingrédients' })).toBeInTheDocument()
  })

  it('chaque ligne d’ingrédient a des champs numérotés', async () => {
    const { user } = show()
    await user.click(screen.getByRole('button', { name: '+ Ajouter un ingrédient' }))
    const group = screen.getByRole('group', { name: 'Ingrédients' })
    expect(within(group).getByRole('combobox', { name: 'Ingrédient 2' })).toBeInTheDocument()
    expect(within(group).getByRole('spinbutton', { name: "Quantité de l'ingrédient 2" })).toBeInTheDocument()
    expect(within(group).getByRole('textbox', { name: "Unité de l'ingrédient 2" })).toBeInTheDocument()
    expect(within(group).getByRole('button', { name: "Supprimer l'ingrédient 2" })).toBeInTheDocument()
  })

  it('deux formulaires sur une page n’auraient pas les mêmes identifiants', () => {
    render(
      <>
        <RecipeForm title="A" initialValues={emptyRecipeValues()} onSave={vi.fn()} />
        <RecipeForm title="B" initialValues={emptyRecipeValues()} onSave={vi.fn()} />
      </>,
    )
    const [first, second] = screen.getAllByLabelText('Nom de la recette')
    expect(first.id).not.toBe(second.id)
  })
})

describe('RecipeForm — envoi', () => {
  it('pendant l’envoi : bouton grisé, étape affichée ; un message renvoyé par la page s’affiche', async () => {
    let finish
    const onSave = vi.fn(() => new Promise((resolve) => (finish = resolve)))
    const { user } = show({ onSave })
    await user.type(screen.getByLabelText('Nom de la recette'), 'Far')
    await user.click(screen.getByRole('button', { name: 'Enregistrer la recette' }))
    expect(screen.getByRole('button', { name: 'Enregistrer la recette' })).toBeDisabled()
    expect(screen.getByText('Enregistrement de la recette…')).toBeInTheDocument()

    finish('Groupe interdit.')
    expect(await screen.findByText('Erreur : Groupe interdit.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enregistrer la recette' })).toBeEnabled()
  })

  it('un second clic pendant l’envoi n’envoie pas deux fois', async () => {
    const onSave = vi.fn(() => new Promise(() => {}))
    const { user } = show({ onSave })
    await user.type(screen.getByLabelText('Nom de la recette'), 'Far')
    const button = screen.getByRole('button', { name: 'Enregistrer la recette' })
    await user.click(button)
    await user.click(button)
    expect(onSave).toHaveBeenCalledTimes(1)
  })
})
