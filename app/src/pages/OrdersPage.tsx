import { loadLaundryRates, RATES_UPDATED_EVENT, type LaundryRatesConfig } from '../utils/laundryRates'
import { useEffect, useMemo, useState } from 'react'
import { db, type JobOrder, type OrderStatus } from '../database/posDatabase'

interface ServicePreset {
  id: string
  name: string
  unitLabel: string
  rate: number
  isPerKg: boolean
}

function buildServicePresets(r: LaundryRatesConfig): ServicePreset[] {
  const mapped: ServicePreset[] = r.services.map((s) => ({
    id: s.id,
    name: s.name,
    unitLabel: `${peso(s.rate)} / ${s.unit}`,
    rate: s.rate,
    isPerKg: s.unit === 'kg',
  }))
  mapped.push({ id: 'others', name: 'Others', unitLabel: '₱0.00', rate: 0, isPerKg: false })
  return mapped
}

const STATUS_FLOW: OrderStatus[] = [
  'Pending',
  'Washing',
  'Drying',
  'Folding',
  'Ready for Pickup',
  'Claimed',
  'Completed',
  'Cancelled',
]

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function addDaysIso(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

function generateOrderNumber(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  const rand = String(Math.floor(1000 + Math.random() * 9000))
  return `LN-${y}${m}${d}-${rand}`
}

function normalizeDisplayOrderNo(val?: string): string {
  const raw = String(val || '').trim()
  if (!raw) return generateOrderNumber()
  return raw.replace(/^JO-/i, 'LN-')
}

function peso(val: number): string {
  const n = Number.isFinite(val) ? val : 0
  return `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export default function OrdersPage() {
  const [discountType, setDiscountType] = useState<'fixed' | 'percent'>('fixed')
  const [discountValue, setDiscountValue] = useState<number>(0)
  const [orders, setOrders] = useState<JobOrder[]>([])
  const [rates, setRates] = useState<LaundryRatesConfig>(() => loadLaundryRates())
  const [editingId, setEditingId] = useState<number | null>(null)
  const [showAllOrders, setShowAllOrders] = useState(false)
  const [searchText, setSearchText] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('All')
  const [statusMessage, setStatusMessage] = useState<string>('')

  const [orderNumber, setOrderNumber] = useState<string>(() => generateOrderNumber())
  const [customerName, setCustomerName] = useState<string>('')
  const [contactNumber, setContactNumber] = useState<string>('')
  const [dateReceived, setDateReceived] = useState<string>(() => todayIso())
  const [expectedRelease, setExpectedRelease] = useState<string>(() => addDaysIso(1))
  const [weightOrQty, setWeightOrQty] = useState<number>(5)

  const [selectedServiceId, setSelectedServiceId] = useState<string>('wash-dry-fold')
  const [customServiceName, setCustomServiceName] = useState<string>('')
  const [customUnitPrice, setCustomUnitPrice] = useState<number>(35)

  const [fabConChecked, setFabConChecked] = useState<boolean>(false)
  const [stainRemovalChecked, setStainRemovalChecked] = useState<boolean>(false)
  const [expressChecked, setExpressChecked] = useState<boolean>(false)
  const [noteText, setNoteText] = useState<string>('')

  const [paymentStatus, setPaymentStatus] = useState<'Cash' | 'Downpayment' | 'Unpaid'>('Cash')
  const [downpaymentAmount, setDownpaymentAmount] = useState<number>(0)
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('Pending')

  async function refreshOrders() {
    try {
      const rows = await db.orders.orderBy('id').reverse().toArray()
      setOrders(rows)
    } catch {
      try {
        const fallbackRows = await db.orders.toArray()
        setOrders(fallbackRows.reverse())
      } catch {
        setOrders([])
      }
    }
  }

  useEffect(() => {
    void refreshOrders()
  }, [])
  useEffect(() => {
    const syncRates = () => setRates(loadLaundryRates())
    window.addEventListener(RATES_UPDATED_EVENT, syncRates)
    return () => window.removeEventListener(RATES_UPDATED_EVENT, syncRates)
  }, [])

  const servicePresets = useMemo(() => buildServicePresets(rates), [rates])
  const activePreset = useMemo(
    () => servicePresets.find((s) => s.id === selectedServiceId) || servicePresets[0],
    [selectedServiceId]
  )

  const effectiveServiceName = useMemo(() => {
    if (selectedServiceId === 'others') {
      return customServiceName.trim() || 'Others'
    }
    return activePreset.name
  }, [selectedServiceId, customServiceName, activePreset])

  const effectiveUnitPrice = useMemo(() => {
    if (selectedServiceId === 'others') {
      return Math.max(0, Number(customUnitPrice) || 0)
    }
    return activePreset.rate
  }, [selectedServiceId, customUnitPrice, activePreset])

  const qtyNum = Math.max(0, Number(weightOrQty) || 0)
  const baseAmount = qtyNum * effectiveUnitPrice

  const fabConFee = fabConChecked ? (activePreset.isPerKg ? qtyNum * rates.fabConPerKg : 10) : 0
  const stainRemovalFee = stainRemovalChecked ? (activePreset.isPerKg ? qtyNum * rates.fabConPerKg : 10) : 0
  const expressFee = expressChecked ? rates.expressFee : 0
  const additionalFee = fabConFee + stainRemovalFee + expressFee
    const grossAmount = baseAmount + additionalFee
  const rawDiscount = Math.max(0, Number(discountValue) || 0)
  const discountAmount =
    discountType === 'percent'
      ? Math.min(grossAmount, grossAmount * (Math.min(100, rawDiscount) / 100))
      : Math.min(grossAmount, rawDiscount)
  const totalAmount = Math.max(0, grossAmount - discountAmount)

  const paidAmount = useMemo(() => {
    if (paymentStatus === 'Cash') return totalAmount
    if (paymentStatus === 'Downpayment') return Math.min(totalAmount, Math.max(0, Number(downpaymentAmount) || 0))
    return 0
  }, [paymentStatus, totalAmount, downpaymentAmount])

  const remainingBalance = Math.max(0, totalAmount - paidAmount); void remainingBalance

  function handleSelectPreset(preset: ServicePreset) {
    setSelectedServiceId(preset.id)
    if (preset.id !== 'others') {
      setCustomUnitPrice(preset.rate)
      setCustomServiceName('')
    } else if (customUnitPrice === 35) {
      setCustomUnitPrice(0)
    }
  }

  function handleResetForm() {
    setEditingId(null)
    setOrderNumber(generateOrderNumber())
    setCustomerName('')
    setContactNumber('')
    setDateReceived(todayIso())
    setExpectedRelease(addDaysIso(1))
    setWeightOrQty(5)
    setSelectedServiceId('wash-dry-fold')
    setCustomServiceName('')
    setCustomUnitPrice(35)
    setFabConChecked(false)
    setStainRemovalChecked(false)
    setExpressChecked(false)
    setNoteText('')
    setPaymentStatus('Cash')
    setDownpaymentAmount(0)
    setOrderStatus('Pending')
    setStatusMessage('')
  }

  function buildSpecsSummary(): string {
    const extras: string[] = []
    if (fabConChecked) extras.push(`Fabric Conditioner (${peso(fabConFee)})`)
    if (stainRemovalChecked) extras.push(`Stain Removal (${peso(stainRemovalFee)})`)
    if (expressChecked) extras.push(`Express Service (${peso(expressFee)})`)
    const parts: string[] = []
    if (qtyNum > 0) parts.push(`${qtyNum} ${activePreset.isPerKg ? 'kg' : 'pc'}`)
    if (extras.length > 0) parts.push(`Add-ons: ${extras.join(', ')}`)
    if (noteText.trim()) parts.push(`Note: ${noteText.trim()}`)
    return parts.join(' | ') || 'Standard laundry order'
  }

  async function handleSaveOrder(e?: React.FormEvent) {
    if (e) e.preventDefault()
    const trimmedCustomer = customerName.trim() || 'Walk-in Customer'
    const specsSummary = buildSpecsSummary()
    const cleanOrderNo = normalizeDisplayOrderNo(orderNumber)

    const payload = {
      orderNumber: cleanOrderNo,
      customerName: trimmedCustomer,
      contactNumber: contactNumber.trim(),
      date: dateReceived || todayIso(),
      deadline: expectedRelease || todayIso(),
      serviceType: effectiveServiceName,
      quantity: qtyNum || 1,
      unitPrice: effectiveUnitPrice,
      totalAmount,
      downpayment: paidAmount,
      balance: remainingBalance,
      specifications: specsSummary,
      status: orderStatus,
    } as unknown as Omit<JobOrder, 'id'>

    if (editingId !== null) {
      await db.orders.update(editingId, payload as Partial<JobOrder>)
      setStatusMessage(`Updated order ${payload.orderNumber}`)
    } else {
      await db.orders.add(payload as JobOrder)
      setStatusMessage(`Saved order ${payload.orderNumber}`)
    }

    await refreshOrders()
    setEditingId(null)
    setOrderNumber(generateOrderNumber())
  }

  function handleEditOrder(order: JobOrder) {
    const rec = order as unknown as Record<string, unknown>
    setEditingId(order.id ?? null)
    setOrderNumber(normalizeDisplayOrderNo(order.orderNumber))
    setCustomerName(order.customerName || '')
    setContactNumber(String(rec.contactNumber || ''))
    setDateReceived(order.date || todayIso())
    setExpectedRelease(order.deadline || todayIso())
    const qtyVal = Number(rec.quantity ?? 1)
    setWeightOrQty(Number.isFinite(qtyVal) && qtyVal > 0 ? qtyVal : 1)

    const svcName = String(rec.serviceType || 'Wash, Dry & Fold')
    const matched = servicePresets.find((p) => p.name.toLowerCase() === svcName.toLowerCase())
    if (matched) {
      setSelectedServiceId(matched.id)
      setCustomUnitPrice(Number(rec.unitPrice ?? matched.rate) || matched.rate)
    } else {
      setSelectedServiceId('others')
      setCustomServiceName(svcName)
      setCustomUnitPrice(Number(rec.unitPrice ?? 0) || 0)
    }

    const specsStr = String(rec.specifications || '')
    setFabConChecked(specsStr.toLowerCase().includes('fabric conditioner'))
    setStainRemovalChecked(specsStr.toLowerCase().includes('stain removal'))
    setExpressChecked(specsStr.toLowerCase().includes('express service'))
    setNoteText(specsStr)

    const balVal = Number(rec.balance ?? 0)
    const dpVal = Number(rec.downpayment ?? 0)
    if (balVal <= 0) {
      setPaymentStatus('Cash')
      setDownpaymentAmount(0)
    } else if (dpVal > 0) {
      setPaymentStatus('Downpayment')
      setDownpaymentAmount(dpVal)
    } else {
      setPaymentStatus('Unpaid')
      setDownpaymentAmount(0)
    }

    setOrderStatus((order.status as OrderStatus) || 'Pending')
    setStatusMessage(`Editing order ${normalizeDisplayOrderNo(order.orderNumber)}`)
  }

  async function handleStatusChange(order: JobOrder, nextStatus: OrderStatus) {
    if (!order.id) return
    await db.orders.update(order.id, { status: nextStatus } as Partial<JobOrder>)
    await refreshOrders()
  }

  function handlePrintSlip(order: JobOrder) {
    const rec = order as unknown as Record<string, unknown>
    const win = window.open('', '_blank', 'width=420,height=600')
    if (!win) return
    const displayNo = normalizeDisplayOrderNo(order.orderNumber)
    const totalVal = Number(rec.totalAmount ?? rec.total ?? 0)
    const paidVal = Number(rec.downpayment ?? 0)
    const balVal = Number(rec.balance ?? Math.max(0, totalVal - paidVal))
    win.document.write(`
      <html>
        <head>
          <title>Claim Slip - ${displayNo}</title>
          <style>
            body { font-family: system-ui, sans-serif; padding: 18px; color: #0f172a; }
            h2 { margin: 0 0 4px 0; color: #0284c7; font-size: 18px; }
            .sub { color: #64748b; font-size: 12px; margin-bottom: 14px; }
            .row { display: flex; justify-content: space-between; margin: 6px 0; font-size: 13px; }
            hr { border: none; border-top: 1px dashed #cbd5e1; margin: 12px 0; }
          </style>
        </head>
        <body>
          <h2>JKR LAUNDRY POS</h2>
          <div class="sub">Laundry Claim &amp; Order Slip</div>
          <div class="row"><strong>Order No.:</strong><span>${displayNo}</span></div>
          <div class="row"><strong>Customer:</strong><span>${order.customerName}</span></div>
          <div class="row"><strong>Service:</strong><span>${String(rec.serviceType || 'Laundry Order')}</span></div>
          <div class="row"><strong>Date Received:</strong><span>${order.date || ''}</span></div>
          <div class="row"><strong>Expected Release:</strong><span>${order.deadline || ''}</span></div>
          <div class="row"><strong>Status:</strong><span>${order.status}</span></div>
          <hr />
          <div class="row"><strong>Total Amount:</strong><strong>${peso(totalVal)}</strong></div>
          <div class="row"><span>Paid / DP:</span><span>${peso(paidVal)}</span></div>
          <div class="row"><span>Balance:</span><strong>${peso(balVal)}</strong></div>
          <hr />
          <div style="font-size: 12px; color: #475569;">${String(rec.specifications || '')}</div>
          <script>window.print();</script>
        </body>
      </html>
    `)
    win.document.close()
  }

  const counters = useMemo(() => {
    let ongoing = 0
    let completed = 0
    let pending = 0
    for (const o of orders) {
      const st = String(o.status || '')
      if (st === 'Pending') pending++
      else if (st === 'Claimed' || st === 'Completed') completed++
      else if (st !== 'Cancelled') ongoing++
    }
    return { ongoing, completed, pending }
  }, [orders])

  const filteredOrders = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    return orders.filter((o) => {
      const rec = o as unknown as Record<string, unknown>
      const svc = String(rec.serviceType || '')
      const specs = String(rec.specifications || '')
      const displayNo = normalizeDisplayOrderNo(o.orderNumber)
      const matchesSearch =
        !q ||
        displayNo.toLowerCase().includes(q) ||
        String(o.customerName || '').toLowerCase().includes(q) ||
        svc.toLowerCase().includes(q) ||
        specs.toLowerCase().includes(q)
      if (!matchesSearch) return false
      if (statusFilter === 'All') return true
      return String(o.status || '') === statusFilter
    })
  }, [orders, searchText, statusFilter])

  const visibleOrders = showAllOrders ? filteredOrders : filteredOrders.slice(0, 8)

  const panelStyle: React.CSSProperties = {
    backgroundColor: '#ffffff',
    border: '1.5px solid var(--jkr-theme-color, #0284c7)',
    borderRadius: '10px',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  }

  const panelHeaderStyle: React.CSSProperties = {
    backgroundColor: 'var(--jkr-theme-color, #0284c7)',
    color: '#ffffff',
    padding: '8px 14px',
    fontWeight: 700,
    fontSize: '13.5px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    padding: '7px 10px',
    borderRadius: '7px',
    border: '1.5px solid var(--jkr-theme-color, #0284c7)',
    fontSize: '13px',
    color: '#0f172a',
    backgroundColor: '#ffffff',
  }

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: '11.5px',
    fontWeight: 700,
    color: '#0f172a',
    marginBottom: '4px',
  }

  return (
    <div style={{ padding: '8px 20px 14px 20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {/* Top Title Row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: 'var(--jkr-theme-color, #0284c7)', lineHeight: 1.2 }}>
            Laundry Orders
          </h1>
          <p style={{ margin: '2px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
            Encode order details, select laundry service, and review order summary.
          </p>
        </div>
        {statusMessage && (
          <div
            style={{
              backgroundColor: '#e0f2fe',
              color: '#0369a1',
              border: '1px solid #7dd3fc',
              padding: '6px 12px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            {statusMessage}
          </div>
        )}
      </div>

      {/* Main 3-Column Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(280px, 1.15fr) minmax(230px, 0.92fr) minmax(280px, 1.08fr)',
          gap: '14px',
          alignItems: 'stretch',
        }}
      >
        {/* COLUMN 1: Order Information + Additional Services */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={panelStyle}>
            <div style={panelHeaderStyle}>
              <span>Order Information</span>
              <span style={{ fontSize: '11px', opacity: 0.9 }}>
                {editingId !== null ? 'EDIT MODE' : 'NEW ORDER'}
              </span>
            </div>

            <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <label style={labelStyle}>Order Number / Transaction ID</label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="text"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    style={inputStyle}
                  />
                  <button
                    type="button"
                    onClick={() => setOrderNumber(generateOrderNumber())}
                    style={{
                      padding: '0 12px',
                      borderRadius: '7px',
                      border: 'none',
                      backgroundColor: 'var(--jkr-theme-color, #0284c7)',
                      color: '#ffffff',
                      fontWeight: 700,
                      fontSize: '12px',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    Auto
                  </button>
                </div>
              </div>

              <div>
                <label style={labelStyle}>Customer Name</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Customer full name"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Contact Number</label>
                <input
                  type="text"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  placeholder="09XX-XXX-XXXX"
                  style={inputStyle}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>
                  <label style={labelStyle}>Date Received</label>
                  <input
                    type="date"
                    value={dateReceived}
                    onChange={(e) => setDateReceived(e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Expected Release Date</label>
                  <input
                    type="date"
                    value={expectedRelease}
                    onChange={(e) => setExpectedRelease(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>
                  <label style={labelStyle}>
                    Laundry Weight ({activePreset.isPerKg ? 'KG' : 'PCS'})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={weightOrQty}
                    onChange={(e) => setWeightOrQty(Number(e.target.value))}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Order Status</label>
                  <select
                    value={orderStatus}
                    onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}
                    style={inputStyle}
                  >
                    {STATUS_FLOW.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div style={{ ...panelStyle, flex: 1 }}>
            <div style={panelHeaderStyle}>
              <span>Additional Services</span>
            </div>
            <div
              style={{
                padding: '10px 12px',
                display: 'grid',
                gridTemplateColumns: '1.15fr 1fr',
                gap: '10px',
                alignItems: 'center',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: '#0f172a' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={fabConChecked}
                    onChange={(e) => setFabConChecked(e.target.checked)}
                  />
                  <span>Fabric Conditioner (+${peso(rates.fabConPerKg)}/{activePreset.isPerKg ? 'kg' : 'pc'})</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={stainRemovalChecked}
                    onChange={(e) => setStainRemovalChecked(e.target.checked)}
                  />
                  <span>Stain Removal (+${peso(rates.fabConPerKg)}/{activePreset.isPerKg ? 'kg' : 'pc'})</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={expressChecked}
                    onChange={(e) => setExpressChecked(e.target.checked)}
                  />
                  <span>Express Service (+${peso(rates.expressFee)})</span>
                </label>
              </div>

              <div
                style={{
                  backgroundColor: '#f0f9ff',
                  border: '1px solid #bae6fd',
                  borderRadius: '8px',
                  padding: '8px',
                }}
              >
                <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--jkr-theme-color, #0284c7)', marginBottom: '4px' }}>
                  Note
                </div>
                <textarea
                  rows={3}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Enter special instructions..."
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                    borderRadius: '6px',
                    padding: '5px 7px',
                    fontSize: '11.5px',
                    resize: 'none',
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* COLUMN 2: Service Type */}
        <div style={panelStyle}>
          <div style={panelHeaderStyle}>
            <span>Service Type</span>
          </div>
          <div style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
            {servicePresets.map((preset) => {
              const isSelected = preset.id === selectedServiceId
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: isSelected ? '2px solid #0284c7' : '1px solid #e2e8f0',
                    backgroundColor: isSelected ? '#f0f9ff' : '#ffffff',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <span
                    style={{
                      width: '14px',
                      height: '14px',
                      borderRadius: '50%',
                      border: isSelected ? '4px solid #0284c7' : '2px solid #94a3b8',
                      backgroundColor: '#ffffff',
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                      {preset.name}
                    </div>
                    <div style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--jkr-theme-color, #0284c7)', marginTop: '2px' }}>
                      {preset.unitLabel}
                    </div>
                  </div>
                </button>
              )
            })}

            {selectedServiceId === 'others' && (
              <div
                style={{
                  marginTop: '4px',
                  padding: '10px',
                  borderRadius: '8px',
                  backgroundColor: '#f8fafc',
                  border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div>
                  <label style={labelStyle}>Custom Service Name</label>
                  <input
                    type="text"
                    value={customServiceName}
                    onChange={(e) => setCustomServiceName(e.target.value)}
                    placeholder="e.g., Curtain / Barong / Suit"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Custom Rate (₱)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={customUnitPrice}
                    onChange={(e) => setCustomUnitPrice(Number(e.target.value))}
                    style={inputStyle}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* COLUMN 3: Order Summary + Payment + Action Buttons + Status Counters */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', justifyContent: 'space-between' }}>
          <div style={panelStyle}>
            <div style={panelHeaderStyle}>
              <span>Order Summary</span>
            </div>

            <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#e0f2fe', color: '#0369a1', textAlign: 'left' }}>
                    <th style={{ padding: '6px 8px' }}>Description</th>
                    <th style={{ padding: '6px 8px' }}>Qty / Unit</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '7px 8px', color: '#0f172a', fontWeight: 600 }}>
                      {effectiveServiceName}
                    </td>
                    <td style={{ padding: '7px 8px', color: '#475569' }}>
                      {qtyNum.toFixed(activePreset.isPerKg ? 2 : 0)} {activePreset.isPerKg ? 'kg' : 'pc'}
                    </td>
                    <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 700, color: 'var(--jkr-theme-color, #0284c7)' }}>
                      {peso(baseAmount)}
                    </td>
                  </tr>
                  {additionalFee > 0 && (
                    <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '7px 8px', color: '#0f172a' }}>Additional Services</td>
                      <td style={{ padding: '7px 8px', color: '#475569' }}>Add-on</td>
                      <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 600, color: '#0f172a' }}>
                        {peso(additionalFee)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '8px', fontSize: '12.5px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', color: '#475569' }}>
                  <span>Subtotal</span>
                  <span>{peso(baseAmount)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', color: '#475569' }}>
                  <span>Additional Fee</span>
                  <span>{peso(additionalFee)}</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    backgroundColor: '#f0f9ff',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: '1px solid #bae6fd',
                  }}
                >
                  <strong style={{ fontSize: '14px', color: '#0f172a' }}>Total Amount</strong>
                  <strong style={{ fontSize: '18px', color: 'var(--jkr-theme-color, #0284c7)' }}>{peso(totalAmount)}</strong>
                </div>
              </div>

              {/* Discount (Fixed Discount or Percentage) */}
              <div
                style={{
                  border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                  borderRadius: '8px',
                  padding: '8px 10px',
                  backgroundColor: '#f8fafc',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <label style={{ ...labelStyle, margin: 0 }}>Discount</label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value === 'percent' ? 'percent' : 'fixed')}
                    style={{ ...inputStyle, width: 'auto', minWidth: '142px', padding: '5px 8px', fontSize: '12px' }}
                  >
                    <option value="fixed">Fixed Discount (₱)</option>
                    <option value="percent">Percentage (%)</option>
                  </select>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '12px', color: '#475569' }}>
                    {discountType === 'percent' ? 'Discount (%)' : 'Discount Amount (₱)'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={discountType === 'percent' ? 100 : grossAmount}
                    step={discountType === 'percent' ? '1' : '0.5'}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(Math.max(0, Number(e.target.value) || 0))}
                    style={{ ...inputStyle, width: '142px', padding: '5px 8px', textAlign: 'right', fontSize: '12.5px' }}
                  />
                </div>

                {discountAmount > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '12px',
                      color: '#0369a1',
                      fontWeight: 700,
                      paddingTop: '2px',
                    }}
                  >
                    <span>Less Discount</span>
                    <span>-{peso(discountAmount)}</span>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', marginTop: '4px' }}>

                <button
                  type="button"
                  onClick={() => void handleSaveOrder()}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'var(--jkr-theme-color, #0284c7)',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '13.5px',
                    cursor: 'pointer',
                  }}
                >
                  {editingId !== null ? 'Update Order' : 'Save Order'}
                </button>

                <button
                  type="button"
                  onClick={handleResetForm}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                    backgroundColor: '#f8fafc',
                    color: '#334155',
                    fontWeight: 700,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  Reset
                </button>
              </div>
            </div>
          </div>

          {/* 3 Compact Status Counters */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
            <div
              style={{
                backgroundColor: '#ffffff',
                border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                borderRadius: '9px',
                padding: '9px 6px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--jkr-theme-color, #0284c7)' }}>Ongoing</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
                {counters.ongoing}
              </div>
            </div>

            <div
              style={{
                backgroundColor: '#ffffff',
                border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                borderRadius: '9px',
                padding: '9px 6px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--jkr-theme-color, #0284c7)' }}>Claimed</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
                {counters.completed}
              </div>
            </div>

            <div
              style={{
                backgroundColor: '#ffffff',
                border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                borderRadius: '9px',
                padding: '9px 6px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--jkr-theme-color, #0284c7)' }}>Pending</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
                {counters.pending}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* FULL-WIDTH RECENT ORDERS SECTION BELOW 3-COLUMN GRID */}
      <div style={{ ...panelStyle, gridColumn: '1 / -1' }}>
        <div style={panelHeaderStyle}>
          <span>Recent Orders</span>
          <button
            type="button"
            onClick={() => setShowAllOrders((prev) => !prev)}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              textDecoration: 'underline',
            }}
          >
            {showAllOrders ? 'Show Recent' : 'View All ->'}
          </button>
        </div>

        <div style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search Order #, Customer Name, Service, or Laundry Notes..."
              style={{ ...inputStyle, flex: '1 1 240px', padding: '6px 10px', fontSize: '12.5px' }}
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ ...inputStyle, width: 'auto', minWidth: '140px', padding: '6px 10px', fontSize: '12.5px' }}
            >
              <option value="All">All Statuses</option>
              {STATUS_FLOW.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f0f9ff', color: '#0369a1', borderBottom: '1px solid #bae6fd', textAlign: 'left' }}>
                  <th style={{ padding: '7px 8px' }}>Order #</th>
                  <th style={{ padding: '7px 8px' }}>Customer</th>
                  <th style={{ padding: '7px 8px' }}>Service</th>
                  <th style={{ padding: '7px 8px' }}>Date Received</th>
                  <th style={{ padding: '7px 8px' }}>Expected Release</th>
                  <th style={{ padding: '7px 8px' }}>Status</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>Total</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '16px', textAlign: 'center', color: '#64748b' }}>
                      No laundry orders yet.
                    </td>
                  </tr>
                ) : (
                  visibleOrders.map((ord) => {
                    const r = ord as unknown as Record<string, unknown>
                    const amt = Number(r.totalAmount ?? r.total ?? 0)
                    const displayNo = normalizeDisplayOrderNo(ord.orderNumber)
                    return (
                      <tr key={ord.id ?? displayNo} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '7px 8px', fontWeight: 700, color: 'var(--jkr-theme-color, #0284c7)', whiteSpace: 'nowrap' }}>
                          {displayNo}
                        </td>
                        <td style={{ padding: '7px 8px', color: '#0f172a', fontWeight: 600 }}>{ord.customerName}</td>
                        <td style={{ padding: '7px 8px', color: '#334155' }}>{String(r.serviceType || 'Laundry Order')}</td>
                        <td style={{ padding: '7px 8px', color: '#475569', whiteSpace: 'nowrap' }}>{ord.date || ''}</td>
                        <td style={{ padding: '7px 8px', color: '#475569', whiteSpace: 'nowrap' }}>{ord.deadline || ''}</td>
                        <td style={{ padding: '7px 8px' }}>
                          <select
                            value={ord.status}
                            onChange={(e) => void handleStatusChange(ord, e.target.value as OrderStatus)}
                            style={{
                              padding: '3px 7px',
                              borderRadius: '6px',
                              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                              fontSize: '12px',
                              backgroundColor: '#f8fafc',
                              color: '#0f172a',
                            }}
                          >
                            {STATUS_FLOW.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                          {peso(amt)}
                        </td>
                        <td style={{ padding: '7px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            onClick={() => handlePrintSlip(ord)}
                            style={{
                              padding: '4px 8px',
                              marginRight: '6px',
                              borderRadius: '6px',
                              border: '1px solid #bae6fd',
                              backgroundColor: '#f0f9ff',
                              color: 'var(--jkr-theme-color, #0284c7)',
                              fontSize: '11.5px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Print Slip
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditOrder(ord)}
                            style={{
                              padding: '4px 8px',
                              borderRadius: '6px',
                              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                              backgroundColor: '#ffffff',
                              color: '#334155',
                              fontSize: '11.5px',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}