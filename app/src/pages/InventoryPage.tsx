import React, { useEffect, useMemo, useState } from 'react'
import { db, type InventoryItem } from '../database/posDatabase'
import './InventoryPage.css'

const CATEGORIES = [
  'Detergent & Soap',
  'Fabric Conditioner',
  'Bleach & Stain Remover',
  'Thermal Paper & Labels',
  'Packaging & Hangers',
  'General Supplies',
]

function InventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([])
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ALERTS' | 'LOW' | 'OUT' | 'OK'>('ALL')

  const [editingId, setEditingId] = useState<number | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [category, setCategory] = useState(CATEGORIES[0])
  const [unit, setUnit] = useState('Piece')
  const [currentStock, setCurrentStock] = useState('0')
  const [warningThreshold, setWarningThreshold] = useState('3')
  const [unitCost, setUnitCost] = useState('0')
  const [supplierNote, setSupplierNote] = useState('')
  const [feedback, setFeedback] = useState('')

  const loadItems = async () => {
    try {
      const all = await db.inventoryItems.orderBy('name').toArray()
      setItems(all)
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load inventory items.')
    }
  }

  useEffect(() => {
    void loadItems()
  }, [])

  const resetForm = () => {
    setEditingId(null)
    setName('')
    setCategory(CATEGORIES[0])
    setUnit('Piece')
    setCurrentStock('0')
    setWarningThreshold('3')
    setUnitCost('0')
    setSupplierNote('')
    setShowForm(false)
  }

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    try {
      const now = new Date().toISOString()
      const payload: InventoryItem = {
        name: name.trim(),
        category,
        unit: unit.trim() || 'Piece',
        currentStock: Math.max(0, Number(currentStock) || 0),
        warningThreshold: Math.max(0, Number(warningThreshold) || 0),
        unitCost: Math.max(0, Number(unitCost) || 0),
        supplierNote: supplierNote.trim(),
        createdAt: now,
        updatedAt: now,
      }

      if (editingId != null) {
        await db.inventoryItems.update(editingId, {
          ...payload,
          createdAt: items.find((i) => i.id === editingId)?.createdAt ?? now,
        })
        setFeedback(`Updated "${payload.name}".`)
      } else {
        await db.inventoryItems.add(payload)
        setFeedback(`Added "${payload.name}" to inventory.`)
      }

      resetForm()
      await loadItems()
    } catch (err) {
      setFeedback('Unable to save material: ' + (err instanceof Error ? err.message : String(err)))
    }
  }

  const handleEdit = (item: InventoryItem) => {
    setEditingId(item.id ?? null)
    setName(item.name)
    setCategory(item.category)
    setUnit(item.unit)
    setCurrentStock(String(item.currentStock))
    setWarningThreshold(String(item.warningThreshold))
    setUnitCost(String(item.unitCost))
    setSupplierNote(item.supplierNote || '')
    setShowForm(true)
  }

  const handleDelete = async (item: InventoryItem) => {
    if (!item.id) return
    if (!window.confirm(`Delete "${item.name}" from inventory?`)) return
    await db.inventoryItems.delete(item.id)
    setFeedback(`Deleted "${item.name}".`)
    await loadItems()
  }

  const handleAdjustStock = async (item: InventoryItem, newStockValue: number) => {
    if (!item.id) return
    const safeStock = Math.max(0, Math.floor(newStockValue))
    await db.inventoryItems.update(item.id, {
      currentStock: safeStock,
      updatedAt: new Date().toISOString(),
    })
    await loadItems()
  }

  const stats = useMemo(() => {
    const outOfStock = items.filter((i) => i.currentStock <= 0)
    const lowStock = items.filter(
      (i) => i.currentStock > 0 && i.currentStock <= i.warningThreshold
    )
    const totalValue = items.reduce(
      (sum, i) => sum + i.currentStock * (i.unitCost || 0),
      0
    )
    return {
      totalItems: items.length,
      lowCount: lowStock.length,
      outCount: outOfStock.length,
      alertItems: [...outOfStock, ...lowStock],
      totalValue,
    }
  }, [items])

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch =
        item.name.toLowerCase().includes(search.toLowerCase()) ||
        item.category.toLowerCase().includes(search.toLowerCase()) ||
        (item.supplierNote || '').toLowerCase().includes(search.toLowerCase())

      const matchesCat =
        categoryFilter === 'ALL' || item.category === categoryFilter

      const isOut = item.currentStock <= 0
      const isLow = item.currentStock > 0 && item.currentStock <= item.warningThreshold

      const matchesStatus =
        statusFilter === 'ALL'
          ? true
          : statusFilter === 'ALERTS'
            ? isOut || isLow
            : statusFilter === 'OUT'
              ? isOut
              : statusFilter === 'LOW'
                ? isLow
                : !isOut && !isLow

      return matchesSearch && matchesCat && matchesStatus
    })
  }, [items, search, categoryFilter, statusFilter])

  return (
    <div className="inventory-page">
      <div className="page-heading">
        <div>
          <h1>INVENTORY MANAGEMENT</h1>
          <p>Raw materials, consumables, and low-stock warning thresholds.</p>
        </div>

        <div className="inventory-header-actions">
          <button
            type="button"
            className="inv-btn primary"
            onClick={() => {
              resetForm()
              setShowForm((prev) => !prev)
            }}
          >
            {showForm ? 'Close Form' : '+ Add Material'}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="inv-feedback" role="status">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')}>
            Dismiss
          </button>
        </div>
      )}

      <div className="inv-stats-grid">
        <div
          className={`inv-stat-card ${statusFilter === 'ALL' ? 'active' : ''}`}
          onClick={() => setStatusFilter('ALL')}
        >
          <span>Total Materials</span>
          <strong>{stats.totalItems}</strong>
        </div>
        <div
          className={`inv-stat-card warning ${statusFilter === 'LOW' ? 'active' : ''}`}
          onClick={() => setStatusFilter('LOW')}
        >
          <span>Low Stock Alerts</span>
          <strong>{stats.lowCount}</strong>
        </div>
        <div
          className={`inv-stat-card danger ${statusFilter === 'OUT' ? 'active' : ''}`}
          onClick={() => setStatusFilter('OUT')}
        >
          <span>Out of Stock</span>
          <strong>{stats.outCount}</strong>
        </div>
        <div className="inv-stat-card">
          <span>Est. Stock Value</span>
          <strong>₱{stats.totalValue.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
        </div>
      </div>
      {stats.alertItems.length > 0 && (
        <div className="inv-alert-banner">
          <strong>Stock Warning:</strong>{' '}
          {stats.alertItems
            .slice(0, 6)
            .map((a) => `${a.name} (${a.currentStock} ${a.unit})`)
            .join(', ')}
          {stats.alertItems.length > 6 ? ` and ${stats.alertItems.length - 6} more...` : ''}
        </div>
      )}

      {showForm && (
        <form className="inv-form-card" onSubmit={(e) => void handleSaveItem(e)}>
          <div className="inv-form-header">
            <div>
              <h3>{editingId != null ? 'Edit Material' : 'Add New Material'}</h3>
              <p>{editingId != null ? 'Update stock details, warning level, or cost.' : 'Add raw materials, blanks, or consumables with low-stock alerts.'}</p>
            </div>
            <span className="inv-form-pill">{editingId != null ? 'Editing Item' : 'New Entry'}</span>
          </div>

          <div className="inv-form-grid">
            <div className="inv-field">
              <label htmlFor="inv-name">Material Name *</label>
              <input
                id="inv-name"
                type="text"
                required
                placeholder="e.g., Detergent Powder, Fabric Conditioner, 80mm Thermal Roll"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="inv-field">
              <label htmlFor="inv-category">Category</label>
              <input
                id="inv-category"
                type="text"
                placeholder="e.g., Detergent & Soap, Mug, Bedding / Duvet"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>

            <div className="inv-field">
              <label htmlFor="inv-unit">Unit</label>
              <input
                id="inv-unit"
                type="text"
                list="inv-unit-options"
                placeholder="Piece, Sheet, Roll, Bottle"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              />
              <datalist id="inv-unit-options">
                <option value="Piece" />
                <option value="Sheet" />
                <option value="Ream" />
                <option value="Pack" />
                <option value="Roll" />
                <option value="Bottle" />
                <option value="Set" />
              </datalist>
            </div>

            <div className="inv-field">
              <label htmlFor="inv-stock">Current Stock</label>
              <input
                id="inv-stock"
                type="number"
                min="0"
                step="any"
                value={currentStock}
                onFocus={(e) => {
                  if (String(currentStock) === '0' || Number(currentStock) === 0) {
                    setCurrentStock('')
                  } else {
                    e.currentTarget.select()
                  }
                }}
                onBlur={() => {
                  if (String(currentStock).trim() === '') {
                    setCurrentStock('0')
                  }
                }}
                onChange={(e) => setCurrentStock(e.target.value)}
              />
            </div>

            <div className="inv-field">
              <label htmlFor="inv-threshold">Warning Threshold</label>
              <input
                id="inv-threshold"
                type="number"
                min="0"
                step="any"
                value={warningThreshold}
                onFocus={(e) => {
                  if (String(warningThreshold) === '0' || Number(warningThreshold) === 0) {
                    setWarningThreshold('')
                  } else {
                    e.currentTarget.select()
                  }
                }}
                onBlur={() => {
                  if (String(warningThreshold).trim() === '') {
                    setWarningThreshold('0')
                  }
                }}
                onChange={(e) => setWarningThreshold(e.target.value)}
              />
            </div>

            <div className="inv-field">
              <label htmlFor="inv-cost">Unit Cost (₱)</label>
              <input
                id="inv-cost"
                type="number"
                min="0"
                step="0.01"
                value={unitCost}
                onFocus={(e) => {
                  if (String(unitCost) === '0' || Number(unitCost) === 0) {
                    setUnitCost('')
                  } else {
                    e.currentTarget.select()
                  }
                }}
                onBlur={() => {
                  if (String(unitCost).trim() === '') {
                    setUnitCost('0')
                  }
                }}
                onChange={(e) => setUnitCost(e.target.value)}
              />
            </div>

            <div className="inv-field inv-field-wide">
              <label htmlFor="inv-note">Supplier / Notes</label>
              <input
                id="inv-note"
                type="text"
                placeholder="Optional supplier name, size, or batch note"
                value={supplierNote}
                onChange={(e) => setSupplierNote(e.target.value)}
              />
            </div>
          </div>

          <div className="inv-form-footer">
            <button type="submit" className="inv-btn primary">
              {editingId != null ? 'Save Changes' : 'Save Material'}
            </button>
            <button type="button" className="inv-btn secondary" onClick={resetForm}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="inv-table-card">
        <div className="inv-toolbar">
          <div className="inv-filters">
          <input
            type="text"
            className="inv-search"
            placeholder="Search material, category, notes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <select
            className="inv-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="ALL">All Categories</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            className="inv-select"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | 'ALERTS' | 'LOW' | 'OUT' | 'OK')
            }
          >
            <option value="ALL">All Stock Status</option>
            <option value="ALERTS">Low &amp; Out Only</option>
            <option value="LOW">Low Stock Only</option>
            <option value="OUT">Out of Stock Only</option>
            <option value="OK">In Stock Only</option>
          </select>
          </div>
        </div>


        <div className="inv-table-wrap">
          <table className="inv-table">
            <thead>
              <tr>
                <th>Material Name</th>
                <th>Category</th>
                <th>Unit</th>
                <th>Current Stock</th>
                <th>Warning Threshold</th>
                <th>Status</th>
                <th>Unit Cost</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
                    {items.length === 0
                      ? 'No inventory items yet. Click "+ Add Material" above.'
                      : 'No matching inventory items found.'}
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isOut = item.currentStock <= 0
                  const isLow = !isOut && item.currentStock <= item.warningThreshold
                  return (
                    <tr key={item.id ?? item.name} className={isOut ? 'inv-row-out' : isLow ? 'inv-row-low' : undefined}>
                      <td>
                        <strong>{item.name}</strong>
                        {item.supplierNote && (
                          <div style={{ fontSize: '12px', color: '#64748b' }}>{item.supplierNote}</div>
                        )}
                      </td>
                      <td>{item.category}</td>
                      <td>{item.unit}</td>
                      <td>
                        <div className="inv-stock-controls">
                          <button
                            type="button"
                            className="inv-stock-btn"
                            title="Stock Out (-1)"
                            onClick={() => void handleAdjustStock(item, item.currentStock - 1)}
                          >
                            -
                          </button>
                          <input
                            type="number"
                            min="0"
                            className="inv-stock-input"
                            value={item.currentStock}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              void handleAdjustStock(item, Number(e.target.value) || 0)
                            }
                          />
                          <button
                            type="button"
                            className="inv-stock-btn"
                            title="Stock In (+1)"
                            onClick={() => void handleAdjustStock(item, item.currentStock + 1)}
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td>
                        <strong>{item.warningThreshold}</strong> {item.unit}
                      </td>
                      <td>
                        {isOut ? (
                          <span className="inv-badge out">Out of Stock</span>
                        ) : isLow ? (
                          <span className="inv-badge low">Low Stock</span>
                        ) : (
                          <span className="inv-badge ok">In Stock</span>
                        )}
                      </td>
                      <td>₱{(item.unitCost || 0).toFixed(2)}</td>
                      <td>
                        <div className="inv-actions">
                          <button
                            type="button"
                            className="inv-btn sm secondary"
                            onClick={() => handleEdit(item)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="inv-btn sm danger"
                            onClick={() => void handleDelete(item)}
                          >
                            Delete
                          </button>
                        </div>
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
  )
}

export default InventoryPage

