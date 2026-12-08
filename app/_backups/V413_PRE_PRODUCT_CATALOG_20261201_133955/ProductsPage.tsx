
import { useEffect, useMemo, useState } from 'react'
import {
  addProduct,
  deleteProduct,
  getProducts,
  updateProduct,
} from '../services/productService'
import type { Product } from '../database/posDatabase'

const emptyForm = {
  name: '',
  category: '',
  sellingPrice: '',
  stockTracking: false,
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState(emptyForm)

  async function loadProducts() {
    try {
      setLoading(true)
      setError('')
      const records = await getProducts()
      setProducts(records)
    } catch {
      setError('Unable to load products. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadProducts()
  }, [])

  const categories = useMemo(() => {
    return Array.from(
      new Set(
        products
          .map((product) => product.category.trim())
          .filter((category) => category !== '')
      )
    ).sort((a, b) => a.localeCompare(b))
  }, [products])

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const searchText = search.toLowerCase()

      const matchesSearch =
        product.name.toLowerCase().includes(searchText) ||
        product.category.toLowerCase().includes(searchText)

      const matchesCategory =
        categoryFilter === 'All' ||
        product.category === categoryFilter

      return matchesSearch && matchesCategory
    })
  }, [products, search, categoryFilter])

  const totalCategories = categories.length

  const stockTrackedCount = products.filter(
    (product) => product.stockTracking
  ).length

  function openAddForm() {
    setEditingId(null)
    setForm({ ...emptyForm })
    setError('')
    setShowForm(true)
  }

  function openEditForm(product: Product) {
    if (product.id === undefined) return

    setEditingId(product.id)
    setForm({
      name: product.name,
      category: product.category,
      sellingPrice: String(product.sellingPrice),
      stockTracking: product.stockTracking,
    })
    setError('')
    setShowForm(true)
  }

  function closeForm() {
    setShowForm(false)
    setEditingId(null)
    setForm({ ...emptyForm })
    setError('')
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const name = form.name.trim()
    const category = form.category.trim()
    const sellingPrice = Number(form.sellingPrice)

    if (!name) {
      setError('Please enter a product or service name.')
      return
    }

    if (!category) {
      setError('Please enter a category.')
      return
    }

    if (
      form.sellingPrice.trim() === '' ||
      !Number.isFinite(sellingPrice) ||
      sellingPrice < 0
    ) {
      setError('Please enter a valid selling price.')
      return
    }

    const now = new Date().toISOString()

    const productData: Omit<Product, 'id'> = {
      name,
      category,
      sellingPrice,
      stockTracking: form.stockTracking,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }

    try {
      setSaving(true)

      if (editingId !== null) {
        const existingProduct = products.find(
          (product) => product.id === editingId
        )

        await updateProduct(editingId, {
          name,
          category,
          sellingPrice,
          stockTracking: form.stockTracking,
          isActive: true,
          updatedAt: now,
          createdAt: existingProduct?.createdAt ?? now,
        })
      } else {
        await addProduct(productData)
      }

      await loadProducts()
      closeForm()
    } catch {
      setError('Unable to save the product. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(product: Product) {
    if (product.id === undefined) return

    const confirmed = window.confirm(
      `Delete "${product.name}"? This action cannot be undone.`
    )

    if (!confirmed) return

    try {
      setError('')
      await deleteProduct(product.id)
      await loadProducts()
    } catch {
      setError('Unable to delete the product. Please try again.')
    }
  }

  return (
    <div className="products-page">
      <div className="page-heading">
        <div>
          <h1>PRODUCTS & SERVICES</h1>
          <p>Manage your printing shop products and services</p>
        </div>

        <button
          type="button"
          className="product-primary-button"
          onClick={openAddForm}
        >
          + Add Product / Service
        </button>
      </div>

      <div className="product-summary">
        <div className="product-summary-card">
          <span>Total Products & Services</span>
          <strong>{products.length}</strong>
        </div>

        <div className="product-summary-card">
          <span>Categories</span>
          <strong>{totalCategories}</strong>
        </div>

        <div className="product-summary-card">
          <span>Stock Tracked</span>
          <strong>{stockTrackedCount}</strong>
        </div>
      </div>

      <section className="products-panel">
        <div className="products-toolbar">
          <input
            type="search"
            placeholder="Search product or service..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <select
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
          >
            <option value="All">All Categories</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>

        {error && !showForm && (
          <div className="product-error">{error}</div>
        )}

        {loading ? (
          <div className="products-empty">Loading products...</div>
        ) : filteredProducts.length === 0 ? (
          <div className="products-empty">
            <div className="products-empty-icon">▣</div>
            <strong>No products or services found</strong>
            <p>Add your first product or service to get started.</p>
          </div>
        ) : (
          <div className="products-table-wrapper">
            <table className="products-table">
              <thead>
                <tr>
                  <th>Product / Service</th>
                  <th>Category</th>
                  <th>Selling Price</th>
                  <th>Stock Tracking</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredProducts.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <strong>{product.name}</strong>
                    </td>
                    <td>{product.category}</td>
                    <td>
                      ₱{product.sellingPrice.toFixed(2)}
                    </td>
                    <td>
                      {product.stockTracking ? 'Enabled' : 'Disabled'}
                    </td>
                    <td>
                      <div className="product-actions">
                        <button
                          type="button"
                          className="product-edit-button"
                          onClick={() => openEditForm(product)}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className="product-delete-button"
                          onClick={() => void handleDelete(product)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showForm && (
        <div className="product-modal-backdrop">
          <section
            className="product-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-form-title"
          >
            <div className="product-modal-heading">
              <div>
                <h2 id="product-form-title">
                  {editingId !== null
                    ? 'Edit Product / Service'
                    : 'Add Product / Service'}
                </h2>
                <p>Enter the item details below.</p>
              </div>

              <button
                type="button"
                className="product-close-button"
                onClick={closeForm}
                aria-label="Close form"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label>
                Product / Service Name
                <input
                  type="text"
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  placeholder="Enter product or service name"
                  required
                  autoFocus
                />
              </label>

              <label>
                Category
                <input
                  type="text"
                  value={form.category}
                  onChange={(event) =>
                    setForm({ ...form, category: event.target.value })
                  }
                  placeholder="Enter category (e.g. Printing, Design)"
                  required
                />
              </label>

              <label>
                Selling Price (₱)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.sellingPrice}
                  onChange={(event) =>
                    setForm({ ...form, sellingPrice: event.target.value })
                  }
                  placeholder="0.00"
                  required
                />
              </label>

              <label className="product-checkbox-label">
                <input
                  type="checkbox"
                  checked={form.stockTracking}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      stockTracking: event.target.checked,
                    })
                  }
                />
                Enable inventory stock tracking for this item
              </label>

              {error && <div className="product-error">{error}</div>}

              <div className="product-form-actions">
                <button
                  type="button"
                  className="product-cancel-button"
                  onClick={closeForm}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="product-primary-button"
                  disabled={saving}
                >
                  {saving
                    ? 'Saving...'
                    : editingId !== null
                      ? 'Update Product'
                      : 'Save Product'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}
