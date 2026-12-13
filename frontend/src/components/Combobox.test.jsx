// Combobox (T5) : on le pilote comme un utilisateur — en tapant, au clavier, à la souris —
// et on vérifie ce qu'un lecteur d'écran percevrait (rôles, aria-expanded, option active).

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import Combobox from './Combobox'

const OPTIONS = ['pomme', 'pomme de terre', 'compote de pommes', 'beurre', 'bœuf', 'farine']

// Composant contrôlé : un petit parent garde la valeur, comme le ferait RecipeForm.
function Harness({ onChange = () => {} }) {
  const [value, setValue] = useState('')
  return (
    <>
      <Combobox
        aria-label="Ingrédient 1"
        name="ingredient_name"
        value={value}
        onChange={(text) => {
          setValue(text)
          onChange(text)
        }}
        options={OPTIONS}
      />
      <button type="button">Ailleurs</button>
    </>
  )
}

function show() {
  const onChange = vi.fn()
  render(<Harness onChange={onChange} />)
  return { onChange, user: userEvent.setup(), field: screen.getByRole('combobox', { name: 'Ingrédient 1' }) }
}

const optionTexts = () => screen.getAllByRole('option').map((option) => option.textContent)

describe('Combobox', () => {
  it('fermé au départ, même quand on entre dans le champ (X2)', async () => {
    const { user, field } = show()
    await user.click(field)
    expect(field).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('option')).not.toBeInTheDocument()
  })

  it('s’ouvre au premier caractère : suggestions filtrées et classées', async () => {
    const { user, field } = show()
    await user.type(field, 'pom')
    expect(field).toHaveAttribute('aria-expanded', 'true')
    expect(optionTexts()).toEqual(['Pomme', 'Pomme de terre', 'Compote de pommes'])
    expect(screen.getByRole('status')).toHaveTextContent('3 suggestions')
  })

  it('le texte de la suggestion garde ses espaces autour de la partie en gras', async () => {
    const { user, field } = show()
    await user.type(field, 'pom')
    const option = screen.getByRole('option', { name: 'Compote de pommes' })
    expect(option.querySelector('span').textContent).toBe('Compote de pommes')
  })

  it('le champ désigne sa liste (aria-controls)', async () => {
    const { user, field } = show()
    await user.type(field, 'b')
    expect(document.getElementById(field.getAttribute('aria-controls'))).toBe(screen.getByRole('listbox'))
  })

  it('la partie trouvée est en gras, même à travers « œ »', async () => {
    const { user, field } = show()
    await user.type(field, 'boeuf')
    const option = screen.getByRole('option', { name: 'Bœuf' })
    expect(within(option).getByText('Bœuf', { selector: 'b' })).toBeInTheDocument()
  })

  it('↓ désigne une suggestion SANS quitter le champ, Entrée la choisit', async () => {
    const { user, field, onChange } = show()
    await user.type(field, 'pom')
    await user.keyboard('{ArrowDown}{ArrowDown}')
    const second = screen.getByRole('option', { name: 'Pomme de terre' })
    expect(second).toHaveAttribute('aria-selected', 'true')
    expect(field).toHaveAttribute('aria-activedescendant', second.id)
    expect(field).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(field).toHaveValue('Pomme de terre')
    expect(onChange).toHaveBeenLastCalledWith('Pomme de terre')
    expect(field).toHaveAttribute('aria-expanded', 'false')
  })

  it('↑ depuis le haut repart du bas (parcours en boucle)', async () => {
    const { user, field } = show()
    await user.type(field, 'pom')
    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('option', { name: 'Compote de pommes' })).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('option', { name: 'Pomme' })).toHaveAttribute('aria-selected', 'true')
  })

  it('un clic (ou un toucher) sur une suggestion la choisit — le piège du focus est évité', async () => {
    const { user, field } = show()
    await user.type(field, 'far')
    await user.click(screen.getByRole('option', { name: 'Farine' }))
    expect(field).toHaveValue('Farine')
    expect(field).toHaveFocus()
  })

  it('Échap ferme la liste et garde le texte tapé', async () => {
    const { user, field } = show()
    await user.type(field, 'pom')
    await user.keyboard('{Escape}')
    expect(field).toHaveAttribute('aria-expanded', 'false')
    expect(field).toHaveValue('pom')
  })

  it('↓ rouvre la liste après Échap', async () => {
    const { user, field } = show()
    await user.type(field, 'pom')
    await user.keyboard('{Escape}{ArrowDown}')
    expect(field).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('option', { name: 'Pomme' })).toHaveAttribute('aria-selected', 'true')
  })

  it('quitter le champ ferme la liste', async () => {
    const { user, field } = show()
    await user.type(field, 'pom')
    await user.click(screen.getByRole('button', { name: 'Ailleurs' }))
    expect(field).toHaveAttribute('aria-expanded', 'false')
  })

  it('saisie libre : un texte sans suggestion reste tel quel, liste fermée', async () => {
    const { user, field, onChange } = show()
    await user.type(field, 'safran')
    expect(field).toHaveAttribute('aria-expanded', 'false')
    expect(onChange).toHaveBeenLastCalledWith('safran')
  })

  it('Entrée sans suggestion désignée ne choisit rien', async () => {
    const { user, field } = show()
    await user.type(field, 'pom{Enter}')
    expect(field).toHaveValue('pom')
  })

  it('taper de nouveau efface la désignation précédente', async () => {
    const { user, field } = show()
    await user.type(field, 'pom')
    await user.keyboard('{ArrowDown}')
    await user.type(field, 'me')
    expect(field).not.toHaveAttribute('aria-activedescendant')
  })
})
