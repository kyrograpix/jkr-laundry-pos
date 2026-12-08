
import { useEffect, useMemo, useState } from 'react'
import { db, type Product } from '../database/posDatabase'

interface CartItem {
  productId: number
  productName: string
  category: string
  sellingPrice: number
  quantity: number
}

const money = (value: number) =>
  `₱${value.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

function NewSalePage() {
  const [products, setProducts] = useState<Product[]>([])
  const [selectedProduct, setSelectedProduct] = useState('')
  const [cart, setCart] = useState<CartItem[]>([])

  const [customerName, setCustomerName] = useState('')
  const [contactNumber, setContactNumber] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('Cash')
  const [receivedBy, setReceivedBy] = useState('')

  const [discountType, setDiscountType] = useState('Percentage')
  const [discount, setDiscount] = useState('0')
  const [amountPaid, setAmountPaid] = useState('0')
  const [saving, setSaving] = useState(false)
  const [showPaymentConfirm, setShowPaymentConfirm] = useState(false)
  const [showPaymentSuccess, setShowPaymentSuccess] = useState(false)
const [completedReceiptNumber, setCompletedReceiptNumber] = useState('')
const [completedTotal, setCompletedTotal] = useState(0)
const [completedChange, setCompletedChange] = useState(0)
  useEffect(() => {
    async function loadProducts() {
      const records = await db.products
        .filter((product) => product.isActive)
        .sortBy('name')

      setProducts(records)
    }

    void loadProducts()
  }, [])

  const selected = products.find(
    (product) => String(product.id) === selectedProduct
  )

  const subtotal = useMemo(
    () => cart.reduce(
      (total, item) => total + item.sellingPrice * item.quantity,
      0
    ),
    [cart]
  )

  const discountValue = Math.max(0, Number(discount) || 0)

const discountAmount =
  discountType === 'Percentage'
    ? subtotal * (discountValue / 100)
    : discountValue

const total = Math.max(0, subtotal - discountAmount)
  const paid = Math.max(0, Number(amountPaid) || 0)
  const change = Math.max(0, paid - total)
  const remaining = Math.max(0, total - paid)

  function addToCart() {
    if (!selected || selected.id === undefined) {
      alert('Please select a product.')
      return
    }

    setCart((current) => {
      const existing = current.find(
        (item) => item.productId === selected.id
      )

      if (existing) {
        return current.map((item) =>
          item.productId === selected.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        )
      }

      return [
        ...current,
        {
          productId: selected.id!,
          productName: selected.name,
          category: selected.category,
          sellingPrice: Number(selected.sellingPrice) || 0,
          quantity: 1,
        },
      ]
    })
  }

  function updateQuantity(productId: number, amount: number) {
    setCart((current) =>
      current
        .map((item) =>
          item.productId === productId
            ? { ...item, quantity: item.quantity + amount }
            : item
        )
        .filter((item) => item.quantity > 0)
    )
  }

  function removeItem(productId: number) {
    setCart((current) =>
      current.filter((item) => item.productId !== productId)
    )
  }

  function setItemQuantity(productId: number, rawValue: string) {
    if (rawValue === '') {
      setCart((current) =>
        current.map((item) =>
          item.productId === productId ? { ...item, quantity: 0 } : item
        )
      )
      return
    }
    const parsed = Math.floor(Number(rawValue))
    if (!Number.isFinite(parsed) || parsed < 0) return
    setCart((current) =>
      current.map((item) =>
        item.productId === productId ? { ...item, quantity: parsed } : item
      )
    )
  }

  async function completePayment() {
    if (saving) return

    if (cart.length === 0) {
      alert('Please add at least one product to the cart.')
      return
    }

    if (!customerName.trim()) {
      alert('Please enter the customer name.')
      return
    }

    if (!receivedBy.trim()) {
      alert('Please enter the name of the person who received the payment.')
      return
    }

    if (
  discountValue < 0 ||
  (discountType === 'Percentage' && discountValue > 100) ||
  discountAmount > subtotal
) {
  alert('Please enter a valid discount amount.')
  return
}

    if (paid < total) {
      alert('Insufficient payment. Please check the amount paid.')
      return
    }

   if (!showPaymentConfirm) {
  setShowPaymentConfirm(true)
  return
}

setShowPaymentConfirm(false)

    setSaving(true)

    try {
      const now = new Date()
      const date = now.toISOString()
      const receiptNumber = `KG-${now.getTime()}`

      await db.transaction(
        'rw',
        db.salesTransactions,
        db.saleItems,
        db.products,
        db.inventoryItems,
        async () => {
          const transactionId = await db.salesTransactions.add({
            receiptNumber,
            date,
            customerName: customerName.trim(),
            contactNumber: contactNumber.trim(),
            paymentMethod,
            receivedBy: receivedBy.trim(),
            subtotal,
            discount: discountAmount,
            total,
            amountPaid: paid,
            change,
            createdAt: date,
          })

          for (const item of cart) {
            const productRecord = await db.products.get(item.productId)
            if (productRecord?.stockTracking && productRecord.inventoryItemId) {
              const invRecord = await db.inventoryItems.get(productRecord.inventoryItemId)
              if (invRecord?.id) {
                const deductAmount = item.quantity * (productRecord.inventoryDeductionQty || 1)
                const nextStock = Math.max(0, Number((invRecord.currentStock - deductAmount).toFixed(4)))
                await db.inventoryItems.update(invRecord.id, {
                  currentStock: nextStock,
                  updatedAt: now.toISOString(),
                })
              }
            }
          }

          await db.saleItems.bulkAdd(
            cart.map((item) => ({
              transactionId,
              productId: item.productId,
              productName: item.productName,
              category: item.category,
              sellingPrice: item.sellingPrice,
              quantity: item.quantity,
              lineTotal: item.sellingPrice * item.quantity,
            }))
          )
        }
      )

     setCompletedReceiptNumber(receiptNumber)
    setCompletedTotal(total)
    setCompletedChange(change)
    setShowPaymentSuccess(true)

      setCart([])
      setCustomerName('')
      setContactNumber('')
      setReceivedBy('')
      setDiscount('0')
      setDiscountType('Percentage')
      setAmountPaid('0')
      setSelectedProduct('')
      setPaymentMethod('Cash')
    } catch (error) {
      console.error('Payment error:', error)
      alert('Unable to save the transaction. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="new-sale-page">
      <div className="page-heading">
        <div>
          <h1>NEW SALE</h1>
          <p>Create a new customer transaction</p>
        </div>
      </div>

      <div className="new-sale-layout">
        <div className="new-sale-main">
          <section className="sale-panel">
            <h3>Customer Information</h3>

            <div className="sale-form-grid">
              <div className="sale-field">
                <label>Customer Name *</label>
                <input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter customer name"
                />
              </div>

              <div className="sale-field">
                <label>Contact Number</label>
                <input
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  placeholder="Enter contact number"
                  inputMode="tel"
                />
              </div>

              <div className="sale-field">
                <label>Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option>Cash</option>
                  <option>E-Wallet</option>
                  <option>Bank Transfer</option>
                </select>
              </div>

              <div className="sale-field">
                <label>Received By *</label>
                <input
                  value={receivedBy}
                  onChange={(e) => setReceivedBy(e.target.value)}
                  placeholder="Enter receiver's name"
                />
              </div>
            </div>
          </section>

          <section className="sale-panel">
            <h3>Select Services & Pricing</h3>

            <div className="sale-product-selector">
              <div className="sale-field">
                <label>Product / Service</label>
                <select
                  value={selectedProduct}
                  onChange={(e) => setSelectedProduct(e.target.value)}
                >
                  <option value="">Select product or service</option>
                  {products.map((product) => (
                    <option
                      key={product.id}
                      value={product.id}
                    >
                      {product.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sale-field">
                <label>Category</label>
                <input
                  value={selected?.category || ''}
                  placeholder="Product category"
                  readOnly
                />
              </div>

              <div className="sale-field">
                <label>Selling Price</label>
                <input
                  value={
                    selected
                      ? money(Number(selected.sellingPrice) || 0)
                      : ''
                  }
                  placeholder="₱0.00"
                  readOnly
                />
              </div>

              <button
                type="button"
                className="sale-add-button"
                onClick={addToCart}
                disabled={!selected}
              >
                + Add to Cart
              </button>
            </div>

            {products.length === 0 && (
              <p className="sale-empty-message">
                No active products found. Add products first in Services & Pricing.
              </p>
            )}
          </section>

          <section className="sale-panel">
            <div className="sale-cart-heading">
              <h3>Order Cart</h3>
              <span>{cart.length} item(s)</span>
            </div>

            {cart.length === 0 ? (
              <div className="sale-cart-empty">
                <strong>Your cart is empty</strong>
                <p>Select a product and click Add to Cart.</p>
              </div>
            ) : (
              <div className="sale-cart-table-wrap">
                <table className="sale-cart-table">
                  <thead>
                    <tr>
                      <th>Product / Service</th>
                      <th>Price</th>
                      <th>Quantity</th>
                      <th>Subtotal</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cart.map((item) => (
                      <tr key={item.productId}>
                        <td>
                          <strong>{item.productName}</strong>
                          <small>{item.category}</small>
                        </td>
                        <td>{money(item.sellingPrice)}</td>
                        <td>
                          <div className="sale-quantity-control">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.productId, -1)}
                            >
                              −
                            </button>
                            <input
                              type="number"
                              min={1}
                              step={1}
                              value={item.quantity === 0 ? '' : item.quantity}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => setItemQuantity(item.productId, e.target.value)}
                              onBlur={() => {
                                if (item.quantity < 1) setItemQuantity(item.productId, '1')
                              }}
                              aria-label="Item quantity"
                              style={{
                                width: '58px',
                                textAlign: 'center',
                                fontWeight: 700,
                                border: '1.5px solid var(--jkr-theme-color, #0284c7)',
                                borderRadius: '6px',
                                padding: '4px 6px',
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.productId, 1)}
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td>
                          {money(item.sellingPrice * item.quantity)}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="sale-remove-button"
                            onClick={() => removeItem(item.productId)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <aside className="sale-panel sale-payment-panel">
          <h3>Payment Summary</h3>

          <div className="sale-summary-row">
            <span>Subtotal</span>
            <strong>{money(subtotal)}</strong>
          </div>

          <div className="sale-field sale-discount-field">
  <label>Discount Type</label>

  <select
    value={discountType}
    onChange={(e) => setDiscountType(e.target.value)}
  >
    <option value="Percentage">Percentage (%)</option>
    <option value="Fixed Amount">Fixed Amount (₱)</option>
  </select>

  <label>
    Discount {discountType === 'Percentage' ? '(%)' : '(₱)'}
  </label>

  <input
  type="number"
  min="0"
  step="0.01"
  value={discount}
  onFocus={() => {
    if (discount === '0') setDiscount('')
  }}
  onBlur={() => {
    if (discount.trim() === '') setDiscount('0')
  }}
  onChange={(e) => setDiscount(e.target.value)}
/>

  <small>
    Discount Applied: {money(discountAmount)}
  </small>
</div>

          <div className="sale-summary-row sale-total-row">
            <span>Total Amount</span>
            <strong>{money(total)}</strong>
          </div>

          <div className="sale-field">
            <label>Amount Paid (₱)</label>
            <input
  type="number"
  min="0"
  step="0.01"
  value={amountPaid}
  onFocus={() => {
    if (amountPaid === '0') setAmountPaid('')
  }}
  onBlur={() => {
    if (amountPaid.trim() === '') setAmountPaid('0')
  }}
  onChange={(e) => setAmountPaid(e.target.value)}
/>
          </div>

          <div className="sale-summary-row">
            <span>Change</span>
            <strong className="sale-change">{money(change)}</strong>
          </div>

          {remaining > 0 && (
            <div className="sale-summary-row">
              <span>Remaining Balance</span>
              <strong>{money(remaining)}</strong>
            </div>
          )}

          <button
            type="button"
            className="sale-complete-button"
            onClick={completePayment}
            disabled={saving || cart.length === 0}
          >
            {saving ? 'Saving Transaction...' : 'Complete Payment'}
          </button>

          <p className="sale-payment-note">
            Completed transactions are saved locally. Generate the receipt PDF from Sales History.
          </p>
        </aside>
      </div>
            {showPaymentConfirm && (
        <div className="payment-modal-overlay">
          <div className="payment-modal">
            <div className="payment-modal-header">
              <div>
                <h2>Confirm Payment</h2>
                <p>Please review the payment details.</p>
              </div>
              <button
                type="button"
                className="payment-modal-close"
                onClick={() => setShowPaymentConfirm(false)}
              >
                ×
              </button>
            </div>

            <div className="payment-modal-details">
              <div className="payment-modal-row">
                <span>Total Amount</span>
                <strong>{money(total)}</strong>
              </div>
              <div className="payment-modal-row">
                <span>Amount Paid</span>
                <strong>{money(paid)}</strong>
              </div>
              <div className="payment-modal-row payment-modal-change">
                <span>Change</span>
                <strong>{money(change)}</strong>
              </div>
            </div>

            <div className="payment-modal-actions">
              <button
                type="button"
                className="payment-modal-cancel"
                onClick={() => setShowPaymentConfirm(false)}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="button"
                className="payment-modal-confirm"
                onClick={completePayment}
                disabled={saving}
              >
                {saving ? 'Processing...' : 'Confirm Payment'}
              </button>
            </div>
          </div>
        </div>
      )}
      {showPaymentSuccess && (
  <div className="payment-modal-overlay">
    <div className="payment-modal success-modal">
      <div className="payment-success-icon">✓</div>

      <div className="payment-success-heading">
        <h2>Payment Successful!</h2>
        <p>Transaction saved successfully.</p>
      </div>

      <div className="payment-modal-details">
        <div className="payment-modal-row">
          <span>Receipt No.</span>
          <strong>{completedReceiptNumber}</strong>
        </div>

        <div className="payment-modal-row">
          <span>Total</span>
          <strong>{money(completedTotal)}</strong>
        </div>

        <div className="payment-modal-row payment-modal-change">
          <span>Change</span>
          <strong>{money(completedChange)}</strong>
        </div>
      </div>

      <button
        type="button"
        className="payment-modal-confirm success-done-button"
        onClick={() => setShowPaymentSuccess(false)}
      >
        Done
      </button>

      <p className="payment-success-note">
        You can generate the receipt PDF from Sales History.
      </p>
    </div>
  </div>
)}

    </div>
    
  )
}

export default NewSalePage


