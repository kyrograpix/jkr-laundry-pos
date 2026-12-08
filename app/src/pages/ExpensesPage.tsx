import React, { useEffect, useMemo, useState } from "react";

export interface ExpenseItem {
  id: string;
  date: string;
  category: string;
  description: string;
  paymentMethod: string;
  amount: number;
}

const STORAGE_KEY = "JKR_POS_v4_expenses_v1";

const CATEGORIES = [
  "Laundry Supplies (Detergent, FabCon, Bleach)",
  "Equipment & Maintenance",
  "Utilities & Internet",
  "Shop & Operations",
  "Other Expenses",
];

const PAYMENT_METHODS = ["Cash", "GCash", "Maya", "GoTyme", "Bank Transfer"];

function formatPhp(val: number): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(val) ? val : 0);
}

function getTodayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const cardStyle: React.CSSProperties = {
  backgroundColor: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "10px",
  padding: "16px 20px",
  boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 12px",
  borderRadius: "6px",
  border: "1px solid #cbd5e1",
  fontSize: "14px",
  color: "#0f172a",
  backgroundColor: "#ffffff",
  boxSizing: "border-box",
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "12px",
  fontWeight: 600,
  color: "#475569",
  marginBottom: "4px",
};

export function ExpensesPage() {
  const [items, setItems] = useState<ExpenseItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [date, setDate] = useState<string>(() => getTodayStr());
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [paymentMethod, setPaymentMethod] = useState<string>(PAYMENT_METHODS[0]);
  const [description, setDescription] = useState<string>("");
  const [amount, setAmount] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [statusMsg, setStatusMsg] = useState<string>("");

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  const summary = useMemo(() => {
    const total = items.reduce((acc, row) => acc + row.amount, 0);
    const monthKey = getTodayStr().slice(0, 7);
    const thisMonth = items
      .filter((row) => row.date.startsWith(monthKey))
      .reduce((acc, row) => acc + row.amount, 0);
    return { total, thisMonth, count: items.length };
  }, [items]);

  const visibleItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items
      .filter((row) => {
        const catOk = selectedCategory === "ALL" || row.category === selectedCategory;
        const textOk =
          !term ||
          row.description.toLowerCase().includes(term) ||
          row.category.toLowerCase().includes(term) ||
          row.paymentMethod.toLowerCase().includes(term) ||
          row.date.includes(term);
        return catOk && textOk;
      })
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }, [items, search, selectedCategory]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const numAmount = Number(amount);
    if (!description.trim()) {
      setStatusMsg("Ilagay muna ang description ng expense.");
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setStatusMsg("Ilagay ang valid na amount na mas mataas sa 0.");
      return;
    }

    const entry: ExpenseItem = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date: date || getTodayStr(),
      category,
      description: description.trim(),
      paymentMethod,
      amount: numAmount,
    };

    setItems((prev) => [entry, ...prev]);
    setDescription("");
    setAmount("");
    setStatusMsg(`Na-save: ${entry.description} (${formatPhp(entry.amount)})`);
  }

  function handleRemove(id: string) {
    setItems((prev) => prev.filter((row) => row.id !== id));
    setStatusMsg("Natanggal ang expense record.");
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", paddingTop: "12px" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: "16px",
        }}
      >
        <div style={cardStyle}>
          <div style={{ fontSize: "12px", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>
            Total Expenses
          </div>
          <div style={{ fontSize: "24px", fontWeight: 700, color: "#0f172a", marginTop: "6px" }}>
            {formatPhp(summary.total)}
          </div>
        </div>

        <div style={cardStyle}>
          <div style={{ fontSize: "12px", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>
            This Month
          </div>
          <div style={{ fontSize: "24px", fontWeight: 700, color: 'var(--jkr-theme-color, #0284c7)', marginTop: "6px" }}>
            {formatPhp(summary.thisMonth)}
          </div>
        </div>

        <div style={cardStyle}>
          <div style={{ fontSize: "12px", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>
            Total Entries
          </div>
          <div style={{ fontSize: "24px", fontWeight: 700, color: "#0f172a", marginTop: "6px" }}>
            {summary.count}
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
            Add New Expense
          </h3>
          {statusMsg && (
            <span style={{ fontSize: "12px", fontWeight: 600, color: 'var(--jkr-theme-color, #0284c7)' }}>{statusMsg}</span>
          )}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: "12px",
          }}
        >
          <div>
            <label style={labelStyle}>Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inputStyle} />
          </div>

          <div>
            <label style={labelStyle}>Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} style={inputStyle}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div style={{ gridColumn: "span 2" }}>
            <label style={labelStyle}>Description</label>
            <input
              type="text"
              placeholder="e.g., Detergent 5L, Fabric conditioner, Washer maintenance, Electricity"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Amount (₱)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              style={inputStyle}
            />
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <label style={{ fontSize: "12px", fontWeight: 600, color: "#475569" }}>Payment:</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              style={{ ...inputStyle, width: "160px" }}
            >
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>{pm}</option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            style={{
              backgroundColor: 'var(--jkr-theme-color, #0284c7)',
              color: "#ffffff",
              border: "none",
              borderRadius: "6px",
              padding: "9px 18px",
              fontSize: "14px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            + Save Expense
          </button>
        </div>
      </form>

      <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}>
          <input
            type="text"
            placeholder="Search description, category, or date..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ ...inputStyle, maxWidth: "300px" }}
          />

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            style={{ ...inputStyle, maxWidth: "280px" }}
          >
            <option value="ALL">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid #e2e8f0", color: "#64748b", fontSize: "12px", textTransform: "uppercase" }}>
                <th style={{ padding: '9px 10px' }}>Date</th>
                <th style={{ padding: '9px 10px' }}>Category</th>
                <th style={{ padding: '9px 10px' }}>Description</th>
                <th style={{ padding: '9px 10px' }}>Payment</th>
                <th style={{ padding: '9px 10px', textAlign: "right" }}>Amount</th>
                <th style={{ padding: '9px 10px', textAlign: "right" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleItems.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: "24px", textAlign: "center", color: "#94a3b8" }}>
                    Wala pang naka-record na expense. Magdagdag gamit ang form sa itaas.
                  </td>
                </tr>
              ) : (
                visibleItems.map((row) => (
                  <tr key={row.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: '9px 10px', whiteSpace: "nowrap", color: "#334155" }}>{row.date}</td>
                    <td style={{ padding: '9px 10px', color: "#334155" }}>{row.category}</td>
                    <td style={{ padding: '9px 10px', fontWeight: 600, color: "#0f172a" }}>{row.description}</td>
                    <td style={{ padding: '9px 10px', whiteSpace: "nowrap", color: "#475569" }}>{row.paymentMethod}</td>
                    <td style={{ padding: '9px 10px', whiteSpace: "nowrap", textAlign: "right", fontWeight: 700, color: "#0f172a" }}>
                      {formatPhp(row.amount)}
                    </td>
                    <td style={{ padding: '9px 10px', whiteSpace: "nowrap", textAlign: "right" }}>
                      <button
                        type="button"
                        onClick={() => handleRemove(row.id)}
                        style={{
                          background: "none",
                          border: "none",
                          color: "#dc2626",
                          fontSize: "13px",
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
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
  );
}

export default ExpensesPage;
