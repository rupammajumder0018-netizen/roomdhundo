import React, { useMemo, useState, useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import AdminHeader from "../../components/admin/AdminHeader.jsx";
import {
  addPlatformIncome,
  fetchAdminEconomyDeals,
  fetchPlatformIncome,
} from "../../services/admin/adminService.js";

function todayInputValue() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function formatRupees(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatDay(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function IncomeChart({ entries }) {
  const points = useMemo(() => {
    const byDay = new Map();
    entries.forEach((entry) => {
      const day = entry.received_on;
      byDay.set(day, (byDay.get(day) || 0) + Number(entry.amount || 0));
    });
    return [...byDay.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  }, [entries]);

  if (points.length === 0) {
    return <p className="economy-chart-empty">Add the first payment to draw the income line.</p>;
  }

  const width = 680;
  const height = 260;
  const pad = { left: 64, right: 18, top: 18, bottom: 36 };
  const max = Math.max(...points.map((point) => point[1]), 1);
  const innerWidth = width - pad.left - pad.right;
  const innerHeight = height - pad.top - pad.bottom;
  const coords = points.map((point, index) => {
    const x = points.length === 1
      ? pad.left + innerWidth / 2
      : pad.left + (index / (points.length - 1)) * innerWidth;
    const y = pad.top + (1 - point[1] / max) * innerHeight;
    return { x, y, day: point[0], amount: point[1] };
  });
  const line = coords.map((point) => `${point.x},${point.y}`).join(" ");
  const ticks = [0, 0.5, 1];

  return (
    <svg className="economy-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Company income over time">
      {ticks.map((tick) => {
        const y = pad.top + (1 - tick) * innerHeight;
        return (
          <g key={tick}>
            <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} className="economy-chart-grid" />
            <text x={pad.left - 8} y={y + 4} className="economy-chart-label" textAnchor="end">
              {formatRupees(Math.round(max * tick))}
            </text>
          </g>
        );
      })}
      <polyline points={line} className="economy-chart-line" />
      {coords.map((point) => (
        <g key={point.day}>
          <circle cx={point.x} cy={point.y} r="5" className="economy-chart-dot" />
          <text x={point.x} y={height - 10} className="economy-chart-label" textAnchor="middle">
            {formatDay(point.day)}
          </text>
          <title>{`${formatDay(point.day)}: ${formatRupees(point.amount)}`}</title>
        </g>
      ))}
    </svg>
  );
}

export function AdminEconomyPage() {
  const { onToggleMobileMenu } = useOutletContext();
  const [deals, setDeals] = useState([]);
  const [income, setIncome] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [amount, setAmount] = useState("");
  const [receivedOn, setReceivedOn] = useState(todayInputValue);
  const [note, setNote] = useState("");

  const loadEconomy = async () => {
    setIsLoading(true);
    try {
      const [dealsRes, incomeRes] = await Promise.all([
        fetchAdminEconomyDeals(),
        fetchPlatformIncome(),
      ]);
      if (dealsRes.data) setDeals(dealsRes.data);
      if (incomeRes.error) {
        setMessage({
          type: "error",
          text: incomeRes.error.message || "Income could not be loaded. Run database/schemas/platform-income.sql in Supabase once.",
        });
        setIncome([]);
      } else {
        setIncome(incomeRes.data || []);
      }
    } catch (err) {
      setMessage({ type: "error", text: err.message || "Could not load economy data." });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadEconomy();
  }, []);

  const totalIncome = income.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);

  const handleAddIncome = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const result = await addPlatformIncome({ amount, receivedOn, note });
      if (!result.success) {
        throw result.error || new Error("Could not save this income.");
      }
      setAmount("");
      setNote("");
      setReceivedOn(todayInputValue());
      setMessage({ type: "success", text: "Income added." });
      await loadEconomy();
    } catch (err) {
      const missingTable = /platform_income|schema cache|does not exist/i.test(err.message || "");
      setMessage({
        type: "error",
        text: missingTable
          ? "The income table is not in the database yet. Run database/schemas/platform-income.sql in the Supabase SQL editor, then try again."
          : err.message || "Could not save this income.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-page-container">
      <AdminHeader
        title="Economy"
        subtitle="Record money received and follow company income over time."
        onToggleMobileMenu={onToggleMobileMenu}
      />

      {message && (
        <div
          className={`admin-alert ${message.type === "success" ? "admin-alert-success" : "admin-alert-error"}`}
          role="alert"
        >
          {message.text}
          <button type="button" className="admin-alert-close" onClick={() => setMessage(null)}>
            ×
          </button>
        </div>
      )}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ backgroundColor: "#22577A15", color: "#22577A" }}>
            💰
          </div>
          <div className="stat-info">
            <span className="stat-label">Total income</span>
            <strong className="stat-value">{formatRupees(totalIncome)}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ backgroundColor: "#38A3A515", color: "#38A3A5" }}>
            📈
          </div>
          <div className="stat-info">
            <span className="stat-label">Entries</span>
            <strong className="stat-value">{income.length}</strong>
          </div>
        </div>
      </div>

      <section className="economy-panel">
        <div className="economy-panel-head">
          <div>
            <h2>Company income</h2>
            <p>Each dot is the money received on that day. Days with more than one entry are added together.</p>
          </div>
        </div>

        <form className="economy-income-form" onSubmit={handleAddIncome}>
          <label>
            Amount (₹)
            <input
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="e.g. 6000"
              required
            />
          </label>
          <label>
            Date received
            <input
              type="date"
              value={receivedOn}
              onChange={(event) => setReceivedOn(event.target.value)}
              required
            />
          </label>
          <label>
            Note
            <input
              type="text"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Optional, e.g. PG service fee"
            />
          </label>
          <button type="submit" className="action-btn edit-btn" disabled={saving}>
            {saving ? "Saving..." : "Add income"}
          </button>
        </form>

        <div className="economy-chart-card">
          {isLoading ? <p className="economy-chart-empty">Loading income...</p> : <IncomeChart entries={income} />}
        </div>
      </section>

      <div className="table-container">
        {isLoading ? (
          <p className="no-data-msg">Loading economy deals...</p>
        ) : deals.length === 0 ? (
          <p className="no-data-msg">No active economy deals or packages registered yet.</p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Deal Title</th>
                <th>Category</th>
                <th>Price / Value</th>
                <th>Status</th>
                <th>Created At</th>
              </tr>
            </thead>
            <tbody>
              {deals.map((deal) => (
                <tr key={deal.id}>
                  <td data-label="Deal Title">
                    <strong>{deal.title || "Special Deal"}</strong>
                  </td>
                  <td data-label="Category">{deal.category || "General"}</td>
                  <td data-label="Price / Value">
                    {deal.price ? `₹${Number(deal.price).toLocaleString("en-IN")}` : "Free"}
                  </td>
                  <td data-label="Status">
                    <span className="status-pill status-approved">{deal.status || "Active"}</span>
                  </td>
                  <td data-label="Created At">
                    {deal.created_at ? new Date(deal.created_at).toLocaleDateString("en-IN") : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export default AdminEconomyPage;
