// Le rond d'un profil : photo si le serveur a donné une adresse, sinon l'initiale (R2).
// L'avatar est DÉCORATIF (aria-hidden) : il n'a ni rôle ni nom accessible, d'où des
// recherches directes dans le DOM, exceptionnellement.

import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Avatar from './Avatar'

describe('Avatar', () => {
  it('sans adresse de photo : l’initiale, en majuscule (accents compris)', () => {
    const { container } = render(<Avatar name="élodie" />)
    expect(container.firstChild).toHaveTextContent('É')
    expect(container.querySelector('img')).toBeNull()
  })

  it('nom vide ou absent : un point d’interrogation', () => {
    expect(render(<Avatar name="   " />).container.firstChild).toHaveTextContent('?')
    expect(render(<Avatar />).container.firstChild).toHaveTextContent('?')
  })

  it('avec une adresse : la photo, sans texte alternatif (le nom est écrit à côté)', () => {
    const { container } = render(<Avatar name="Louise" src="/api/v1/profiles/10/photo?v=abc" />)
    const img = container.querySelector('img')
    expect(img).toHaveAttribute('src', '/api/v1/profiles/10/photo?v=abc')
    expect(img).toHaveAttribute('alt', '')
  })

  it('est masqué aux lecteurs d’écran', () => {
    const { container } = render(<Avatar name="Louise" />)
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true')
  })

  it('photo qui ne charge pas : retour à l’initiale ; une NOUVELLE adresse est retentée', () => {
    const { container, rerender } = render(<Avatar name="Louise" src="/photo?v=1" />)
    fireEvent.error(container.querySelector('img'))
    expect(container.querySelector('img')).toBeNull()
    expect(container.firstChild).toHaveTextContent('L')

    rerender(<Avatar name="Louise" src="/photo?v=2" />) // nouvelle photo envoyée entre-temps
    expect(container.querySelector('img')).toHaveAttribute('src', '/photo?v=2')
  })
})
