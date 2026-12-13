// Filet de sécurité React (R4a). Une erreur d'AFFICHAGE ne doit plus donner une page
// blanche : seul le contenu enveloppé est remplacé par un message.

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithAuth } from '../test/renderWithAuth'
import ErrorBoundary from './ErrorBoundary'
import Layout from './Layout'

// Un composant qui plante à l'affichage, comme une page recevant une réponse incomplète.
function Broken() {
  const recipe = undefined
  return <p>{recipe.title}</p>
}

beforeEach(() => {
  // React (et le filet) écrivent l'erreur dans la console : attendu ici, on la tait.
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('ErrorBoundary', () => {
  it('sans erreur, affiche son contenu tel quel', () => {
    render(
      <ErrorBoundary>
        <p>Tout va bien</p>
      </ErrorBoundary>,
    )
    expect(screen.getByText('Tout va bien')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('une erreur d’affichage donne un message, un bouton pour recharger et un lien vers l’accueil', () => {
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    )
    const alert = screen.getByRole('alert')
    expect(within(alert).getByRole('heading', { name: 'Cette page a rencontré un problème' })).toBeInTheDocument()
    expect(within(alert).getByRole('button', { name: 'Recharger la page' })).toBeInTheDocument()
    expect(within(alert).getByRole('link', { name: 'Revenir à l’accueil' })).toHaveAttribute('href', '/')
    // Gardée dans la console pour comprendre (React y écrit aussi : on cherche NOTRE ligne).
    expect(console.error).toHaveBeenCalledWith('Erreur d’affichage attrapée :', expect.any(TypeError), expect.anything())
  })
})

describe('ErrorBoundary dans Layout', () => {
  function show() {
    renderWithAuth(
      <Routes>
        <Route element={<Layout />}>
          <Route path="/recipes" element={<Broken />} />
          <Route path="/recipes/new" element={<p>Formulaire</p>} />
        </Route>
      </Routes>,
      { route: '/recipes' },
    )
  }

  it('l’en-tête reste utilisable quand la page plante', () => {
    show()
    expect(within(screen.getByRole('main')).getByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Navigation principale' })).toBeInTheDocument()
  })

  it('changer de page efface l’erreur', async () => {
    show()
    const user = userEvent.setup()
    await user.click(screen.getByRole('link', { name: 'Créer une recette' }))
    expect(screen.getByText('Formulaire')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
