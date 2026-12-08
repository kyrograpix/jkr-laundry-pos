import { useEffect, useState } from 'react'
import Sidebar from './components/Sidebar'
import ProductsPage from './pages/ProductsPage'
import ProfitCounterPage from './pages/ProfitCounterPage'
import ProfitLogsPage from './pages/ProfitLogsPage'
import NewSalePage from './pages/NewSalePage'
import SalesHistoryPage from './pages/SalesHistoryPage'
import BackupRestorePage from './pages/BackupRestorePage'
import DashboardPage from './pages/DashboardPage'
import QuotationPage from './pages/QuotationPage'
import OrdersPage from './pages/OrdersPage'
import InventoryPage from './pages/InventoryPage'
import ExpensesPage from './pages/ExpensesPage'
import ReportsPage from './pages/ReportsPage'
import LoginPage, { type AuthSession } from './pages/LoginPage'
import ActivationPage from './pages/ActivationPage'
import SettingsPage from './pages/SettingsPage'
import AboutSystemPage from './pages/AboutSystemPage'
import SyncCenterPage from './pages/SyncCenterPage'
import {
  DEFAULT_BRANDING,
  loadCustomBranding,
  type CustomBrandingSettings,
} from './utils/brandingTheme'
import {
  checkActivationStatus,
  type ActivationStatus,
} from './utils/deviceActivation'
import './App.css'

const pageTitles: Record<string, string> = {
  dashboard: 'Dashboard',
  products: 'Services & Pricing',
  sales: 'New Sale',
  history: 'Sales History',
  Quotation: 'Quotation',
  inventory: 'Inventory Management',
  orders: 'Order Management',
  expenses: 'Expenses',
  'profit-counter': 'Profit Counter',
  'profit-logs': 'Profit Logs',
  reports: 'Business Reports',
  sync: 'Sync Center',
  backup: 'Backup & Restore',
  settings: 'Settings',
  about: 'About the System',
}

const SESSION_KEY = 'JKR_POS_v4_session'

function App() {
  const [activation, setActivation] = useState<ActivationStatus | null>(null)
  const [checkingLicense, setCheckingLicense] = useState(true)
  const [trialBypassedForSession, setTrialBypassedForSession] = useState(false)

  const [session, setSession] = useState<AuthSession | null>(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  })

  const [branding, setBranding] = useState<CustomBrandingSettings>(DEFAULT_BRANDING)

  useEffect(() => {
    let active = true
    checkActivationStatus().then((st) => {
      if (active) {
        setActivation(st)
        setCheckingLicense(false)
      }
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    loadCustomBranding().then(setBranding)
    const onBrandingUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<CustomBrandingSettings>).detail
      if (detail) setBranding(detail)
    }
    window.addEventListener('jkr-branding-updated', onBrandingUpdated)
    return () => window.removeEventListener('jkr-branding-updated', onBrandingUpdated)
  }, [])

  function handleLogin(s: AuthSession) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(s))
    setSession(s)
  }

  function handleLogout() {
    sessionStorage.removeItem(SESSION_KEY)
    setSession(null)
  }

  const [activePage, setActivePage] = useState('dashboard')

  if (checkingLicense) {
    return (
      <div
        style={{
          minHeight: '100vh', height: '100vh', display: 'flex', alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#f1f5f9',
          color: '#334155',
          fontSize: '14px',
          fontWeight: 600,
        }}
      >
        Checking system license...
      </div>
    )
  }

  const isAccessAllowed = Boolean(
    activation?.isActivated || (activation?.isTrialActive && trialBypassedForSession)
  )

  if (!isAccessAllowed) {
    return (
      <ActivationPage
        onActivated={(nextStatus) => {
          setActivation(nextStatus)
          setTrialBypassedForSession(true)
        }}
        onContinueTrial={
          activation?.isTrialActive
            ? () => setTrialBypassedForSession(true)
            : undefined
        }
      />
    )
  }

  if (!session) {
    return <LoginPage onLoginSuccess={handleLogin} />
  }

  const ownerInitials = (branding.ownerDisplayName || 'JKR')
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 3)
    .toUpperCase() || 'JKR'

  return (
    <div className="app-container">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        businessLogoUrl={branding.businessLogoUrl}
        businessName={branding.businessName}
      />

      <main className="main-content">
        <header className="top-header">
          <div>
            <h2>{branding.businessName || 'JKR LAUNDRY POS'}</h2>
            <p>{branding.businessTagline || 'POINT OF SALE & INVENTORY MANAGEMENT'}</p>
          </div>

          <div className="header-right">
            <div className="offline-badge">
              <span className="status-dot" />
              {activation?.isActivated
                ? 'LIFETIME LICENSED'
                : `TRIAL (${activation?.trialDaysLeft ?? 0}D LEFT)`}
            </div>

            <div className="owner-profile">
              {branding.ownerAvatarUrl ? (
                <img
                  src={branding.ownerAvatarUrl}
                  alt={branding.ownerDisplayName}
                  className="owner-avatar"
                  style={{ objectFit: 'cover', padding: 0 }}
                />
              ) : (
                <div className="owner-avatar">{ownerInitials}</div>
              )}
              <div>
                <strong>{branding.ownerDisplayName || 'Owner'}</strong>
                <small>{branding.ownerRoleLabel || 'Personal POS'}</small>
              </div>
            </div>
            <button type="button" onClick={handleLogout} style={{ marginLeft: '10px', padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>Sign Out</button>
          </div>
        </header>

        <section className="dashboard-content">
          {activePage === 'dashboard' && <DashboardPage />}
          {activePage === 'products' && <ProductsPage />}
          {activePage === 'sales' && <NewSalePage />}
          {(activePage === 'sales-history' || activePage === 'history') && <SalesHistoryPage />}
          {activePage === 'profit-counter' && <ProfitCounterPage />}
          {activePage === 'profit-logs' && <ProfitLogsPage />}
          {activePage === 'Quotation' && <QuotationPage />}
          {activePage === 'inventory' && <InventoryPage />}
          {activePage === 'orders' && <OrdersPage />}
          {activePage === 'expenses' && <ExpensesPage />}
          {activePage === 'reports' && <ReportsPage />}
          {(activePage === 'backup' || activePage === 'backup-restore') && <BackupRestorePage />}
          {activePage === 'settings' && <SettingsPage />}
          {activePage === 'about' && <AboutSystemPage />}
          {(activePage === 'sync' || activePage === 'sync-center') && <SyncCenterPage />}
          {![
            'dashboard',
            'products',
            'sales',
            'sales-history',
            'history',
            'profit-counter',
            'profit-logs',
            'Quotation',
            'inventory',
            'orders',
            'expenses',
            'reports',
            'backup',
            'backup-restore',
            'settings',
            'about',
            'sync',
            'sync-center',
          ].includes(activePage) && (
            <div className="page-heading">
              <div>
                <h1>{pageTitles[activePage] ?? branding.businessName}</h1>
                <p>{branding.businessName} Management System</p>
              </div>
            </div>
          )}

          <footer className="app-footer">
            {branding.businessName || 'JKR LAUNDRY POS'}
            <span>OFFLINE-FIRST MANAGEMENT SYSTEM</span>
          </footer>
        </section>
      </main>
    </div>
  )
}

export default App
