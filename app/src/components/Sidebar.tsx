import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { getDeviceMode, subscribeSyncStatus, type DeviceMode } from '../services/cloudSyncService'

interface SidebarProps {
  activePage?: string
  currentPage?: string
  onSelectPage?: (page: string) => void
  onNavigate?: (page: string) => void
  isOpen?: boolean
  onClose?: () => void
  businessLogoUrl?: string
  businessName?: string
}

interface NavItemConfig {
  id: string
  label: string
  group: 'MAIN MENU' | 'LAUNDRY OPS' | 'SYSTEM'
  monitorAllowed?: boolean
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'MAIN MENU', monitorAllowed: true },
  { id: 'products', label: 'Services & Pricing', group: 'MAIN MENU' },
  { id: 'orders', label: 'Laundry Orders', group: 'MAIN MENU' },
  { id: 'customers', label: 'Customers', group: 'MAIN MENU' },
  { id: 'sales-history', label: 'Sales & Claim History', group: 'MAIN MENU', monitorAllowed: true },

  { id: 'inventory', label: 'Laundry Supplies', group: 'LAUNDRY OPS' },
  { id: 'expenses', label: 'Shop Expenses', group: 'LAUNDRY OPS' },
  { id: 'reports', label: 'Financial Reports', group: 'LAUNDRY OPS' },

  { id: 'sync-center', label: 'Sync Center (v2.3)', group: 'SYSTEM', monitorAllowed: true },
  { id: 'backup-restore', label: 'Backup & Restore', group: 'SYSTEM' },
  { id: 'settings', label: 'Settings', group: 'SYSTEM' },
  { id: 'about', label: 'About JKR Laundry POS', group: 'SYSTEM' },
]

export default function Sidebar({
  activePage,
  currentPage,
  onSelectPage,
  onNavigate,
  isOpen = true,
  onClose,
  businessLogoUrl,
  businessName,
}: SidebarProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [deviceMode, setDeviceMode] = useState<DeviceMode>(() => getDeviceMode())

  useEffect(() => {
    return subscribeSyncStatus((st) => {
      setDeviceMode(st.deviceMode)
    })
  }, [])

  const isPhoneMonitor = deviceMode === 'phone_monitor'
  const selectedId = activePage || currentPage || 'dashboard'
  const brandTitle = (businessName || 'JKR LAUNDRY POS').trim()
  const logoSrc = (businessLogoUrl || '/jkr-laundry-logo.png').trim()

  const visibleItems = isPhoneMonitor
    ? NAV_ITEMS.filter((item) => item.monitorAllowed)
    : NAV_ITEMS

  const handleSelect = (id: string) => {
    if (onSelectPage) {
      onSelectPage(id)
    } else if (onNavigate) {
      onNavigate(id)
    } else {
      window.location.hash = `#${id}`
    }
    if (onClose) {
      onClose()
    }
  }

  const groups: Array<'MAIN MENU' | 'LAUNDRY OPS' | 'SYSTEM'> = [
    'MAIN MENU',
    'LAUNDRY OPS',
    'SYSTEM',
  ]

  const asideStyle: CSSProperties = {
    width: '228px',
    minWidth: '228px',
    minHeight: '100vh',
    height: '100dvh',
    alignSelf: 'stretch',
    flexShrink: 0,
    backgroundColor: '#ffffff',
    borderRight: '1px solid #e2e8f0',
    display: isOpen === false ? 'none' : 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    overflowY: 'auto',
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  }

  return (
    <aside style={asideStyle}>
      <div>
        {/* Brand Header */}
        <div
          style={{
            minHeight: '64px',
            boxSizing: 'border-box',
            padding: '10px 14px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
          }}
        >
          <img
            src={logoSrc}
            alt={brandTitle}
            onError={(e) => {
              const img = e.currentTarget
              if (img.src.indexOf('/jkr-laundry-logo.png') === -1) {
                img.src = '/jkr-laundry-logo.png'
              }
            }}
            style={{
              width: '36px',
              height: '36px',
              objectFit: 'contain',
              borderRadius: '8px',
              backgroundColor: '#ffffff',
              border: '1px solid #cbd5e1',
              padding: '2px',
              flexShrink: 0,
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: '12.5px',
                fontWeight: 800,
                color: '#0f172a',
                lineHeight: 1.2,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {brandTitle}
            </div>
            <div
              style={{
                fontSize: '10px',
                fontWeight: 700,
                color: isPhoneMonitor ? '#0d9488' : 'var(--jkr-theme-color, #0284c7)',
                letterSpacing: '0.04em',
                marginTop: '2px',
              }}
            >
              {isPhoneMonitor ? 'PHONE SALES MONITOR' : 'LAUNDRY MANAGEMENT'}
            </div>
          </div>
        </div>

        {/* Navigation Groups */}
        <div style={{ padding: '10px 10px 4px 10px' }}>
          {groups.map((group) => {
            const items = visibleItems.filter((item) => item.group === group)
            if (items.length === 0) return null
            return (
              <div key={group} style={{ marginBottom: '12px' }}>
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    letterSpacing: '0.07em',
                    color: '#94a3b8',
                    padding: '0 8px',
                    marginBottom: '4px',
                  }}
                >
                  {group}
                </div>
                <nav style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  {items.map((item) => {
                    const isActive =
                      selectedId === item.id ||
                      (item.id === 'sales-history' && selectedId === 'history') ||
                      (item.id === 'sync-center' && selectedId === 'sync') ||
                      (item.id === 'backup-restore' && selectedId === 'backup')
                    const isHovered = hoveredId === item.id
                    const bgColor = isActive
                      ? '#e0f2fe'
                      : isHovered
                      ? '#f1f5f9'
                      : 'transparent'

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelect(item.id)}
                        onMouseEnter={() => setHoveredId(item.id)}
                        onMouseLeave={() => setHoveredId(null)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          border: 'none',
                          borderRadius: '7px',
                          padding: '8px 10px',
                          cursor: 'pointer',
                          fontSize: '12.5px',
                          lineHeight: 1.3,
                          fontWeight: isActive ? 700 : 500,
                          backgroundColor: bgColor,
                          color: isActive ? 'var(--jkr-theme-color, #0284c7)' : isHovered ? '#0f172a' : '#334155',
                          transition: 'all 0.14s ease',
                        }}
                      >
                        {item.label}
                      </button>
                    )
                  })}
                </nav>
              </div>
            )
          })}
        </div>
      </div>

      {/* Lower Sidebar Section: Laundry Workflow Summary + Footer */}
      <div>
        <div
          style={{
            margin: '0 10px 12px 10px',
            padding: '9px 10px',
            borderRadius: '8px',
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
          }}
        >
          <div
            style={{
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.06em',
              color: 'var(--jkr-theme-color, #0284c7)',
              marginBottom: '6px',
            }}
          >
            {isPhoneMonitor ? 'MONITORING MODE' : 'LAUNDRY WORKFLOW'}
          </div>
          <div style={{ fontSize: '11.5px', color: '#475569', lineHeight: 1.45 }}>
            {isPhoneMonitor ? (
              <>
                <div>• Live Daily Sales Summary</div>
                <div>• Claimed &amp; Paid History</div>
                <div>• Read-Only Auto-Sync</div>
              </>
            ) : (
              <>
                <div>• Wash, Dry &amp; Fold</div>
                <div>• Dry Cleaning &amp; Express</div>
                <div>• Pickup &amp; Claim Tracking</div>
              </>
            )}
          </div>
        </div>

        <div
          style={{
            padding: '10px 14px',
            borderTop: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
            fontSize: '10.5px',
            fontWeight: 600,
            color: '#64748b',
          }}
        >
          {brandTitle} • v2.3
        </div>
      </div>
    </aside>
  )
}