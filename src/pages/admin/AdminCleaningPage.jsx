import React, { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import AdminHeader from "../../components/admin/AdminHeader.jsx";
import {
  CLEANING_SERVICES,
  fetchAdminCleaningRequests,
  formatRupees,
  updateAdminCleaningStatus,
} from "../../services/cleaning/index.js";

const SERVICE_LABELS = Object.fromEntries(
  CLEANING_SERVICES.map((service) => [service.id, service.name])
);

export function AdminCleaningPage() {
  const { onToggleMobileMenu } = useOutletContext();
  const [requests, setRequests] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [message, setMessage] = useState(null);

  const loadRequests = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetchAdminCleaningRequests(statusFilter);
      if (res.error) {
        const missing = /cleaning_requests|schema cache|does not exist/i.test(res.error.message || "");
        setMessage({
          type: "error",
          text: missing
            ? "The cleaning table is not in the database yet. Run database/schemas/cleaning-requests.sql in the Supabase SQL editor."
            : res.error.message || "Could not load cleaning requests.",
        });
        setRequests([]);
      } else {
        setRequests(res.data || []);
      }
    } catch (err) {
      setMessage({ type: "error", text: err.message || "Could not load cleaning requests." });
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleStatus = async (requestId, status) => {
    const res = await updateAdminCleaningStatus(requestId, status);
    if (res.success) {
      setMessage({ type: "success", text: `Request marked ${status}.` });
      loadRequests();
    } else {
      setMessage({ type: "error", text: res.error?.message || "Could not update this request." });
    }
  };

  return (
    <div className="admin-page-container">
      <AdminHeader
        title="Cleaning enquiries"
        subtitle="Five cleaning services. A request stays on hold until you approve it. The customer pays ₹100 in advance on WhatsApp."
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

      <div className="admin-filter-bar">
        <div className="admin-filters-wrap">
          <select
            className="admin-select"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter cleaning requests"
          >
            <option value="all">All requests</option>
            <option value="pending">On hold</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      <div className="table-container">
        {isLoading ? (
          <p className="no-data-msg">Loading cleaning requests...</p>
        ) : requests.length === 0 ? (
          <p className="no-data-msg">No cleaning requests yet.</p>
        ) : (
          <table className="admin-table cleaning-admin-table">
            <thead>
              <tr>
                <th>Service</th>
                <th>Price</th>
                <th>When</th>
                <th>Location</th>
                <th>Mobile</th>
                <th>Request</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((row) => (
                <tr key={row.id}>
                  <td data-label="Service">
                    <strong>{SERVICE_LABELS[row.service] || row.service}</strong>
                    {row.service === "house_cleaning" && (
                      <div>{row.room_count} room{Number(row.room_count) === 1 ? "" : "s"}</div>
                    )}
                  </td>
                  <td data-label="Price">
                    {formatRupees(row.amount)}
                    <div>Advance {formatRupees(row.advance_amount || 100)}</div>
                  </td>
                  <td data-label="When">
                    {row.slot_date}
                    <br />
                    {row.slot_label}
                  </td>
                  <td data-label="Location">{row.location}</td>
                  <td data-label="Mobile">{row.phone}</td>
                  <td data-label="Request">{row.note || "—"}</td>
                  <td data-label="Status">
                    <span className="status-pill">{row.status === "pending" ? "On hold" : row.status}</span>
                  </td>
                  <td data-label="Action">
                    <div className="table-actions">
                      <button
                        type="button"
                        className="action-btn edit-btn"
                        onClick={() => handleStatus(row.id, "approved")}
                        disabled={row.status === "approved"}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="action-btn delete-btn"
                        onClick={() => handleStatus(row.id, "rejected")}
                        disabled={row.status === "rejected"}
                      >
                        Reject
                      </button>
                    </div>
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

export default AdminCleaningPage;
