import { useEffect, useState } from 'react'
import {
  subscribeSyncStatus,
  type SyncStatusState
} from '../services/cloudSyncService'
export default function SyncCenterPage() {
  const [syncState, setSyncState] = useState<SyncStatusState | null>(null)
  useEffect(() => {
    return subscribeSyncStatus((st) => {
      setSyncState(st)
    })
  }, [])

  if (!syncState) return null




  return (
    <div style={{ display: 'grid', gap: '20px', maxWidth: '820px' }}>
      <div className="page-heading">
        <div>
          <h1>Sync Center (v2.0)</h1>
          <p>Real-Time & Offline Cloud Sync sa pagitan ng Web POS at Android App</p>
        </div>
      </div>

    </div>
  )
}