function formatClaimPeso(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0
  return `₱${safe.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}


import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import { db, type Product, type SalesTransaction } from '../database/posDatabase'

interface DashboardData {
  products: Product[]
  transactions: SalesTransaction[]
}

const emptyData: DashboardData = {
  products: [],
  transactions: [],
}

function getDateKey(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value
  }

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return ''
  }

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function formatCurrency(value: number) {
  return `₱${value.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function formatDate(value: string) {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return value
  }

  return date.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function DashboardPage() {
  const [data, setData] = useState<DashboardData>(emptyData)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const subscription = liveQuery(async () => {
      const [products, transactions, orders] = await Promise.all([
        db.products.toArray(),
        db.salesTransactions.toArray(),
        db.orders.toArray().catch(() => []),
      ])

      return { products, transactions, orders }
    }).subscribe({
      next: (result) => {
        setData(result)
        setError('')
        setLoading(false)
      },
      error: (err) => {
        console.error('Dashboard database error:', err)
        setError('Unable to load dashboard data.')
        setLoading(false)
      },
    })

    return () => subscription.unsubscribe()
  }, [])

  const todayKey = getDateKey(new Date().toISOString())
  const allOrders = ((data as unknown as { orders?: Array<Record<string, unknown>> }).orders ?? [])
  const todayClaimedOrders = allOrders.filter((ord) => {
    const st = String(ord.status || '').toLowerCase()
    const isClaimed = st.includes('claim') || st.includes('complet')
    if (!isClaimed) return false
    const rawDate = String(ord.updatedAt || ord.date || ord.createdAt || '')
    if (!rawDate) return false
    return getDateKey(rawDate) === todayKey
  })
  const todayClaimedAmount = todayClaimedOrders.reduce(
    (sum, ord) => sum + (Number(ord.totalAmount ?? ord.total ?? 0) || 0),
    0
  )

  const completedTransactions = data.transactions.filter(
  (transaction) => transaction.isVoided !== true
)
  const todayTransactions = completedTransactions.filter(
    (transaction) => getDateKey(transaction.date) === todayKey
  )

  const todaySales = todayTransactions.reduce(
    (sum, transaction) => sum + transaction.total,
    0
  )

  const activeProducts = data.products.filter(
    (product) => product.isActive
  )

  const recentTransactions = [...completedTransactions]
    .sort((a, b) => {
      return (
        new Date(b.date).getTime() - new Date(a.date).getTime()
      )
    })
    .slice(0, 5)

  const weeklyData = Array.from({ length: 7 }, (_, index) => {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - (6 - index))

    const key = getDateKey(date.toISOString())

    const total = completedTransactions
      .filter((transaction) => getDateKey(transaction.date) === key)
      .reduce((sum, transaction) => sum + transaction.total, 0)

    return {
      label: date.toLocaleDateString('en-PH', { weekday: 'short' }),
      total,
      key,
    }
  })

  const maxWeeklySales = Math.max(
    ...weeklyData.map((item) => item.total),
    1
  )

  if (loading) {
    return (
      <div className="page-heading">
        <h1>Dashboard</h1>
        <p>Loading dashboard data...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="page-heading">
        <h1>Dashboard</h1>
        <p>{error}</p>
      </div>
    )
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p>Business overview and performance</p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-card-top">
            <span>Today's sales</span>
            <div className="stat-icon green-icon">↗</div>
          </div>
          <h2>{formatCurrency(todaySales)}</h2>
          <p>Sales recorded today</p>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <span>Products &amp; services</span>
            <div className="stat-icon orange-icon">▣</div>
          </div>
          <h2>{activeProducts.length}</h2>
          <p>Active items in your catalog</p>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <span>Transactions</span>
            <div className="stat-icon green-icon">▤</div>
          </div>
          <h2>{completedTransactions.length}</h2>
          <p>All recorded sales</p>
        </div>
      </div>

      <div className="dashboard-lower">
        <section className="dashboard-panel">
          <div className="panel-heading">
            <h3>Sales Overview</h3>
            <span>This Week</span>
          </div>

          {completedTransactions.length === 0 ? (
            <div className="empty-panel">
              <div className="empty-icon">▥</div>
              <strong>No sales data yet</strong>
              <p>Sales performance will appear here.</p>
            </div>
          ) : (
            <div style={{ padding: '20px 10px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-around',
                  gap: '12px',
                  height: '180px',
                }}
              >
                {weeklyData.map((item) => (
                  <div
                    key={item.key}
                    style={{
                      flex: 1,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      height: '100%',
                      gap: '8px',
                    }}
                  >
                    <small style={{ fontSize: '11px' }}>
                      {item.total > 0
                        ? formatCurrency(item.total)
                        : ''}
                    </small>
                    <div
                      style={{
                        width: '100%',
                        maxWidth: '42px',
                        height: `${Math.max(
                          (item.total / maxWeeklySales) * 110,
                          item.total > 0 ? 5 : 0
                        )}px`,
                        background: 'var(--jkr-theme-color, #0284c7)',
                        borderRadius: '5px 5px 0 0',
                      }}
                    />
                    <small>{item.label}</small>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="dashboard-panel">
          <div className="panel-heading">
            <h3>Today Claimed</h3>
            <span>Today</span>
          </div>

          <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <div>
                <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--jkr-theme-color, #0284c7)', lineHeight: 1.1 }}>
                  {todayClaimedOrders.length}
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '3px' }}>
                  Claimed orders today
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a' }}>
                  {formatClaimPeso(todayClaimedAmount)}
                </div>
                <div style={{ fontSize: '11.5px', color: '#64748b' }}>Claimed total</div>
              </div>
            </div>

            {todayClaimedOrders.length === 0 ? (
              <div
                style={{
                  borderTop: '1px solid #e2e8f0',
                  paddingTop: '10px',
                  fontSize: '12px',
                  color: '#64748b',
                }}
              >
                Wala pang na-claim na order ngayong araw.
              </div>
            ) : (
              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {todayClaimedOrders.slice(0, 4).map((ord, i) => (
                  <div
                    key={String(ord.id ?? i)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '12px',
                      color: '#334155',
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>
                      {String(ord.orderNumber || 'Order')} — {String(ord.customerName || 'Customer')}
                    </span>
                    <strong style={{ color: '#0f172a' }}>
                      {formatClaimPeso(Number(ord.totalAmount ?? ord.total ?? 0) || 0)}
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

     <section className="dashboard-panel recent-panel">
  <div
    style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: '12px',
      flexWrap: 'wrap',
      marginBottom: '8px',
    }}
  >
    <div>
      <h3 style={{ margin: 0 }}>Recent Transactions</h3>
      <p
        style={{
          margin: '5px 0 0',
          color: '#7b8794',
          fontSize: '13px',
        }}
      >
        Your latest completed sales
      </p>
    </div>

    <span
      style={{
        background: '#e8f5ed',
        color: 'var(--jkr-theme-color, #0284c7)',
        padding: '7px 12px',
        borderRadius: '20px',
        fontSize: '11px',
        fontWeight: 700,
        letterSpacing: '0.4px',
      }}
    >
      LATEST SALES
    </span>
  </div>

  {recentTransactions.length === 0 ? (
    <div className="empty-panel">
      <div className="empty-icon">▤</div>
      <strong>No transactions recorded</strong>
      <p>Your recent sales will appear here.</p>
    </div>
  ) : (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {recentTransactions.map((transaction, index) => (
        <div
          key={transaction.id}
          style={{
            display: 'grid',
            gridTemplateColumns:
              'minmax(180px, 1.5fr) minmax(140px, 1fr) minmax(100px, 0.8fr) auto',
            alignItems: 'center',
            gap: '16px',
            padding: '16px 8px',
            borderBottom:
              index !== recentTransactions.length - 1
                ? '1px solid #edf0ed'
                : 'none',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              minWidth: 0,
            }}
          >
            <div
              style={{
                width: '40px',
                height: '40px',
                minWidth: '40px',
                borderRadius: '12px',
                background: '#e8f5ed',
                color: 'var(--jkr-theme-color, #0284c7)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '19px',
              }}
            >
              ▤
            </div>

            <div style={{ minWidth: 0 }}>
              <strong
                style={{
                  display: 'block',
                  fontSize: '13px',
                  overflowWrap: 'anywhere',
                }}
              >
                {transaction.receiptNumber}
              </strong>

              <small style={{ color: '#7b8794' }}>
                Receipt Number
              </small>
            </div>
          </div>

          <div>
            <strong style={{ display: 'block', fontSize: '13px' }}>
              {transaction.customerName || 'Walk-in Customer'}
            </strong>

            <small style={{ color: '#7b8794' }}>
              {formatDate(transaction.date)}
            </small>
          </div>

          <div>
            <span
              style={{
                display: 'inline-block',
                padding: '5px 9px',
                borderRadius: '6px',
                background: '#f1f5f2',
                color: '#52645a',
                fontSize: '12px',
                fontWeight: 600,
              }}
            >
              {transaction.paymentMethod}
            </span>
          </div>

          <div style={{ textAlign: 'right' }}>
            <strong
              style={{
                display: 'block',
                color: 'var(--jkr-theme-color, #0284c7)',
                fontSize: '17px',
                whiteSpace: 'nowrap',
              }}
            >
              {formatCurrency(transaction.total)}
            </strong>

            <small
              style={{
                color: 'var(--jkr-theme-color, #0284c7)',
                fontSize: '11px',
                fontWeight: 600,
              }}
            >
              Completed
            </small>
          </div>
        </div>
      ))}
    </div>
  )}
</section>
    </>
  )
}

export default DashboardPage
