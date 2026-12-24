import { describe, expect, test } from 'vite-plus/test'

import { createClientId } from '../client-id'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

describe('createClientId', () => {
  test('returns an RFC 4122 UUID when randomUUID is missing', () => {
    const ownRandomUUID = Object.getOwnPropertyDescriptor(crypto, 'randomUUID')
    Object.defineProperty(crypto, 'randomUUID', {
      configurable: true,
      value: undefined,
    })
    try {
      expect(createClientId()).toMatch(uuidPattern)
    } finally {
      if (ownRandomUUID) Object.defineProperty(crypto, 'randomUUID', ownRandomUUID)
      else delete (crypto as { randomUUID?: unknown }).randomUUID
    }
  })
})
