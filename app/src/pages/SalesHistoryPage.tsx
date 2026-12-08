import { useEffect, useMemo, useState } from 'react'
import {
  db,
  type JobOrder,
  type OrderStatus,
  type SalesTransaction,
} from '../database/posDatabase'
import {
  DEFAULT_BRANDING,
  loadCustomBranding,
  type CustomBrandingSettings,
} from '../utils/brandingTheme'

interface SaleRecord {
  id: string
  orderId?: number
  dateText: string
  receiptNo: string
  customerName: string
  contactNumber: string
  serviceSummary: string
  paymentStatus: string
  claimStatus: string
  totalAmount: number
}

interface UnclaimedOrderItem {
  orderId: number
  orderNumber: string
  dateText: string
  customerName: string
  contactNumber: string
  serviceSummary: string
  status: OrderStatus
  totalAmount: number
  rawOrder: JobOrder
}

const peso = (value: number) =>
  `₱${(Number.isFinite(value) ? value : 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

function getOrderServiceLabel(ord: JobOrder): string {
  const row = ord as unknown as Record<string, unknown>
  return String(
    ord.serviceProduct ||
      row.serviceType ||
      row.serviceName ||
      'Wash, Dry & Fold'
  )
}

function buildReceiptHtml(rec: SaleRecord, branding: CustomBrandingSettings): string {
  const bizName = branding.businessName || DEFAULT_BRANDING.businessName
  const tagline = branding.businessTagline || DEFAULT_BRANDING.businessTagline
  const address = branding.businessAddress || DEFAULT_BRANDING.businessAddress
  const contact = branding.businessContact || DEFAULT_BRANDING.businessContact

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Receipt - ${rec.receiptNo}</title>
  <style>
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f8fafc;
      color: #0f172a;
      margin: 0;
      padding: 20px;
      display: flex;
      justify-content: center;
    }
    .receipt-box {
      width: 100%;
      max-width: 380px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 18px;
    }
    .center { text-align: center; }
    .biz-name { font-size: 18px; font-weight: 800; margin: 0; }
    .muted { font-size: 11.5px; color: #475569; margin: 2px 0; }
    hr { border: none; border-top: 1px dashed #cbd5e1; margin: 12px 0; }
    .row { display: flex; justify-content: space-between; font-size: 12.5px; margin: 5px 0; gap: 10px; }
    .total-row { display: flex; justify-content: space-between; font-size: 15px; font-weight: 800; margin-top: 8px; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .receipt-box { border: none; max-width: 100%; padding: 0; }
    }
  </style>
</head>
<body>
  <div class="receipt-box">
    <div class="center">
      <h1 class="biz-name">${bizName}</h1>
      <div class="muted">${tagline}</div>
      <div class="muted">${address}</div>
      <div class="muted">Tel: ${contact}</div>
    </div>
    <hr />
    <div class="row"><span>Receipt / Order #</span><strong>${rec.receiptNo}</strong></div>
    <div class="row"><span>Date</span><span>${rec.dateText}</span></div>
    <div class="row"><span>Customer</span><strong>${rec.customerName}</strong></div>
    <div class="row"><span>Claim Status</span><span>${rec.claimStatus}</span></div>
    <div class="row"><span>Payment</span><span>${rec.paymentStatus}</span></div>
    <hr />
    <div class="row"><span>Service</span><strong>${rec.serviceSummary}</strong></div>
    <hr />
    <div class="total-row">
      <span>TOTAL AMOUNT</span>
      <span>${peso(rec.totalAmount)}</span>
    </div>
    <div class="center muted" style="margin-top: 14px;">Thank you for trusting ${bizName}!</div>
  </div>
</body>
</html>`
}

export default function SalesHistoryPage() {
  const [records, setRecords] = useState<SaleRecord[]>([])
  const [unclaimedOrders, setUnclaimedOrders] = useState<UnclaimedOrderItem[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [loading, setLoading] = useState(true)
  const [branding, setBranding] = useState<CustomBrandingSettings>(DEFAULT_BRANDING)
  const [selectedReceipt, setSelectedReceipt] = useState<SaleRecord | null>(null)

  const [claimingOrder, setClaimingOrder] = useState<UnclaimedOrderItem | null>(null)
  const [claimDiscount, setClaimDiscount] = useState<number>(0)
  const [claimPaidAmount, setClaimPaidAmount] = useState<number>(0)
  const [claimPaymentMethod, setClaimPaymentMethod] = useState<string>('Cash')
  const [claimingBusy, setClaimingBusy] = useState(false)
  const [claimNotice, setClaimNotice] = useState<string>('')

  useEffect(() => {
    void loadCustomBranding().then((loaded) => setBranding(loaded))
  }, [])

  async function refreshHistoryAndOrders() {
    setLoading(true)
    try {
      const [salesRows, orderRows] = await Promise.all([
        db.salesTransactions.toArray().catch((): SalesTransaction[] => []),
        db.orders.toArray().catch((): JobOrder[] => []),
      ])

      const mappedSales: SaleRecord[] = salesRows.map((item: SalesTransaction, idx: number) => {
        const row = item as unknown as Record<string, unknown>
        const rawDate = String(row.date || row.createdAt || '')
        const parsedDate = rawDate ? new Date(rawDate) : null
        const formattedDate =
          parsedDate && !Number.isNaN(parsedDate.getTime())
            ? parsedDate.toLocaleDateString('en-PH')
            : rawDate || '—'

        const amt = Number(row.total ?? row.grandTotal ?? row.amount ?? 0)
        const payStat = String(
          row.paymentStatus || (Number(row.balance ?? 0) > 0 ? 'Unpaid' : 'Paid')
        )
        const clmStat = String(row.claimStatus || row.status || 'Claimed')

        return {
          id: `sale-${String(row.id ?? idx)}`,
          dateText: formattedDate,
          receiptNo: String(
            row.receiptNumber || row.orderNumber || row.transactionId || `TX-${1000 + idx + 1}`
          ),
          customerName: String(row.customerName || row.customer || 'Walk-in Customer'),
          contactNumber: String(row.contactNumber || ''),
          serviceSummary: String(
            row.serviceType || row.serviceProduct || row.itemsSummary || row.notes || 'Wash, Dry & Fold'
          ),
          paymentStatus: payStat,
          claimStatus: clmStat,
          totalAmount: Number.isFinite(amt) ? amt : 0,
        }
      })

      const existingReceipts = new Set(mappedSales.map((s) => s.receiptNo.toLowerCase()))

      const claimedFromOrders: SaleRecord[] = []
      const pendingClaimList: UnclaimedOrderItem[] = []

      orderRows.forEach((ord: JobOrder, idx: number) => {
        const stLower = String(ord.status || '').toLowerCase()
        const rawDate = String(ord.date || ord.createdAt || '')
        const parsedDate = rawDate ? new Date(rawDate) : null
        const formattedDate =
          parsedDate && !Number.isNaN(parsedDate.getTime())
            ? parsedDate.toLocaleDateString('en-PH')
            : rawDate || '—'
        const amt = Number(ord.totalAmount ?? 0)
        const bal = Number(ord.balance ?? 0)
        const serviceLabel = getOrderServiceLabel(ord)
        const ordNum = String(ord.orderNumber || `LN-${1000 + idx + 1}`)

        if (stLower.includes('claim') || stLower.includes('complet')) {
          if (!existingReceipts.has(ordNum.toLowerCase())) {
            claimedFromOrders.push({
              id: `order-${String(ord.id ?? idx)}`,
              orderId: ord.id,
              dateText: formattedDate,
              receiptNo: ordNum,
              customerName: String(ord.customerName || 'Walk-in Customer'),
              contactNumber: String(ord.contactNumber || ''),
              serviceSummary: serviceLabel,
              paymentStatus: bal > 0 ? 'Unpaid' : 'Paid',
              claimStatus: String(ord.status || 'Claimed'),
              totalAmount: Number.isFinite(amt) ? amt : 0,
            })
          }
        } else if (!stLower.includes('cancel') && typeof ord.id === 'number') {
          pendingClaimList.push({
            orderId: ord.id,
            orderNumber: ordNum,
            dateText: formattedDate,
            customerName: String(ord.customerName || 'Walk-in Customer'),
            contactNumber: String(ord.contactNumber || ''),
            serviceSummary: serviceLabel,
            status: ord.status,
            totalAmount: Number.isFinite(amt) ? amt : 0,
            rawOrder: ord,
          })
        }
      })

      setRecords([...mappedSales, ...claimedFromOrders].reverse())
      setUnclaimedOrders(pendingClaimList.reverse())
    } catch {
      setRecords([])
      setUnclaimedOrders([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refreshHistoryAndOrders()
  }, [])

  function openClaimModal(item: UnclaimedOrderItem) {
    setClaimingOrder(item)
    setClaimDiscount(0)
    setClaimPaidAmount(item.totalAmount)
    setClaimPaymentMethod('Cash')
    setClaimNotice('')
  }

  async function handleConfirmClaim() {
    if (!claimingOrder) return
    setClaimingBusy(true)
    try {
      const nowIso = new Date().toISOString()
      const gross = Math.max(0, claimingOrder.totalAmount)
      const appliedDiscount = Math.min(gross, Math.max(0, Number(claimDiscount) || 0))
      const finalTotal = Math.max(0, gross - appliedDiscount)
      const paid = Math.max(0, Number(claimPaidAmount) || 0)
      const changeAmt = Math.max(0, paid - finalTotal)

      await db.orders.update(claimingOrder.orderId, {
        status: 'Claimed',
        totalAmount: finalTotal,
        downpayment: paid,
        balance: Math.max(0, finalTotal - paid),
        updatedAt: nowIso,
      })

      const txPayload: SalesTransaction = {
        receiptNumber: claimingOrder.orderNumber,
        date: nowIso.slice(0, 10),
        customerName: claimingOrder.customerName,
        contactNumber: claimingOrder.contactNumber || 'N/A',
        paymentMethod: claimPaymentMethod || 'Cash',
        receivedBy: branding.ownerDisplayName || 'Owner',
        subtotal: gross,
        discount: appliedDiscount,
        total: finalTotal,
        amountPaid: paid,
        change: changeAmt,
        createdAt: nowIso,
      }

      const txId = await db.salesTransactions.add(txPayload)
      if (typeof txId === 'number') {
        await db.orders.update(claimingOrder.orderId, {
          convertedTransactionId: txId,
        })
      }

      const newlyClaimedRecord: SaleRecord = {
        id: `claimed-${claimingOrder.orderId}-${Date.now()}`,
        orderId: claimingOrder.orderId,
        dateText: new Date().toLocaleDateString('en-PH'),
        receiptNo: claimingOrder.orderNumber,
        customerName: claimingOrder.customerName,
        contactNumber: claimingOrder.contactNumber,
        serviceSummary: claimingOrder.serviceSummary,
        paymentStatus: 'Paid',
        claimStatus: 'Claimed',
        totalAmount: finalTotal,
      }

      setClaimingOrder(null)
      setClaimNotice(`Order ${claimingOrder.orderNumber} marked as Claimed. Receipt ready to Print or Save.`)
      await refreshHistoryAndOrders()
      setSelectedReceipt(newlyClaimedRecord)
    } catch {
      setClaimNotice('Hindi na-process ang pag-claim. Subukang muli.')
    } finally {
      setClaimingBusy(false)
    }
  }

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return records.filter((rec) => {
      const matchesQuery =
        !q ||
        rec.receiptNo.toLowerCase().includes(q) ||
        rec.customerName.toLowerCase().includes(q) ||
        rec.serviceSummary.toLowerCase().includes(q)

      if (!matchesQuery) return false
      if (statusFilter === 'All') return true
      if (statusFilter === 'Claimed') {
        return (
          rec.claimStatus.toLowerCase().includes('claim') ||
          rec.claimStatus.toLowerCase().includes('complet')
        )
      }
      if (statusFilter === 'Paid') {
        return (
          rec.paymentStatus.toLowerCase().includes('paid') &&
          !rec.paymentStatus.toLowerCase().includes('unpaid')
        )
      }
      if (statusFilter === 'Unpaid') {
        return rec.paymentStatus.toLowerCase().includes('unpaid')
      }
      return true
    })
  }, [records, searchQuery, statusFilter])

  const totalSales = useMemo(
    () => filteredRecords.reduce((sum, r) => sum + r.totalAmount, 0),
    [filteredRecords]
  )

  function handlePrintReceipt(rec: SaleRecord) {
    const html = buildReceiptHtml(rec, branding)
    const printWin = window.open('', '_blank', 'width=440,height=640')
    if (!printWin) return
    printWin.document.open()
    printWin.document.write(html)
    printWin.document.close()
    printWin.focus()
    printWin.print()
  }

  function handleSaveReceipt(rec: SaleRecord) {
    const html = buildReceiptHtml(rec, branding)
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `Receipt-${rec.receiptNo}.html`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div style={{ padding: '12px 20px 20px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: 'var(--jkr-theme-color, #0284c7)', lineHeight: 1.2 }}>
            Sales &amp; Claim History
          </h1>
          <p style={{ margin: '2px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
            Claim customer laundry orders upon payment, then print or save customer receipts.
          </p>
        </div>
        {claimNotice && (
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
            {claimNotice}
          </div>
        )}
      </div>

      {/* Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1.5px solid var(--jkr-theme-color, #0284c7)',
            borderRadius: '10px',
            padding: '12px 14px',
          }}
        >
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b' }}>Ready / Unclaimed Orders</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
            {unclaimedOrders.length}
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1.5px solid var(--jkr-theme-color, #0284c7)',
            borderRadius: '10px',
            padding: '12px 14px',
          }}
        >
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b' }}>Claimed &amp; Sales Records</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
            {filteredRecords.length}
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1.5px solid var(--jkr-theme-color, #0284c7)',
            borderRadius: '10px',
            padding: '12px 14px',
          }}
        >
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b' }}>Total Claimed Sales</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--jkr-theme-color, #0284c7)', marginTop: '4px' }}>
            {peso(totalSales)}
          </div>
        </div>
      </div>

      {/* UNCLAIMED ORDERS READY FOR CLAIM */}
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
          }}
        >
          Orders For Claim (Settle &amp; Claim)
        </div>

        <div style={{ padding: '12px 14px', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr>
                <th style={{ padding: '8px 10px', textAlign: 'left' }}>Order #</th>
                <th style={{ padding: '8px 10px', textAlign: 'left' }}>Customer</th>
                <th style={{ padding: '8px 10px', textAlign: 'left' }}>Service</th>
                <th style={{ padding: '8px 10px', textAlign: 'left' }}>Order Status</th>
                <th style={{ padding: '8px 10px', textAlign: 'right' }}>Amount Due</th>
                <th style={{ padding: '8px 10px', textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ padding: '12px', textAlign: 'center', color: '#64748b' }}>
                    Loading orders...
                  </td>
                </tr>
              ) : unclaimedOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '12px', textAlign: 'center', color: '#64748b' }}>
                    Walang pending/unclaimed orders sa ngayon. Gumawa ng order sa Laundry Orders para ma-claim dito.
                  </td>
                </tr>
              ) : (
                unclaimedOrders.map((item) => (
                  <tr key={item.orderId} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '8px 10px', fontWeight: 700, color: 'var(--jkr-theme-color, #0284c7)' }}>
                      {item.orderNumber}
                    </td>
                    <td style={{ padding: '8px 10px', fontWeight: 600, color: '#0f172a' }}>{item.customerName}</td>
                    <td style={{ padding: '8px 10px', color: '#334155' }}>{item.serviceSummary}</td>
                    <td style={{ padding: '8px 10px', color: '#0f172a', fontWeight: 600 }}>{item.status}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                      {peso(item.totalAmount)}
                    </td>
                    <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                      <button
                        type="button"
                        onClick={() => openClaimModal(item)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '7px',
                          border: 'none',
                          backgroundColor: 'var(--jkr-theme-color, #0284c7)',
                          color: '#ffffff',
                          fontWeight: 700,
                          fontSize: '12px',
                          cursor: 'pointer',
                        }}
                      >
                        Claim
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CLAIMED & SALES HISTORY TABLE */}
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
          }}
        >
          Claimed &amp; Sales Records (Receipt Print / Save)
        </div>

        <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Receipt #, Customer, or Service..."
              style={{
                flex: 1,
                minWidth: '220px',
                padding: '7px 10px',
                borderRadius: '7px',
                border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                fontSize: '13px',
                color: '#0f172a',
                backgroundColor: '#ffffff',
              }}
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{
                padding: '7px 10px',
                borderRadius: '7px',
                border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                fontSize: '13px',
                color: '#0f172a',
                backgroundColor: '#ffffff',
              }}
            >
              <option value="All">All Statuses</option>
              <option value="Claimed">Claimed / Completed</option>
              <option value="Paid">Paid</option>
              <option value="Unpaid">Unpaid</option>
            </select>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr>
                  <th style={{ padding: '8px 10px', textAlign: 'left' }}>Date</th>
                  <th style={{ padding: '8px 10px', textAlign: 'left' }}>Receipt / Order #</th>
                  <th style={{ padding: '8px 10px', textAlign: 'left' }}>Customer</th>
                  <th style={{ padding: '8px 10px', textAlign: 'left' }}>Service</th>
                  <th style={{ padding: '8px 10px', textAlign: 'left' }}>Claim Status</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right' }}>Total</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right' }}>Receipt</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '14px', textAlign: 'center', color: '#64748b' }}>
                      Loading records...
                    </td>
                  </tr>
                ) : filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '14px', textAlign: 'center', color: '#64748b' }}>
                      No claimed or sales records found yet.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((rec) => (
                    <tr key={rec.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '8px 10px', color: '#334155' }}>{rec.dateText}</td>
                      <td style={{ padding: '8px 10px', fontWeight: 700, color: 'var(--jkr-theme-color, #0284c7)' }}>
                        {rec.receiptNo}
                      </td>
                      <td style={{ padding: '8px 10px', fontWeight: 600, color: '#0f172a' }}>{rec.customerName}</td>
                      <td style={{ padding: '8px 10px', color: '#334155' }}>{rec.serviceSummary}</td>
                      <td style={{ padding: '8px 10px', color: '#0f172a', fontWeight: 600 }}>{rec.claimStatus}</td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                        {peso(rec.totalAmount)}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => setSelectedReceipt(rec)}
                            style={{
                              padding: '5px 9px',
                              borderRadius: '6px',
                              border: '1px solid var(--jkr-theme-color, #0284c7)',
                              backgroundColor: '#f0f9ff',
                              color: '#0369a1',
                              fontWeight: 700,
                              fontSize: '11.5px',
                              cursor: 'pointer',
                            }}
                          >
                            Receipt
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintReceipt(rec)}
                            style={{
                              padding: '5px 9px',
                              borderRadius: '6px',
                              border: 'none',
                              backgroundColor: 'var(--jkr-theme-color, #0284c7)',
                              color: '#ffffff',
                              fontWeight: 700,
                              fontSize: '11.5px',
                              cursor: 'pointer',
                            }}
                          >
                            Print
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveReceipt(rec)}
                            style={{
                              padding: '5px 9px',
                              borderRadius: '6px',
                              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                              backgroundColor: '#f8fafc',
                              color: '#0f172a',
                              fontWeight: 700,
                              fontSize: '11.5px',
                              cursor: 'pointer',
                            }}
                          >
                            Save
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* CLAIM CONFIRMATION MODAL */}
      {claimingOrder && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 998,
          }}
          onClick={() => setClaimingOrder(null)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '400px',
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--jkr-theme-color, #0284c7)' }}>
              Claim Order — {claimingOrder.orderNumber}
            </div>
            <div style={{ fontSize: '12.5px', color: '#334155' }}>
              Customer: <strong>{claimingOrder.customerName}</strong> ({claimingOrder.serviceSummary})
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
              <span style={{ color: '#475569' }}>Original Amount</span>
              <strong>{peso(claimingOrder.totalAmount)}</strong>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                Discount upon Claim (₱)
              </label>
              <input
                type="number"
                min={0}
                max={claimingOrder.totalAmount}
                step="0.5"
                value={claimDiscount}
                onChange={(e) => {
                  const disc = Math.max(0, Number(e.target.value) || 0)
                  setClaimDiscount(disc)
                  setClaimPaidAmount(Math.max(0, claimingOrder.totalAmount - disc))
                }}
                style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: '7px', border: '1.5px solid var(--jkr-theme-color, #0284c7)', fontSize: '13px' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                  Payment Method
                </label>
                <select
                  value={claimPaymentMethod}
                  onChange={(e) => setClaimPaymentMethod(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: '7px', border: '1.5px solid var(--jkr-theme-color, #0284c7)', fontSize: '13px', backgroundColor: '#ffffff' }}
                >
                  <option value="Cash">Cash</option>
                  <option value="GCash">GCash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                  Amount Paid (₱)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={claimPaidAmount}
                  onChange={(e) => setClaimPaidAmount(Math.max(0, Number(e.target.value) || 0))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: '7px', border: '1.5px solid var(--jkr-theme-color, #0284c7)', fontSize: '13px' }}
                />
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: '8px',
                backgroundColor: '#f0f9ff',
                border: '1px solid #bae6fd',
                fontSize: '14px',
                fontWeight: 800,
              }}
            >
              <span>Net Claim Total</span>
              <span style={{ color: 'var(--jkr-theme-color, #0284c7)' }}>
                {peso(Math.max(0, claimingOrder.totalAmount - (Number(claimDiscount) || 0)))}
              </span>
            </div>

            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '6px' }}>
              <button
                type="button"
                onClick={() => setClaimingOrder(null)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                  backgroundColor: '#ffffff',
                  color: '#475569',
                  fontWeight: 700,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={claimingBusy}
                onClick={() => void handleConfirmClaim()}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: 'var(--jkr-theme-color, #0284c7)',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                }}
              >
                {claimingBusy ? 'Claiming...' : 'Confirm Claim'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Preview Drawer / Modal */}
      {selectedReceipt && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 999,
          }}
          onClick={() => setSelectedReceipt(null)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '400px',
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ textAlign: 'center', borderBottom: '1px dashed #cbd5e1', paddingBottom: '10px' }}>
              <div style={{ fontSize: '17px', fontWeight: 800, color: 'var(--jkr-theme-color, #0284c7)' }}>
                {branding.businessName || DEFAULT_BRANDING.businessName}
              </div>
              <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                {branding.businessTagline || DEFAULT_BRANDING.businessTagline}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b' }}>
                {branding.businessAddress || DEFAULT_BRANDING.businessAddress}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
              <span style={{ color: '#64748b' }}>Receipt / Order #</span>
              <strong>{selectedReceipt.receiptNo}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
              <span style={{ color: '#64748b' }}>Date</span>
              <span>{selectedReceipt.dateText}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
              <span style={{ color: '#64748b' }}>Customer</span>
              <strong>{selectedReceipt.customerName}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
              <span style={{ color: '#64748b' }}>Service</span>
              <span>{selectedReceipt.serviceSummary}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
              <span style={{ color: '#64748b' }}>Status</span>
              <strong>{selectedReceipt.claimStatus}</strong>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderTop: '1px dashed #cbd5e1',
                paddingTop: '10px',
                fontSize: '15px',
                fontWeight: 800,
              }}
            >
              <span>Total Amount</span>
              <span style={{ color: 'var(--jkr-theme-color, #0284c7)' }}>{peso(selectedReceipt.totalAmount)}</span>
            </div>

            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '6px' }}>
              <button
                type="button"
                onClick={() => handleSaveReceipt(selectedReceipt)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                  backgroundColor: '#f8fafc',
                  color: '#0f172a',
                  fontWeight: 700,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                }}
              >
                Save Receipt
              </button>
              <button
                type="button"
                onClick={() => handlePrintReceipt(selectedReceipt)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: 'var(--jkr-theme-color, #0284c7)',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                }}
              >
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                  backgroundColor: '#ffffff',
                  color: '#475569',
                  fontWeight: 700,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}