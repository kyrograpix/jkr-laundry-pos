
import { db } from '../database/posDatabase'

const PIN_SETTING_KEY = 'adminPinCredential'
const PBKDF2_ITERATIONS = 310000

interface PinCredential {
  salt: string
  hash: string
  iterations: number
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return btoa(binary)
}

function fromBase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0))
}

async function derivePinHash(
  pin: string,
  salt: Uint8Array,
  iterations: number
): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error(
      'Secure browser cryptography is unavailable. Open the POS through its localhost launcher.'
    )
  }

  const encoder = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  )

  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  )

  return toBase64(new Uint8Array(bits))
}

export async function isAdminPinConfigured(): Promise<boolean> {
  const record = await db.appSettings.get(PIN_SETTING_KEY)
  return Boolean(record?.value)
}

export async function setAdminPin(pin: string): Promise<void> {
  if (!/^\d{4,8}$/.test(pin)) {
    throw new Error('PIN must contain 4 to 8 digits.')
  }

  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await derivePinHash(pin, salt, PBKDF2_ITERATIONS)

  const credential: PinCredential = {
    salt: toBase64(salt),
    hash,
    iterations: PBKDF2_ITERATIONS,
  }

  await db.appSettings.put({
    key: PIN_SETTING_KEY,
    value: JSON.stringify(credential),
    updatedAt: new Date().toISOString(),
  })
}

export async function verifyAdminPin(pin: string): Promise<boolean> {
  const record = await db.appSettings.get(PIN_SETTING_KEY)
  if (!record?.value) return false

  try {
    const credential = JSON.parse(record.value) as PinCredential
    const salt = fromBase64(credential.salt)
    const candidateHash = await derivePinHash(
      pin,
      salt,
      credential.iterations
    )

    const expected = fromBase64(credential.hash)
    const actual = fromBase64(candidateHash)

    if (expected.length !== actual.length) return false

    let difference = 0
    for (let index = 0; index < expected.length; index++) {
      difference |= expected[index] ^ actual[index]
    }

    return difference === 0
  } catch {
    return false
  }
}
