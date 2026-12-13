// useAuth hors de AuthProvider (T6b) : une erreur de câblage doit échouer fort et tôt,
// avec un message qui dit quoi faire, plutôt qu'un « Cannot read properties of null » loin.

import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useAuth } from './AuthContext'

describe('useAuth', () => {
  it('hors de AuthProvider : erreur explicite', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {}) // React journalise l'erreur
    expect(() => renderHook(() => useAuth())).toThrow('useAuth doit être utilisé sous AuthProvider')
  })
})
