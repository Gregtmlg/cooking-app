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
    ['Portions', 'spinbutton'],
  ])('« %s » désigne son champ', (label, role) => {
    show()
    expect(screen.getByLabelText(label)).toBe(screen.getByRole(role, { name: label }))
  })

  // Durées en heures et minutes (13/12/2026) : un groupe légendé par durée, deux champs.
  it.each(['Temps de préparation', 'Temps de cuisson'])('« %s » : un groupe, heures et minutes', (legend) => {
    show()
    const group = screen.getByRole('group', { name: legend })
    expect(within(group).getByRole('spinbutton', { name: 'heures' })).toBeInTheDocument()
    expect(within(group).getByRole('spinbutton', { name: 'minutes' })).toBeInTheDocument()
  })

  it('« Visible par » désigne le sélecteur d’audience', () => {
    show({ initialValues: { ...emptyRecipeValues(), audience: [] } })
    expect(screen.getByLabelText('Visible par')).toBeInTheDocument()
  })

  it('les groupes Image et Ingrédients sont nommés par leur légende', () => {
    show()
    expect(screen.getByRole('group', { name: 'Image' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Ingrédients' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Instructions' })).toBeInTheDocument()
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

describe('RecipeForm — ingrédients (T5)', () => {
  const OPTIONS = [
    { id: 1, name: 'farine' },
    { id: 2, name: 'crème fraîche' },
  ]

  it('le nom d’un ingrédient propose les ingrédients connus ; choisir remplit la ligne', async () => {
    const { user, onSave } = show({ ingredientOptions: OPTIONS })
    const field = screen.getByRole('combobox', { name: 'Ingrédient 1' })
    await user.type(field, 'creme')
    await user.click(screen.getByRole('option', { name: 'Crème fraîche' }))
    expect(field).toHaveValue('Crème fraîche')
    await user.type(screen.getByLabelText('Nom de la recette'), 'Crêpes')
    await user.click(screen.getByRole('button', { name: 'Enregistrer la recette' }))
    expect(onSave.mock.calls[0][0].data.ingredients).toEqual([
      { ingredient_name: 'crème fraîche', quantity: null, unit: null },
    ])
  })

  it('X1 : un nom inconnu est signalé comme nouvel ingrédient, et décrit le champ', async () => {
    const { user } = show({ ingredientOptions: OPTIONS })
    const field = screen.getByRole('combobox', { name: 'Ingrédient 1' })
    await user.type(field, 'farinne')
    const hint = screen.getByText('« farinne » sera ajouté comme nouvel ingrédient.')
    expect(field).toHaveAttribute('aria-describedby', hint.id)
  })

  it('X1 : pas de signal pour un ingrédient connu, quelle que soit la casse ou l’accent', async () => {
    const { user } = show({ ingredientOptions: OPTIONS })
    await user.type(screen.getByRole('combobox', { name: 'Ingrédient 1' }), 'CREME FRAICHE')
    expect(screen.queryByText(/sera ajouté comme nouvel ingrédient/)).not.toBeInTheDocument()
  })

  it('X1 : rien pour une ligne vide', () => {
    show({ ingredientOptions: OPTIONS })
    expect(screen.queryByText(/nouvel ingrédient/)).not.toBeInTheDocument()
  })
})
