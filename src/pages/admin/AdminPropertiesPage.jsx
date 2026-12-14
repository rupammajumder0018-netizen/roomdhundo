import React, { useState, useEffect, useCallback } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import AdminHeader from "../../components/admin/AdminHeader.jsx";
import AdminPropertyTable from "../../components/admin/AdminPropertyTable.jsx";
import FilterDropdown from "../../components/common/FilterDropdown.jsx";
import {
  fetchAdminProperties,
  updatePropertyVerificationStatus,
  deleteAdminProperty,
  toggleAdminPropertyOccupancy,
} from "../../services/admin/adminService.js";

export function AdminPropertiesPage() {
  const { onToggleMobileMenu } = useOutletContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlVerification = searchParams.get("verification") || "all";

  const [properties, setProperties] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [verificationFilter, setVerificationFilter] = useState(urlVerification);
  const [typeFilter, setTypeFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [actionMessage, setActionMessage] = useState(null);

  useEffect(() => {
    const nextVerif = searchParams.get("verification") || "all";
    setVerificationFilter(nextVerif);
  }, [searchParams]);

  const loadProperties = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetchAdminProperties({
        verificationFilter,
        typeFilter,
        searchQuery,
      });
      if (res.data) setProperties(res.data);
    } catch (err) {
      console.warn("[Roomdhundo] Error loading admin properties:", err);
    } finally {
      setIsLoading(false);
    }
  }, [verificationFilter, typeFilter, searchQuery]);

  useEffect(() => {
    loadProperties();
  }, [loadProperties]);

  const handleApprove = async (id) => {
    const res = await updatePropertyVerificationStatus(id, "approved");
    if (res.success) {
      setActionMessage({ type: "success", text: "Property approved successfully." });
      loadProperties();
    } else {
      setActionMessage({ type: "error", text: res.error?.message || "Failed to approve property." });
    }
  };

  const handleReject = async (id) => {
    const res = await updatePropertyVerificationStatus(id, "rejected");
    if (res.success) {
      setActionMessage({ type: "success", text: "Property listing rejected." });
      loadProperties();
    } else {
      setActionMessage({ type: "error", text: res.error?.message || "Failed to reject property." });
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Are you sure you want to delete "${name || "this property"}"? This cannot be undone.`)) return;
    const res = await deleteAdminProperty(id);
    if (res.success) {
      setActionMessage({ type: "success", text: "Property deleted permanently." });
      loadProperties();
    } else {
      setActionMessage({ type: "error", text: res.error?.message || "Failed to delete property." });
    }
  };

  const handleToggleOccupancy = async (id, currentOccupied) => {
    const res = await toggleAdminPropertyOccupancy(id, currentOccupied);
    if (res.success) {
      setActionMessage({
        type: "success",
        text: res.isOccupied
          ? "Availability toggled OFF — property marked as Occupied (unavailable on user side)."
          : "Availability toggled ON — property marked as Available.",
      });
      loadProperties();
    } else {
      setActionMessage({
        type: "error",
        text: res.error?.message || "Failed to update property occupancy status.",
      });
    }
  };

  return (
    <div className="admin-page-container">
      <AdminHeader
        title="Properties"
        subtitle="Review, moderate, approve, or reject accommodation listings on Pg Dhundo."
        onToggleMobileMenu={onToggleMobileMenu}
      />

      {actionMessage && (
        <div
          className={`admin-alert ${
            actionMessage.type === "success" ? "admin-alert-success" : "admin-alert-error"
          }`}
          role="alert"
        >
          {actionMessage.text}
          <button
            type="button"
            className="admin-alert-close"
            onClick={() => setActionMessage(null)}
          >
            ×
          </button>
        </div>
      )}

      {/* Filter Row */}
      <div className="admin-filter-bar">
        <div className="admin-search-wrap">
          <input
            type="text"
            className="admin-input"
            placeholder="Search property name or location..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="admin-filters-wrap">
          <FilterDropdown
            className="admin-filter-dropdown"
            value={verificationFilter}
            onChange={(val) => {
              setVerificationFilter(val);
              setSearchParams(val === "all" ? {} : { verification: val });
            }}
            ariaLabel="Filter by verification status"
            options={[
              { value: "all", label: "All Verification Statuses" },
              { value: "live", label: "Live / Approved" },
              { value: "pending", label: "Pending Review" },
              { value: "rejected", label: "Rejected" },
            ]}
          />

          <FilterDropdown
            className="admin-filter-dropdown"
            value={typeFilter}
            onChange={setTypeFilter}
            ariaLabel="Filter by property category or type"
            options={[{ value: "all", label: "All Categories & Types" }]}
            groups={[
              {
                label: "PG & Hostels",
                options: [
                  { value: "PG", label: "PG" },
                  { value: "Only Boys PG", label: "Only Boys PG" },
                  { value: "Only Girls PG", label: "Only Girls PG" },
                  { value: "Boys Hostel", label: "Boys Hostel" },
                  { value: "Girls Hostel", label: "Girls Hostel" },
                  { value: "Co-living PG", label: "Co-living PG" },
                  { value: "Student Mess", label: "Student Mess" },
                ],
              },
              {
                label: "Hotels & Stays",
                options: [
                  { value: "Hotel", label: "Hotel" },
                  { value: "Resort", label: "Resort" },
                  { value: "Guest House", label: "Guest House" },
                  { value: "Lodge", label: "Lodge" },
                  { value: "Homestay", label: "Homestay" },
                ],
              },
              {
                label: "Flats & Rentals",
                options: [
                  { value: "Flat", label: "Flat" },
                  { value: "Apartment", label: "Apartment" },
                  { value: "Independent Room", label: "Independent Room" },
                  { value: "Independent House", label: "Independent House" },
                  { value: "Studio Apartment", label: "Studio Apartment" },
                ],
              },
              {
                label: "Event Spaces",
                options: [
                  { value: "Banquet Hall", label: "Banquet Hall" },
                  { value: "Party Hall", label: "Party Hall" },
                  { value: "Wedding Venue", label: "Wedding Venue" },
                  { value: "Conference Hall", label: "Conference Hall" },
                  { value: "Meeting Hall", label: "Meeting Hall" },
                ],
              },
              {
                label: "Commercial",
                options: [
                  { value: "Retail Shop", label: "Retail Shop" },
                  { value: "Showroom", label: "Showroom" },
                  { value: "Office Space", label: "Office Space" },
                  { value: "Coworking Space", label: "Coworking Space" },
                  { value: "Warehouse", label: "Warehouse" },
                  { value: "Godown", label: "Godown" },
                  { value: "Restaurant Space", label: "Restaurant Space" },
                  { value: "Industrial Space", label: "Industrial Space" },
                  { value: "Commercial Building", label: "Commercial Building" },
                ],
              },
            ]}
          />

          <Link
            to="/admin/properties/new"
            className="action-btn approve-btn"
            style={{ textDecoration: "none", display: "inline-flex", gap: "6px", alignItems: "center", whiteSpace: "nowrap" }}
          >
            <span>+</span> Add New Property
          </Link>
        </div>
      </div>

      {/* Properties Table */}
      <AdminPropertyTable
        properties={properties}
        onApprove={handleApprove}
        onReject={handleReject}
        onDelete={handleDelete}
        onToggleOccupancy={handleToggleOccupancy}
        isLoading={isLoading}
      />
    </div>
  );
}

export default AdminPropertiesPage;
