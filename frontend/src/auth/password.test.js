// Contrôle de confort d'un nouveau mot de passe (le serveur revérifie : 8–128, sinon 422).

import { describe, expect, it } from 'vitest'
import { checkNewPassword, MAX_LENGTH, MIN_LENGTH } from './password'

describe('checkNewPassword', () => {
  it('accepte un mot de passe aux bornes, confirmé', () => {
    expect(checkNewPassword('a'.repeat(MIN_LENGTH), 'a'.repeat(MIN_LENGTH))).toBeNull()
    expect(checkNewPassword('a'.repeat(MAX_LENGTH), 'a'.repeat(MAX_LENGTH))).toBeNull()
  })

  it('refuse une confirmation différente', () => {
    expect(checkNewPassword('motdepasse1', 'motdepasse2')).toBe(
      'Les deux mots de passe ne correspondent pas.',
    )
  })

  it('refuse un mot de passe trop court ou trop long', () => {
    const message = 'Le mot de passe doit contenir entre 8 et 128 caractères.'
    expect(checkNewPassword('a'.repeat(MIN_LENGTH - 1), 'a'.repeat(MIN_LENGTH - 1))).toBe(message)
    expect(checkNewPassword('a'.repeat(MAX_LENGTH + 1), 'a'.repeat(MAX_LENGTH + 1))).toBe(message)
  })

  it('les bornes sont celles du backend (account_service)', () => {
    expect([MIN_LENGTH, MAX_LENGTH]).toEqual([8, 128])
  })

  it('signale d’abord la faute de frappe, avant la longueur', () => {
    expect(checkNewPassword('court', 'autre')).toBe('Les deux mots de passe ne correspondent pas.')
  })
})
