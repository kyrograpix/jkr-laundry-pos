
import { useEffect, useState } from 'react'
import { db, type ProfitLog } from '../database/posDatabase'

export default function ProfitLogsPage() {
  const [logs, setLogs] = useState<ProfitLog[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  async function loadLogs() {
    try {
      const records = await db.profitLogs
        .orderBy('createdAt')
        .reverse()
        .toArray()

      setLogs(records)
    } catch (error) {
      console.error('Unable to load profit logs:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLogs()
  }, [])

  async function handleDelete(id: number) {
    const confirmed = window.confirm(
      'Are you sure you want to delete this profit record?'
    )

    if (!confirmed) return

    await db.profitLogs.delete(id)
    await loadLogs()
  }

  const filteredLogs = logs.filter((log) => {
    const keyword = search.toLowerCase()

    return (
      log.productName.toLowerCase().includes(keyword) ||
      log.notes.toLowerCase().includes(keyword) ||
      log.date.includes(keyword)
    )
  })

  const totalOrders = logs.length

  
  const totalSales = logs.reduce(
    (sum, log) => sum + log.amountPaid,
    0
  )

  const totalProfit = logs.reduce(
    (sum, log) => sum + log.netProfit,
    0
  )

  const money = (value: number | undefined | null) =>
  `₱${(Number(value) || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

  return (
    <div className="profit-logs-page">
      <div className="page-heading">
        <div>
          <h1>PROFIT LOGS</h1>
          <p>All recorded customer orders and profit records</p>
        </div>
      </div>

      <div className="profit-log-summary">
        <div className="profit-log-summary-card">
          <span>Total Orders</span>
          <strong>{totalOrders}</strong>
        </div>


        <div className="profit-log-summary-card">
          <span>Total Amount Paid</span>
          <strong>{money(totalSales)}</strong>
        </div>

        <div className="profit-log-summary-card">
          <span>Total Net Profit</span>
          <strong className={totalProfit < 0 ? 'negative-profit' : ''}>
            {money(totalProfit)}
          </strong>
        </div>
      </div>

      <section className="profit-logs-panel">
        <div className="profit-logs-toolbar">
          <div>
            <h3>ORDER RECORDS</h3>
            <p>{filteredLogs.length} record(s) found</p>
          </div>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product, notes or date..."
          />
        </div>

        {loading ? (
          <div className="profit-logs-empty">
            Loading profit records...
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="profit-logs-empty">
            <div className="products-empty-icon">▤</div>
            <strong>No profit records found</strong>
            <p>
              Saved orders from Profit Counter will appear here.
            </p>
          </div>
        ) : (
          <div className="profit-logs-table-wrapper">
            <table className="profit-logs-table">
             
<thead>
  <tr>
    <th>Date</th>
    <th>Product / Service</th>
    <th>Quantity</th>
    <th>Amount Paid</th>
    <th>Material Cost</th>
    <th>Labor Cost</th>
    <th>Other Cost</th>
    <th>Net Profit</th>
    <th>Notes</th>
    <th>Action</th>
  </tr>
</thead>

<tbody>
  {filteredLogs.map((log) => (
    <tr key={log.id}>
      <td>{log.date}</td>
      <td><strong>{log.productName}</strong></td>
      <td>{log.quantity} PCS</td>
      <td>{money(log.amountPaid)}</td>
      <td>{money(log.materialCost)}</td>
      <td>{money(log.laborCost)}</td>
      <td>{money(log.otherCost)}</td>
      <td>
        <strong className={log.netProfit < 0 ? 'negative-profit' : 'positive-profit'}>
          {money(log.netProfit)}
        </strong>
      </td>
      <td>
        <span title={log.notes || 'No notes'}>
          {log.notes || '—'}
        </span>
      </td>
      <td>
        <button
          type="button"
          className="product-delete-button"
          onClick={() => log.id !== undefined && handleDelete(log.id)}
        >
          Delete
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
  )
}
