// Largeur du contenu selon la page.

import { describe, expect, it } from 'vitest'
import { pageWidthFor } from './pageWidth'

describe('pageWidthFor', () => {
  it.each([
    ['/recipes', 'wide'],
    ['/recipes/', 'wide'],
    ['/admin', 'full'],
    ['/admin/profils', 'full'],
    ['/recipes/7', 'recipe'],
    ['/recipes/new', 'reading'], // pas pris pour la recette « new »
    ['/recipes/7/edit', 'reading'],
    ['/profil', 'reading'],
    ['/une-page-future', 'reading'],
  ])('%s → %s', (pathname, width) => {
    expect(pageWidthFor(pathname)).toBe(width)
  })

  it('« /administration » n’est pas « /admin » (correspondance par segment, pas par préfixe)', () => {
    expect(pageWidthFor('/administration')).toBe('reading')
  })
})
