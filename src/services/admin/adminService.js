/**
 * Roomdhundo — Admin & Agent Operations Service
 * Centralized service module for platform moderation, statistics, user directory,
 * agent applications, enquiries, and reviews.
 */

import { supabase } from "../supabase/client.js";
import { executeSafeMutation } from "../supabase/mutationHelpers.js";

/**
 * Normalizes role string to standard account kinds.
 *
 * @param {string} role
 * @returns {string} 'admin' | 'owner' | 'agent' | 'agent_pending' | 'renter'
 */
export function normalizeAdminRole(role) {
  const value = String(role || "").trim().toLowerCase();
  if (value === "admin" || value === "administrator" || value === "super_admin") {
    return "admin";
  }
  if (value === "owner" || value === "landlord" || value === "property owner") {
    return "owner";
  }
  if (value === "agent") {
    return "agent";
  }
  if (value === "agent_pending") {
    return "agent_pending";
  }
  return "renter";
}

/**
 * Returns human-readable label for a role.
 *
 * @param {string} role
 * @returns {string}
 */
export function getAdminRoleLabel(role) {
  const kind = normalizeAdminRole(role);
  switch (kind) {
    case "admin":
      return "Admin";
    case "owner":
      return "Owner";
    case "agent":
      return "Agent";
    case "agent_pending":
      return "Pending Agent";
    default:
      return "Renter";
  }
}

/**
 * Computes property display status matching legacy admin.js:1123-1129.
 *
 * @param {Object} property
 * @returns {"Pending review" | "Rejected" | "Archived" | "Live"}
 */
export function propertyDisplayStatus(property) {
  const status = String(property?.status || "").trim().toLowerCase();
  const listing = String(property?.listing_status || "").trim().toLowerCase();
  const verification = String(property?.verification_status || "").trim().toLowerCase();

  if (status === "pending" || listing === "pending" || verification === "pending") return "Pending review";
  if (status === "rejected" || listing === "rejected" || verification === "rejected") return "Rejected";
  if (status === "archived" || listing === "archived") return "Archived";
  return "Live";
}

/**
 * Checks if a property is currently occupied / unavailable.
 *
 * @param {Object} property
 * @returns {boolean}
 */
export function isPropertyOccupied(property) {
  if (!property) return false;
  if (property.is_occupied === true || property.is_available === false) return true;
  if (String(property.availability || "").trim().toLowerCase() === "occupied") return true;

  const meta =
    property.hotel_meta && typeof property.hotel_meta === "object"
      ? property.hotel_meta
      : property.category_details && typeof property.category_details === "object"
      ? property.category_details
      : null;

  if (meta) {
    if (meta.is_occupied === true || meta.is_available === false) return true;
    if (String(meta.availability || "").trim().toLowerCase() === "occupied") return true;
  }

  if (Array.isArray(property.room_types) && property.room_types.length > 0) {
    const totalAvail = property.room_types.reduce((sum, rt) => {
      const roomStatus = String(rt.availability || "").trim().toLowerCase();
      if (roomStatus === "occupied" || roomStatus === "unavailable") return sum;
      return sum + Number(rt.available_rooms || 0);
    }, 0);
    return totalAvail <= 0;
  }
  return false;
}

/**
 * Fetches admin dashboard high-level statistics across properties, users, and applications.
 *
 * @returns {Promise<{ data: Object|null, error: Error|null }>}
 */
export async function fetchAdminDashboardStats() {
  if (!supabase) {
    return {
      data: null,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  try {
    const [buildingsRes, profilesRes, reviewsRes, enquiriesRes, agentsRes] = await Promise.all([
      supabase.from("buildings").select("id, status"),
      supabase.from("profiles").select("id, role"),
      supabase.from("reviews").select("id"),
      supabase.from("enquiries").select("id, status"),
      supabase.from("agent_applications").select("id, status"),
    ]);

    const buildings = buildingsRes.data || [];
    const profiles = profilesRes.data || [];
    const reviews = reviewsRes.data || [];
    const enquiries = enquiriesRes.data || [];
    const agents = agentsRes.data || [];

    const totalProperties = buildings.length;
    const verifiedProperties = buildings.filter((b) => {
      const v = String(b.status || b.verification_status || "").toLowerCase();
      return v === "approved" || v === "verified";
    }).length;
    const pendingProperties = buildings.filter((b) => {
      const status = propertyDisplayStatus(b);
      return status === "Pending review";
    }).length;

    const totalUsers = profiles.filter((p) => normalizeAdminRole(p.role) === "renter").length;
    const totalOwners = profiles.filter((p) => normalizeAdminRole(p.role) === "owner").length;
    const pendingOwners = profiles.filter(
      (p) =>
        normalizeAdminRole(p.role) === "owner" &&
        String(p.owner_approval_status || "pending").toLowerCase() === "pending"
    ).length;
    const approvedOwners = profiles.filter(
      (p) =>
        normalizeAdminRole(p.role) === "owner" &&
        String(p.owner_approval_status || "").toLowerCase() === "approved"
    ).length;
    const totalAgents = profiles.filter((p) => normalizeAdminRole(p.role) === "agent").length;

    const pendingAgents = agents.filter((a) => String(a.status || "").toLowerCase() === "pending").length;
    const approvedAgents = agents.filter((a) => String(a.status || "").toLowerCase() === "approved").length;

    return {
      data: {
        totalProperties,
        verifiedProperties,
        pendingProperties,
        totalUsers,
        totalOwners,
        pendingOwners,
        approvedOwners,
        totalAgents,
        pendingAgents,
        approvedAgents,
        totalEnquiries: enquiries.length,
        totalReviews: reviews.length,
      },
      error: null,
    };
  } catch (err) {
    return { data: null, error: err };
  }
}

/**
 * Fetches properties for admin review and moderation.
 *
 * @param {Object} [options]
 * @param {string} [options.verificationFilter] 'all' | 'live' | 'pending' | 'rejected'
 * @param {string} [options.typeFilter] Property type ('all', 'PG', 'Room', 'Hotel', 'Flat')
 * @param {string} [options.searchQuery]
 * @returns {Promise<{ data: Array<Object>|null, error: Error|null }>}
 */
export async function fetchAdminProperties(options = {}) {
  if (!supabase) {
    return {
      data: null,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  let query = supabase
    .from("buildings")
    .select("*, room_types(*), reviews(*)")
    .order("created_at", { ascending: false });

  if (options.typeFilter && options.typeFilter !== "all") {
    query = query.eq("type", options.typeFilter);
  }

  const { data, error } = await query;
  if (error) return { data: null, error };

  let list = data || [];

  // Filter client-side by moderation status
  if (options.verificationFilter && options.verificationFilter !== "all") {
    const vf = options.verificationFilter.toLowerCase();
    list = list.filter((b) => {
      const status = propertyDisplayStatus(b).toLowerCase();
      if (vf === "live") return status === "live";
      if (vf === "pending") return status === "pending review";
      if (vf === "rejected") return status === "rejected";
      return true;
    });
  }

  // Filter client-side by search query
  if (options.searchQuery && options.searchQuery.trim()) {
    const q = options.searchQuery.trim().toLowerCase();
    list = list.filter(
      (b) =>
        String(b.name || "").toLowerCase().includes(q) ||
        String(b.location || "").toLowerCase().includes(q)
    );
  }

  return { data: list, error: null };
}

/**
 * Approves or rejects a property listing.
 *
 * @param {string} propertyId
 * @param {"approved" | "rejected"} action
 * @returns {Promise<{ success: boolean, error: Error|null }>}
 */
export async function updatePropertyVerificationStatus(propertyId, action) {
  if (!propertyId) {
    return { success: false, error: new Error("Property ID is required.") };
  }

  const normalized = String(action || "").toLowerCase();
  if (normalized !== "approved" && normalized !== "rejected") {
    return {
      success: false,
      error: new Error("Action must be either 'approved' or 'rejected'."),
    };
  }

  if (!supabase) {
    return {
      success: false,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  // Update only columns that actually exist in the live schema ('status')
  const { error } = await supabase
    .from("buildings")
    .update({
      status: normalized,
    })
    .eq("id", propertyId);

  return { success: !error, error };
}

/**
 * Toggles a property's occupied / unavailable status.
 * Updates all rooms of the building and the building itself.
 *
 * @param {string} propertyId
 * @param {boolean} currentOccupied
 * @returns {Promise<{ success: boolean, isOccupied: boolean, error: Error|null }>}
 */
export async function toggleAdminPropertyOccupancy(propertyId, currentOccupied) {
  if (!propertyId) {
    return { success: false, isOccupied: currentOccupied, error: new Error("Property ID is required.") };
  }

  if (!supabase) {
    return {
      success: false,
      isOccupied: currentOccupied,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const willBeOccupied = !currentOccupied;
  const targetAvailability = willBeOccupied ? "Occupied" : "Available";

  // 1. Fetch existing building metadata & rooms so we preserve room counts and merge flags safely
  const [{ data: existingBuilding }, { data: existingRooms }] = await Promise.all([
    supabase
      .from("buildings")
      .select("id, hotel_meta, category_details")
      .eq("id", propertyId)
      .maybeSingle(),
    supabase
      .from("room_types")
      .select("id, total_rooms, bed_capacity, room_people")
      .eq("building_id", propertyId),
  ]);

  // 2. Update room_types if any exist
  let roomError = null;
  if (Array.isArray(existingRooms) && existingRooms.length > 0) {
    for (const room of existingRooms) {
      const cap = Math.max(1, Number(room.total_rooms || room.bed_capacity || room.room_people || 1));
      const roomPayload = willBeOccupied
        ? {
            available_rooms: 0,
            availability: "Occupied",
            available_beds: 0,
            occupied_beds: cap,
          }
        : {
            available_rooms: cap,
            availability: "Available",
            available_beds: cap,
            occupied_beds: 0,
          };

      const { error } = await executeSafeMutation({
        client: supabase,
        table: "room_types",
        mode: "update",
        payload: roomPayload,
        applyFilters: (q) => q.eq("id", room.id),
        allowStripping: true,
      });

      if (error) {
        roomError = error;
      }
    }
  }

  // 3. Update building-level flags + JSON metadata fallback (always present in buildings table)
  const prevHotelMeta =
    existingBuilding?.hotel_meta && typeof existingBuilding.hotel_meta === "object"
      ? existingBuilding.hotel_meta
      : {};
  const prevCategoryDetails =
    existingBuilding?.category_details && typeof existingBuilding.category_details === "object"
      ? existingBuilding.category_details
      : {};

  const buildingPayload = {
    hotel_meta: {
      ...prevHotelMeta,
      is_occupied: willBeOccupied,
      is_available: !willBeOccupied,
      availability: targetAvailability,
    },
    category_details: {
      ...prevCategoryDetails,
      is_occupied: willBeOccupied,
      is_available: !willBeOccupied,
      availability: targetAvailability,
    },
    is_available: !willBeOccupied,
    is_occupied: willBeOccupied,
    availability: targetAvailability,
  };

  const { error: buildingError } = await executeSafeMutation({
    client: supabase,
    table: "buildings",
    mode: "update",
    payload: buildingPayload,
    applyFilters: (q) => q.eq("id", propertyId),
    allowStripping: true,
  });

  const finalError = roomError || buildingError || null;

  return {
    success: !finalError,
    isOccupied: willBeOccupied,
    error: finalError,
  };
}

/**
 * Deletes a property listing by ID.
 *
 * @param {string} propertyId
 * @returns {Promise<{ success: boolean, error: Error|null }>}
 */
export async function deleteAdminProperty(propertyId) {
  if (!propertyId) {
    return { success: false, error: new Error("Property ID is required.") };
  }

  if (!supabase) {
    return {
      success: false,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const { error } = await supabase.from("buildings").delete().eq("id", propertyId);
  return { success: !error, error };
}

/**
 * Loads one property and its rooms for the admin editor.
 * Admins can open any listing, including ones they did not create.
 *
 * @param {string} propertyId
 * @returns {Promise<{ data: Object|null, error: Error|null }>}
 */
export async function fetchAdminProperty(propertyId) {
  if (!propertyId) {
    return { data: null, error: new Error("Property ID is required.") };
  }
  if (!supabase) {
    return { data: null, error: new Error("[Roomdhundo] Supabase client is not configured.") };
  }

  const { data, error } = await supabase
    .from("buildings")
    .select("*, room_types(*)")
    .eq("id", propertyId)
    .maybeSingle();

  return { data, error };
}

function toInt(value, fallback = null) {
  if (value === "" || value == null) return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : fallback;
}

function adminRoomPayload(room) {
  const monthly = toInt(room.price_value ?? room.rent ?? room.room_rent, 0);
  const nightly = toInt(room.daily_price ?? room.nightlyRent, null);
  const people = Math.max(1, toInt(room.room_people ?? room.people, 1));
  const available = Math.max(0, toInt(room.available_rooms ?? room.available, 1));
  const total = toInt(
    room.totalRooms != null ? room.totalRooms : room.total_rooms,
    available
  );
  const images = Array.isArray(room.images) ? room.images : null;

  const availBeds = toInt(room.available_beds ?? room.available_rooms, available);
  const totalBeds = toInt(room.total_beds ?? room.total_rooms ?? room.bed_capacity, total);
  const occBeds = toInt(room.occupied_beds, Math.max(0, totalBeds - availBeds));
  const bedCap = toInt(room.bed_capacity ?? room.room_people, people);

  return {
    room_type: String(room.room_type || room.roomType || "Room").trim() || "Room",
    price_value: monthly,
    room_rent: monthly,
    daily_price: nightly,
    hourly_price: toInt(room.hourly_price ?? room.hourlyPrice, null),
    weekend_price: toInt(room.weekend_price ?? room.weekendPrice, null),
    extra_person_charge: toInt(room.extra_person_charge ?? room.extraPerson, null),
    room_people: people,
    max_guests: people,
    bed_capacity: bedCap,
    available_beds: availBeds,
    total_beds: totalBeds,
    occupied_beds: occBeds,
    available_rooms: available,
    total_rooms: total,
    room_size: toInt(room.room_size ?? room.roomSize, null),
    adults: toInt(room.adults, null),
    children: toInt(room.children, null),
    availability: room.availability || (available > 0 ? "Available" : "Occupied"),
    room_details: room.room_details || room.details || {},
    ...(images ? { images } : {}),
  };
}

/**
 * Price shown in the admin properties table.
 * Uses monthly rents when they exist, otherwise the nightly rate.
 */
export function adminPropertyPrice(property) {
  const rooms = Array.isArray(property?.room_types) ? property.room_types : [];
  const monthly = [];
  const nightly = [];

  rooms.forEach((room) => {
    const details = room?.room_details && typeof room.room_details === "object" ? room.room_details : {};
    const options = Array.isArray(details.occupancy_options) ? details.occupancy_options : [];
    options.forEach((option) => {
      const rent = Number(option?.rent);
      if (rent > 0) monthly.push(rent);
    });
    const price = Number(room?.price_value);
    if (price > 0) monthly.push(price);
    const night = Number(room?.daily_price);
    if (night > 0) nightly.push(night);
  });

  if (monthly.length) {
    return `₹${Math.min(...monthly).toLocaleString("en-IN")}`;
  }
  if (nightly.length) {
    return `₹${Math.min(...nightly).toLocaleString("en-IN")} / night`;
  }
  return "—";
}

/**
 * Updates a property and its rooms from the admin console.
 * Does not change who created the listing or its moderation status.
 *
 * @param {Object} params
 * @param {string} params.propertyId
 * @param {Object} params.buildingCore
 * @param {Array<Object>} params.roomTypeInputs
 * @returns {Promise<{ success: boolean, error: Error|null }>}
 */
export async function saveAdminProperty({ propertyId, buildingCore, roomTypeInputs = [] }) {
  const isNew = !propertyId || propertyId === "new";

  if (!buildingCore?.name || !buildingCore?.location) {
    return { success: false, error: new Error("Property name and location are required.") };
  }
  if (!roomTypeInputs.length) {
    return { success: false, error: new Error("At least one room is required.") };
  }
  if (!supabase) {
    return { success: false, error: new Error("[Roomdhundo] Supabase client is not configured.") };
  }

  let targetId = propertyId;

  if (isNew) {
    const payload = {
      ...buildingCore,
      owner_verified: true,
      owner_member_since: String(new Date().getFullYear()),
      status: buildingCore.status || "approved",
      verification_status: buildingCore.verification_status || "approved",
      listing_status: buildingCore.listing_status || "published",
    };

    const { data: inserted, error: insertError } = await executeSafeMutation({
      client: supabase,
      table: "buildings",
      mode: "insert",
      payload,
      allowStripping: true,
    });

    if (insertError) return { success: false, error: insertError };
    const insertedRow = Array.isArray(inserted) ? inserted[0] : inserted;
    if (!insertedRow?.id) {
      return { success: false, error: new Error("The property could not be created.") };
    }
    targetId = insertedRow.id;
  } else {
    const { data: updated, error: buildingError } = await executeSafeMutation({
      client: supabase,
      table: "buildings",
      mode: "update",
      payload: buildingCore,
      applyFilters: (query) => query.eq("id", propertyId),
      allowStripping: true,
    });

    if (buildingError) return { success: false, error: buildingError };
    if (!updated || (Array.isArray(updated) && updated.length === 0)) {
      return { success: false, error: new Error("The property could not be updated.") };
    }
  }

  const { data: existingRooms, error: roomsError } = await supabase
    .from("room_types")
    .select("id")
    .eq("building_id", targetId);

  if (roomsError) return { success: false, error: roomsError };

  const existingIds = (existingRooms || []).map((room) => String(room.id));
  const submittedIds = roomTypeInputs.filter((room) => room.id).map((room) => String(room.id));
  const removedIds = existingIds.filter((id) => !submittedIds.includes(id));

  for (const removedId of removedIds) {
    const { error } = await supabase
      .from("room_types")
      .delete()
      .eq("id", removedId)
      .eq("building_id", targetId);
    if (error) return { success: false, error };
  }

  for (const room of roomTypeInputs) {
    const payload = adminRoomPayload(room);
    if (room.id) {
      const { data, error } = await executeSafeMutation({
        client: supabase,
        table: "room_types",
        mode: "update",
        payload,
        applyFilters: (query) => query.eq("id", room.id).eq("building_id", targetId),
        allowStripping: true,
      });
      if (error) return { success: false, error };
      if (!data || (Array.isArray(data) && data.length === 0)) {
        return {
          success: false,
          error: new Error(`Could not update "${payload.room_type}". The room was not saved.`),
        };
      }
    } else {
      const { data, error } = await executeSafeMutation({
        client: supabase,
        table: "room_types",
        mode: "insert",
        payload: { building_id: targetId, ...payload },
        allowStripping: true,
      });
      if (error) return { success: false, error };
      if (!data) {
        return {
          success: false,
          error: new Error(`Could not add "${payload.room_type}".`),
        };
      }
    }
  }

  return { success: true, error: null, propertyId: targetId };
}

/**
 * Fetches user profiles with server-side pagination, role filtering, and search.
 *
 * @param {Object} [options]
 * @param {string} [options.roleFilter] 'all' | 'renter' | 'owner' | 'agent' | 'admin'
 * @param {string} [options.searchQuery]
 * @param {number} [options.page=1] 1-based page number
 * @param {number} [options.pageSize=25] Records per page
 * @returns {Promise<{ data: Array<Object>|null, count: number, page: number, pageSize: number, totalPages: number, error: Error|null }>}
 */
function applyProfileRoleFilter(query, roleFilter) {
  const rf = String(roleFilter || "all").toLowerCase();
  if (rf === "all") return query;
  if (rf === "renter") return query.in("role", ["user", "renter"]);
  if (rf === "owner") return query.in("role", ["owner", "landlord"]);
  if (rf === "agents_all") return query.in("role", ["agent", "agent_pending"]);
  if (rf === "agent") return query.eq("role", "agent");
  if (rf === "agent_pending") return query.eq("role", "agent_pending");
  if (rf === "admin") return query.in("role", ["admin", "administrator", "super_admin"]);
  return query.eq("role", rf);
}

async function countProfiles(roleFilter) {
  let query = supabase.from("profiles").select("id", { count: "exact", head: true });
  query = applyProfileRoleFilter(query, roleFilter);
  const { count, error } = await query;
  return { count: count ?? 0, error };
}

/**
 * Counts every profile row. Signup method is ignored, so email and Google
 * accounts are both included.
 *
 * @returns {Promise<{ data: Object|null, error: Error|null }>}
 */
export async function fetchAdminProfileTotals() {
  if (!supabase) {
    return {
      data: null,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const [total, renters, owners, agents, admins] = await Promise.all([
    countProfiles("all"),
    countProfiles("renter"),
    countProfiles("owner"),
    countProfiles("agents_all"),
    countProfiles("admin"),
  ]);

  const error = total.error || renters.error || owners.error || agents.error || admins.error;
  if (error) return { data: null, error };

  return {
    data: {
      total: total.count,
      renters: renters.count,
      owners: owners.count,
      agents: agents.count,
      admins: admins.count,
    },
    error: null,
  };
}

export async function fetchAdminProfiles(options = {}) {
  if (!supabase) {
    return {
      data: null,
      count: 0,
      page: 1,
      pageSize: 25,
      totalPages: 0,
      totals: null,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const page = Math.max(1, Number(options.page) || 1);
  const pageSize = Math.max(1, Math.min(100, Number(options.pageSize) || 25));
  const offset = (page - 1) * pageSize;

  let query = supabase
    .from("profiles")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false });

  query = applyProfileRoleFilter(query, options.roleFilter);

  if (options.searchQuery && options.searchQuery.trim()) {
    const q = options.searchQuery.trim().replace(/[%_]/g, "");
    if (q) {
      query = query.or(`full_name.ilike.%${q}%,name.ilike.%${q}%,email.ilike.%${q}%`);
    }
  }

  query = query.range(offset, offset + pageSize - 1);

  const [{ data, count, error }, totalsRes] = await Promise.all([
    query,
    fetchAdminProfileTotals(),
  ]);

  if (error) {
    return {
      data: null,
      count: 0,
      page,
      pageSize,
      totalPages: 0,
      totals: totalsRes.data,
      error,
    };
  }

  const totalCount = count != null ? count : (data || []).length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return {
    data: data || [],
    count: totalCount,
    page,
    pageSize,
    totalPages,
    totals: totalsRes.data,
    error: null,
  };
}

/**
 * Updates an owner's approval status in public.profiles.
 * Requires administrator role in Postgres RLS.
 *
 * @param {string} userId UUID of the owner
 * @param {'approved' | 'rejected' | 'pending'} status
 * @returns {Promise<{ success: boolean, error: Error|null }>}
 */
export async function updateOwnerApprovalStatus(userId, status) {
  if (!userId) {
    return { success: false, error: new Error("User ID is required.") };
  }

  const normalized = String(status || "").trim().toLowerCase();
  if (!["approved", "rejected", "pending"].includes(normalized)) {
    return {
      success: false,
      error: new Error("Status must be 'approved', 'rejected', or 'pending'."),
    };
  }

  if (!supabase) {
    return {
      success: false,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ owner_approval_status: normalized, updated_at: new Date().toISOString() })
    .eq("id", userId);

  return { success: !error, error };
}

/**
 * Fetches enquiries across properties for administrative oversight.
 *
 * @param {Object} [options]
 * @param {string} [options.statusFilter] 'all' | 'pending' | 'accepted' | 'rejected' | 'contacted'
 * @returns {Promise<{ data: Array<Object>|null, error: Error|null }>}
 */
export async function fetchAdminEnquiries(options = {}) {
  if (!supabase) {
    return {
      data: null,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  let query = supabase
    .from("enquiries")
    .select("*, buildings(name, location)")
    .order("created_at", { ascending: false });

  if (options.statusFilter && options.statusFilter !== "all") {
    query = query.eq("status", options.statusFilter.toLowerCase());
  }

  const { data, error } = await query;
  return { data: data || [], error };
}

/**
 * Updates an enquiry's status from the admin console.
 *
 * @param {string} enquiryId
 * @param {string} status 'pending' | 'accepted' | 'rejected' | 'contacted'
 * @returns {Promise<{ success: boolean, error: Error|null }>}
 */
export async function updateAdminEnquiryStatus(enquiryId, status) {
  if (!enquiryId) {
    return { success: false, error: new Error("Enquiry ID is required.") };
  }

  const validStatuses = ["pending", "accepted", "rejected", "contacted"];
  const safeStatus = String(status || "").trim().toLowerCase();
  if (!validStatuses.includes(safeStatus)) {
    return {
      success: false,
      error: new Error(`Invalid enquiry status: ${status}. Must be one of: ${validStatuses.join(", ")}`),
    };
  }

  if (!supabase) {
    return {
      success: false,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const { error } = await supabase
    .from("enquiries")
    .update({ status: safeStatus })
    .eq("id", enquiryId);

  return { success: !error, error };
}

/**
 * Fetches all reviews across properties.
 *
 * @returns {Promise<{ data: Array<Object>|null, error: Error|null }>}
 */
export async function fetchAdminReviews() {
  if (!supabase) {
    return {
      data: null,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const { data, error } = await supabase
    .from("reviews")
    .select("*, buildings(name, location)")
    .order("created_at", { ascending: false });

  return { data: data || [], error };
}

/**
 * Deletes a review from the administrative console.
 *
 * @param {string} reviewId
 * @returns {Promise<{ success: boolean, error: Error|null }>}
 */
export async function deleteAdminReview(reviewId) {
  if (!reviewId) {
    return { success: false, error: new Error("Review ID is required.") };
  }

  if (!supabase) {
    return {
      success: false,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const { error } = await supabase.from("reviews").delete().eq("id", reviewId);
  return { success: !error, error };
}

/**
 * Fetches agent applications.
 *
 * @returns {Promise<{ data: Array<Object>|null, error: Error|null }>}
 */
export async function fetchAdminAgentApplications() {
  if (!supabase) {
    return {
      data: null,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const { data, error } = await supabase
    .from("agent_applications")
    .select("*")
    .order("created_at", { ascending: false });

  return { data: data || [], error };
}

/**
 * Approves or rejects an agent application and updates the user's profile role.
 *
 * @param {string} applicationId
 * @param {string} userId
 * @param {"approved" | "rejected"} action
 * @returns {Promise<{ success: boolean, error: Error|null }>}
 */
export async function updateAgentApplicationStatus(applicationId, userId, action) {
  if (!applicationId) {
    return { success: false, error: new Error("Application ID is required.") };
  }

  const normalized = String(action || "").toLowerCase();
  if (normalized !== "approved" && normalized !== "rejected") {
    return {
      success: false,
      error: new Error("Action must be either 'approved' or 'rejected'."),
    };
  }

  if (!supabase) {
    return {
      success: false,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const { error: appError } = await supabase
    .from("agent_applications")
    .update({
      status: normalized,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", applicationId);

  if (appError) {
    return { success: false, error: appError };
  }

  if (userId) {
    const nextRole = normalized === "approved" ? "agent" : "user";
    const { error: profileError } = await supabase
      .from("profiles")
      .update({ role: nextRole })
      .eq("id", userId);

    if (profileError) {
      console.warn("[Roomdhundo] Role update after agent review warning:", profileError);
    }
  }

  return { success: true, error: null };
}

/**
 * Deletes an agent application and reverts the user to standard renter/user.
 *
 * @param {string} applicationId
 * @param {string} [userId]
 * @returns {Promise<{ success: boolean, error: Error|null }>}
 */
export async function deleteAgentApplication(applicationId, userId) {
  if (!applicationId) {
    return { success: false, error: new Error("Application ID is required.") };
  }

  if (!supabase) {
    return {
      success: false,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const { error: deleteError } = await supabase
    .from("agent_applications")
    .delete()
    .eq("id", applicationId);

  if (!deleteError && userId) {
    await supabase.from("profiles").update({ role: "user" }).eq("id", userId);
  }

  return { success: !deleteError, error: deleteError };
}

/**
 * Validates agent application input fields.
 *
 * @param {Object} input
 * @returns {{ valid: boolean, errors: Object }}
 */
export function validateAgentApplicationInput(input = {}) {
  const errors = {};
  const firstName = String(input.first_name || "").trim();
  const lastName = String(input.last_name || "").trim();
  const phone = String(input.phone || "").trim();
  const email = String(input.email || "").trim();
  const location = String(input.location || "").trim();
  const pincode = String(input.pincode || "").trim();

  if (firstName.length < 2) {
    errors.first_name = "First name must be at least 2 characters.";
  }
  if (lastName.length < 1) {
    errors.last_name = "Last name is required.";
  }
  if (!/^[0-9]{10}$/.test(phone)) {
    errors.phone = "Phone must be a valid 10-digit mobile number.";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Please enter a valid email address.";
  }
  if (!location) {
    errors.location = "Please enter your location.";
  }
  if (!/^[0-9]{6}$/.test(pincode)) {
    errors.pincode = "Pin code must be a 6-digit numeric postal code.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Submits a new agent application for approval.
 *
 * @param {Object} applicationData
 * @param {string} applicationData.user_id
 * @param {string} applicationData.first_name
 * @param {string} applicationData.last_name
 * @param {string} applicationData.phone
 * @param {string} applicationData.email
 * @param {string} applicationData.location
 * @param {string} applicationData.pincode
 * @returns {Promise<{ success: boolean, error: Error|null, errors?: Object }>}
 */
export async function submitAgentApplication(applicationData) {
  const { valid, errors } = validateAgentApplicationInput(applicationData);
  if (!valid) {
    return { success: false, error: new Error("Validation failed."), errors };
  }

  if (!applicationData.user_id) {
    return { success: false, error: new Error("User ID is required.") };
  }

  if (!supabase) {
    return {
      success: false,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const payload = {
    user_id: applicationData.user_id,
    first_name: applicationData.first_name.trim(),
    last_name: applicationData.last_name.trim(),
    phone: applicationData.phone.trim(),
    email: applicationData.email.trim(),
    location: applicationData.location.trim(),
    pincode: applicationData.pincode.trim(),
    status: "pending",
  };

  const { error: appError } = await supabase
    .from("agent_applications")
    .upsert(payload, { onConflict: "user_id" });

  if (appError) {
    return { success: false, error: appError };
  }

  // Update profile role to agent_pending
  const fullName = `${payload.first_name} ${payload.last_name}`.trim();
  const { error: profileError } = await supabase
    .from("profiles")
    .upsert({
      id: applicationData.user_id,
      full_name: fullName,
      role: "agent_pending",
    });

  if (profileError) {
    console.warn("[Roomdhundo] Agent pending role update fallback:", profileError);
  }

  return { success: true, error: null };
}

/**
 * Fetches an existing agent application for a user.
 *
 * @param {string} userId
 * @returns {Promise<{ data: Object|null, error: Error|null }>}
 */
export async function fetchUserAgentApplication(userId) {
  if (!userId) {
    return { data: null, error: new Error("User ID is required.") };
  }

  if (!supabase) {
    return {
      data: null,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const { data, error } = await supabase
    .from("agent_applications")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  return { data: data || null, error };
}

/**
 * Fetches economy deals for administrative insight.
 *
 * @returns {Promise<{ data: Array<Object>|null, error: Error|null }>}
 */
/**
 * Loads company income entries, oldest first, for the economy graph.
 *
 * @returns {Promise<{ data: Array<Object>|null, error: Error|null }>}
 */
export async function fetchPlatformIncome() {
  if (!supabase) {
    return {
      data: null,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const { data, error } = await supabase
    .from("platform_income")
    .select("id, amount, received_on, note, created_at")
    .order("received_on", { ascending: true })
    .order("created_at", { ascending: true });

  return { data: data || [], error };
}

/**
 * Records money received by the company.
 *
 * @param {Object} params
 * @param {number|string} params.amount Amount in rupees
 * @param {string} params.receivedOn ISO date (YYYY-MM-DD)
 * @param {string} [params.note]
 * @returns {Promise<{ success: boolean, data: Object|null, error: Error|null }>}
 */
export async function addPlatformIncome({ amount, receivedOn, note }) {
  const rupees = Math.round(Number(amount));
  if (!Number.isFinite(rupees) || rupees <= 0) {
    return { success: false, data: null, error: new Error("Enter an amount greater than 0.") };
  }
  if (!receivedOn) {
    return { success: false, data: null, error: new Error("Choose the date the money was received.") };
  }
  if (!supabase) {
    return {
      success: false,
      data: null,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  const { data: userData } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("platform_income")
    .insert({
      amount: rupees,
      received_on: receivedOn,
      note: note?.trim() || null,
      created_by: userData?.user?.id || null,
    })
    .select("id, amount, received_on, note, created_at")
    .single();

  return { success: !error, data: data || null, error };
}

export async function fetchAdminEconomyDeals() {
  if (!supabase) {
    return {
      data: null,
      error: new Error("[Roomdhundo] Supabase client is not configured."),
    };
  }

  try {
    const { data, error } = await supabase
      .from("economy_deals")
      .select("*")
      .order("created_at", { ascending: false });

    return { data: data || [], error };
  } catch (err) {
    return { data: [], error: err };
  }
}
