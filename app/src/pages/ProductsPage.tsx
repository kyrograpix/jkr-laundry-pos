import { useState } from 'react'
import {
  DEFAULT_LAUNDRY_RATES,
  loadLaundryRates,
  saveLaundryRates,
  type EditableLaundryService,
  type LaundryRatesConfig,
} from '../utils/laundryRates'

function ProductsPage() {
  const [laundryRates, setLaundryRates] = useState<LaundryRatesConfig>(() => loadLaundryRates())
  const [newQuickServiceName, setNewQuickServiceName] = useState('')
  const [newQuickServiceRate, setNewQuickServiceRate] = useState<number>(50)
  const [newQuickServiceUnit, setNewQuickServiceUnit] = useState<'kg' | 'pc'>('kg')
  const [ratesSavedBanner, setRatesSavedBanner] = useState<string>('')

  function handleServiceFieldChange(
    id: string,
    field: keyof EditableLaundryService,
    value: string | number
  ) {
    setLaundryRates((prev) => ({
      ...prev,
      services: prev.services.map((svc) => {
        if (svc.id !== id) return svc
        if (field === 'rate') {
          return { ...svc, rate: Math.max(0, Number(value) || 0) }
        }
        if (field === 'unit') {
          return { ...svc, unit: value === 'pc' ? 'pc' : 'kg' }
        }
        return { ...svc, name: String(value) }
      }),
    }))
  }

  function handleAddQuickService() {
    const cleanName = newQuickServiceName.trim()
    if (!cleanName) {
      setRatesSavedBanner('Ilagay muna ang pangalan ng bagong service.')
      return
    }
    const id = `svc-${Date.now()}-${Math.floor(Math.random() * 1000)}`
    const added: EditableLaundryService = {
      id,
      name: cleanName,
      rate: Math.max(0, Number(newQuickServiceRate) || 0),
      unit: newQuickServiceUnit,
    }
    setLaundryRates((prev) => ({
      ...prev,
      services: [...prev.services, added],
    }))
    setNewQuickServiceName('')
    setNewQuickServiceRate(50)
    setNewQuickServiceUnit('kg')
    setRatesSavedBanner(`Added "${cleanName}" — click Save Laundry Rates to apply.`)
  }

  function handleRemoveQuickService(id: string) {
    setLaundryRates((prev) => {
      if (prev.services.length <= 1) return prev
      return {
        ...prev,
        services: prev.services.filter((s) => s.id !== id),
      }
    })
  }

  return (
    <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '1040px' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: 'var(--jkr-theme-color, #0284c7)', lineHeight: 1.2 }}>
          Services &amp; Pricing
        </h1>
        <p style={{ margin: '2px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
          Manage your laundry services, pricing, units, and additional service fees.
        </p>
      </div>

      {/* LAUNDRY SERVICES & RATES (EDITABLE SERVICES + ADD SERVICE) */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1.5px solid var(--jkr-theme-color, #0284c7)',
          borderRadius: '10px',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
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
          }}
        >
          <span>Laundry Services &amp; Rates (Editable Services + Add Service)</span>
          {ratesSavedBanner && (
            <span
              style={{
                backgroundColor: '#e0f2fe',
                color: '#0369a1',
                padding: '2px 8px',
                borderRadius: '6px',
                fontSize: '11.5px',
                fontWeight: 700,
              }}
            >
              {ratesSavedBanner}
            </span>
          )}
        </div>

        <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--jkr-theme-color, #0284c7)' }}>
              ACTIVE SERVICES (EDIT NAME, RATE &amp; UNIT)
            </div>
            {laundryRates.services.map((svc, idx) => (
              <div
                key={svc.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(180px, 2fr) minmax(110px, 1fr) minmax(95px, 0.8fr) auto',
                  gap: '8px',
                  alignItems: 'center',
                  backgroundColor: '#f8fafc',
                  border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                  borderRadius: '8px',
                  padding: '8px 10px',
                }}
              >
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                    Service #{idx + 1} Name
                  </label>
                  <input
                    type="text"
                    value={svc.name}
                    onChange={(e) => handleServiceFieldChange(svc.id, 'name', e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: '7px', border: '1.5px solid var(--jkr-theme-color, #0284c7)', fontSize: '13px', backgroundColor: '#ffffff', color: '#0f172a' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                    Price (₱)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={svc.rate}
                    onChange={(e) => handleServiceFieldChange(svc.id, 'rate', Number(e.target.value))}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: '7px', border: '1.5px solid var(--jkr-theme-color, #0284c7)', fontSize: '13px', backgroundColor: '#ffffff', color: '#0f172a' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                    Unit
                  </label>
                  <select
                    value={svc.unit}
                    onChange={(e) => handleServiceFieldChange(svc.id, 'unit', e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: '7px', border: '1.5px solid var(--jkr-theme-color, #0284c7)', fontSize: '13px', backgroundColor: '#ffffff', color: '#0f172a' }}
                  >
                    <option value="kg">/ kg</option>
                    <option value="pc">/ pc</option>
                  </select>
                </div>
                <div style={{ paddingTop: '16px' }}>
                  <button
                    type="button"
                    disabled={laundryRates.services.length <= 1}
                    onClick={() => handleRemoveQuickService(svc.id)}
                    style={{
                      padding: '7px 10px',
                      borderRadius: '7px',
                      border: '1px solid #fecaca',
                      backgroundColor: laundryRates.services.length <= 1 ? '#f1f5f9' : '#fef2f2',
                      color: laundryRates.services.length <= 1 ? '#94a3b8' : '#b91c1c',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: laundryRates.services.length <= 1 ? 'not-allowed' : 'pointer',
                    }}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div style={{ border: '1.5px solid var(--jkr-theme-color, #0284c7)', borderRadius: '8px', padding: '12px', backgroundColor: '#f8fafc' }}>
            <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--jkr-theme-color, #0284c7)', marginBottom: '8px' }}>
              ADD NEW SERVICE
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(180px, 2fr) minmax(110px, 1fr) minmax(95px, 0.8fr) auto',
                gap: '8px',
                alignItems: 'end',
              }}
            >
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                  New Service Name
                </label>
                <input
                  type="text"
                  value={newQuickServiceName}
                  onChange={(e) => setNewQuickServiceName(e.target.value)}
                  placeholder="e.g., Curtain / Bed Sheet / Duvet"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: '7px', border: '1.5px solid var(--jkr-theme-color, #0284c7)', fontSize: '13px', backgroundColor: '#ffffff', color: '#0f172a' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                  Rate (₱)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={newQuickServiceRate}
                  onChange={(e) => setNewQuickServiceRate(Number(e.target.value))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: '7px', border: '1.5px solid var(--jkr-theme-color, #0284c7)', fontSize: '13px', backgroundColor: '#ffffff', color: '#0f172a' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                  Unit
                </label>
                <select
                  value={newQuickServiceUnit}
                  onChange={(e) => setNewQuickServiceUnit(e.target.value === 'pc' ? 'pc' : 'kg')}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: '7px', border: '1.5px solid var(--jkr-theme-color, #0284c7)', fontSize: '13px', backgroundColor: '#ffffff', color: '#0f172a' }}
                >
                  <option value="kg">/ kg</option>
                  <option value="pc">/ pc</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleAddQuickService}
                style={{
                  padding: '8px 14px',
                  borderRadius: '7px',
                  border: '1px solid var(--jkr-theme-color, #0284c7)',
                  backgroundColor: '#e0f2fe',
                  color: '#0369a1',
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                + Add Service
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                Fabric Conditioner (₱ / kg)
              </label>
              <input
                type="number"
                min={0}
                step="1"
                value={laundryRates.fabConPerKg}
                onChange={(e) => setLaundryRates({ ...laundryRates, fabConPerKg: Number(e.target.value) })}
                style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: '7px', border: '1.5px solid var(--jkr-theme-color, #0284c7)', fontSize: '13px', backgroundColor: '#ffffff', color: '#0f172a' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                Stain Removal (₱ / kg)
              </label>
              <input
                type="number"
                min={0}
                step="1"
                value={laundryRates.stainRemovalPerKg}
                onChange={(e) => setLaundryRates({ ...laundryRates, stainRemovalPerKg: Number(e.target.value) })}
                style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: '7px', border: '1.5px solid var(--jkr-theme-color, #0284c7)', fontSize: '13px', backgroundColor: '#ffffff', color: '#0f172a' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                Express Service Fee (₱)
              </label>
              <input
                type="number"
                min={0}
                step="1"
                value={laundryRates.expressFee}
                onChange={(e) => setLaundryRates({ ...laundryRates, expressFee: Number(e.target.value) })}
                style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: '7px', border: '1.5px solid var(--jkr-theme-color, #0284c7)', fontSize: '13px', backgroundColor: '#ffffff', color: '#0f172a' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={() => {
                const reset = saveLaundryRates(DEFAULT_LAUNDRY_RATES)
                setLaundryRates(reset)
                setRatesSavedBanner('Reset to default services & rates')
              }}
              style={{
                padding: '8px 12px',
                borderRadius: '7px',
                border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                backgroundColor: '#f8fafc',
                color: '#334155',
                fontWeight: 700,
                fontSize: '12.5px',
                cursor: 'pointer',
              }}
            >
              Reset Default
            </button>
            <button
              type="button"
              onClick={() => {
                const saved = saveLaundryRates(laundryRates)
                setLaundryRates(saved)
                setRatesSavedBanner('Saved! Applied to Laundry Orders')
              }}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'var(--jkr-theme-color, #0284c7)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '12.5px',
                cursor: 'pointer',
              }}
            >
              Save Laundry Rates
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ProductsPage