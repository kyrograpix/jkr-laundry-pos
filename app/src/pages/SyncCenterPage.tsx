import { db } from '../database/posDatabase'
import { useEffect, useState } from 'react'
import {
  pullAllFromCloud,
  pushAllLocalToCloud,
  setCloudSyncEnabled,
  setDeviceMode,
  setStoreSyncId,
  subscribeSyncStatus,
  type DeviceMode,
  type SyncStatusState,
} from '../services/cloudSyncService'
import { isAdminPinConfigured, verifyAdminPin } from '../utils/adminPin'

export default function SyncCenterPage() {
  const [syncState, setSyncState] = useState<SyncStatusState | null>(null)
  const [storeIdInput, setStoreIdInput] = useState('')
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [pinPromptOpen, setPinPromptOpen] = useState(false)
  const [pinInput, setPinInput] = useState('')
  const [pinError, setPinError] = useState<string | null>(null)

  useEffect(() => {
    return subscribeSyncStatus((st) => {
      setSyncState(st)
      setStoreIdInput((prev) => prev || st.storeSyncId)
    })
  }, [])

  if (!syncState) return null

  const isPhoneMonitor = syncState.deviceMode === 'phone_monitor'

  const handleSaveStoreId = () => {
    const clean = storeIdInput.trim().toUpperCase()
    if (clean.length < 6) {
      setStatusMsg('Ilagay ang valid Store Sync ID (hindi bababa sa 6 characters).')
      return
    }
    setStoreSyncId(clean)
    setStatusMsg(`Naka-connect na sa Store Sync ID: ${clean}. Awtomatikong nagsi-sync na ang data.`)
  }

  const handleCopyStoreId = async () => {
    try {
      await navigator.clipboard.writeText(syncState.storeSyncId)
      setStatusMsg(`Na-copy ang Store Sync ID: ${syncState.storeSyncId}`)
    } catch {
      setStatusMsg(`Store Sync ID: ${syncState.storeSyncId}`)
    }
  }

  const handleSwitchMode = async (targetMode: DeviceMode) => {
    if (targetMode === syncState.deviceMode) return

    if (targetMode === 'main_pos' && isPhoneMonitor) {
      const hasPin = await isAdminPinConfigured()
      if (hasPin) {
        setPinInput('')
        setPinError(null)
        setPinPromptOpen(true)
        return
      }
    }

    setDeviceMode(targetMode)
    setStatusMsg(
      targetMode === 'phone_monitor'
        ? 'Naka-Phone Sales Monitor Mode na: Sales summary at history lang ang makikita (Read-Only Auto-Sync).'
        : 'Naka-Main POS Mode na: Full access sa lahat ng laundry operations at two-way auto-sync.'
    )
  }

  const handleResetAdminPin = async () => {
    await db.appSettings.delete('adminPinCredential')
    setPinPromptOpen(false)
    setPinInput('')
    setPinError(null)
    setDeviceMode('main_pos')
    setStatusMsg('Na-reset ang Admin PIN at naka-Main POS Mode na.')
  }

  const handleConfirmPinUnlock = async () => {
    const ok = await verifyAdminPin(pinInput)
    if (!ok) {
      setPinError('Maling Admin PIN. Subukan ulit.')
      return
    }
    setPinPromptOpen(false)
    setPinInput('')
    setPinError(null)
    setDeviceMode('main_pos')
    setStatusMsg('Na-unlock na pabalik sa Main POS Mode.')
  }

  const handleManualSync = async () => {
    setStatusMsg('Nagsi-sync sa cloud...')
    if (isPhoneMonitor) {
      const pulled = await pullAllFromCloud()
      setStatusMsg(`Tapos na ang Auto-Pull (${pulled} records na-verify mula sa cloud).`)
    } else {
      const pushed = await pushAllLocalToCloud()
      const pulled = await pullAllFromCloud()
      setStatusMsg(`Tapos na ang Two-Way Sync (${pushed} pushed, ${pulled} synced).`)
    }
  }

  return (
    <div style={{ display: 'grid', gap: '20px', maxWidth: '840px' }}>
      <div className="page-heading">
        <div>
          <h1>Sync Center (v2.1)</h1>
          <p>Real-Time & Periodic Auto-Sync sa pagitan ng Windows POS, Android Tablet, at Phone Monitor</p>
        </div>
      </div>

      {/* Live Status Banner */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '12px',
          padding: '18px 20px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '14px',
        }}
      >
        <div>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            Auto-Sync Status
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '999px',
                backgroundColor: syncState.isOnline && syncState.syncEnabled ? '#16a34a' : '#f59e0b',
                display: 'inline-block',
              }}
            />
            <strong style={{ fontSize: '15px', color: '#0f172a' }}>
              {syncState.isSyncing
                ? 'Syncing now...'
                : syncState.isOnline && syncState.syncEnabled
                ? 'AUTO-SYNC ACTIVE (Real-Time + 20s Heartbeat)'
                : 'OFFLINE / PAUSED'}
            </strong>
          </div>
          <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '4px' }}>
            Last Synced: <strong>{syncState.lastSyncedAt || 'Waiting for first sync'}</strong>
          </div>
          {syncState.lastError && (
            <div style={{ fontSize: '12px', color: '#dc2626', marginTop: '6px' }}>
              Error: {syncState.lastError}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          {!isPhoneMonitor && (
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={syncState.syncEnabled}
                onChange={(e) => setCloudSyncEnabled(e.target.checked)}
              />
              Auto-Sync Enabled
            </label>
          )}
          <button
            type="button"
            onClick={handleManualSync}
            disabled={syncState.isSyncing}
            style={{
              padding: '9px 16px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: 'var(--jkr-theme-color, #0284c7)',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {syncState.isSyncing ? 'Syncing...' : 'Sync Now'}
          </button>
        </div>
      </div>

      {/* Store Sync ID Pairing */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '12px',
          padding: '18px 20px',
          display: 'grid',
          gap: '12px',
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: '15px', color: '#0f172a' }}>1. Store Sync ID (Ipares ang Lahat ng Devices)</h3>
          <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#475569' }}>
            Ilagay ang eksaktong parehong Store Sync ID sa Windows PC, Android Tablet, at Phone para mag-auto sync ang benta at orders.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <input
            type="text"
            value={storeIdInput}
            onChange={(e) => setStoreIdInput(e.target.value.toUpperCase())}
            placeholder="Hal. LND-SV5Y-GE5U"
            style={{
              flex: '1 1 240px',
              padding: '9px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '14px',
              fontWeight: 700,
              letterSpacing: '0.04em',
            }}
          />
          <button
            type="button"
            onClick={handleSaveStoreId}
            style={{
              padding: '9px 16px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#0f172a',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Connect Store ID
          </button>
          <button
            type="button"
            onClick={handleCopyStoreId}
            style={{
              padding: '9px 14px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              color: '#334155',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Copy ID
          </button>
        </div>
      </div>

      {/* Device Role Mode */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '12px',
          padding: '18px 20px',
          display: 'grid',
          gap: '14px',
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: '15px', color: '#0f172a' }}>2. Device Role (Main POS vs. Phone Sales Monitor)</h3>
          <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#475569' }}>
            Piliin ang <strong>Main POS</strong> para sa Windows PC at Android Tablet, at <strong>Phone Sales Monitor</strong> para sa cellphone na pang-monitoring lang ng sales.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
          <button
            type="button"
            onClick={() => handleSwitchMode('main_pos')}
            style={{
              textAlign: 'left',
              padding: '14px 16px',
              borderRadius: '10px',
              border: !isPhoneMonitor ? '2px solid var(--jkr-theme-color, #0284c7)' : '1px solid #cbd5e1',
              backgroundColor: !isPhoneMonitor ? '#f0f9ff' : '#ffffff',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>
              Main POS Station (Windows / Tablet)
            </div>
            <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '4px', lineHeight: 1.4 }}>
              Full access sa Laundry Orders, Pickup/Claim, Services, Supplies, Expenses, at Two-Way Auto-Sync.
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchMode('phone_monitor')}
            style={{
              textAlign: 'left',
              padding: '14px 16px',
              borderRadius: '10px',
              border: isPhoneMonitor ? '2px solid #0d9488' : '1px solid #cbd5e1',
              backgroundColor: isPhoneMonitor ? '#f0fdfa' : '#ffffff',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>
              Phone Sales Monitor (View Sales Only)
            </div>
            <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '4px', lineHeight: 1.4 }}>
              Limited view para sa Phone: Dashboard Sales Summary at Sales & Claim History lang ang makikita (Read-Only).
            </div>
          </button>
        </div>

        {pinPromptOpen && (
          <div
            style={{
              padding: '14px',
              borderRadius: '8px',
              backgroundColor: '#fefce8',
              border: '1px solid #fde047',
              display: 'grid',
              gap: '8px',
            }}
          >
            <strong style={{ fontSize: '13px', color: '#854d0e' }}>
              Ilagay ang Admin PIN para ibalik sa Main POS Mode:
            </strong>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="password"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Admin PIN"
                style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
              />
              <button
                type="button"
                onClick={handleConfirmPinUnlock}
                style={{
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Unlock Main POS
              </button>
              <button
                type="button"
                onClick={() => setPinPromptOpen(false)}
                style={{
                  padding: '7px 12px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetAdminPin}
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid #d97706',
                  backgroundColor: '#fffbeb',
                  color: '#b45309',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Reset PIN
              </button>
            </div>
            {pinError && <span style={{ fontSize: '12px', color: '#dc2626' }}>{pinError}</span>}
          </div>
        )}
      </div>

      {statusMsg && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '8px',
            backgroundColor: '#f0f9ff',
            border: '1px solid #bae6fd',
            color: '#0369a1',
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          {statusMsg}
        </div>
      )}
    </div>
  )
}