
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  addProduct,
  deleteProduct,
  getProducts,
  updateProduct,
} from '../services/productService'
import type { Product } from '../database/posDatabase'

type ProductForm = {
  name: string
  category: string
  sellingPrice: string
  stockTracking: boolean
  image: string
}

const emptyForm: ProductForm = {
  name: '',
  category: '',
  sellingPrice: '',
  stockTracking: false,
  image: '',
}

const MAX_IMAGE_FILE_SIZE = 10 * 1024 * 1024
const MAX_IMAGE_DIMENSION = 480

async function compressProductImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file.')
  }

  if (file.size > MAX_IMAGE_FILE_SIZE) {
    throw new Error('Image must not exceed 10 MB.')
  }

  const imageUrl = URL.createObjectURL(file)

  try {
    const image = new Image()

    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Unable to read the image.'))
      image.src = imageUrl
    })

    const scale = Math.min(
      1,
      MAX_IMAGE_DIMENSION / Math.max(image.width, image.height)
    )

    const width = Math.max(1, Math.round(image.width * scale))
    const height = Math.max(1, Math.round(image.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const context = canvas.getContext('2d')

    if (!context) {
      throw new Error('Unable to process the selected image.')
    }

    context.drawImage(image, 0, 0, width, height)

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result)
          else reject(new Error('Image compression failed.'))
        },
        'image/webp',
        0.78
      )
    })

    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result)
        else reject(new Error('Unable to save the processed image.'))
      }
      reader.onerror = () => reject(new Error('Unable to read the image.'))
      reader.readAsDataURL(blob)
    })
  } finally {
    URL.revokeObjectURL(imageUrl)
  }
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
  const [form, setForm] = useState<ProductForm>({ ...emptyForm })
  const [menuProductId, setMenuProductId] = useState<number | null>(null)
  const [processingImage, setProcessingImage] = useState(false)

  const imageInputRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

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

  useEffect(() => {
    if (menuProductId === null) return

    function handleOutsideClick(event: MouseEvent) {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        setMenuProductId(null)
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuProductId(null)
      }
    }

    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [menuProductId])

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

  const stockTrackedCount = products.filter(
    (product) => product.stockTracking
  ).length

  function openAddForm() {
    setEditingId(null)
    setForm({ ...emptyForm })
    setError('')
    setMenuProductId(null)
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
      image: product.image ?? '',
    })
    setError('')
    setMenuProductId(null)
    setShowForm(true)
  }

  function closeForm() {
    if (saving || processingImage) return

    setShowForm(false)
    setEditingId(null)
    setForm({ ...emptyForm })
    setError('')

    if (imageInputRef.current) {
      imageInputRef.current.value = ''
    }
  }

  async function handleImageChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0]

    if (!file) return

    setError('')
    setProcessingImage(true)

    try {
      const compressedImage = await compressProductImage(file)

      setForm((previous) => ({
        ...previous,
        image: compressedImage,
      }))
    } catch (imageError) {
      setError(
        imageError instanceof Error
          ? imageError.message
          : 'Unable to process the image.'
      )
    } finally {
      setProcessingImage(false)
      event.target.value = ''
    }
  }

  function removeImage() {
    setForm((previous) => ({
      ...previous,
      image: '',
    }))

    if (imageInputRef.current) {
      imageInputRef.current.value = ''
    }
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
      image: form.image || undefined,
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
          image: form.image || undefined,
          updatedAt: now,
          createdAt: existingProduct?.createdAt ?? now,
        })
      } else {
        await addProduct(productData)
      }

      await loadProducts()

      setShowForm(false)
      setEditingId(null)
      setForm({ ...emptyForm })
      setError('')
    } catch {
      setError('Unable to save the product. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(product: Product) {
    if (product.id === undefined) return

    setMenuProductId(null)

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
          <strong>{categories.length}</strong>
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
            <p>
              {products.length === 0
                ? 'Add your first product or service to get started.'
                : 'Try another search or category.'}
            </p>
          </div>
        ) : (
          <div className="product-catalog-grid" ref={menuRef}>
  {filteredProducts.map((product) => (
    <article className="product-catalog-card" key={product.id}>
      <div className="product-card-top">
        <div className="product-card-image">
          {product.image ? (
            <img
              src={product.image}
              alt={product.name}
              loading="lazy"
            />
          ) : (
            <span className="product-image-placeholder">
              ▧
            </span>
          )}

          {/* 3-DOT MENU - INSIDE IMAGE HOLDER */}
          <div className="product-card-menu">
            <button
              type="button"
              className="product-menu-trigger"
              aria-label={`More actions for ${product.name}`}
              aria-expanded={menuProductId === product.id}
              onClick={() =>
                setMenuProductId((current) =>
                  current === product.id ? null : product.id ?? null
                )
              }
            >
              ⋮
            </button>

                    {menuProductId === product.id && (
                      <div className="product-menu-dropdown">
                        <button
                          type="button"
                          onClick={() => openEditForm(product)}
                        >
                          <span>✎</span> Edit Product
                        </button>

                        <button
                          type="button"
                          className="product-menu-delete"
                          onClick={() => void handleDelete(product)}
                        >
                          <span>⌫</span> Delete Product
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
                <div className="product-card-details">
  <div className="product-card-price">
    ₱{Number(product.sellingPrice).toFixed(2)}
  </div>

  <h3>{product.name}</h3>

  <div className="product-card-bottom">
    <span className="product-card-category">
      {product.category}
    </span>

    {!product.stockTracking && (
      <span
        className="product-stock-disabled-dot"
        title="Stock tracking disabled"
        aria-label="Stock tracking disabled"
      />
    )}
  </div>
</div>
              </article>
            ))}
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
                disabled={saving || processingImage}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="product-image-editor">
                <div className="product-image-preview">
                  {form.image ? (
                    <img src={form.image} alt="Product preview" />
                  ) : (
                    <span>▧</span>
                  )}
                </div>

                <div className="product-image-controls">
                  <strong>Product Image</strong>
                  <p>JPG, PNG, or WEBP. Maximum file size: 10 MB.</p>

                  <div className="product-image-buttons">
                    <button
                      type="button"
                      className="product-image-upload-button"
                      onClick={() => imageInputRef.current?.click()}
                      disabled={saving || processingImage}
                    >
                      {processingImage
                        ? 'Processing...'
                        : form.image
                          ? 'Change Image'
                          : 'Upload Image'}
                    </button>

                    {form.image && (
                      <button
                        type="button"
                        className="product-image-remove-button"
                        onClick={removeImage}
                        disabled={saving || processingImage}
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="product-image-file-input"
                    onChange={(event) => void handleImageChange(event)}
                  />
                </div>
              </div>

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
                    setForm({
                      ...form,
                      sellingPrice: event.target.value,
                    })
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
                  disabled={saving || processingImage}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="product-primary-button"
                  disabled={saving || processingImage}
                >
                  {processingImage
                    ? 'Processing Image...'
                    : saving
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
