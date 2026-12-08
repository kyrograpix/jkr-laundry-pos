import './laundry-unified-theme.css'
import { Capacitor } from '@capacitor/core'
import { CapacitorUpdater } from '@capgo/capacitor-updater'
import { initCloudSync } from './services/cloudSyncService'

if (Capacitor.isNativePlatform()) {
  CapacitorUpdater.notifyAppReady().catch(() => {})
}
initCloudSync()
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)


function applyTabletAutoFit() {
  const w = window.innerWidth
  if (w < 1340 && w >= 600) {
    const scale = Math.max(0.68, Math.min(1, w / 1366))
    document.documentElement.style.zoom = String(scale)
  } else {
    document.documentElement.style.zoom = '1'
  }
}
applyTabletAutoFit()
window.addEventListener('resize', applyTabletAutoFit)
