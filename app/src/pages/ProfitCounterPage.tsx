
import { useEffect, useState } from 'react'
import {
  db,
  type SalesTransaction,
  type SaleItem,
} from '../database/posDatabase'

type CalculationMode = 'actual' | 'manual'

export default function ProfitCounterPage() {
  const [mode, setMode] = useState<CalculationMode>('actual')

  // ACTUAL SALES
  const [transactions, setTransactions] = useState<SalesTransaction[]>([])
  const [saleItems, setSaleItems] = useState<SaleItem[]>([])
  const [selectedTransactionId, setSelectedTransactionId] = useState('')
  const [selectedSaleItemId, setSelectedSaleItemId] = useState('')
  const [loading, setLoading] = useState(true)
  const [actualMaterial, setActualMaterial] = useState('')
  const [actualLabor, setActualLabor] = useState('')
  const [actualOther, setActualOther] = useState('')
  const [actualNotes, setActualNotes] = useState('')

  // MANUAL CANVASS
  const [manualProduct, setManualProduct] = useState('')
  const [manualQuantity, setManualQuantity] = useState('')
  const [manualPrice, setManualPrice] = useState('')
  const [manualMaterial, setManualMaterial] = useState('')
  const [manualLabor, setManualLabor] = useState('')
  const [manualOther, setManualOther] = useState('')

  // GENERAL
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  const money = (value: number) =>
    `₱${(Number(value) || 0).toLocaleString('en-PH', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`

  const roundMoney = (value: number) =>
    Math.round((value + Number.EPSILON) * 100) / 100

  useEffect(() => {
    async function loadTransactions() {
      try {
        const records = await db.salesTransactions
          .orderBy('createdAt')
          .reverse()
          .toArray()

        setTransactions(records)
      } catch (error) {
        console.error('Unable to load sales:', error)
        setMessage('Unable to load Sales History. Please try again.')
      } finally {
        setLoading(false)
      }
    }

    void loadTransactions()
  }, [])

  const selectedTransaction = transactions.find(
    (transaction) =>
      String(transaction.id) === selectedTransactionId
  )

  const selectedSaleItem = saleItems.find(
    (item) => String(item.id) === selectedSaleItemId
  )
  const [alreadySaved, setAlreadySaved] = useState(false)
  async function handleTransactionChange(value: string) {
    setSelectedTransactionId(value)
    setSelectedSaleItemId('')
    setActualMaterial('')
    setActualLabor('')
    setActualOther('')
    setActualNotes('')
    setMessage('')

    if (!value) return

    try {
      const records = await db.saleItems
        .where('transactionId')
        .equals(Number(value))
        .toArray()

      setSaleItems(records)
      setAlreadySaved(false)
    } catch (error) {
      console.error('Unable to load sale items:', error)
      setMessage('Unable to load purchased items.')
    }
  }

async function checkAlreadySaved() {
  if (!selectedTransactionId || !selectedSaleItemId) {
    setAlreadySaved(false)
    return
  }

  try {
    const existing = await db.profitLogs
      .where('[transactionId+saleItemId]')
      .equals([
        Number(selectedTransactionId),
        Number(selectedSaleItemId),
      ])
      .first()

    setAlreadySaved(Boolean(existing))
  } catch (error) {
    console.error('Duplicate check error:', error)
    setAlreadySaved(false)
  }
}

useEffect(() => {
  void checkAlreadySaved()
}, [selectedTransactionId, selectedSaleItemId])


  // Allocate the receipt discount proportionally to each item.
  function getAllocatedDiscount(item: SaleItem): number {
    if (!selectedTransaction || !selectedTransaction.subtotal) {
      return 0
    }

    const orderedItems = [...saleItems].sort(
      (a, b) => (a.id || 0) - (b.id || 0)
    )

    const lastIndex = orderedItems.length - 1
    let allocatedSoFar = 0

    for (let index = 0; index < orderedItems.length; index++) {
      const current = orderedItems[index]

      const allocation =
        index === lastIndex
          ? roundMoney(selectedTransaction.discount - allocatedSoFar)
          : roundMoney(
              selectedTransaction.discount *
                (current.lineTotal / selectedTransaction.subtotal)
            )

      if (current.id === item.id) {
        return Math.max(0, allocation)
      }

      allocatedSoFar += allocation
    }

    return 0
  }

  const allocatedDiscount = selectedSaleItem
    ? getAllocatedDiscount(selectedSaleItem)
    : 0

  const actualSalesAmount = selectedSaleItem
    ? Math.max(
        0,
        roundMoney(selectedSaleItem.lineTotal - allocatedDiscount)
      )
    : 0

  const actualQty = selectedSaleItem?.quantity || 0
  const actualMaterialValue = Number(actualMaterial) || 0
  const actualLaborValue = Number(actualLabor) || 0
  const actualOtherValue = Number(actualOther) || 0

  const actualExpenses =
    actualMaterialValue + actualLaborValue + actualOtherValue

  const actualProfit = actualSalesAmount - actualExpenses

  const actualMargin =
    actualSalesAmount > 0
      ? (actualProfit / actualSalesAmount) * 100
      : 0

  const manualQty = Number(manualQuantity) || 0
  const manualUnitPrice = Number(manualPrice) || 0
  const manualSalesAmount = manualQty * manualUnitPrice

  const manualMaterialValue = Number(manualMaterial) || 0
  const manualLaborValue = Number(manualLabor) || 0
  const manualOtherValue = Number(manualOther) || 0

  const manualExpenses =
    manualMaterialValue + manualLaborValue + manualOtherValue

  const manualProfit = manualSalesAmount - manualExpenses

  const manualMargin =
    manualSalesAmount > 0
      ? (manualProfit / manualSalesAmount) * 100
      : 0

  function resetActualForm() {
    setSelectedTransactionId('')
    setSelectedSaleItemId('')
    setSaleItems([])
    setActualMaterial('')
    setActualLabor('')
    setActualOther('')
    setActualNotes('')
  }

  function resetManualForm() {
    setManualProduct('')
    setManualQuantity('')
    setManualPrice('')
    setManualMaterial('')
    setManualLabor('')
    setManualOther('')
  }

  async function handleSaveActualProfit() {
    setMessage('')

    if (!selectedTransaction || selectedTransaction.id === undefined) {
      setMessage('Please select a completed sale.')
      return
    }

    if (!selectedSaleItem || selectedSaleItem.id === undefined) {
      setMessage('Please select a product or service.')
      return
    }

    if (actualSalesAmount <= 0) {
      setMessage('Invalid sales amount.')
      return
    }

    if (
      !Number.isFinite(actualMaterialValue) ||
      !Number.isFinite(actualLaborValue) ||
      !Number.isFinite(actualOtherValue) ||
      actualMaterialValue < 0 ||
      actualLaborValue < 0 ||
      actualOtherValue < 0
    ) {
      setMessage('Please enter valid non-negative expenses.')
      return
    }

    setSaving(true)

    try {
      await db.transaction('rw', db.profitLogs, async () => {
        const existing = await db.profitLogs
          .where('[transactionId+saleItemId]')
          .equals([
            selectedTransaction.id!,
            selectedSaleItem.id!,
          ])
          .first()

        if (existing) {
          throw new Error(
            'This product from the selected receipt already has a Profit Log.'
          )
        }

        await db.profitLogs.add({
          date: selectedTransaction.date.split('T')[0],
          productName: selectedSaleItem.productName,
          quantity: selectedSaleItem.quantity,
          amountPaid: actualSalesAmount,
          materialCost: actualMaterialValue,
          laborCost: actualLaborValue,
          otherCost: actualOtherValue,
          netProfit: actualProfit,
          notes: actualNotes.trim(),
          createdAt: new Date().toISOString(),
          transactionId: selectedTransaction.id,
          saleItemId: selectedSaleItem.id,
          source: 'sales-history',
        })
      })

      setMessage('Actual profit successfully saved to Profit Logs!')
      resetActualForm()
    } catch (error) {
      console.error('Unable to save actual profit:', error)

      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to save profit record. Please try again.'
      )
    } finally {
      setSaving(false)
    }
  }

  function changeMode(nextMode: CalculationMode) {
    setMode(nextMode)
    setMessage('')
  }

  return (
    <div className="profit-counter-page">
      <div className="page-heading">
        <div>
          <h1>SALES PROFIT ANALYZER</h1>
          <p>Calculate actual sales profit or estimate customer quotations</p>
        </div>
      </div>

      <div className="profit-mode-switch">
        <button
          type="button"
          className={mode === 'actual' ? 'active actual-mode' : ''}
          onClick={() => changeMode('actual')}
        >
          ACTUAL SALES
        </button>

        <button
          type="button"
          className={mode === 'manual' ? 'active manual-mode' : ''}
          onClick={() => changeMode('manual')}
        >
          MANUAL CANVASS
        </button>
      </div>

      {mode === 'actual' ? (
        <div className="profit-counter-layout">
          <section className="profit-form-panel">
            <div className="profit-panel-heading">
              <h3>SELECT COMPLETED SALE</h3>
              <p>Load a completed transaction from Sales History</p>
            </div>

            <div className="profit-form-grid">
              <div className="profit-field full-width">
                <label>Receipt Number / Customer</label>
                <select
                  value={selectedTransactionId}
                  onChange={(e) => handleTransactionChange(e.target.value)}
                  disabled={loading || saving}
                >
                  <option value="">
                    {loading
                      ? 'Loading Sales History...'
                      : transactions.length === 0
                        ? 'No completed sales available'
                        : 'Select a completed sale'}
                  </option>

                  {transactions.map((transaction) => (
                    <option
                      key={transaction.id}
                      value={String(transaction.id)}
                    >
                      {transaction.receiptNumber} — {transaction.customerName} — {money(transaction.total)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedTransaction && (
                <>
                  <div className="profit-field full-width">
                    <label>SELECT PRODUCT / SERVICE</label>
                    <select
                      value={selectedSaleItemId}
                      onChange={(e) => {
           setSelectedSaleItemId(e.target.value)
           setAlreadySaved(false)
        }}
                      disabled={saving || saleItems.length === 0}
                    >
                      <option value="">Select purchased item</option>

                      {saleItems.map((item) => (
                        <option
                          key={item.id}
                          value={String(item.id)}
                        >
                          {item.productName} — {item.quantity} PCS — {money(item.lineTotal)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="profit-field">
                    <label>Quantity (PCS)</label>
                    <input
                      value={actualQty}
                      readOnly
                    />
                  </div>

                  <div className="profit-field">
                    <label>Original Item Amount (₱)</label>
                    <input
                      value={money(selectedSaleItem?.lineTotal || 0)}
                      readOnly
                    />
                  </div>

                  <div className="profit-field full-width">
                    <label>Allocated Discount (₱)</label>
                    <input
                      value={money(allocatedDiscount)}
                      readOnly
                    />
                  </div>

                  <div className="profit-field full-width">
                    <label>Net Sales Amount (₱)</label>
                    <input
                      value={money(actualSalesAmount)}
                      readOnly
                    />
                  </div>

                  <div className="profit-field">
                    <label>Material Cost (₱)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={actualMaterial}
                      onChange={(e) => setActualMaterial(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>

                  <div className="profit-field">
                    <label>Labor Cost (₱)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={actualLabor}
                      onChange={(e) => setActualLabor(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>

                  <div className="profit-field full-width">
                    <label>Other Cost (₱)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={actualOther}
                      onChange={(e) => setActualOther(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>

                  <div className="profit-field full-width">
                    <label>Notes (Optional)</label>
                    <textarea
                      value={actualNotes}
                      onChange={(e) => setActualNotes(e.target.value)}
                      placeholder="Enter additional details..."
                      rows={3}
                    />
                  </div>
                </>
              )}
            </div>

            
<button
  type="button"
  className="profit-save-button"
  onClick={handleSaveActualProfit}
  disabled={
    saving ||
    alreadySaved ||
    !selectedTransaction ||
    !selectedSaleItem
  }
>
  {saving
    ? 'SAVING ACTUAL PROFIT...'
    : alreadySaved
      ? 'ALREADY SAVED'
      : 'SAVE TO PROFIT LOGS'}
</button>


            {message && (
              <p className="profit-message">{message}</p>
            )}
          </section>

          <section className="profit-result-panel">
            <div className="profit-panel-heading">
              <h3>ACTUAL PROFIT SUMMARY</h3>
              <p>Based on completed sales</p>
            </div>

            <div className="profit-result-row">
              <span>Product / Service</span>
              <strong>{selectedSaleItem?.productName || '—'}</strong>
            </div>

            <div className="profit-result-row">
              <span>Quantity</span>
              <strong>{actualQty} PCS</strong>
            </div>

            <div className="profit-result-row">
              <span>Net Sales Amount</span>
              <strong>{money(actualSalesAmount)}</strong>
            </div>

            <div className="profit-result-row">
              <span>Material Cost</span>
              <strong>{money(actualMaterialValue)}</strong>
            </div>

            <div className="profit-result-row">
              <span>Labor Cost</span>
              <strong>{money(actualLaborValue)}</strong>
            </div>

            <div className="profit-result-row">
              <span>Other Cost</span>
              <strong>{money(actualOtherValue)}</strong>
            </div>

            <div className="profit-result-row total-cost-row">
              <span>Total Expenses</span>
              <strong>{money(actualExpenses)}</strong>
            </div>

            <div className="profit-highlight">
              <span>ACTUAL NET PROFIT</span>
              <strong className={actualProfit < 0 ? 'negative-profit' : ''}>
                {money(actualProfit)}
              </strong>
            </div>

            <div className="profit-result-row">
              <span>Profit Margin</span>
              <strong>{actualMargin.toFixed(2)}%</strong>
            </div>
          </section>
        </div>
      ) : (
        <div className="profit-counter-layout">
          <section className="profit-form-panel manual-canvass-panel">
            <div className="profit-panel-heading">
              <h3>CUSTOMER CANVASS / MANUAL CALCULATION</h3>
              <p>Estimate selling price and profit for a potential order</p>
            </div>

            <div className="profit-form-grid">
              <div className="profit-field full-width">
                <label>Product / Service Name</label>
                <input
                  value={manualProduct}
                  onChange={(e) => setManualProduct(e.target.value)}
                  placeholder="Enter product or service name"
                />
              </div>

              <div className="profit-field">
                <label>Quantity (PCS)</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={manualQuantity}
                  onChange={(e) => setManualQuantity(e.target.value)}
                  placeholder="Enter quantity"
                />
              </div>

              <div className="profit-field">
                <label>Proposed Selling Price / Unit (₱)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={manualPrice}
                  onChange={(e) => setManualPrice(e.target.value)}
                  placeholder="0.00"
                />
              </div>

              <div className="profit-field">
                <label>Material Cost (₱)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={manualMaterial}
                  onChange={(e) => setManualMaterial(e.target.value)}
                  placeholder="0.00"
                />
              </div>

              <div className="profit-field">
                <label>Labor Cost (₱)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={manualLabor}
                  onChange={(e) => setManualLabor(e.target.value)}
                  placeholder="0.00"
                />
              </div>

              <div className="profit-field full-width">
                <label>Other Cost (₱)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={manualOther}
                  onChange={(e) => setManualOther(e.target.value)}
                  placeholder="0.00"
                />
              </div>
            </div>

            <button
              type="button"
              className="profit-reset-button"
              onClick={resetManualForm}
            >
              CLEAR / RESET
            </button>

            <p className="manual-canvass-notice">
              Manual calculations are temporary only and will not be saved
              to Profit Logs or Sales History.
            </p>
          </section>

          <section className="profit-result-panel manual-result-panel">
            <div className="profit-panel-heading">
              <h3>ESTIMATED PROFIT SUMMARY</h3>
              <p>Customer Quotation estimate only</p>
            </div>

            <div className="profit-result-row">
              <span>Product / Service</span>
              <strong>{manualProduct || '—'}</strong>
            </div>

            <div className="profit-result-row">
              <span>Quantity</span>
              <strong>{manualQty} PCS</strong>
            </div>

            <div className="profit-result-row">
              <span>Estimated Sales Amount</span>
              <strong>{money(manualSalesAmount)}</strong>
            </div>

            <div className="profit-result-row">
              <span>Material Cost</span>
              <strong>{money(manualMaterialValue)}</strong>
            </div>

            <div className="profit-result-row">
              <span>Labor Cost</span>
              <strong>{money(manualLaborValue)}</strong>
            </div>

            <div className="profit-result-row">
              <span>Other Cost</span>
              <strong>{money(manualOtherValue)}</strong>
            </div>

            <div className="profit-result-row total-cost-row">
              <span>Total Expenses</span>
              <strong>{money(manualExpenses)}</strong>
            </div>

            <div className="profit-highlight manual-profit-highlight">
              <span>ESTIMATED NET PROFIT</span>
              <strong className={manualProfit < 0 ? 'negative-profit' : ''}>
                {money(manualProfit)}
              </strong>
            </div>

            <div className="profit-result-row">
              <span>Estimated Profit Margin</span>
              <strong>{manualMargin.toFixed(2)}%</strong>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
