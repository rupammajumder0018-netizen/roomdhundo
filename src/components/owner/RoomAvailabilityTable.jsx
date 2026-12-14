import React, { useState, useMemo } from "react";
import {
  occupancyOptionsFromRoom,
  roomBedCapacity,
  roomAvailableBeds,
  roomOccupiedBeds,
} from "../../services/properties/index.js";
import FilterDropdown from "../common/FilterDropdown.jsx";

function formatMoney(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN")}`;
}

export default function RoomAvailabilityTable({
  properties = [],
  onToggleRoom,
}) {
  const [selectedPropertyId, setSelectedPropertyId] = useState("all");

  // Flatten all rooms with property info
  const allRooms = useMemo(() => {
    const list = [];
    properties.forEach((prop) => {
      if (Array.isArray(prop.room_types)) {
        prop.room_types.forEach((room) => {
          list.push({
            ...room,
            propertyName: prop.name,
            propertyCategory: prop.category,
            buildingId: prop.id,
          });
        });
      }
    });
    return list;
  }, [properties]);

  const filteredRooms = useMemo(() => {
    if (selectedPropertyId === "all") return allRooms;
    return allRooms.filter((r) => r.buildingId === selectedPropertyId);
  }, [allRooms, selectedPropertyId]);

  return (
    <div className="room-table-container">
      <div className="room-table-filter-bar">
        <strong>Manage Room & Bed Availability</strong>
        <FilterDropdown
          className="room-table-filter-dropdown"
          value={selectedPropertyId}
          onChange={setSelectedPropertyId}
          ariaLabel="Filter rooms by property"
          options={[
            { value: "all", label: `All Properties (${allRooms.length} rooms)` },
            ...properties.map((p) => ({ value: p.id, label: p.name })),
          ]}
        />
      </div>

      <div style={{ overflowX: "auto" }}>
        <table className="room-avail-table">
          <thead>
            <tr>
              <th>Property</th>
              <th>Room Type</th>
              <th>Beds & Capacity</th>
              <th>Occupancy Pricing</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredRooms.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: "center", padding: "32px", color: "var(--rd-muted, #3a6f86)" }}>
                  No rooms found for this selection.
                </td>
              </tr>
            ) : (
              filteredRooms.map((room) => {
                const availBeds = roomAvailableBeds(room);
                const capBeds = roomBedCapacity(room);
                const occBeds = roomOccupiedBeds(room);
                const isAvail = availBeds > 0;
                const options = occupancyOptionsFromRoom(room);
                const roomName = room.room_details?.room_name || room.room_type || room.name || "Room";

                return (
                  <tr key={room.id}>
                    <td data-label="Property">
                      <strong>{room.propertyName}</strong>
                    </td>
                    <td data-label="Room Type">
                      <div className="room-table-name">{roomName}</div>
                      {room.room_details?.sharing_type && (
                        <small className="room-table-sub">{room.room_details.sharing_type}</small>
                      )}
                    </td>
                    <td data-label="Capacity">
                      <div>
                        <strong>{availBeds} of {capBeds} Available</strong>
                      </div>
                      <small style={{ color: occBeds > 0 ? "#dc2626" : "var(--rd-muted, #3a6f86)" }}>
                        {occBeds} bed{occBeds === 1 ? "" : "s"} occupied
                      </small>
                    </td>
                    <td data-label="Pricing">
                      {options.length > 0 ? (
                        <div className="room-table-pricing-list">
                          {options.map((opt) => (
                            <span key={opt.people}>
                              <strong>{opt.label}:</strong> {formatMoney(opt.rent)}/{opt.pricingType === "room" ? "room" : "person"}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span>{formatMoney(room.price_value || room.room_rent || room.daily_price || 0)}</span>
                      )}
                    </td>
                    <td data-label="Status">
                      <span className={`room-status-pill ${isAvail ? "available" : "occupied"}`}>
                        <span className="avail-dot" aria-hidden="true" />
                        <span>{isAvail ? `Available (${availBeds})` : "Occupied"}</span>
                      </span>
                    </td>
                    <td data-label="Toggle">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isAvail}
                        aria-label={`Toggle room ${roomName}: currently ${isAvail ? "Available" : "Occupied"}`}
                        className={`occupancy-switch-btn ${isAvail ? "is-on" : "is-off"}`}
                        onClick={() => onToggleRoom(room.id, room.buildingId, room.available_rooms)}
                      >
                        <span className="occupancy-switch-track" aria-hidden="true">
                          <span className="occupancy-switch-thumb" />
                        </span>
                        <span className="occupancy-switch-label">
                          {isAvail ? "Available" : "Occupied"}
                        </span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
