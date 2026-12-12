// Sélecteur d'audience. Ces tests fixent son CONTRAT (props value / onChange / groups / id
// et règles d'exclusivité) : T5 remplacera le <select> natif par le combobox, et ces
// tests devront rester verts sans changer le composant vu des pages.

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import AudienceSelect from './AudienceSelect'

const GROUPS = [
  { slug: 'famille', name: 'Famille' },
  { slug: 'chuteam', name: 'ChuTeam' },
]

function show(value, onChange = vi.fn()) {
  render(
    <>
      <label htmlFor="audience">Visible par</label>
      <AudienceSelect id="audience" value={value} onChange={onChange} groups={GROUPS} />
    </>,
  )
  return onChange
}

function optionLabels() {
  return within(screen.getByLabelText('Visible par'))
    .getAllByRole('option')
    .map((option) => option.textContent)
}

function chips() {
  const list = screen.queryByRole('list')
  return list ? within(list).getAllByRole('listitem').map((item) => item.firstChild.textContent) : []
}

describe('AudienceSelect', () => {
  it('rien de choisi : message « visible par vous seul » et toutes les options', () => {
    show([])
    expect(screen.getByText(/visible par vous seul/)).toBeInTheDocument()
    expect(optionLabels()).toEqual(['Choisir…', 'Tous', 'Famille', 'ChuTeam', 'Moi uniquement'])
  })

  it('le libellé de la page désigne le champ (prop id)', () => {
    show([])
    expect(screen.getByLabelText('Visible par')).toBeInTheDocument()
  })

  it('choisir une option renvoie la NOUVELLE valeur (composant sans état)', async () => {
    const onChange = show([])
    await userEvent.setup().selectOptions(screen.getByLabelText('Visible par'), 'famille')
    expect(onChange).toHaveBeenCalledWith(['famille'])
  })

  it('un groupe choisi : une puce, et seuls les AUTRES groupes restent proposés', () => {
    show(['famille'])
    expect(chips()).toEqual(['Famille'])
    expect(optionLabels()).toEqual(['Ajouter un groupe…', 'ChuTeam'])
  })

  it('ajouter un second groupe garde le premier', async () => {
    const onChange = show(['famille'])
    await userEvent.setup().selectOptions(screen.getByLabelText('Visible par'), 'chuteam')
    expect(onChange).toHaveBeenCalledWith(['famille', 'chuteam'])
  })

  it.each([
    [['all'], 'Tous'],
    [['private'], 'Moi uniquement'],
  ])('« %s » est exclusif : plus rien à ajouter', (value, label) => {
    show(value)
    expect(chips()).toEqual([label])
    expect(screen.queryByLabelText('Visible par')).not.toBeInTheDocument()
  })

  it('tous les groupes choisis : plus de liste d’ajout', () => {
    show(['famille', 'chuteam'])
    expect(chips()).toEqual(['Famille', 'ChuTeam'])
    expect(screen.queryByLabelText('Visible par')).not.toBeInTheDocument()
  })

  it('retirer une puce renvoie la valeur sans elle', async () => {
    const onChange = show(['famille', 'chuteam'])
    await userEvent.setup().click(screen.getByRole('button', { name: 'Retirer « Famille »' }))
    expect(onChange).toHaveBeenCalledWith(['chuteam'])
  })

  it('un groupe quitté, conservé sur la recette, s’affiche par son slug et se retire', async () => {
    // Règle « conserver un groupe quitté » (22/10) : il n'est plus dans les options.
    const onChange = show(['amis'])
    expect(chips()).toEqual(['amis'])
    await userEvent.setup().click(screen.getByRole('button', { name: 'Retirer « amis »' }))
    expect(onChange).toHaveBeenCalledWith([])
  })
})
