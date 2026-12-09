import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore'
import { db } from '../database/posDatabase'
import { getOrCreateDeviceId } from '../utils/deviceActivation'
import { firestoreDb } from './firebaseConfig'

export const APP_VERSION = '2.0.0'
export const GITHUB_REPO = 'kyrograpix/jkr-laundry-pos'

export type DeviceMode = 'main_pos' | 'phone_monitor'

const STORE_SYNC_ID_KEY = 'JKR_POS_v4_store_sync_id'
const SYNC_ENABLED_KEY = 'JKR_POS_v4_cloud_sync_enabled'
const ID_MAP_KEY = 'JKR_POS_v4_cloud_id_map'
const DEVICE_MODE_KEY = 'JKR_LAUNDRY_v2_device_mode'

const SYNC_TABLES = [
  'products',
  'profitLogs',
  'salesTransactions',
  'saleItems',
  'quotations',
  'QuotationItems',
  'salesVoidAudits',
  'appSettings',
  'orders',
  'inventoryItems',
] as const

type SyncTableName = (typeof SYNC_TABLES)[number]

export interface SyncStatusState {
  storeSyncId: string
  syncEnabled: boolean
  deviceMode: DeviceMode
  isOnline: boolean
  isSyncing: boolean
  lastSyncedAt: string | null
  lastError: string | null
}

let isApplyingRemote = false
let activeUnsubscribers: Unsubscribe[] = []
let heartbeatTimer: ReturnType<typeof setInterval> | null = null
let hooksRegistered = false

export function getDeviceMode(): DeviceMode {
  const raw = localStorage.getItem(DEVICE_MODE_KEY)
  return raw === 'phone_monitor' ? 'phone_monitor' : 'main_pos'
}

export function setDeviceMode(mode: DeviceMode) {
  localStorage.setItem(DEVICE_MODE_KEY, mode)
  if (mode === 'phone_monitor') {
    localStorage.setItem(SYNC_ENABLED_KEY, 'true')
  }
  emitState({
    deviceMode: mode,
    syncEnabled: mode === 'phone_monitor' ? true : isCloudSyncEnabled(),
  })
  restartCloudSync()
}

let currentState: SyncStatusState = {
  storeSyncId: getOrCreateStoreSyncId(),
  syncEnabled: isCloudSyncEnabled(),
  deviceMode: getDeviceMode(),
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isSyncing: false,
  lastSyncedAt: localStorage.getItem('JKR_POS_v4_last_sync') || null,
  lastError: null,
}

const listeners = new Set<(state: SyncStatusState) => void>()

function emitState(patch: Partial<SyncStatusState>) {
  currentState = { ...currentState, ...patch }
  listeners.forEach((fn) => fn(currentState))
}

export function subscribeSyncStatus(fn: (state: SyncStatusState) => void): () => void {
  listeners.add(fn)
  fn(currentState)
  return () => listeners.delete(fn)
}

export function getOrCreateStoreSyncId(): string {
  const existing = localStorage.getItem(STORE_SYNC_ID_KEY)
  if (existing && existing.trim().length >= 6) return existing.trim().toUpperCase()
  const devId = getOrCreateDeviceId().replace(/^JKR-/, '')
  const generated = `LND-${devId}`
  localStorage.setItem(STORE_SYNC_ID_KEY, generated)
  return generated
}

export function setStoreSyncId(newId: string) {
  const clean = newId.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')
  if (!clean) return
  localStorage.setItem(STORE_SYNC_ID_KEY, clean)
  localStorage.removeItem(ID_MAP_KEY)
  emitState({ storeSyncId: clean, lastError: null })
  restartCloudSync()
}

export function isCloudSyncEnabled(): boolean {
  if (getDeviceMode() === 'phone_monitor') return true
  const raw = localStorage.getItem(SYNC_ENABLED_KEY)
  return raw === null ? true : raw === 'true'
}

export function setCloudSyncEnabled(enabled: boolean) {
  const effective = getDeviceMode() === 'phone_monitor' ? true : enabled
  localStorage.setItem(SYNC_ENABLED_KEY, String(effective))
  emitState({ syncEnabled: effective })
  if (effective) {
    restartCloudSync()
  } else {
    stopCloudListeners()
  }
}

function loadIdMap(): Record<string, Record<string, number>> {
  try {
    return JSON.parse(localStorage.getItem(ID_MAP_KEY) || '{}')
  } catch {
    return {}
  }
}

function saveIdMap(map: Record<string, Record<string, number>>) {
  try {
    localStorage.setItem(ID_MAP_KEY, JSON.stringify(map))
  } catch {
    // ignore quota errors
  }
}

function sanitizeDocId(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[\/\\.#$\[\]]/g, '_')
    .replace(/[^A-Za-z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '')
  return cleaned || fallback
}

function getCloudDocId(tableName: SyncTableName, record: Record<string, unknown>, localKey?: unknown): string {
  if (tableName === 'appSettings' && typeof record.key === 'string' && record.key.trim()) {
    return sanitizeDocId(`SET_${record.key.trim()}`, `SET_${Date.now()}`)
  }
  if (tableName === 'salesTransactions' && typeof record.receiptNumber === 'string' && record.receiptNumber.trim()) {
    return sanitizeDocId(`RCP_${record.receiptNumber.trim()}`, `RCP_${Date.now()}`)
  }
  if (tableName === 'orders' && typeof record.orderNumber === 'string' && record.orderNumber.trim()) {
    return sanitizeDocId(`ORD_${record.orderNumber.trim()}`, `ORD_${Date.now()}`)
  }
  if (tableName === 'quotations' && typeof record.quotationNumber === 'string' && record.quotationNumber.trim()) {
    return sanitizeDocId(`QUO_${record.quotationNumber.trim()}`, `QUO_${Date.now()}`)
  }
  if (typeof record._cloudId === 'string' && record._cloudId.trim()) {
    return sanitizeDocId(record._cloudId.trim(), `DOC_${Date.now()}`)
  }

  const devId = sanitizeDocId(getOrCreateDeviceId(), 'DEV')
  const numId = typeof localKey === 'number' ? localKey : Number(record.id || 0)
  const map = loadIdMap()
  const tableMap = map[tableName] || {}
  const existingCloud = Object.entries(tableMap).find(([, v]) => v === numId)?.[0]
  if (existingCloud) return sanitizeDocId(existingCloud, `${devId}_${numId || Date.now()}`)

  const generated = `${devId}_${numId || Date.now()}`
  if (numId > 0) {
    tableMap[generated] = numId
    map[tableName] = tableMap
    saveIdMap(map)
  }
  return generated
}

function sanitizeFirestoreValue(val: unknown): unknown {
  if (val === undefined || typeof val === 'function') return undefined
  if (val === null || typeof val === 'string' || typeof val === 'boolean') return val
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0
  if (val instanceof Date) return val.toISOString()
  if (Array.isArray(val)) {
    return val
      .map((item) => sanitizeFirestoreValue(item))
      .filter((item) => item !== undefined)
  }
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const cleaned = sanitizeFirestoreValue(v)
      if (cleaned !== undefined) {
        out[k] = cleaned
      }
    }
    return out
  }
  return String(val)
}

function sanitizeForFirestore(obj: Record<string, unknown>): Record<string, unknown> {
  return (sanitizeFirestoreValue(obj) as Record<string, unknown>) || {}
}

function formatFirestoreError(err: unknown): string {
  if (err && typeof err === 'object') {
    const e = err as { code?: unknown; message?: unknown }
    const code = typeof e.code === 'string' ? e.code : ''
    const msg = typeof e.message === 'string' ? e.message : ''
    if (code && msg) return `[${code}] ${msg}`
    if (msg) return msg
  }
  return err instanceof Error ? err.message : 'Cloud sync error'
}

async function pushRecordToCloud(tableName: SyncTableName, record: Record<string, unknown>, localKey?: unknown) {
  if (!isCloudSyncEnabled() || isApplyingRemote) return
  // Phone Sales Monitor mode is strictly read-only
  if (getDeviceMode() === 'phone_monitor') return

  const storeId = sanitizeDocId(getOrCreateStoreSyncId(), 'STORE_DEFAULT')
  const cloudId = getCloudDocId(tableName, record, localKey)
  const payload = sanitizeForFirestore({
    ...record,
    _cloudId: cloudId,
    _originDeviceId: getOrCreateDeviceId(),
    _syncedAt: new Date().toISOString(),
  })

  try {
    emitState({ isSyncing: true, lastError: null })
    await setDoc(doc(firestoreDb, 'stores', storeId), { storeSyncId: storeId, updatedAt: new Date().toISOString() }, { merge: true })
    await setDoc(doc(firestoreDb, 'stores', storeId, tableName, cloudId), payload, { merge: true })
    const now = new Date().toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    localStorage.setItem('JKR_POS_v4_last_sync', now)
    emitState({ isSyncing: false, lastSyncedAt: now, lastError: null })
  } catch (err) {
    console.error('[CloudSync pushRecordToCloud error]', tableName, cloudId, err)
    emitState({
      isSyncing: false,
      lastError: formatFirestoreError(err),
    })
  }
}

async function deleteRecordFromCloud(tableName: SyncTableName, record: Record<string, unknown>, localKey?: unknown) {
  if (!isCloudSyncEnabled() || isApplyingRemote) return
  if (getDeviceMode() === 'phone_monitor') return

  const storeId = getOrCreateStoreSyncId()
  const cloudId = getCloudDocId(tableName, record, localKey)
  try {
    await deleteDoc(doc(firestoreDb, 'stores', storeId, tableName, cloudId))
  } catch {
    // offline queue will retry
  }
}

function registerDexieHooks() {
  if (hooksRegistered) return
  hooksRegistered = true

  for (const tableName of SYNC_TABLES) {
    const table = db.table(tableName)

    table.hook('creating', function (primKey, obj) {
      if (isApplyingRemote || getDeviceMode() === 'phone_monitor') return
      const snapshot = { ...obj } as Record<string, unknown>
      setTimeout(() => {
        pushRecordToCloud(tableName, snapshot, primKey)
      }, 50)
    })

    table.hook('updating', function (modifications, primKey, obj) {
      if (isApplyingRemote || getDeviceMode() === 'phone_monitor') return
      const merged = { ...obj, ...modifications } as Record<string, unknown>
      setTimeout(() => {
        pushRecordToCloud(tableName, merged, primKey)
      }, 50)
    })

    table.hook('deleting', function (primKey, obj) {
      if (isApplyingRemote || getDeviceMode() === 'phone_monitor') return
      const snapshot = { ...obj } as Record<string, unknown>
      setTimeout(() => {
        deleteRecordFromCloud(tableName, snapshot, primKey)
      }, 50)
    })
  }
}

function stopCloudListeners() {
  activeUnsubscribers.forEach((unsub) => unsub())
  activeUnsubscribers = []
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer)
    heartbeatTimer = null
  }
}

async function applyCloudDoc(
  tableName: SyncTableName,
  cloudId: string,
  data: Record<string, unknown>,
  tableMap: Record<string, number>,
  myDeviceId: string
) {
  if (tableName === 'appSettings') {
    await db.appSettings.put({
      key: String(data.key || decodeURIComponent(cloudId)),
      value: String(data.value ?? ''),
      updatedAt: String(data.updatedAt || new Date().toISOString()),
    })
    return
  }

  let existingLocalId: number | undefined = tableMap[cloudId]
  if (!existingLocalId && tableName === 'salesTransactions' && data.receiptNumber) {
    const found = await db.salesTransactions.where('receiptNumber').equals(String(data.receiptNumber)).first()
    existingLocalId = found?.id
  } else if (!existingLocalId && tableName === 'orders' && data.orderNumber) {
    const found = await db.orders.where('orderNumber').equals(String(data.orderNumber)).first()
    existingLocalId = found?.id
  } else if (!existingLocalId && tableName === 'quotations' && data.quotationNumber) {
    const found = await db.quotations.where('quotationNumber').equals(String(data.quotationNumber)).first()
    existingLocalId = found?.id
  }

  const cleanRecord = { ...data }
  delete cleanRecord._cloudId
  delete cleanRecord._originDeviceId
  delete cleanRecord._syncedAt

  if (existingLocalId) {
    cleanRecord.id = existingLocalId
    await db.table(tableName).put(cleanRecord)
    tableMap[cloudId] = existingLocalId
  } else if (data._originDeviceId !== myDeviceId || getDeviceMode() === 'phone_monitor') {
    delete cleanRecord.id
    const newId = await db.table(tableName).add(cleanRecord)
    if (typeof newId === 'number') {
      tableMap[cloudId] = newId
    }
  }
}

export async function pullAllFromCloud(): Promise<number> {
  if (!isCloudSyncEnabled()) return 0
  const storeId = getOrCreateStoreSyncId()
  const myDeviceId = getOrCreateDeviceId()
  let pulled = 0

  emitState({ isSyncing: true, lastError: null })
  isApplyingRemote = true
  try {
    const map = loadIdMap()
    for (const tableName of SYNC_TABLES) {
      const colRef = collection(firestoreDb, 'stores', storeId, tableName)
      const snap = await getDocs(colRef)
      const tableMap = map[tableName] || {}
      for (const docSnap of snap.docs) {
        await applyCloudDoc(tableName, docSnap.id, docSnap.data() as Record<string, unknown>, tableMap, myDeviceId)
        pulled++
      }
      map[tableName] = tableMap
    }
    saveIdMap(map)
    const now = new Date().toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    localStorage.setItem('JKR_POS_v4_last_sync', now)
    emitState({ isSyncing: false, lastSyncedAt: now, lastError: null })
    return pulled
  } catch (err) {
    emitState({ isSyncing: false, lastError: formatFirestoreError(err) })
    return pulled
  } finally {
    isApplyingRemote = false
  }
}

export async function pushAllLocalToCloud(): Promise<number> {
  if (!isCloudSyncEnabled() || getDeviceMode() === 'phone_monitor') return 0
  let total = 0
  emitState({ isSyncing: true, lastError: null })
  for (const tableName of SYNC_TABLES) {
    const rows = await db.table(tableName).toArray()
    for (const row of rows) {
      const rec = row as Record<string, unknown>
      await pushRecordToCloud(tableName, rec, rec.id ?? rec.key)
      total++
    }
  }
  const now = new Date().toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  localStorage.setItem('JKR_POS_v4_last_sync', now)
  emitState({ isSyncing: false, lastSyncedAt: now })
  return total
}

export function restartCloudSync() {
  stopCloudListeners()
  if (!isCloudSyncEnabled()) return

  const storeId = getOrCreateStoreSyncId()
  const myDeviceId = getOrCreateDeviceId()

  for (const tableName of SYNC_TABLES) {
    const colRef = collection(firestoreDb, 'stores', storeId, tableName)
    const unsub = onSnapshot(
      colRef,
      async (snapshot) => {
        if (snapshot.empty && !snapshot.metadata.fromCache) {
          if (getDeviceMode() === 'main_pos') {
            const localCount = await db.table(tableName).count()
            if (localCount > 0) {
              const localRows = await db.table(tableName).toArray()
              for (const row of localRows) {
                const rec = row as Record<string, unknown>
                await pushRecordToCloud(tableName, rec, rec.id ?? rec.key)
              }
            }
          }
          return
        }

        isApplyingRemote = true
        try {
          const map = loadIdMap()
          const tableMap = map[tableName] || {}

          for (const change of snapshot.docChanges()) {
            const data = change.doc.data() as Record<string, unknown>
            const cloudId = change.doc.id

            if (change.type === 'removed') {
              if (tableName === 'appSettings' && typeof data.key === 'string') {
                await db.appSettings.delete(data.key)
              } else if (tableMap[cloudId]) {
                await db.table(tableName).delete(tableMap[cloudId])
                delete tableMap[cloudId]
              }
              continue
            }

            await applyCloudDoc(tableName, cloudId, data, tableMap, myDeviceId)
          }

          map[tableName] = tableMap
          saveIdMap(map)
          const now = new Date().toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
          localStorage.setItem('JKR_POS_v4_last_sync', now)
          emitState({ isSyncing: false, lastSyncedAt: now, lastError: null })
        } finally {
          isApplyingRemote = false
        }
      },
      (error) => {
        emitState({ isSyncing: false, lastError: error.message })
      }
    )
    activeUnsubscribers.push(unsub)
  }

  // Periodic background auto-sync heartbeat every 20s when online
  heartbeatTimer = setInterval(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return
    if (currentState.isSyncing) return
    pullAllFromCloud()
  }, 20000)
}

export function initCloudSync() {
  registerDexieHooks()

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      emitState({ isOnline: true })
      restartCloudSync()
    })
    window.addEventListener('offline', () => {
      emitState({ isOnline: false })
    })
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && isCloudSyncEnabled()) {
        pullAllFromCloud()
      }
    })
  }

  restartCloudSync()
}

export async function checkAndApplyAndroidOta(): Promise<{
  checked: boolean
  updated: boolean
  latestVersion: string
  message: string
}> {
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    })
    if (!res.ok) {
      return { checked: false, updated: false, latestVersion: APP_VERSION, message: 'Walang nahanap na GitHub release.' }
    }
    const release = await res.json()
    const tag = String(release.tag_name || '').replace(/^v/i, '')
    const zipAsset = Array.isArray(release.assets)
      ? release.assets.find((a: { name?: string }) => a.name && a.name.endsWith('.zip'))
      : null

    if (!tag || tag === APP_VERSION || !zipAsset?.browser_download_url) {
      return {
        checked: true,
        updated: false,
        latestVersion: tag || APP_VERSION,
        message: `Updated na ang system sa v${APP_VERSION}.`,
      }
    }

    const { Capacitor } = await import('@capacitor/core')
    if (Capacitor.isNativePlatform()) {
      const { CapacitorUpdater } = await import('@capgo/capacitor-updater')
      const bundle = await CapacitorUpdater.download({
        url: zipAsset.browser_download_url,
        version: tag,
      })
      await CapacitorUpdater.set(bundle)
      return {
        checked: true,
        updated: true,
        latestVersion: tag,
        message: `Na-download ang v${tag} OTA bundle! Magre-reload ang app.`,
      }
    }

    return {
      checked: true,
      updated: false,
      latestVersion: tag,
      message: `May bagong version v${tag} sa GitHub Releases.`,
    }
  } catch (err) {
    return {
      checked: false,
      updated: false,
      latestVersion: APP_VERSION,
      message: err instanceof Error ? err.message : 'Hindi ma-check ang GitHub OTA.',
    }
  }
}