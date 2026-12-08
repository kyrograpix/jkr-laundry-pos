import React, { useEffect, useMemo, useState } from "react";

interface ExpenseRecord {
  id: string;
  date: string;
  category: string;
  description: string;
  paymentMethod: string;
  amount: number;
}

interface SaleRecord {
  id?: string | number;
  date?: string;
  createdAt?: string;
  total?: number;
  totalAmount?: number;
  amount?: number;
  paymentMethod?: string;
  customerName?: string;
}

const EXPENSES_KEY = "JKR_POS_v4_expenses_v1";

function formatPhp(val: number): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(val) ? val : 0);
}

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getMonthStartStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

function normalizeDate(raw?: string): string {
  if (!raw) return "";
  return String(raw).slice(0, 10);
}

const cardStyle: React.CSSProperties = {
  backgroundColor: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "10px",
  padding: "16px 20px",
  boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
};

const inputStyle: React.CSSProperties = {
  padding: "7px 11px",
  borderRadius: "6px",
  border: "1px solid #cbd5e1",
  fontSize: "13px",
  color: "#0f172a",
  backgroundColor: "#ffffff",
};

export function ReportsPage() {
  const [fromDate, setFromDate] = useState<string>(() => getMonthStartStr());
  const [toDate, setToDate] = useState<string>(() => toDateStr(new Date()));
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);

  useEffect(() => {
    // Load expenses mula sa localStorage
    try {
      const rawExp = localStorage.getItem(EXPENSES_KEY);
      if (rawExp) {
        const parsed = JSON.parse(rawExp);
        if (Array.isArray(parsed)) setExpenses(parsed);
      }
    } catch {
      // Ignore parse errors
    }

    // Subukang basahin ang sales mula sa localStorage o IndexedDB (KyroGrapixPOSV4)
    const collectedSales: SaleRecord[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || "";
        if (k.toLowerCase().includes("sale") && !k.toLowerCase().includes("expense")) {
          const val = localStorage.getItem(k);
          if (val && val.trim().startsWith("[")) {
            const arr = JSON.parse(val);
            if (Array.isArray(arr)) collectedSales.push(...arr);
          }
        }
      }
    } catch {
      // Ignore localStorage scan errors
    }

    if (collectedSales.length > 0) {
      setSales(collectedSales);
    }

    // Basahin din ang IndexedDB sales store kung available
    try {
      const req = indexedDB.open("KyroGrapixPOSV4");
      req.onsuccess = () => {
        const db = req.result;
        const storeNames = Array.from(db.objectStoreNames);
        const saleStore = storeNames.find((n) => n.toLowerCase().includes("sale"));
        if (!saleStore) {
          db.close();
          return;
        }
        const tx = db.transaction(saleStore, "readonly");
        const getAllReq = tx.objectStore(saleStore).getAll();
        getAllReq.onsuccess = () => {
          if (Array.isArray(getAllReq.result) && getAllReq.result.length > 0) {
            setSales(getAllReq.result);
          }
          db.close();
        };
        getAllReq.onerror = () => db.close();
      };
    } catch {
      // Ignore IndexedDB read errors
    }
  }, []);

  const filteredSales = useMemo(() => {
    return sales.filter((s) => {
      const d = normalizeDate(s.date || s.createdAt);
      if (!d) return true;
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    });
  }, [sales, fromDate, toDate]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      const d = normalizeDate(e.date);
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    });
  }, [expenses, fromDate, toDate]);

  const metrics = useMemo(() => {
    const grossSales = filteredSales.reduce((sum, s) => {
      const val = Number(s.total ?? s.totalAmount ?? s.amount ?? 0);
      return sum + (Number.isFinite(val) ? val : 0);
    }, 0);

    const totalExpenses = filteredExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const netProfit = grossSales - totalExpenses;

    const byCategoryMap = new Map<string, number>();
    for (const e of filteredExpenses) {
      const key = e.category || "Uncategorized";
      byCategoryMap.set(key, (byCategoryMap.get(key) || 0) + (Number(e.amount) || 0));
    }

    const expenseByCategory = Array.from(byCategoryMap.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);

    return {
      grossSales,
      totalExpenses,
      netProfit,
      salesCount: filteredSales.length,
      expenseCount: filteredExpenses.length,
      expenseByCategory,
    };
  }, [filteredSales, filteredExpenses]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", paddingTop: "12px" }}>
      {/* Header & Date Filter Bar */}
      <div
        style={{
          ...cardStyle,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: 'var(--jkr-theme-color, #0284c7)' }}>
            Business Reports Summary
          </h2>
          <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
            Sales vs. Expenses overview para sa napiling petsa
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <label style={{ fontSize: "12px", fontWeight: 600, color: "#475569" }}>From:</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            style={inputStyle}
          />
          <label style={{ fontSize: "12px", fontWeight: 600, color: "#475569" }}>To:</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            style={inputStyle}
          />
          <button
            type="button"
            onClick={() => window.print()}
            style={{
              backgroundColor: 'var(--jkr-theme-color, #0284c7)',
              color: "#ffffff",
              border: "none",
              borderRadius: "6px",
              padding: "8px 14px",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Print Report
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: "16px",
        }}
      >
        <div style={cardStyle}>
          <div style={{ fontSize: "12px", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>
            Gross Sales ({metrics.salesCount})
          </div>
          <div style={{ fontSize: "24px", fontWeight: 700, color: "#0f172a", marginTop: "6px" }}>
            {formatPhp(metrics.grossSales)}
          </div>
        </div>

        <div style={cardStyle}>
          <div style={{ fontSize: "12px", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>
            Total Expenses ({metrics.expenseCount})
          </div>
          <div style={{ fontSize: "24px", fontWeight: 700, color: "#dc2626", marginTop: "6px" }}>
            {formatPhp(metrics.totalExpenses)}
          </div>
        </div>

        <div style={cardStyle}>
          <div style={{ fontSize: "12px", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>
            Net Profit
          </div>
          <div
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: metrics.netProfit >= 0 ? 'var(--jkr-theme-color, #0284c7)' : "#dc2626",
              marginTop: "6px",
            }}
          >
            {formatPhp(metrics.netProfit)}
          </div>
        </div>
      </div>

      {/* Expense Breakdown Table */}
      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 12px", fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
          Expenses Breakdown by Category
        </h3>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid #e2e8f0", color: "#64748b", fontSize: "12px", textTransform: "uppercase" }}>
                <th style={{ padding: '9px 10px' }}>Category</th>
                <th style={{ padding: '9px 10px', textAlign: "right" }}>Share</th>
                <th style={{ padding: '9px 10px', textAlign: "right" }}>Total Amount</th>
              </tr>
            </thead>
            <tbody>
              {metrics.expenseByCategory.length === 0 ? (
                <tr>
                  <td colSpan={3} style={{ padding: "20px", textAlign: "center", color: "#94a3b8" }}>
                    Walang naka-record na expense sa napiling date range.
                  </td>
                </tr>
              ) : (
                metrics.expenseByCategory.map((row) => {
                  const pct =
                    metrics.totalExpenses > 0
                      ? ((row.amount / metrics.totalExpenses) * 100).toFixed(1)
                      : "0.0";
                  return (
                    <tr key={row.category} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: '9px 10px', fontWeight: 600, color: "#0f172a" }}>
                        {row.category}
                      </td>
                      <td style={{ padding: '9px 10px', textAlign: "right", color: "#64748b" }}>
                        {pct}%
                      </td>
                      <td style={{ padding: '9px 10px', textAlign: "right", fontWeight: 700, color: "#0f172a" }}>
                        {formatPhp(row.amount)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default ReportsPage;
