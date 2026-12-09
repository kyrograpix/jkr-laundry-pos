import { loadLaundryRates, RATES_UPDATED_EVENT, type LaundryRatesConfig } from '../utils/laundryRates'
import { useEffect, useMemo, useRef, useState } from 'react'
import { matchCustomersByFirstLetterOrPrefix, upsertCustomer, type RegularCustomer } from '../utils/customerDirectory'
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

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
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
  const [customerSuggestions, setCustomerSuggestions] = useState<RegularCustomer[]>([])
  const [showCustomerDropdown, setShowCustomerDropdown] = useState<boolean>(false)
  const customerBoxRef = useRef<HTMLDivElement | null>(null)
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

  const [paymentStatus, setPaymentStatus] = useState<'Cash' | 'Downpayment' | 'Unpaid'>('Unpaid')
  const [downpaymentAmount, setDownpaymentAmount] = useState<number>(0)
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('Pending')
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>('58mm')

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
    [selectedServiceId, servicePresets]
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

  const remainingBalance = Math.max(0, totalAmount - paidAmount)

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
    setPaymentStatus('Unpaid')
    setDownpaymentAmount(0)
    setDiscountValue(0)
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

  async function handleSaveOrder(printAfterSave = false) {
    const trimmedCustomer = customerName.trim() || 'Walk-in Customer'
    if (customerName.trim()) {
      upsertCustomer({ name: customerName.trim(), contactNumber: contactNumber.trim() })
    }
    const specsSummary = buildSpecsSummary()
    const cleanOrderNo = normalizeDisplayOrderNo(orderNumber)
    const payLabel = remainingBalance <= 0 ? 'PAID' : paidAmount > 0 ? 'PARTIAL' : 'UNPAID'

    const payload = {
      orderNumber: cleanOrderNo,
      customerName: trimmedCustomer,
      contactNumber: contactNumber.trim(),
      date: dateReceived || todayIso(),
      deadline: expectedRelease || todayIso(),
      serviceType: effectiveServiceName,
      serviceProduct: effectiveServiceName,
      quantity: qtyNum || 1,
      unitPrice: effectiveUnitPrice,
      totalAmount,
      downpayment: paidAmount,
      balance: remainingBalance,
      paymentStatus: payLabel,
      specifications: specsSummary,
      status: orderStatus,
      updatedAt: new Date().toISOString(),
    } as unknown as JobOrder

    if (editingId !== null) {
      await db.orders.update(editingId, payload as Partial<JobOrder>)
      setStatusMessage(`Updated order ${payload.orderNumber} (${payLabel})`)
    } else {
      const created = { ...payload, createdAt: new Date().toISOString() }
      const newId = await db.orders.add(created as JobOrder)
      created.id = newId
      setStatusMessage(`Saved order ${payload.orderNumber} (${payLabel})`)
    }

    await refreshOrders()
    if (printAfterSave) {
      handlePrintSlip(payload)
    }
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

    const svcName = String(rec.serviceType || rec.serviceProduct || 'Wash, Dry & Fold')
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

    const totalVal = Number(rec.totalAmount ?? rec.total ?? 0)
    const dpVal = Number(rec.downpayment ?? 0)
    const balVal = Number(rec.balance ?? Math.max(0, totalVal - dpVal))
    if (totalVal > 0 && balVal <= 0) {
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
    const rec = order as unknown as Record<string, unknown>
    const totalVal = Number(rec.totalAmount ?? rec.total ?? 0)
    const updates: Record<string, unknown> = {
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    }
    if (nextStatus === 'Claimed') {
      updates.downpayment = totalVal
      updates.balance = 0
      updates.paymentStatus = 'PAID'
    }
    await db.orders.update(order.id, updates as Partial<JobOrder>)
    await refreshOrders()
  }

  function handlePrintSlip(order: JobOrder) {
    const rec = order as unknown as Record<string, unknown>
    const win = window.open('', '_blank', 'width=380,height=680')
    if (!win) return

    const displayNo = normalizeDisplayOrderNo(order.orderNumber)
    const totalVal = Number(rec.totalAmount ?? rec.total ?? 0)
    const paidVal = Number(rec.downpayment ?? 0)
    const balVal = Number(rec.balance ?? Math.max(0, totalVal - paidVal))
    const isPaid = totalVal > 0 ? balVal <= 0 : paidVal > 0
    const isPartial = !isPaid && paidVal > 0

    const paymentBadgeText = isPaid
      ? '*** PAID IN FULL ***'
      : isPartial
      ? `PARTIAL PAID (${peso(paidVal)})`
      : '*** UNPAID - COLLECT ON CLAIM ***'

    const paymentShortStatus = isPaid ? 'PAID' : isPartial ? 'PARTIAL' : 'UNPAID'
    const widthCss = paperWidth === '80mm' ? '72mm' : '48mm'
    const pageCss = paperWidth === '80mm' ? '80mm' : '58mm'
    const svcLabel = String(rec.serviceType || rec.serviceProduct || 'Laundry Service')
    const qtyDisplay = Number(rec.quantity ?? 1)
    const contactDisplay = String(rec.contactNumber || '').trim()
    const specsDisplay = String(rec.specifications || '').trim()
    const printedAt = new Date().toLocaleString('en-PH', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })

    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="UTF-8" />
          <title>Claim Stub - ${escapeHtml(displayNo)}</title>
          <style>
            @page {
              size: ${pageCss} auto;
              margin: 2mm;
            }
            * {
              box-sizing: border-box;
            }
            body {
              width: ${widthCss};
              margin: 0 auto;
              padding: 4px 2px 14px 2px;
              font-family: 'Courier New', Consolas, monospace;
              color: #000000;
              background: #ffffff;
              font-size: 11px;
              line-height: 1.32;
            }
            .center { text-align: center; }
            .bold { font-weight: 700; }
            .shop-name {
              font-size: 15px;
              font-weight: 900;
              letter-spacing: 0.5px;
              margin: 0;
            }
            .stub-title {
              font-size: 12px;
              font-weight: 800;
              margin-top: 2px;
              letter-spacing: 1px;
            }
            .order-no {
              font-size: 14px;
              font-weight: 900;
              margin: 4px 0;
              padding: 3px 0;
              border-top: 1px dashed #000;
              border-bottom: 1px dashed #000;
            }
            .pay-stamp {
              margin: 6px 0;
              padding: 5px 4px;
              text-align: center;
              font-size: 12px;
              font-weight: 900;
              border: 2px solid #000000;
              letter-spacing: 0.4px;
            }
            .pay-stamp.unpaid {
              background: #000000;
              color: #ffffff;
            }
            .row {
              display: flex;
              justify-content: space-between;
              gap: 6px;
              margin: 2px 0;
            }
            .row span:last-child {
              text-align: right;
              font-weight: 700;
            }
            .divider {
              border-top: 1px dashed #000000;
              margin: 6px 0;
            }
            .total-row {
              display: flex;
              justify-content: space-between;
              font-size: 13px;
              font-weight: 900;
              margin: 3px 0;
            }
            .specs-box {
              font-size: 10px;
              margin-top: 4px;
              word-break: break-word;
            }
            .footer {
              margin-top: 8px;
              text-align: center;
              font-size: 10px;
            }
          </style>
        </head>
        <body>
          <div class="center">
            <div class="shop-name">JKR LAUNDRY POS</div>
            <div class="stub-title">CUSTOMER CLAIM STUB</div>
            <div class="order-no">${escapeHtml(displayNo)}</div>
          </div>

          <div class="pay-stamp ${isPaid ? 'paid' : 'unpaid'}">
            ${escapeHtml(paymentBadgeText)}
          </div>

          <div class="row"><span>Customer:</span><span>${escapeHtml(order.customerName || 'Walk-in')}</span></div>
          ${contactDisplay ? `<div class="row"><span>Contact:</span><span>${escapeHtml(contactDisplay)}</span></div>` : ''}
          <div class="row"><span>Received:</span><span>${escapeHtml(order.date || '')}</span></div>
          <div class="row"><span>Release:</span><span>${escapeHtml(order.deadline || '')}</span></div>
          <div class="row"><span>Order Status:</span><span>${escapeHtml(String(order.status || 'Pending'))}</span></div>

          <div class="divider"></div>

          <div class="row"><span>Service:</span><span>${escapeHtml(svcLabel)}</span></div>
          <div class="row"><span>Weight/Qty:</span><span>${qtyDisplay}</span></div>
          ${specsDisplay ? `<div class="specs-box"><strong>Details:</strong> ${escapeHtml(specsDisplay)}</div>` : ''}

          <div class="divider"></div>

          <div class="total-row"><span>TOTAL:</span><span>${escapeHtml(peso(totalVal))}</span></div>
          <div class="row"><span>Payment Status:</span><span>${paymentShortStatus}</span></div>
          <div class="row"><span>Amount Paid:</span><span>${escapeHtml(peso(paidVal))}</span></div>
          <div class="total-row"><span>BALANCE DUE:</span><span>${escapeHtml(peso(balVal))}</span></div>

          <div class="divider"></div>

          <div class="footer">
            <div>Please present this claim stub upon pickup.</div>
            <div>Printed: ${escapeHtml(printedAt)}</div>
            <div style="margin-top:4px;font-weight:700;">Thank you for trusting us!</div>
          </div>

          <script>
            window.onload = function() {
              window.focus();
              window.print();
            };
          </script>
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
      const svc = String(rec.serviceType || rec.serviceProduct || '')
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
            Encode order details, set payment status (Paid / Unpaid), and print thermal claim stubs.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: '#ffffff',
              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
              borderRadius: '8px',
              padding: '4px 8px',
              fontSize: '12px',
              fontWeight: 700,
              color: '#0f172a',
            }}
          >
            <span>Thermal Paper:</span>
            <select
              value={paperWidth}
              onChange={(e) => setPaperWidth(e.target.value === '80mm' ? '80mm' : '58mm')}
              style={{
                border: 'none',
                background: 'transparent',
                fontWeight: 800,
                color: 'var(--jkr-theme-color, #0284c7)',
                cursor: 'pointer',
                fontSize: '12px',
              }}
            >
              <option value="58mm">58mm</option>
              <option value="80mm">80mm</option>
            </select>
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

              <div ref={customerBoxRef} style={{ position: 'relative' }}>
                <label style={labelStyle}>Customer Name</label>
                <input
                  type="text"
                  value={customerName}
                  onFocus={() => {
                    const matches = matchCustomersByFirstLetterOrPrefix(customerName)
                    setCustomerSuggestions(matches)
                    setShowCustomerDropdown(matches.length > 0)
                  }}
                  onChange={(e) => {
                    const nextVal = e.target.value
                    setCustomerName(nextVal)
                    const matches = matchCustomersByFirstLetterOrPrefix(nextVal)
                    setCustomerSuggestions(matches)
                    setShowCustomerDropdown(nextVal.trim().length > 0 && matches.length > 0)
                  }}
                  placeholder="Type first letter (e.g., M) or full name"
                  style={inputStyle}
                />
                {showCustomerDropdown && customerSuggestions.length > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      zIndex: 30,
                      marginTop: '4px',
                      backgroundColor: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      boxShadow: '0 8px 20px rgba(15, 23, 42, 0.12)',
                      maxHeight: '220px',
                      overflowY: 'auto',
                    }}
                  >
                    {customerSuggestions.map((cust) => (
                      <button
                        key={cust.id}
                        type="button"
                        onMouseDown={(ev) => {
                          ev.preventDefault()
                          setCustomerName(cust.name)
                          if (cust.contactNumber) setContactNumber(cust.contactNumber)
                          setShowCustomerDropdown(false)
                        }}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '8px 10px',
                          border: 'none',
                          borderBottom: '1px solid #f1f5f9',
                          backgroundColor: '#ffffff',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a' }}>{cust.name}</div>
                          {cust.notes && <div style={{ fontSize: '11px', color: '#0284c7' }}>{cust.notes}</div>}
                        </div>
                        <div style={{ fontSize: '11.5px', color: '#475569', whiteSpace: 'nowrap' }}>
                          {cust.contactNumber || 'No contact'}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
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
                  <span>Fabric Conditioner (+{peso(rates.fabConPerKg)}/{activePreset.isPerKg ? 'kg' : 'pc'})</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={stainRemovalChecked}
                    onChange={(e) => setStainRemovalChecked(e.target.checked)}
                  />
                  <span>Stain Removal (+{peso(rates.fabConPerKg)}/{activePreset.isPerKg ? 'kg' : 'pc'})</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={expressChecked}
                    onChange={(e) => setExpressChecked(e.target.checked)}
                  />
                  <span>Express Service (+{peso(rates.expressFee)})</span>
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

        {/* COLUMN 3: Order Summary + Payment Status + Action Buttons + Status Counters */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', justifyContent: 'space-between' }}>
          <div style={panelStyle}>
            <div style={panelHeaderStyle}>
              <span>Order Summary</span>
            </div>

            <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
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

              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '6px', fontSize: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px', color: '#475569' }}>
                  <span>Subtotal</span>
                  <span>{peso(baseAmount)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px', color: '#475569' }}>
                  <span>Additional Fee</span>
                  <span>{peso(additionalFee)}</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    backgroundColor: '#f0f9ff',
                    padding: '7px 10px',
                    borderRadius: '8px',
                    border: '1px solid #bae6fd',
                  }}
                >
                  <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>Total Amount</strong>
                  <strong style={{ fontSize: '17px', color: 'var(--jkr-theme-color, #0284c7)' }}>{peso(totalAmount)}</strong>
                </div>
              </div>

              {/* Payment Status Selector (PAID / PARTIAL / UNPAID) */}
              <div
                style={{
                  border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                  borderRadius: '8px',
                  padding: '8px 10px',
                  backgroundColor: '#f8fafc',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '7px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ ...labelStyle, margin: 0 }}>Payment Status (Claim Stub)</label>
                  <span
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 800,
                      padding: '2px 7px',
                      borderRadius: '999px',
                      backgroundColor: remainingBalance <= 0 ? '#dcfce7' : paidAmount > 0 ? '#fef3c7' : '#fee2e2',
                      color: remainingBalance <= 0 ? '#15803d' : paidAmount > 0 ? '#b45309' : '#b91c1c',
                    }}
                  >
                    {remainingBalance <= 0 ? 'PAID' : paidAmount > 0 ? 'PARTIAL' : 'UNPAID'}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => setPaymentStatus('Cash')}
                    style={{
                      padding: '6px 4px',
                      borderRadius: '6px',
                      border: paymentStatus === 'Cash' ? '2px solid #16a34a' : '1px solid #cbd5e1',
                      backgroundColor: paymentStatus === 'Cash' ? '#dcfce7' : '#ffffff',
                      color: paymentStatus === 'Cash' ? '#15803d' : '#334155',
                      fontWeight: 800,
                      fontSize: '11.5px',
                      cursor: 'pointer',
                    }}
                  >
                    PAID
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentStatus('Downpayment')}
                    style={{
                      padding: '6px 4px',
                      borderRadius: '6px',
                      border: paymentStatus === 'Downpayment' ? '2px solid #d97706' : '1px solid #cbd5e1',
                      backgroundColor: paymentStatus === 'Downpayment' ? '#fef3c7' : '#ffffff',
                      color: paymentStatus === 'Downpayment' ? '#b45309' : '#334155',
                      fontWeight: 800,
                      fontSize: '11.5px',
                      cursor: 'pointer',
                    }}
                  >
                    PARTIAL
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentStatus('Unpaid')
                      setDownpaymentAmount(0)
                    }}
                    style={{
                      padding: '6px 4px',
                      borderRadius: '6px',
                      border: paymentStatus === 'Unpaid' ? '2px solid #dc2626' : '1px solid #cbd5e1',
                      backgroundColor: paymentStatus === 'Unpaid' ? '#fee2e2' : '#ffffff',
                      color: paymentStatus === 'Unpaid' ? '#b91c1c' : '#334155',
                      fontWeight: 800,
                      fontSize: '11.5px',
                      cursor: 'pointer',
                    }}
                  >
                    UNPAID
                  </button>
                </div>

                {paymentStatus === 'Downpayment' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#334155' }}>Downpayment (₱)</span>
                    <input
                      type="number"
                      min={0}
                      max={totalAmount}
                      step="1"
                      value={downpaymentAmount}
                      onChange={(e) => setDownpaymentAmount(Math.max(0, Number(e.target.value) || 0))}
                      style={{ ...inputStyle, width: '130px', padding: '4px 8px', textAlign: 'right', fontSize: '12px' }}
                    />
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>
                  <span>Balance Due on Claim:</span>
                  <span style={{ color: remainingBalance > 0 ? '#b91c1c' : '#15803d' }}>{peso(remainingBalance)}</span>
                </div>
              </div>

              {/* Discount (Fixed Discount or Percentage) */}
              <div
                style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '7px 10px',
                  backgroundColor: '#ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '5px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <label style={{ ...labelStyle, margin: 0 }}>Discount</label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value === 'percent' ? 'percent' : 'fixed')}
                    style={{ ...inputStyle, width: 'auto', minWidth: '142px', padding: '4px 8px', fontSize: '12px' }}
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
                    style={{ ...inputStyle, width: '142px', padding: '4px 8px', textAlign: 'right', fontSize: '12.5px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '2px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => void handleSaveOrder(false)}
                    style={{
                      width: '100%',
                      padding: '9px 10px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: 'var(--jkr-theme-color, #0284c7)',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                    }}
                  >
                    {editingId !== null ? 'Update Order' : 'Save Order'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSaveOrder(true)}
                    style={{
                      width: '100%',
                      padding: '9px 10px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#16a34a',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                    }}
                  >
                    Save &amp; Print Stub
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleResetForm}
                  style={{
                    width: '100%',
                    padding: '7px 12px',
                    borderRadius: '8px',
                    border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                    backgroundColor: '#f8fafc',
                    color: '#334155',
                    fontWeight: 700,
                    fontSize: '12px',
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
                  <th style={{ padding: '7px 8px' }}>Payment</th>
                  <th style={{ padding: '7px 8px' }}>Status</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>Total</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleOrders.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ padding: '16px', textAlign: 'center', color: '#64748b' }}>
                      No laundry orders yet.
                    </td>
                  </tr>
                ) : (
                  visibleOrders.map((ord) => {
                    const r = ord as unknown as Record<string, unknown>
                    const amt = Number(r.totalAmount ?? r.total ?? 0)
                    const paidVal = Number(r.downpayment ?? 0)
                    const balVal = Number(r.balance ?? Math.max(0, amt - paidVal))
                    const isPaid = amt > 0 ? balVal <= 0 : paidVal > 0
                    const isPartial = !isPaid && paidVal > 0
                    const displayNo = normalizeDisplayOrderNo(ord.orderNumber)
                    return (
                      <tr key={ord.id ?? displayNo} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '7px 8px', fontWeight: 700, color: 'var(--jkr-theme-color, #0284c7)', whiteSpace: 'nowrap' }}>
                          {displayNo}
                        </td>
                        <td style={{ padding: '7px 8px', color: '#0f172a', fontWeight: 600 }}>{ord.customerName}</td>
                        <td style={{ padding: '7px 8px', color: '#334155' }}>{String(r.serviceType || r.serviceProduct || 'Laundry Order')}</td>
                        <td style={{ padding: '7px 8px', color: '#475569', whiteSpace: 'nowrap' }}>{ord.date || ''}</td>
                        <td style={{ padding: '7px 8px', color: '#475569', whiteSpace: 'nowrap' }}>{ord.deadline || ''}</td>
                        <td style={{ padding: '7px 8px', whiteSpace: 'nowrap' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: '999px',
                              fontSize: '11px',
                              fontWeight: 800,
                              backgroundColor: isPaid ? '#dcfce7' : isPartial ? '#fef3c7' : '#fee2e2',
                              color: isPaid ? '#15803d' : isPartial ? '#b45309' : '#b91c1c',
                            }}
                          >
                            {isPaid ? 'PAID' : isPartial ? 'PARTIAL' : 'UNPAID'}
                          </span>
                        </td>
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
                            Print Claim Stub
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