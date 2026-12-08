import { useEffect, useMemo, useState } from 'react'
import { jsPDF } from 'jspdf'
import { getActiveBrandingSync } from '../utils/brandingTheme'
import {
  db,
  type Product,
  type Quotation,
  type QuotationItem,
  type QuotationStatus,
} from '../database/posDatabase'

type DraftItem = Omit<QuotationItem, 'id' | 'quotationId'>

const getThemeRgb = (): [number, number, number] => {
  try {
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--jkr-primary').trim()
    const match = /^#?([0-9a-fA-F]{6})$/.exec(raw)
    if (match) {
      const hex = match[1]
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
      ]
    }
  } catch {
    // fallback to default emerald/green
  }
  return [0, 112, 35]
}

const shadeRgb = ([r, g, b]: [number, number, number], factor: number): [number, number, number] => [
  Math.max(0, Math.min(255, Math.round(r * factor))),
  Math.max(0, Math.min(255, Math.round(g * factor))),
  Math.max(0, Math.min(255, Math.round(b * factor))),
]

const money = (value: number) => `₱${(Number(value) || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const dateOnly = (date: Date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const newquotationNumber = () => `QT-${Date.now()}`

const statusClass = (status: QuotationStatus) =>
  `Quotation-status Quotation-status-${status.toLowerCase()}`

function QuotationPage() {
  const [quotations, setquotations] = useState<Quotation[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [items, setItems] = useState<DraftItem[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [quotationNumber, setquotationNumber] = useState(newquotationNumber())
  const [customerName, setCustomerName] = useState('')
  const [contactNumber, setContactNumber] = useState('')
  const [quotationDate, setquotationDate] = useState(dateOnly(new Date()))
  const [validUntil, setValidUntil] = useState(() => {
    const date = new Date()
    date.setDate(date.getDate() + 7)
    return dateOnly(date)
  })
  const [discount, setDiscount] = useState('0')
  const [terms, setTerms] = useState('This Quotation is valid until the date stated above. Prices are subject to the listed specifications.')
  const [notes, setNotes] = useState('')
  const [selectedProduct, setSelectedProduct] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [unitPrice, setUnitPrice] = useState('')
  const [view, setView] = useState<'list' | 'form'>('list')
  const [saving, setSaving] = useState(false)

  async function loadData() {
    const [quoteRecords, productRecords] = await Promise.all([
      db.quotations.orderBy('date').reverse().toArray(),
      db.products.filter((product) => product.isActive).sortBy('name'),
    ])
    setquotations(quoteRecords)
    setProducts(productRecords)
  }

  useEffect(() => {
    void loadData()
  }, [])

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
    [items],
  )
  const discountAmount = Math.max(0, Number(discount) || 0)
  const total = Math.max(0, subtotal - discountAmount)

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return quotations.filter((quote) => {
      const matchesSearch =
        !keyword ||
        [quote.quotationNumber, quote.customerName, quote.contactNumber]
          .join(' ')
          .toLowerCase()
          .includes(keyword)
      const matchesStatus = statusFilter === 'All' || quote.status === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [quotations, search, statusFilter])

  function resetForm() {
    setEditingId(null)
    setquotationNumber(newquotationNumber())
    setCustomerName('')
    setContactNumber('')
    setquotationDate(dateOnly(new Date()))
    const expiry = new Date()
    expiry.setDate(expiry.getDate() + 7)
    setValidUntil(dateOnly(expiry))
    setDiscount('0')
    setTerms('This Quotation is valid until the date stated above. Prices are subject to the listed specifications.')
    setNotes('')
    setItems([])
    setSelectedProduct('')
    setQuantity('1')
    setUnitPrice('')
  }

  function startNew() {
    resetForm()
    setView('form')
  }

  async function editQuotation(quote: Quotation) {
    if (quote.id === undefined) return
    const quoteItems = await db.QuotationItems.where('quotationId').equals(quote.id).toArray()
    setEditingId(quote.id)
    setquotationNumber(quote.quotationNumber)
    setCustomerName(quote.customerName)
    setContactNumber(quote.contactNumber)
    setquotationDate(dateOnly(new Date(quote.date)))
    setValidUntil(quote.validUntil)
    setDiscount(String(quote.discount))
    setTerms(quote.terms)
    setNotes(quote.notes)
    setItems(quoteItems.map(({ productId, productName, category, quantity: qty, unitPrice: price, lineTotal }) => ({
      productId, productName, category, quantity: qty, unitPrice: price, lineTotal,
    })))
    setView('form')
  }

  function addItem() {
    const product = products.find((entry) => String(entry.id) === selectedProduct)
    const qty = Math.floor(Number(quantity))
    const price = Number(unitPrice)
    if (!product || !Number.isFinite(qty) || qty < 1 || !Number.isFinite(price) || price < 0) {
      alert('Please select a product and enter a valid quantity and unit price.')
      return
    }
    setItems((current) => [
      ...current,
      {
        productId: product.id,
        productName: product.name,
        category: product.category,
        quantity: qty,
        unitPrice: price,
        lineTotal: qty * price,
      },
    ])
    setSelectedProduct('')
    setQuantity('1')
    setUnitPrice('')
  }

  function updateItem(index: number, changes: Partial<DraftItem>) {
    setItems((current) => current.map((item, itemIndex) => {
      if (itemIndex !== index) return item
      const updated = { ...item, ...changes }
      updated.lineTotal = updated.quantity * updated.unitPrice
      return updated
    }))
  }

  async function saveQuotation(status: 'Draft' | 'Sent') {
    if (saving) return
    if (!customerName.trim()) {
      alert('Please enter the customer name.')
      return
    }
    if (!items.length) {
      alert('Please add at least one product or service.')
      return
    }
    if (!validUntil || validUntil < quotationDate) {
      alert('Please enter a valid Quotation expiry date.')
      return
    }
    if (discountAmount > subtotal) {
      alert('Discount cannot be greater than the subtotal.')
      return
    }
    setSaving(true)
    try {
      const now = new Date().toISOString()
      const record: Quotation = {
        quotationNumber,
        date: new Date(`${quotationDate}T00:00:00`).toISOString(),
        validUntil,
        customerName: customerName.trim(),
        contactNumber: contactNumber.trim(),
        subtotal,
        discount: discountAmount,
        total,
        status,
        terms: terms.trim(),
        notes: notes.trim(),
        createdAt: now,
        updatedAt: now,
      }
      await db.transaction('rw', db.quotations, db.QuotationItems, async () => {
        let id = editingId
        if (id === null) {
          id = await db.quotations.add(record)
        } else {
          const existing = await db.quotations.get(id)
          if (!existing || existing.convertedTransactionId !== undefined) {
            throw new Error('This Quotation can no longer be edited.')
          }
          await db.quotations.update(id, { ...record, createdAt: existing.createdAt })
          await db.QuotationItems.where('quotationId').equals(id).delete()
        }
        await db.QuotationItems.bulkAdd(
          items.map((item) => ({ ...item, quotationId: id! })),
        )
      })
      await loadData()
      setView('list')
      resetForm()
      alert(`Quotation ${status === 'Draft' ? 'saved as draft' : 'marked as sent'} successfully.`)
    } catch (error) {
      console.error('Unable to save Quotation:', error)
      alert(error instanceof Error ? error.message : 'Unable to save Quotation.')
    } finally {
      setSaving(false)
    }
  }

  async function changeStatus(quote: Quotation, status: QuotationStatus) {
    if (quote.id === undefined) return
    if (quote.convertedTransactionId !== undefined) {
      alert('This Quotation has already been converted to a sale.')
      return
    }
    await db.quotations.update(quote.id, { status, updatedAt: new Date().toISOString() })
    await loadData()
  }

async function _deleteQuotation(quote: Quotation) {
  if (quote.id === undefined) return

  if (quote.convertedTransactionId !== undefined) {
    alert(
      'This Quotation has already been converted into a sale and cannot be deleted.'
    )
    return
  }

  const confirmed = window.confirm(
    `PERMANENTLY DELETE Quotation ${quote.quotationNumber}?\n\n` +
    `Customer: ${quote.customerName}\n` +
    `Total: ${money(quote.total)}\n\n` +
    'This will permanently delete the Quotation and its items. Continue?'
  )

  if (!confirmed) return

  try {
    await db.transaction(
      'rw',
      db.quotations,
      db.QuotationItems,
      async () => {
        const latest = await db.quotations.get(quote.id!)

        if (!latest) {
          throw new Error('Quotation no longer exists.')
        }

        if (latest.convertedTransactionId !== undefined) {
          throw new Error('Converted quotations cannot be deleted.')
        }

        await db.QuotationItems
          .where('quotationId')
          .equals(quote.id!)
          .delete()

        await db.quotations.delete(quote.id!)
      }
    )

    await loadData()
    alert('Quotation and its items were permanently deleted.')
  } catch (error) {
    console.error('Quotation deletion failed:', error)
    alert(
      error instanceof Error
        ? error.message
        : 'Unable to delete Quotation.'
    )
  }
}

  async function duplicateQuotation(quote: Quotation) {
    if (quote.id === undefined) return
    const quoteItems = await db.QuotationItems.where('quotationId').equals(quote.id).toArray()
    const now = new Date().toISOString()
    const number = newquotationNumber()
    const newId = await db.quotations.add({
      quotationNumber: number,
      date: now,
      validUntil: quote.validUntil,
      customerName: quote.customerName,
      contactNumber: quote.contactNumber,
      subtotal: quote.subtotal,
      discount: quote.discount,
      total: quote.total,
      status: 'Draft',
      terms: quote.terms,
      notes: quote.notes,
      createdAt: now,
      updatedAt: now,
    })
    await db.QuotationItems.bulkAdd(quoteItems.map(({ id: _id, ...item }) => ({
      ...item,
      quotationId: newId,
    })))
    await loadData()
    alert(`Quotation duplicated as ${number}.`)
  }

  async function _convertToSale(quote: Quotation) {
    if (quote.id === undefined) return
    if (quote.status !== 'Approved') {
      alert('Only an approved Quotation can be converted to a sale.')
      return
    }
    if (quote.convertedTransactionId !== undefined) {
      alert('This Quotation has already been converted to a sale.')
      return
    }
    const confirmed = window.confirm(
      `Convert ${quote.quotationNumber} into a sales transaction for ${quote.customerName}? This will create one Sales History record.`,
    )
    if (!confirmed) return

    try {
      const quoteItems = await db.QuotationItems.where('quotationId').equals(quote.id).toArray()
      const now = new Date().toISOString()
      const receiptNumber = `KG-${Date.now()}`
      await db.transaction(
        'rw',
        db.quotations,
        db.salesTransactions,
        db.saleItems,
        async () => {
          const latest = await db.quotations.get(quote.id!)
          if (!latest || latest.convertedTransactionId !== undefined || latest.status !== 'Approved') {
            throw new Error('Quotation status changed or it was already converted.')
          }
          const transactionId = await db.salesTransactions.add({
            receiptNumber,
            date: now,
            customerName: latest.customerName,
            contactNumber: latest.contactNumber,
            paymentMethod: 'Pending',
            receivedBy: 'Quotation Conversion',
            subtotal: latest.subtotal,
            discount: latest.discount,
            total: latest.total,
            amountPaid: 0,
            change: 0,
            createdAt: now,
          })
          await db.saleItems.bulkAdd(quoteItems.map((item) => ({
            transactionId,
            productId: item.productId ?? 0,
            productName: item.productName,
            category: item.category,
            sellingPrice: item.unitPrice,
            quantity: item.quantity,
            lineTotal: item.lineTotal,
          })))
          await db.quotations.update(quote.id!, {
            convertedTransactionId: transactionId,
            updatedAt: now,
          })
        },
      )
      await loadData()
      alert(`Converted successfully. Sales receipt reference: ${receiptNumber}. Payment remains pending; record payment through your normal sales/payment workflow.`)
    } catch (error) {
      console.error('Quotation conversion failed:', error)
      alert(error instanceof Error ? error.message : 'Unable to convert Quotation.')
    }
  }

  async function printQuotation(quote: Quotation) {
    if (quote.id === undefined) return
    const quoteItems = await db.QuotationItems.where('quotationId').equals(quote.id).toArray()
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
    const pageWidth = 210
    const margin = 11
    const right = pageWidth - margin
    const qBrand = getActiveBrandingSync()
    const primaryRgb = getThemeRgb()
    const green: [number, number, number] = primaryRgb
    const orange: [number, number, number] = shadeRgb(primaryRgb, 0.88)
    const blue: [number, number, number] = shadeRgb(primaryRgb, 0.72)
    const fmt = (value: number) => `P${(Number(value) || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

    doc.setFillColor(...green)
    doc.rect(margin, 10, pageWidth - margin * 2, 18, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(15)
    doc.text((qBrand.businessName || 'JKR LAUNDRY POS').toUpperCase(), pageWidth / 2, 21, { align: 'center' })
    doc.setTextColor(...orange)
    doc.setFontSize(9)
    doc.text((qBrand.businessTagline || 'Wash & Fold • Stain Treatment • DIGITAL SERVICES • Dry Cleaning').toUpperCase(), pageWidth / 2, 33, { align: 'center' })

    doc.setTextColor(0, 0, 0)
    doc.setFontSize(9)
    doc.setFont('helvetica', 'bold')
    doc.text(`ADDRESS: ${(qBrand.businessAddress || 'P3, BRGY. MANCRUZ, DAET, CAMARINES NORTE').toUpperCase()}`, margin, 39)
    doc.text(`Contact No.: ${qBrand.businessContact || '0992 - 846 - 7502'}`, margin, 44)
    doc.setFillColor(220, 220, 220)
    doc.rect(margin, 48, pageWidth - margin * 2, 5, 'F')

    doc.setTextColor(...blue)
    doc.setFontSize(17)
    doc.text('Quotation', margin + 1, 64)
    doc.setTextColor(0, 0, 0)
    doc.setFontSize(9)
    doc.setFont('helvetica', 'bold')
    doc.text(`Quotation No.: ${quote.quotationNumber}`, margin + 1, 73)
    doc.text(`Quotation Date: ${new Date(quote.date).toLocaleDateString('en-PH')}`, 112, 73)
    doc.text(`Customer Name: ${quote.customerName}`, margin + 1, 80)
    doc.text(`Contact Number: ${quote.contactNumber || '—'}`, 112, 80)
    doc.text(`Valid Until: ${quote.validUntil}`, margin + 1, 87)
    doc.text(`Status: ${quote.status}`, 112, 87)

    const top = 96
    const rowHeight = 8
    const columns = [margin, 127, 143, 169, right]
    doc.setFillColor(...orange)
    doc.rect(margin, top, right - margin, 8, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text('DESCRIPTION', margin + 2, top + 5.5)
    doc.text('QTY', 135, top + 5.5, { align: 'center' })
    doc.text('UNIT PRICE', 167, top + 5.5, { align: 'right' })
    doc.text('AMOUNT', right - 2, top + 5.5, { align: 'right' })
    const rows = Math.max(12, quoteItems.length)
    let y = top + 8
    doc.setDrawColor(0, 0, 0)
    doc.setLineWidth(0.15)
    for (let i = 0; i <= rows; i++) doc.line(margin, y + i * rowHeight, right, y + i * rowHeight)
    columns.forEach((x) => doc.line(x, top, x, y + rows * rowHeight))
    doc.setTextColor(0, 0, 0)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    quoteItems.forEach((item, index) => {
      const lineY = y + index * rowHeight + 5.3
      doc.text(item.productName.substring(0, 52), margin + 2, lineY)
      doc.text(String(item.quantity), 135, lineY, { align: 'center' })
      doc.text(fmt(item.unitPrice), 167, lineY, { align: 'right' })
      doc.text(fmt(item.lineTotal), right - 2, lineY, { align: 'right' })
    })

    let summaryY = y + rows * rowHeight + 9
    const summary = (label: string, value: number, highlight = false) => {
      if (highlight) {
        doc.setFillColor(...orange)
        doc.rect(126, summaryY - 5, right - 126, 8, 'F')
        doc.setTextColor(255, 255, 255)
      } else {
        doc.setTextColor(0, 0, 0)
      }
      doc.setFont('helvetica', 'bold')
      doc.text(label, 128, summaryY)
      doc.setFont('helvetica', 'normal')
      doc.text(fmt(value), right - 2, summaryY, { align: 'right' })
      summaryY += 8
    }
    summary('SUBTOTAL', quote.subtotal)
    summary('DISCOUNT', quote.discount)
    summary('TOTAL', quote.total, true)

    summaryY += 4
    doc.setTextColor(0, 0, 0)
    doc.setFont('helvetica', 'bold')
    doc.text('TERMS AND CONDITIONS', margin, summaryY)
    summaryY += 6
    doc.setFont('helvetica', 'normal')
    const termsLines = doc.splitTextToSize(quote.terms || '—', right - margin)
    doc.text(termsLines, margin, summaryY)
    summaryY += termsLines.length * 5 + 5
    if (quote.notes) {
      doc.setFont('helvetica', 'bold')
      doc.text('NOTES:', margin, summaryY)
      doc.setFont('helvetica', 'normal')
      doc.text(doc.splitTextToSize(quote.notes, right - margin - 18), margin + 18, summaryY)
      summaryY += 10
    }
    const signatureY = Math.min(278, Math.max(summaryY + 14, 255))
    doc.line(margin + 8, signatureY, 83, signatureY)
    doc.line(124, signatureY, right - 8, signatureY)
    doc.setFontSize(8)
    doc.text('Prepared By', 47, signatureY + 5, { align: 'center' })
    doc.text('Customer Conforme', 158, signatureY + 5, { align: 'center' })
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...green)
    doc.text('THANK YOU FOR YOUR INQUIRY!', pageWidth / 2, 289, { align: 'center' })
    doc.save(`${quote.quotationNumber}.pdf`)
  }

  void _deleteQuotation; void _convertToSale;
  return (
    <div className="Quotation-page">
      {view === 'list' ? (
        <>
          <div className="page-heading Quotation-heading">
            <div>
              <h1>LAUNDRY ESTIMATE MANAGEMENT</h1>
              <p>Create, track, print, and manage customer laundry estimates</p>
            </div>
            <button className="Quotation-primary-btn" onClick={startNew}>+ NEW Quotation</button>
          </div>

          <div className="Quotation-summary-grid">
            {(['Draft', 'Sent', 'Approved'] as QuotationStatus[]).map((status) => (
              <div className="Quotation-summary-card" key={status}>
                <strong>{quotations.filter((quote) => quote.status === status).length}</strong>
                <span>{status}</span>
              </div>
            ))}
          </div>

          <section className="Quotation-panel">
            <div className="Quotation-toolbar">
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search Laundry Estimate number or customer..." />
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option>All</option>
                <option>Draft</option>
                <option>Sent</option>
                <option>Approved</option>
                <option>Rejected</option>
                <option>Expired</option>
              </select>
            </div>
            <div className="Quotation-table-wrap">
              <table className="Quotation-table">
                <thead><tr><th>Quotation NO.</th><th>CUSTOMER</th><th>DATE</th><th>VALID UNTIL</th><th>TOTAL</th><th>STATUS</th><th>ACTIONS</th></tr></thead>
                <tbody>
                  {filtered.map((quote) => (
                    <tr key={quote.id}>
                      <td>{quote.quotationNumber}</td>
                      <td>{quote.customerName}<small>{quote.contactNumber}</small></td>
                      <td>{new Date(quote.date).toLocaleDateString('en-PH')}</td>
                      <td>{quote.validUntil}</td>
                      <td>{money(quote.total)}</td>
                      <td><span className={statusClass(quote.status)}>{quote.status}</span></td>
                      <td>
                        <div className="Quotation-actions">
                          <button onClick={() => void printQuotation(quote)}>Print</button>
                          {quote.convertedTransactionId === undefined && <button onClick={() => void editQuotation(quote)}>Edit</button>}
                          <button onClick={() => void duplicateQuotation(quote)}>Duplicate</button>
                          {quote.status !== 'Approved' && quote.convertedTransactionId === undefined && <button onClick={() => void changeStatus(quote, 'Approved')}>Approve</button>}
                          {quote.status !== 'Rejected' && quote.convertedTransactionId === undefined && <button onClick={() => void changeStatus(quote, 'Rejected')}>Reject</button>}
</div>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && <tr><td colSpan={7} className="Quotation-empty">No laundry estimates found.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <>
          <div className="page-heading">
            <div><h1>{editingId === null ? 'CREATE Quotation' : 'EDIT Quotation'}</h1><p>Prepare a customer Quotation for Wash & Fold or PDF export</p></div>
            <button className="Quotation-secondary-btn" onClick={() => { setView('list'); resetForm() }}>← BACK TO quotations</button>
          </div>

          <section className="Quotation-panel Quotation-form-panel">
            <h3>Quotation Information</h3>
            <div className="Quotation-form-grid">
              <label>Quotation Number<input value={quotationNumber} readOnly /></label>
              <label>Quotation Date<input type="date" value={quotationDate} onChange={(event) => setquotationDate(event.target.value)} /></label>
              <label>Customer Name *<input value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Enter customer name" /></label>
              <label>Contact Number<input value={contactNumber} onChange={(event) => setContactNumber(event.target.value)} placeholder="Enter contact number" /></label>
              <label>Valid Until *<input type="date" value={validUntil} min={quotationDate} onChange={(event) => setValidUntil(event.target.value)} /></label>
              <label>Discount (PHP)<input type="number" min="0" step="0.01" value={discount} onChange={(event) => setDiscount(event.target.value)} /></label>
            </div>
          </section>

          <section className="Quotation-panel Quotation-form-panel">
            <h3>Products and Services</h3>
            <div className="Quotation-add-row">
              <label>Product / Service<select value={selectedProduct} onChange={(event) => {
                setSelectedProduct(event.target.value)
                const product = products.find((entry) => String(entry.id) === event.target.value)
                setUnitPrice(product ? String(product.sellingPrice) : '')
              }}>
                <option value="">Select from product catalog</option>
                {products.map((product) => <option key={product.id} value={product.id}>{product.name} — {money(product.sellingPrice)}</option>)}
              </select></label>
              <label>Quantity<input type="number" min="1" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
              <label>Unit Price<input type="number" min="0" step="0.01" value={unitPrice} onChange={(event) => setUnitPrice(event.target.value)} /></label>
              <button className="Quotation-primary-btn" onClick={addItem}>+ ADD ITEM</button>
            </div>
            <div className="Quotation-table-wrap">
              <table className="Quotation-table Quotation-items-table">
                <thead><tr><th>DESCRIPTION</th><th>QTY</th><th>UNIT PRICE</th><th>AMOUNT</th><th></th></tr></thead>
                <tbody>
                  {items.map((item, index) => <tr key={`${item.productId ?? item.productName}-${index}`}>
                    <td>{item.productName}<small>{item.category}</small></td>
                    <td><input aria-label="Quantity" type="number" min="1" value={item.quantity} onChange={(event) => updateItem(index, { quantity: Math.max(1, Number(event.target.value) || 1) })} /></td>
                    <td><input aria-label="Unit price" type="number" min="0" step="0.01" value={item.unitPrice} onChange={(event) => updateItem(index, { unitPrice: Math.max(0, Number(event.target.value) || 0) })} /></td>
                    <td>{money(item.lineTotal)}</td>
                    <td><button className="Quotation-remove-btn" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button></td>
                  </tr>)}
                  {items.length === 0 && <tr><td colSpan={5} className="Quotation-empty">No items added yet.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="Quotation-total-box">
              <div><span>SUBTOTAL</span><strong>{money(subtotal)}</strong></div>
              <div><span>DISCOUNT</span><strong>{money(discountAmount)}</strong></div>
              <div className="Quotation-grand-total"><span>TOTAL</span><strong>{money(total)}</strong></div>
            </div>
          </section>

          <section className="Quotation-panel Quotation-form-panel">
            <h3>Terms and Conditions</h3>
            <label className="Quotation-full-field">Terms<textarea rows={3} value={terms} onChange={(event) => setTerms(event.target.value)} /></label>
            <label className="Quotation-full-field">Notes<textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional notes for the customer" /></label>
          </section>
          <div className="Quotation-form-actions">
            <button className="Quotation-secondary-btn" disabled={saving} onClick={() => void saveQuotation('Draft')}>SAVE AS DRAFT</button>
            <button className="Quotation-primary-btn" disabled={saving} onClick={() => void saveQuotation('Sent')}>{saving ? 'SAVING...' : 'SAVE & MARK AS SENT'}</button>
          </div>
        </>
      )}
    </div>
  )
}

export default QuotationPage
