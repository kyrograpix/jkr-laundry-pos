export const JKR_V2_SECRET = 'JKR-LAUNDRY-V2-2026-KEYGEN-SECRET'
const STORAGE_KEY = 'jkr_laundry_v2_activation_v1'

export interface ActivationRecord {
  activated: boolean
  deviceId: string
  shopName: string
  licenseKey: string
  activatedAt: string
}

export function normalizeActivationInput(deviceId: string, shopName: string): string {
  const cleanDevice = deviceId.trim().toUpperCase()
  const cleanShop = shopName.trim().toUpperCase()
  return `${cleanDevice}|${cleanShop}`
}

export async function generateJkrV2Key(deviceId: string, shopName: string): Promise<string> {
  const payload = normalizeActivationInput(deviceId, shopName)
  const enc = new TextEncoder()
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(JKR_V2_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sigBuffer = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(payload))
  const hex = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()

  return `JKR2-${hex.slice(0, 16)}-${hex.slice(16, 32)}`
}

export async function verifyJkrV2Key(
  deviceId: string,
  shopName: string,
  inputKey: string
): Promise<boolean> {
  if (!deviceId.trim() || !shopName.trim() || !inputKey.trim()) return false
  const expected = await generateJkrV2Key(deviceId, shopName)
  return inputKey.trim().toUpperCase() === expected
}

export function getSavedActivation(): ActivationRecord | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ActivationRecord
    return parsed && parsed.activated ? parsed : null
  } catch {
    return null
  }
}

export function saveActivationRecord(record: ActivationRecord): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(record))
}

export function clearActivationRecord(): void {
  localStorage.removeItem(STORAGE_KEY)
}