import { useEffect, useState } from 'react'
import { getStoredCredentials } from './LoginPage'
import {
  applyThemeColorToDocument,
  compressImageFile,
  DEFAULT_BRANDING,
  loadCustomBranding,
  saveCustomBranding,
  type CustomBrandingSettings,
} from '../utils/brandingTheme'

function SettingsPage() {
  // 1. Business Branding, Owner Profile & UI Theme
  const [brandingForm, setBrandingForm] = useState<CustomBrandingSettings>(DEFAULT_BRANDING)
  const [brandingMsg, setBrandingMsg] = useState('')
  const [brandingMsgType, setBrandingMsgType] = useState<'success' | 'error'>('success')
  const [uiThemeColor, setUiThemeColor] = useState<string>(() => {
    try {
      return window.localStorage.getItem('jkr_ui_theme_color_v1') || '#0284c7'
    } catch {
      return '#0284c7'
    }
  })

  useEffect(() => {
    void loadCustomBranding().then((loaded) => {
      setBrandingForm(loaded)
    })
  }, [])

  useEffect(() => {
    applyThemeColorToDocument(uiThemeColor)
  }, [uiThemeColor])

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const dataUrl = await compressImageFile(file, 440, 120)
      setBrandingForm((prev) => ({ ...prev, businessLogoUrl: dataUrl }))
      setBrandingMsg('')
    } catch {
      setBrandingMsgType('error')
      setBrandingMsg('Hindi mabasa ang napiling business logo image.')
    }
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const dataUrl = await compressImageFile(file, 160, 160)
      setBrandingForm((prev) => ({ ...prev, ownerAvatarUrl: dataUrl }))
      setBrandingMsg('')
    } catch {
      setBrandingMsgType('error')
      setBrandingMsg('Hindi mabasa ang napiling owner profile photo.')
    }
  }

  async function handleSaveBranding(e: React.FormEvent) {
    e.preventDefault()
    try {
      const payload: CustomBrandingSettings = {
        ...brandingForm,
        businessName: brandingForm.businessName.trim() || DEFAULT_BRANDING.businessName,
        businessTagline: brandingForm.businessTagline.trim() || DEFAULT_BRANDING.businessTagline,
        businessAddress: brandingForm.businessAddress.trim() || DEFAULT_BRANDING.businessAddress,
        businessContact: brandingForm.businessContact.trim() || DEFAULT_BRANDING.businessContact,
        ownerDisplayName: brandingForm.ownerDisplayName.trim() || DEFAULT_BRANDING.ownerDisplayName,
        ownerRoleLabel: brandingForm.ownerRoleLabel.trim() || DEFAULT_BRANDING.ownerRoleLabel,
      }
      await saveCustomBranding(payload)
      setBrandingForm(payload)
      applyThemeColorToDocument(uiThemeColor)
      setBrandingMsgType('success')
      setBrandingMsg('Business Logo, Owner Profile, at System UI Theme saved!')
    } catch {
      setBrandingMsgType('error')
      setBrandingMsg('Hindi ma-save ang branding settings.')
    }
  }

  // 2. POS Sign-In Credentials
  const [ownerUser, setOwnerUser] = useState(() => getStoredCredentials().ownerUser)
  const [ownerPass, setOwnerPass] = useState(() => getStoredCredentials().ownerPass)
  const [cashierUser, setCashierUser] = useState(() => getStoredCredentials().cashierUser)
  const [cashierPass, setCashierPass] = useState(() => getStoredCredentials().cashierPass)
  const [showOwnerPass, setShowOwnerPass] = useState(false)
  const [showCashierPass, setShowCashierPass] = useState(false)
  const [credMessage, setCredMessage] = useState('')
  const [credMessageType, setCredMessageType] = useState<'success' | 'error'>('success')

  function handleSaveCredentials(event: React.FormEvent) {
    event.preventDefault()
    if (!ownerUser.trim() || !ownerPass.trim()) {
      setCredMessageType('error')
      setCredMessage('Kailangan may username at password/PIN ang Owner account.')
      return
    }
    if (!cashierUser.trim() || !cashierPass.trim()) {
      setCredMessageType('error')
      setCredMessage('Kailangan may username at password/PIN ang Cashier account.')
      return
    }
    if (ownerUser.trim().toLowerCase() === cashierUser.trim().toLowerCase()) {
      setCredMessageType('error')
      setCredMessage('Hindi pwedeng magkapareho ang username ng Owner at Cashier.')
      return
    }
    localStorage.setItem(
      'JKR_POS_v4_credentials',
      JSON.stringify({
        ownerUser: ownerUser.trim(),
        ownerPass: ownerPass.trim(),
        cashierUser: cashierUser.trim(),
        cashierPass: cashierPass.trim(),
      })
    )
    setCredMessageType('success')
    setCredMessage('POS Sign-In credentials updated! Gagamitin na ito sa susunod na Sign In.')
  }

  const cardStyle: React.CSSProperties = {
    backgroundColor: '#ffffff',
    border: '1.5px solid var(--jkr-theme-color, #0284c7)',
    borderRadius: '10px',
    overflow: 'hidden',
  }

  const cardHeaderStyle: React.CSSProperties = {
    backgroundColor: 'var(--jkr-theme-color, #0284c7)',
    color: '#ffffff',
    padding: '10px 14px',
    fontWeight: 700,
    fontSize: '14px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '8px',
    flexWrap: 'wrap',
  }

  const subCardStyle: React.CSSProperties = {
    border: '1.5px solid var(--jkr-theme-color, #0284c7)',
    borderRadius: '8px',
    padding: '12px',
    backgroundColor: '#f8fafc',
  }

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: '12px',
    fontWeight: 700,
    color: '#0f172a',
    marginBottom: '4px',
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    padding: '7px 10px',
    borderRadius: '7px',
    border: '1.5px solid var(--jkr-theme-color, #0284c7)',
    fontSize: '13px',
    backgroundColor: '#ffffff',
    color: '#0f172a',
  }

  const presetThemeColors = ['#0284c7', '#0369a1', '#0ea5e9', '#0f766e', '#1d4ed8', '#334155']

  return (
    <div
      className="settings-grid"
      style={{
        padding: '16px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '18px',
        maxWidth: '980px',
      }}
    >
      <div>
        <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: 'var(--jkr-theme-color, #0284c7)', lineHeight: 1.2 }}>
          Settings
        </h1>
        <p style={{ margin: '2px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
          Manage business branding, owner profile, UI theme, and POS sign-in accounts.
        </p>
      </div>

      {/* CARD 1: BUSINESS BRANDING, OWNER PROFILE & UI THEME */}
      <div style={cardStyle}>
        <div style={cardHeaderStyle}>
          <span>Business Branding, Owner Profile &amp; UI Theme</span>
          <span
            style={{
              backgroundColor: '#e0f2fe',
              color: '#0369a1',
              padding: '2px 8px',
              borderRadius: '6px',
              fontSize: '11px',
              fontWeight: 800,
            }}
          >
            CUSTOMIZATION
          </span>
        </div>

        <form
          onSubmit={handleSaveBranding}
          style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
            <div>
              <label style={labelStyle}>Business Name</label>
              <input
                type="text"
                value={brandingForm.businessName}
                onChange={(e) => setBrandingForm({ ...brandingForm, businessName: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Business Tagline</label>
              <input
                type="text"
                value={brandingForm.businessTagline}
                onChange={(e) => setBrandingForm({ ...brandingForm, businessTagline: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Business Contact Number</label>
              <input
                type="text"
                value={brandingForm.businessContact}
                onChange={(e) => setBrandingForm({ ...brandingForm, businessContact: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Business Address</label>
              <input
                type="text"
                value={brandingForm.businessAddress}
                onChange={(e) => setBrandingForm({ ...brandingForm, businessAddress: e.target.value })}
                style={inputStyle}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
            <div>
              <label style={labelStyle}>Owner Display Name</label>
              <input
                type="text"
                value={brandingForm.ownerDisplayName}
                onChange={(e) => setBrandingForm({ ...brandingForm, ownerDisplayName: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Owner Role Label</label>
              <input
                type="text"
                value={brandingForm.ownerRoleLabel}
                onChange={(e) => setBrandingForm({ ...brandingForm, ownerRoleLabel: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>System UI Theme Color</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <input
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(uiThemeColor) ? uiThemeColor : '#0284c7'}
                  onChange={(e) => {
                    const color = e.target.value
                    setUiThemeColor(color)
                    applyThemeColorToDocument(color)
                  }}
                  style={{
                    width: '40px',
                    height: '34px',
                    padding: '2px',
                    borderRadius: '7px',
                    border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                    backgroundColor: '#ffffff',
                    cursor: 'pointer',
                  }}
                />
                {presetThemeColors.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => {
                      setUiThemeColor(hex)
                      applyThemeColorToDocument(hex)
                    }}
                    title={hex}
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '6px',
                      backgroundColor: hex,
                      border: uiThemeColor === hex ? '2px solid #0f172a' : '1px solid #cbd5e1',
                      cursor: 'pointer',
                    }}
                  />
                ))}
                <input
                  type="text"
                  value={uiThemeColor}
                  onChange={(e) => {
                    const raw = e.target.value.trim()
                    const normalized = raw.startsWith('#') ? raw : `#${raw}`
                    setUiThemeColor(normalized)
                    if (/^#[0-9a-fA-F]{6}$/.test(normalized)) {
                      applyThemeColorToDocument(normalized)
                    }
                  }}
                  placeholder="#0284c7"
                  aria-label="Custom Hex Color"
                  style={{
                    width: '86px',
                    padding: '6px 8px',
                    borderRadius: '7px',
                    border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                    fontSize: '12px',
                    fontFamily: 'monospace',
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                  }}
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px' }}>
            <div style={subCardStyle}>
              <label style={labelStyle}>Business Logo</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '6px' }}>
                {brandingForm.businessLogoUrl ? (
                  <img
                    src={brandingForm.businessLogoUrl}
                    alt="Business Logo"
                    style={{
                      height: '44px',
                      maxWidth: '140px',
                      objectFit: 'contain',
                      backgroundColor: '#ffffff',
                      border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                      borderRadius: '6px',
                      padding: '4px',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      height: '44px',
                      padding: '0 12px',
                      display: 'flex',
                      alignItems: 'center',
                      borderRadius: '6px',
                      border: '1px dashed #94a3b8',
                      fontSize: '11.5px',
                      color: '#64748b',
                      backgroundColor: '#ffffff',
                    }}
                  >
                    No logo uploaded
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <input type="file" accept="image/*" onChange={(e) => void handleLogoUpload(e)} style={{ fontSize: '11.5px' }} />
                  {brandingForm.businessLogoUrl && (
                    <button
                      type="button"
                      onClick={() => setBrandingForm({ ...brandingForm, businessLogoUrl: '' })}
                      style={{
                        alignSelf: 'flex-start',
                        background: 'transparent',
                        border: 'none',
                        color: '#b91c1c',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      Remove Logo
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div style={subCardStyle}>
              <label style={labelStyle}>Owner Profile Photo</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '6px' }}>
                {brandingForm.ownerAvatarUrl ? (
                  <img
                    src={brandingForm.ownerAvatarUrl}
                    alt="Owner Avatar"
                    style={{
                      width: '44px',
                      height: '44px',
                      objectFit: 'cover',
                      borderRadius: '50%',
                      border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '50%',
                      border: '1px dashed #94a3b8',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '10.5px',
                      color: '#64748b',
                      backgroundColor: '#ffffff',
                      flexShrink: 0,
                    }}
                  >
                    Photo
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <input type="file" accept="image/*" onChange={(e) => void handleAvatarUpload(e)} style={{ fontSize: '11.5px' }} />
                  {brandingForm.ownerAvatarUrl && (
                    <button
                      type="button"
                      onClick={() => setBrandingForm({ ...brandingForm, ownerAvatarUrl: '' })}
                      style={{
                        alignSelf: 'flex-start',
                        background: 'transparent',
                        border: 'none',
                        color: '#b91c1c',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      Remove Photo
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {brandingMsg && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: '7px',
                fontSize: '12px',
                fontWeight: 700,
                backgroundColor: brandingMsgType === 'success' ? '#e0f2fe' : '#fee2e2',
                color: brandingMsgType === 'success' ? '#0369a1' : '#b91c1c',
                border: `1px solid ${brandingMsgType === 'success' ? '#7dd3fc' : '#fecaca'}`,
              }}
            >
              {brandingMsg}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              style={{
                padding: '9px 16px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'var(--jkr-theme-color, #0284c7)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '12.5px',
                cursor: 'pointer',
              }}
            >
              Save Branding &amp; Theme
            </button>
          </div>
        </form>
      </div>

      {/* CARD 2: POS SIGN-IN CREDENTIALS */}
      <div style={cardStyle}>
        <div style={cardHeaderStyle}>
          <span>POS Sign-In Credentials</span>
          <span
            style={{
              backgroundColor: '#e0f2fe',
              color: '#0369a1',
              padding: '2px 8px',
              borderRadius: '6px',
              fontSize: '11px',
              fontWeight: 800,
            }}
          >
            ACTIVE
          </span>
        </div>

        <form
          onSubmit={handleSaveCredentials}
          style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          <div style={subCardStyle}>
            <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--jkr-theme-color, #0284c7)', marginBottom: '8px' }}>
              OWNER ACCOUNT (FULL ACCESS)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
              <div>
                <label style={labelStyle}>Username</label>
                <input
                  type="text"
                  value={ownerUser}
                  onChange={(e) => setOwnerUser(e.target.value)}
                  style={inputStyle}
                />
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={labelStyle}>Password / PIN</label>
                  <button
                    type="button"
                    onClick={() => setShowOwnerPass((prev) => !prev)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--jkr-theme-color, #0284c7)',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      padding: 0,
                      marginBottom: '4px',
                    }}
                  >
                    {showOwnerPass ? 'Hide' : 'Show'}
                  </button>
                </div>
                <input
                  type={showOwnerPass ? 'text' : 'password'}
                  value={ownerPass}
                  onChange={(e) => setOwnerPass(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </div>
          </div>

          <div style={subCardStyle}>
            <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--jkr-theme-color, #0284c7)', marginBottom: '8px' }}>
              CASHIER ACCOUNT (FRONTLINE POS)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
              <div>
                <label style={labelStyle}>Username</label>
                <input
                  type="text"
                  value={cashierUser}
                  onChange={(e) => setCashierUser(e.target.value)}
                  style={inputStyle}
                />
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={labelStyle}>Password / PIN</label>
                  <button
                    type="button"
                    onClick={() => setShowCashierPass((prev) => !prev)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--jkr-theme-color, #0284c7)',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      padding: 0,
                      marginBottom: '4px',
                    }}
                  >
                    {showCashierPass ? 'Hide' : 'Show'}
                  </button>
                </div>
                <input
                  type={showCashierPass ? 'text' : 'password'}
                  value={cashierPass}
                  onChange={(e) => setCashierPass(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </div>
          </div>

          {credMessage && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: '7px',
                fontSize: '12px',
                fontWeight: 700,
                backgroundColor: credMessageType === 'success' ? '#e0f2fe' : '#fee2e2',
                color: credMessageType === 'success' ? '#0369a1' : '#b91c1c',
                border: `1px solid ${credMessageType === 'success' ? '#7dd3fc' : '#fecaca'}`,
              }}
            >
              {credMessage}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              style={{
                padding: '9px 16px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'var(--jkr-theme-color, #0284c7)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '12.5px',
                cursor: 'pointer',
              }}
            >
              Update Sign-In Credentials
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default SettingsPage