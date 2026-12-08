export interface EditableLaundryService {
  id: string
  name: string
  rate: number
  unit: 'kg' | 'pc'
}

export interface LaundryRatesConfig {
  services: EditableLaundryService[]
  washDryFoldRate: number
  washOnlyRate: number
  dryOnlyRate: number
  comforterRate: number
  blanketRate: number
  fabConPerKg: number
  stainRemovalPerKg: number
  expressFee: number
}

export const DEFAULT_LAUNDRY_SERVICES: EditableLaundryService[] = [
  { id: 'wash-dry-fold', name: 'Wash, Dry & Fold', rate: 35, unit: 'kg' },
  { id: 'wash-only', name: 'Wash Only', rate: 20, unit: 'kg' },
  { id: 'dry-only', name: 'Dry Only', rate: 15, unit: 'kg' },
  { id: 'comforter', name: 'Comforter', rate: 150, unit: 'pc' },
  { id: 'blanket', name: 'Blanket', rate: 100, unit: 'pc' },
]

export const DEFAULT_LAUNDRY_RATES: LaundryRatesConfig = {
  services: DEFAULT_LAUNDRY_SERVICES.map((s) => ({ ...s })),
  washDryFoldRate: 35,
  washOnlyRate: 20,
  dryOnlyRate: 15,
  comforterRate: 150,
  blanketRate: 100,
  fabConPerKg: 10,
  stainRemovalPerKg: 10,
  expressFee: 50,
}

const STORAGE_KEY = 'jkr_laundry_rates_v1'
export const RATES_UPDATED_EVENT = 'jkr-laundry-rates-updated'

function sanitizeServices(rawServices: unknown, fallback: LaundryRatesConfig): EditableLaundryService[] {
  if (!Array.isArray(rawServices) || rawServices.length === 0) {
    return [
      { id: 'wash-dry-fold', name: 'Wash, Dry & Fold', rate: fallback.washDryFoldRate, unit: 'kg' },
      { id: 'wash-only', name: 'Wash Only', rate: fallback.washOnlyRate, unit: 'kg' },
      { id: 'dry-only', name: 'Dry Only', rate: fallback.dryOnlyRate, unit: 'kg' },
      { id: 'comforter', name: 'Comforter', rate: fallback.comforterRate, unit: 'pc' },
      { id: 'blanket', name: 'Blanket', rate: fallback.blanketRate, unit: 'pc' },
    ]
  }
  const cleaned = rawServices
    .map((item, idx) => {
      const rec = (item || {}) as Partial<EditableLaundryService>
      const name = String(rec.name ?? '').trim() || `Service ${idx + 1}`
      const rate = Math.max(0, Number(rec.rate) || 0)
      const unit: 'kg' | 'pc' = rec.unit === 'pc' ? 'pc' : 'kg'
      const id = String(rec.id || `svc-${idx + 1}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`)
      return { id, name, rate, unit }
    })
  return cleaned.length > 0 ? cleaned : DEFAULT_LAUNDRY_SERVICES.map((s) => ({ ...s }))
}

export function loadLaundryRates(): LaundryRatesConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_LAUNDRY_RATES, services: DEFAULT_LAUNDRY_SERVICES.map((s) => ({ ...s })) }
    const parsed = JSON.parse(raw) as Partial<LaundryRatesConfig>
    const base: LaundryRatesConfig = {
      services: [],
      washDryFoldRate: Number.isFinite(Number(parsed.washDryFoldRate)) ? Number(parsed.washDryFoldRate) : DEFAULT_LAUNDRY_RATES.washDryFoldRate,
      washOnlyRate: Number.isFinite(Number(parsed.washOnlyRate)) ? Number(parsed.washOnlyRate) : DEFAULT_LAUNDRY_RATES.washOnlyRate,
      dryOnlyRate: Number.isFinite(Number(parsed.dryOnlyRate)) ? Number(parsed.dryOnlyRate) : DEFAULT_LAUNDRY_RATES.dryOnlyRate,
      comforterRate: Number.isFinite(Number(parsed.comforterRate)) ? Number(parsed.comforterRate) : DEFAULT_LAUNDRY_RATES.comforterRate,
      blanketRate: Number.isFinite(Number(parsed.blanketRate)) ? Number(parsed.blanketRate) : DEFAULT_LAUNDRY_RATES.blanketRate,
      fabConPerKg: Number.isFinite(Number(parsed.fabConPerKg)) ? Number(parsed.fabConPerKg) : DEFAULT_LAUNDRY_RATES.fabConPerKg,
      stainRemovalPerKg: Number.isFinite(Number(parsed.stainRemovalPerKg)) ? Number(parsed.stainRemovalPerKg) : DEFAULT_LAUNDRY_RATES.stainRemovalPerKg,
      expressFee: Number.isFinite(Number(parsed.expressFee)) ? Number(parsed.expressFee) : DEFAULT_LAUNDRY_RATES.expressFee,
    }
    base.services = sanitizeServices(parsed.services, base)
    return base
  } catch {
    return { ...DEFAULT_LAUNDRY_RATES, services: DEFAULT_LAUNDRY_SERVICES.map((s) => ({ ...s })) }
  }
}

export function saveLaundryRates(nextRates: LaundryRatesConfig): LaundryRatesConfig {
  const services = sanitizeServices(nextRates.services, {
    ...DEFAULT_LAUNDRY_RATES,
    washDryFoldRate: Math.max(0, Number(nextRates.washDryFoldRate) || 0),
    washOnlyRate: Math.max(0, Number(nextRates.washOnlyRate) || 0),
    dryOnlyRate: Math.max(0, Number(nextRates.dryOnlyRate) || 0),
    comforterRate: Math.max(0, Number(nextRates.comforterRate) || 0),
    blanketRate: Math.max(0, Number(nextRates.blanketRate) || 0),
  })

  const firstKg = services.find((s) => s.unit === 'kg')
  const firstPc = services.find((s) => s.unit === 'pc')

  const sanitized: LaundryRatesConfig = {
    services,
    washDryFoldRate: services[0]?.rate ?? DEFAULT_LAUNDRY_RATES.washDryFoldRate,
    washOnlyRate: services[1]?.rate ?? (firstKg?.rate ?? DEFAULT_LAUNDRY_RATES.washOnlyRate),
    dryOnlyRate: services[2]?.rate ?? (firstKg?.rate ?? DEFAULT_LAUNDRY_RATES.dryOnlyRate),
    comforterRate: firstPc?.rate ?? DEFAULT_LAUNDRY_RATES.comforterRate,
    blanketRate: services[4]?.rate ?? (firstPc?.rate ?? DEFAULT_LAUNDRY_RATES.blanketRate),
    fabConPerKg: Math.max(0, Number(nextRates.fabConPerKg) || 0),
    stainRemovalPerKg: Math.max(0, Number(nextRates.stainRemovalPerKg) || 0),
    expressFee: Math.max(0, Number(nextRates.expressFee) || 0),
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized))
  window.dispatchEvent(new CustomEvent(RATES_UPDATED_EVENT, { detail: sanitized }))
  return sanitized
}