import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  Menu,
  Plus,
  AlertTriangle,
  Building2,
  MessageSquare,
  Search,
  LayoutDashboard,
  Building,
  BedDouble,
  Hotel,
  User,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { ownerService } from "../../services/owner/index.js";
import { ROUTE_PATHS } from "../../routes/paths";

import OwnerSidebar from "../../components/owner/OwnerSidebar";
import OwnerStatCards from "../../components/owner/OwnerStatCards";
import OwnerPropertyCard from "../../components/owner/OwnerPropertyCard";
import RoomAvailabilityTable from "../../components/owner/RoomAvailabilityTable";
import OwnerEnquiryCard from "../../components/owner/OwnerEnquiryCard";
import OwnerProfileSection from "../../components/owner/OwnerProfileSection";
import OwnerHotelBookingsSection from "../../components/owner/OwnerHotelBookingsSection";
import FilterDropdown from "../../components/common/FilterDropdown";

export default function OwnerDashboardPage() {
  const { user, profile, refreshProfile, role, roleKind } = useAuth();
  const isAgent = role === "agent" || roleKind === "agent";
  const portalTitle = isAgent ? "Agent Portal" : "Owner Portal";
  const roleBadge = isAgent ? "Verified Agent" : "Property Owner";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeSection, setActiveSection] = useState("dashboard");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [dashboardData, setDashboardData] = useState({
    properties: [],
    enquiries: [],
    stats: {
      totalProperties: 0,
      totalRooms: 0,
      availableRooms: 0,
      occupiedRooms: 0,
      totalEnquiries: 0,
    },
  });

  // Enquiries filter & search state
  const [enquirySearch, setEnquirySearch] = useState("");
  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState("all");

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setError(null);

    const { data, error: fetchErr } = await ownerService.fetchOwnerDashboardData(user.id);
    if (fetchErr) {
      setError(fetchErr.message || "Failed to load owner dashboard.");
    } else if (data) {
      setDashboardData(data);
    }
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle property availability quick toggle
  const handleTogglePropertyAvailability = async (buildingId, newStatus) => {
    const { success, error: err } = await ownerService.updatePropertyAvailability(
      buildingId,
      user.id,
      newStatus
    );
    if (!success) {
      alert(err?.message || "Failed to update property status.");
    } else {
      loadData();
    }
  };

  // Handle room availability toggle
  const handleToggleRoomStatus = async (roomId, buildingId, currentAvailable) => {
    const { success, error: err } = await ownerService.toggleRoomStatus(
      roomId,
      buildingId,
      currentAvailable
    );
    if (!success) {
      alert(err?.message || "Failed to update room status.");
    } else {
      loadData();
    }
  };

  // Handle property deletion
  const handleDeleteProperty = async (buildingId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this property? This will permanently remove all associated rooms and details."
    );
    if (!confirmed) return;

    const { success, error: err } = await ownerService.deleteOwnerProperty(
      buildingId,
      user.id
    );
    if (!success) {
      alert(err?.message || "Failed to delete property.");
    } else {
      loadData();
    }
  };

  // Handle enquiry status update
  const handleUpdateEnquiryStatus = async (enquiryId, newStatus) => {
    const { success, error: err } = await ownerService.updateOwnerEnquiryStatus(
      enquiryId,
      user.id,
      newStatus
    );
    if (!success) {
      alert(err?.message || "Failed to update enquiry status.");
    } else {
      loadData();
    }
  };

  // Handle owner profile update
  const handleUpdateProfile = async ({ full_name, phone }) => {
    const { success, error: err } = await ownerService.updateOwnerProfile({
      userId: user.id,
      full_name,
      phone,
    });
    if (!success) {
      throw err || new Error("Failed to update profile.");
    }
    if (refreshProfile) {
      await refreshProfile();
    }
    loadData();
  };

  // Count pending enquiries
  const pendingEnquiriesCount = useMemo(() => {
    return dashboardData.enquiries.filter((e) => e.status === "pending").length;
  }, [dashboardData.enquiries]);

  // Filtered enquiries list
  const filteredEnquiries = useMemo(() => {
    return dashboardData.enquiries.filter((enq) => {
      // Status filter
      if (enquiryStatusFilter !== "all" && enq.status !== enquiryStatusFilter) {
        return false;
      }
      // Text search
      if (enquirySearch.trim()) {
        const query = enquirySearch.toLowerCase();
        const renterName = (enq.renter?.full_name || "").toLowerCase();
        const renterPhone = (enq.renter?.phone || "").toLowerCase();
        const propName = (enq.property?.name || "").toLowerCase();
        const msg = (enq.message || "").toLowerCase();
        return (
          renterName.includes(query) ||
          renterPhone.includes(query) ||
          propName.includes(query) ||
          msg.includes(query)
        );
      }
      return true;
    });
  }, [dashboardData.enquiries, enquiryStatusFilter, enquirySearch]);

  const ownerName = profile?.full_name || user?.user_metadata?.full_name || "Owner";

  const jumpToSection = (sectionId) => {
    setActiveSection(sectionId);
    const elem = document.getElementById(sectionId);
    if (elem) {
      elem.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="owner-dashboard-layout">
      <OwnerSidebar
        activeSection={activeSection}
        setActiveSection={setActiveSection}
        pendingEnquiriesCount={pendingEnquiriesCount}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      <div className="owner-main-content">
        <header className="owner-topbar">
          <div className="owner-topbar-left">
            <button
              type="button"
              className="owner-menu-toggle"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Open sidebar menu"
            >
              <Menu size={20} />
            </button>
            <div className="owner-topbar-title">
              <h1>{portalTitle}</h1>
              <p>Welcome back, {ownerName} • {roleBadge}</p>
            </div>
          </div>

          <div className="owner-topbar-right">
            <Link to={ROUTE_PATHS.LIST_PROPERTY} className="owner-add-prop-btn owner-topbar-add-btn">
              <Plus size={16} />
              <span>List New Property</span>
            </Link>
          </div>
        </header>

        {/* Mobile Quick Section Tabs */}
        <nav className="owner-mobile-tabs" aria-label="Quick section navigation">
          <button
            type="button"
            className={`owner-mobile-tab ${activeSection === "dashboard" ? "active" : ""}`}
            onClick={() => jumpToSection("dashboard")}
          >
            <LayoutDashboard size={14} />
            <span>Overview</span>
          </button>
          <button
            type="button"
            className={`owner-mobile-tab ${activeSection === "properties" ? "active" : ""}`}
            onClick={() => jumpToSection("properties")}
          >
            <Building size={14} />
            <span>Properties</span>
          </button>
          <button
            type="button"
            className={`owner-mobile-tab ${activeSection === "rooms" ? "active" : ""}`}
            onClick={() => jumpToSection("rooms")}
          >
            <BedDouble size={14} />
            <span>Rooms</span>
          </button>
          <button
            type="button"
            className={`owner-mobile-tab ${activeSection === "hotel-bookings" ? "active" : ""}`}
            onClick={() => jumpToSection("hotel-bookings")}
          >
            <Hotel size={14} />
            <span>Bookings</span>
          </button>
          <button
            type="button"
            className={`owner-mobile-tab ${activeSection === "enquiries" ? "active" : ""}`}
            onClick={() => jumpToSection("enquiries")}
          >
            <MessageSquare size={14} />
            <span>Enquiries{pendingEnquiriesCount > 0 ? ` (${pendingEnquiriesCount})` : ""}</span>
          </button>
          <button
            type="button"
            className={`owner-mobile-tab ${activeSection === "profile" ? "active" : ""}`}
            onClick={() => jumpToSection("profile")}
          >
            <User size={14} />
            <span>Profile</span>
          </button>
        </nav>

        <main className="owner-dashboard-content">
          {error && (
            <div className="owner-error-banner" role="alert">
              <AlertTriangle size={18} />
              <span>{error}</span>
            </div>
          )}

          {/* Section: Dashboard Overview */}
          <section id="dashboard" className="owner-section-block">
            <div className="owner-welcome-banner">
              <div className="owner-welcome-text">
                <h2>Welcome, {ownerName}!</h2>
                <p>Manage your listings, room occupancy, and incoming renter enquiries.</p>
              </div>
              <Link to={ROUTE_PATHS.LIST_PROPERTY} className="owner-add-prop-btn">
                <Plus size={16} />
                <span>Add Property</span>
              </Link>
            </div>

            <OwnerStatCards
              totalProperties={dashboardData.stats.totalProperties}
              totalRooms={dashboardData.stats.totalRooms}
              availableRooms={dashboardData.stats.availableRooms}
              occupiedRooms={dashboardData.stats.occupiedRooms}
            />
          </section>

          {/* Section: My Properties */}
          <section id="properties" className="owner-section-block">
            <div className="owner-section-header">
              <div>
                <h2>My Properties</h2>
                <p>All active, pending, or occupied properties you have listed.</p>
              </div>
              <Link to={ROUTE_PATHS.LIST_PROPERTY} className="owner-action-btn edit" style={{ flex: "0 0 auto", padding: "8px 14px" }}>
                + Add Property
              </Link>
            </div>

            {loading ? (
              <div style={{ padding: "40px", textAlign: "center", color: "var(--rd-muted, #3a6f86)" }}>
                Loading properties...
              </div>
            ) : dashboardData.properties.length === 0 ? (
              <div className="owner-empty-card">
                <div className="owner-empty-icon">
                  <Building2 size={36} />
                </div>
                <h3>No Properties Listed Yet</h3>
                <p>Start by listing your PG, Flat, Hotel, or Commercial space to begin receiving bookings.</p>
                <Link to={ROUTE_PATHS.LIST_PROPERTY} className="owner-add-prop-btn owner-empty-cta">
                  <Plus size={16} />
                  <span>List Your First Property</span>
                </Link>
              </div>
            ) : (
              <div className="owner-property-grid">
                {dashboardData.properties.map((property) => (
                  <OwnerPropertyCard
                    key={property.id}
                    property={property}
                    onToggleStatus={handleTogglePropertyAvailability}
                    onDelete={handleDeleteProperty}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Section: Room Availability */}
          <section id="rooms" className="owner-section-block">
            <div className="owner-section-header">
              <div>
                <h2>Room & Bed Availability</h2>
                <p>Toggle individual rooms between Available and Occupied in real-time.</p>
              </div>
            </div>

            <RoomAvailabilityTable
              properties={dashboardData.properties}
              onToggleRoom={handleToggleRoomStatus}
            />
          </section>

          {/* Section: Hotel Bookings */}
          {user?.id && <OwnerHotelBookingsSection ownerId={user.id} />}

          {/* Section: Enquiries */}
          <section id="enquiries" className="owner-section-block">
            <div className="owner-section-header">
              <div>
                <h2>Renter Enquiries ({dashboardData.enquiries.length})</h2>
                <p>Direct contact requests from prospective tenants.</p>
              </div>

              <div className="owner-enquiries-controls">
                <div className="owner-search-wrap">
                  <Search size={15} className="owner-search-icon" />
                  <input
                    type="text"
                    className="owner-search-input"
                    placeholder="Search name, phone..."
                    value={enquirySearch}
                    onChange={(e) => setEnquirySearch(e.target.value)}
                  />
                </div>

                <FilterDropdown
                  className="owner-filter-dropdown"
                  value={enquiryStatusFilter}
                  onChange={setEnquiryStatusFilter}
                  ariaLabel="Filter enquiries by status"
                  options={[
                    { value: "all", label: "All Statuses" },
                    { value: "pending", label: "Pending" },
                    { value: "accepted", label: "Accepted" },
                    { value: "contacted", label: "Contacted" },
                    { value: "rejected", label: "Rejected" },
                  ]}
                />
              </div>
            </div>

            {loading ? (
              <div style={{ padding: "40px", textAlign: "center", color: "var(--rd-muted, #3a6f86)" }}>
                Loading enquiries...
              </div>
            ) : filteredEnquiries.length === 0 ? (
              <div className="owner-empty-card">
                <div className="owner-empty-icon">
                  <MessageSquare size={32} />
                </div>
                <h3>No Enquiries Found</h3>
                <p>
                  {enquirySearch || enquiryStatusFilter !== "all"
                    ? "Try adjusting your search or filter."
                    : "When prospective renters enquire about your listings, they will appear here."}
                </p>
              </div>
            ) : (
              <div className="owner-enquiries-list">
                {filteredEnquiries.map((enquiry) => (
                  <OwnerEnquiryCard
                    key={enquiry.id}
                    enquiry={enquiry}
                    onUpdateStatus={handleUpdateEnquiryStatus}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Section: Profile */}
          <section id="profile" className="owner-section-block">
            <div className="owner-section-header">
              <div>
                <h2>Owner Profile & Contact Details</h2>
                <p>Update your contact phone number to sync across your listings.</p>
              </div>
            </div>

            <OwnerProfileSection
              profile={profile}
              propertiesCount={dashboardData.properties.length}
              onUpdateProfile={handleUpdateProfile}
            />
          </section>
        </main>
      </div>
    </div>
  );
}
