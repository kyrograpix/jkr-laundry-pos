export interface RegularCustomer {
  id: string
  name: string
  contactNumber: string
  address?: string
  notes?: string
  updatedAt: string
}

const STORAGE_KEY = 'JKR_LAUNDRY_CUSTOMERS_V1'

function safeParse(raw: string | null): RegularCustomer[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item) => item && typeof item.name === 'string' && item.name.trim().length > 0)
      .map((item, idx) => ({
        id: String(item.id || `cust-${Date.now()}-${idx}`),
        name: String(item.name).trim(),
        contactNumber: String(item.contactNumber || '').trim(),
        address: String(item.address || '').trim(),
        notes: String(item.notes || '').trim(),
        updatedAt: String(item.updatedAt || new Date().toISOString()),
      }))
  } catch {
    return []
  }
}

export function loadCustomers(): RegularCustomer[] {
  const list = safeParse(localStorage.getItem(STORAGE_KEY))
  return list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

export function saveCustomers(list: RegularCustomer[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  window.dispatchEvent(new CustomEvent('jkr-customers-updated', { detail: list }))
}

export function upsertCustomer(input: {
  id?: string
  name: string
  contactNumber?: string
  address?: string
  notes?: string
}): RegularCustomer {
  const cleanName = input.name.trim()
  const cleanContact = (input.contactNumber || '').trim()
  const cleanAddress = (input.address || '').trim()
  const cleanNotes = (input.notes || '').trim()
  const current = loadCustomers()

  const existingIndex = current.findIndex(
    (c) =>
      (input.id && c.id === input.id) ||
      c.name.toLowerCase() === cleanName.toLowerCase()
  )

  const record: RegularCustomer = {
    id:
      existingIndex >= 0
        ? current[existingIndex].id
        : input.id || `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    contactNumber:
      cleanContact || (existingIndex >= 0 ? current[existingIndex].contactNumber : ''),
    address:
      cleanAddress || (existingIndex >= 0 ? current[existingIndex].address || '' : ''),
    notes:
      cleanNotes || (existingIndex >= 0 ? current[existingIndex].notes || '' : ''),
    updatedAt: new Date().toISOString(),
  }

  const next = [...current]
  if (existingIndex >= 0) {
    next[existingIndex] = record
  } else {
    next.push(record)
  }
  saveCustomers(next)
  return record
}

export function deleteCustomer(id: string): void {
  const next = loadCustomers().filter((c) => c.id !== id)
  saveCustomers(next)
}

export function matchCustomersByFirstLetterOrPrefix(query: string): RegularCustomer[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const all = loadCustomers()
  const startsWith = all.filter((c) => c.name.toLowerCase().startsWith(q))
  const includesOther = all.filter(
    (c) => !c.name.toLowerCase().startsWith(q) && c.name.toLowerCase().includes(q)
  )
  return [...startsWith, ...includesOther].slice(0, 8)
}