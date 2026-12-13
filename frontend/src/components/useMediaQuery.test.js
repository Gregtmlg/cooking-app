// useMediaQuery : vrai quand l'écran correspond à la requête (largeur simulée, test/viewport.js).

import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { setViewportWidth } from '../test/viewport'
import useMediaQuery from './useMediaQuery'

describe('useMediaQuery', () => {
  it('suit la largeur de l’écran', () => {
    setViewportWidth(390)
    expect(renderHook(() => useMediaQuery('(max-width: 1099.98px)')).result.current).toBe(true)
    setViewportWidth(1280)
    expect(renderHook(() => useMediaQuery('(max-width: 1099.98px)')).result.current).toBe(false)
  })

  it('sans matchMedia (vieux navigateur) : faux, la présentation par défaut', () => {
    setViewportWidth(390) // un téléphone : sans matchMedia, la réponse serait « vrai »
    vi.stubGlobal('matchMedia', undefined)
    expect(renderHook(() => useMediaQuery('(max-width: 1099.98px)')).result.current).toBe(false)
  })
})
