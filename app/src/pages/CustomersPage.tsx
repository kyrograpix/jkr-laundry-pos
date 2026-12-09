import { useEffect, useMemo, useState } from 'react'
import {
  deleteCustomer,
  loadCustomers,
  upsertCustomer,
  type RegularCustomer,
} from '../utils/customerDirectory'

export default function CustomersPage() {
  const [customers, setCustomers] = useState<RegularCustomer[]>(() => loadCustomers())
  const [search, setSearch] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [contactNumber, setContactNumber] = useState('')
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')
  const [statusMsg, setStatusMsg] = useState('')

  useEffect(() => {
    const refresh = () => setCustomers(loadCustomers())
    window.addEventListener('jkr-customers-updated', refresh)
    return () => window.removeEventListener('jkr-customers-updated', refresh)
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return customers
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.contactNumber || '').toLowerCase().includes(q) ||
        (c.address || '').toLowerCase().includes(q) ||
        (c.notes || '').toLowerCase().includes(q)
    )
  }, [customers, search])

  function resetForm() {
    setEditingId(null)
    setName('')
    setContactNumber('')
    setAddress('')
    setNotes('')
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setStatusMsg('Ilagay muna ang pangalan ng regular customer.')
      return
    }
    const saved = upsertCustomer({
      id: editingId || undefined,
      name,
      contactNumber,
      address,
      notes,
    })
    setCustomers(loadCustomers())
    setStatusMsg(
      editingId
        ? `Na-update ang credentials ni ${saved.name}.`
        : `Naidagdag ang regular customer: ${saved.name}.`
    )
    resetForm()
  }

  function handleEdit(c: RegularCustomer) {
    setEditingId(c.id)
    setName(c.name)
    setContactNumber(c.contactNumber || '')
    setAddress(c.address || '')
    setNotes(c.notes || '')
    setStatusMsg('')
  }

  function handleDelete(c: RegularCustomer) {
    deleteCustomer(c.id)
    setCustomers(loadCustomers())
    if (editingId === c.id) resetForm()
    setStatusMsg(`Natanggal si ${c.name} sa regular customers.`)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="page-heading">
        <div>
          <h1>Regular Customers</h1>
          <p>Credentials ng suki / regular customers para sa mabilis na auto-fill sa Laundry Orders</p>
        </div>
      </div>

      {statusMsg && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            backgroundColor: '#f0f9ff',
            border: '1px solid #bae6fd',
            color: '#0369a1',
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          {statusMsg}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: '16px',
          alignItems: 'start',
        }}
      >
        <form
          onSubmit={handleSubmit}
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '10px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
            {editingId ? 'Edit Customer Credentials' : 'Add Regular Customer'}
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
              Customer Full Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Maria Santos"
              style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '13px' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
              Contact Number
            </label>
            <input
              type="text"
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
              placeholder="e.g., 09171234567"
              style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '13px' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
              Address / Purok / Landmark
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g., Purok 3, Brgy. Lag-on, Daet"
              style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '13px' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
              Laundry Preferences / Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Separate whites, mild fabcon"
              style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '13px' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
            <button
              type="submit"
              style={{
                padding: '9px 14px',
                borderRadius: '7px',
                border: 'none',
                backgroundColor: 'var(--jkr-theme-color, #0284c7)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '12.5px',
                cursor: 'pointer',
              }}
            >
              {editingId ? 'Save Changes' : 'Save Customer'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                style={{
                  padding: '9px 12px',
                  borderRadius: '7px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f8fafc',
                  color: '#334155',
                  fontWeight: 600,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '10px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
              Customer Directory ({filtered.length})
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, contact, address..."
              style={{ padding: '6px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '12.5px', minWidth: '210px' }}
            />
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', color: '#334155', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                  <th style={{ padding: '8px' }}>Name</th>
                  <th style={{ padding: '8px' }}>Contact</th>
                  <th style={{ padding: '8px' }}>Address / Notes</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ padding: '14px 8px', color: '#64748b', textAlign: 'center' }}>
                      Wala pang naka-save na regular customer. Magdagdag sa form sa kaliwa.
                    </td>
                  </tr>
                ) : (
                  filtered.map((c) => (
                    <tr key={c.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '8px', fontWeight: 700, color: '#0f172a' }}>{c.name}</td>
                      <td style={{ padding: '8px', color: '#334155' }}>{c.contactNumber || '—'}</td>
                      <td style={{ padding: '8px', color: '#475569' }}>
                        <div>{c.address || '—'}</div>
                        {c.notes && <div style={{ fontSize: '11px', color: '#0284c7' }}>{c.notes}</div>}
                      </td>
                      <td style={{ padding: '8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          onClick={() => handleEdit(c)}
                          style={{ padding: '4px 8px', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#fff', color: '#0f172a', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer', marginRight: '6px' }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          style={{ padding: '4px 8px', borderRadius: '5px', border: '1px solid #fecaca', background: '#fef2f2', color: '#b91c1c', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer' }}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}