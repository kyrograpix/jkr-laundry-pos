import { db } from '../database/posDatabase'

export interface CustomBrandingSettings {
  businessName: string
  businessTagline: string
  businessAddress: string
  businessContact: string
  businessLogoUrl: string
  ownerDisplayName: string
  ownerRoleLabel: string
  ownerAvatarUrl: string
  primaryColor: string
}

export const DEFAULT_BRANDING: CustomBrandingSettings = {
  businessName: 'JKR LAUNDRY POS',
  businessTagline: 'Wash & Fold • Stain Treatment • DIGITAL SERVICES • Dry Cleaning',
  businessAddress: 'P3, BRGY. MANCRUZ, DAET, CAMARINES NORTE',
  businessContact: '0992 - 846 - 7502',
  businessLogoUrl: '/jkr-pos-logo.png',
  ownerDisplayName: 'Owner',
  ownerRoleLabel: 'Personal POS',
  ownerAvatarUrl: '',
  primaryColor: '#1d4ed8',
}

const LOCAL_BRANDING_CACHE_KEY = 'jkr_pos_custom_branding_v1'

const SETTING_KEYS: Record<keyof CustomBrandingSettings, string> = {
  businessName: 'custom_business_name',
  businessTagline: 'custom_business_tagline',
  businessAddress: 'custom_business_address',
  businessContact: 'custom_business_contact',
  businessLogoUrl: 'custom_business_logo_url',
  ownerDisplayName: 'custom_owner_display_name',
  ownerRoleLabel: 'custom_owner_role_label',
  ownerAvatarUrl: 'custom_owner_avatar_url',
  primaryColor: 'custom_primary_color',
}

function writeBrandingCache(data: CustomBrandingSettings): void {
  try {
    window.localStorage.setItem(LOCAL_BRANDING_CACHE_KEY, JSON.stringify(data))
  } catch {
    // ignore storage quota or privacy mode errors
  }
}

export function getActiveBrandingSync(): CustomBrandingSettings {
  try {
    const raw = window.localStorage.getItem(LOCAL_BRANDING_CACHE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CustomBrandingSettings>
      return {
        ...DEFAULT_BRANDING,
        ...parsed,
        businessName: (parsed.businessName || '').trim() || DEFAULT_BRANDING.businessName,
        businessTagline: (parsed.businessTagline || '').trim() || DEFAULT_BRANDING.businessTagline,
        businessAddress: (parsed.businessAddress || '').trim() || DEFAULT_BRANDING.businessAddress,
        businessContact: (parsed.businessContact || '').trim() || DEFAULT_BRANDING.businessContact,
        primaryColor: /^#[0-9a-fA-F]{6}$/.test(parsed.primaryColor || '')
          ? (parsed.primaryColor as string)
          : DEFAULT_BRANDING.primaryColor,
      }
    }
  } catch {
    // fallback to defaults
  }
  return { ...DEFAULT_BRANDING }
}

export function applyThemeColorToDocument(color?: string) {
  const hex = /^#[0-9a-fA-F]{6}$/.test(String(color || '').trim())
    ? String(color).trim()
    : '#0284c7'
  try {
    window.localStorage.setItem('jkr_ui_theme_color_v1', hex)
  } catch {
    // ignore storage errors
  }
  if (typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--jkr-theme-color', hex)
    document.documentElement.style.setProperty('--accent-color', hex)
    document.documentElement.style.setProperty('--primary-color', hex)
    document.body.style.setProperty('--jkr-theme-color', hex)
  }
}

export async function loadCustomBranding(): Promise<CustomBrandingSettings> {
  const cached = getActiveBrandingSync()
  try {
    const keys = Object.values(SETTING_KEYS)
    const rows = await db.appSettings.where('key').anyOf(keys).toArray()
    const map = new Map(rows.map((r) => [r.key, r.value]))
    const result: CustomBrandingSettings = {
      businessName: map.get(SETTING_KEYS.businessName) || cached.businessName || DEFAULT_BRANDING.businessName,
      businessTagline: map.get(SETTING_KEYS.businessTagline) || cached.businessTagline || DEFAULT_BRANDING.businessTagline,
      businessAddress: map.get(SETTING_KEYS.businessAddress) || cached.businessAddress || DEFAULT_BRANDING.businessAddress,
      businessContact: map.get(SETTING_KEYS.businessContact) || cached.businessContact || DEFAULT_BRANDING.businessContact,
      businessLogoUrl: map.get(SETTING_KEYS.businessLogoUrl) || '',
      ownerDisplayName: map.get(SETTING_KEYS.ownerDisplayName) || cached.ownerDisplayName || DEFAULT_BRANDING.ownerDisplayName,
      ownerRoleLabel: map.get(SETTING_KEYS.ownerRoleLabel) || cached.ownerRoleLabel || DEFAULT_BRANDING.ownerRoleLabel,
      ownerAvatarUrl: map.get(SETTING_KEYS.ownerAvatarUrl) || '',
      primaryColor: map.get(SETTING_KEYS.primaryColor) || cached.primaryColor || DEFAULT_BRANDING.primaryColor,
    }
    writeBrandingCache(result)
    if (typeof document !== 'undefined') { document.title = result.businessName || 'JKR LAUNDRY POS' }
    applyThemeColorToDocument(result.primaryColor)
    return result
  } catch {
    applyThemeColorToDocument(cached.primaryColor)
    return cached
  }
}

export async function saveCustomBranding(data: CustomBrandingSettings): Promise<void> {
  const normalized: CustomBrandingSettings = {
    ...data,
    businessName: (data.businessName || '').trim() || DEFAULT_BRANDING.businessName,
    businessTagline: (data.businessTagline || '').trim() || DEFAULT_BRANDING.businessTagline,
    businessAddress: (data.businessAddress || '').trim() || DEFAULT_BRANDING.businessAddress,
    businessContact: (data.businessContact || '').trim() || DEFAULT_BRANDING.businessContact,
    ownerDisplayName: (data.ownerDisplayName || '').trim() || DEFAULT_BRANDING.ownerDisplayName,
    ownerRoleLabel: (data.ownerRoleLabel || '').trim() || DEFAULT_BRANDING.ownerRoleLabel,
  }
  const now = new Date().toISOString()
  const entries = (Object.keys(SETTING_KEYS) as Array<keyof CustomBrandingSettings>).map((field) => ({
    key: SETTING_KEYS[field],
    value: normalized[field] ?? '',
    updatedAt: now,
  }))
  await db.appSettings.bulkPut(entries)
  writeBrandingCache(normalized)
  if (typeof document !== 'undefined') { document.title = normalized.businessName || 'JKR LAUNDRY POS' }
  applyThemeColorToDocument(normalized.primaryColor)
  window.dispatchEvent(new CustomEvent('jkr-branding-updated', { detail: normalized }))
}

export function compressImageFile(file: File, maxWidth: number, maxHeight: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        let { width, height } = img
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height)
          width = Math.round(width * ratio)
          height = Math.round(height * ratio)
        }
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(String(reader.result || ''))
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        const isPng = file.type === 'image/png' || file.type === 'image/webp'
        resolve(canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.88))
      }
      img.onerror = () => reject(new Error('Invalid image file.'))
      img.src = String(reader.result || '')
    }
    reader.onerror = () => reject(new Error('Failed to read image file.'))
    reader.readAsDataURL(file)
  })
}
