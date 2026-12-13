// Saisie des instructions étape par étape (I1–I3) : gestes de liste au clavier, collage.

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import StepsField from './StepsField'

function Harness({ initial = [''] }) {
  const [steps, setSteps] = useState(initial)
  return (
    <>
      <StepsField value={steps} onChange={setSteps} />
      <output aria-label="Valeur">{JSON.stringify(steps)}</output>
    </>
  )
}

function show(initial) {
  render(<Harness initial={initial} />)
  return { user: userEvent.setup() }
}

const step = (n) => screen.getByRole('textbox', { name: `Étape ${n}` })
const current = () => JSON.parse(screen.getByLabelText('Valeur').textContent)

describe('StepsField', () => {
  it('une étape vide à remplir au départ, en liste numérotée', () => {
    show()
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(step(1)).toHaveValue('')
  })

  it('Entrée en fin d’étape : nouvelle étape vide dessous, curseur dedans (I1)', async () => {
    const { user } = show()
    await user.type(step(1), 'Mélanger.{Enter}')
    expect(current()).toEqual(['Mélanger.', ''])
    expect(step(2)).toHaveFocus()
    await user.type(step(2), 'Cuire.')
    expect(current()).toEqual(['Mélanger.', 'Cuire.'])
  })

  it('Entrée au milieu : coupe l’étape au curseur — pour insérer une étape oubliée', async () => {
    const { user } = show(['Mélanger puis cuire'])
    step(1).focus()
    step(1).setSelectionRange(9, 9) // juste avant « puis »
    await user.keyboard('{Enter}')
    expect(current()).toEqual(['Mélanger ', 'puis cuire'])
    expect(step(2)).toHaveFocus()
    expect(step(2).selectionStart).toBe(0)
  })

  it('Retour arrière dans une étape vide : la supprime et revient à la fin de la précédente', async () => {
    const { user } = show(['Mélanger.', ''])
    await user.click(step(2))
    await user.keyboard('{Backspace}')
    expect(current()).toEqual(['Mélanger.'])
    expect(step(1)).toHaveFocus()
    expect(step(1).selectionStart).toBe('Mélanger.'.length)
  })

  it('Retour arrière dans une étape non vide : efface simplement un caractère', async () => {
    const { user } = show(['Mélanger.', 'Cuire'])
    await user.click(step(2))
    await user.keyboard('{Backspace}')
    expect(current()).toEqual(['Mélanger.', 'Cuir'])
  })

  it('la seule étape, vide, ne disparaît pas', async () => {
    const { user } = show()
    await user.click(step(1))
    await user.keyboard('{Backspace}')
    expect(current()).toEqual([''])
  })

  it('coller plusieurs lignes : une étape par ligne, numéros retirés (I3)', async () => {
    const { user } = show()
    await user.click(step(1))
    await user.paste('1. Mélanger la farine\n\n2. Ajouter le lait\n3. Cuire 45 min')
    expect(current()).toEqual(['Mélanger la farine', 'Ajouter le lait', 'Cuire 45 min'])
    expect(step(3)).toHaveFocus()
  })

  it('coller une seule ligne : collage ordinaire', async () => {
    const { user } = show()
    await user.click(step(1))
    await user.paste('Préchauffer le four')
    expect(current()).toEqual(['Préchauffer le four'])
  })

  it('le bouton « + Ajouter une étape » ajoute une étape à la fin et y place le curseur', async () => {
    const { user } = show(['Mélanger.'])
    await user.click(screen.getByRole('button', { name: '+ Ajouter une étape' }))
    expect(current()).toEqual(['Mélanger.', ''])
    expect(step(2)).toHaveFocus()
  })

  it('supprimer une étape ; supprimer la dernière laisse une étape vide', async () => {
    const { user } = show(['Mélanger.', 'Cuire.'])
    await user.click(screen.getByRole('button', { name: "Supprimer l'étape 1" }))
    expect(current()).toEqual(['Cuire.'])
    await user.click(screen.getByRole('button', { name: "Supprimer l'étape 1" }))
    expect(current()).toEqual([''])
  })
})
