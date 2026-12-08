import { supabase } from "../supabase/client.js";

export const CLEANING_ADVANCE = 100;
export const CLEANING_WHATSAPP = "919382991409";

export const CLEANING_SERVICES = [
  {
    id: "deep_cleaning",
    name: "Deep cleaning",
    price: 549,
    perRoom: false,
    description: "A full deep clean of the home. ₹549.",
  },
  {
    id: "house_cleaning",
    name: "House cleaning",
    price: 349,
    perRoom: true,
    description: "₹349 for each room. Choose how many rooms to clean.",
  },
  {
    id: "toilet_cleaning",
    name: "Toilet cleaning",
    price: 349,
    perRoom: false,
    description: "Lavatory pans only. The bathroom is not included. ₹349.",
  },
  {
    id: "bathroom_cleaning",
    name: "Bathroom cleaning",
    price: 449,
    perRoom: false,
    description: "Bathroom only. ₹449.",
  },
  {
    id: "toilet_bathroom_cleaning",
    name: "Toilet + bathroom cleaning",
    price: 649,
    perRoom: false,
    description: "Lavatory pans and the bathroom together. ₹649.",
  },
];

export const CLEANING_SLOTS = [
  "2:00 PM - 4:00 PM",
  "4:00 PM - 6:00 PM",
  "6:00 PM - 8:00 PM",
];

export function cleaningServiceById(id) {
  return CLEANING_SERVICES.find((service) => service.id === id) || null;
}

export function formatRupees(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

/**
 * Room count only changes the price for house cleaning.
 *
 * @param {string} serviceId
 * @param {number} roomCount
 * @returns {{ rooms: number, amount: number, advance: number }|null}
 */
export function cleaningQuote(serviceId, roomCount) {
  const service = cleaningServiceById(serviceId);
  if (!service) return null;
  const rooms = service.perRoom
    ? Math.min(20, Math.max(1, Math.round(Number(roomCount) || 1)))
    : 1;
  return {
    rooms,
    amount: service.price * rooms,
    advance: CLEANING_ADVANCE,
  };
}

export function cleaningWhatsAppUrl({
  serviceName,
  rooms,
  perRoom,
  amount,
  slotDate,
  slotLabel,
  location,
  phone,
}) {
  const lines = [
    "Hello Pg Dhundo, I want to book a cleaning.",
    `Service: ${serviceName}`,
    perRoom ? `Rooms: ${rooms}` : null,
    `Total: ${formatRupees(amount)}`,
    `Advance to pay now: ${formatRupees(CLEANING_ADVANCE)}`,
    `Date: ${slotDate}`,
    `Time: ${slotLabel}`,
    `Location: ${location}`,
    `Mobile: ${phone}`,
  ].filter(Boolean);
  return `https://wa.me/${CLEANING_WHATSAPP}?text=${encodeURIComponent(lines.join("\n"))}`;
}

function todayInputValue() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Sends a cleaning request. The request stays pending until an admin approves it.
 *
 * @param {Object} request
 * @returns {Promise<{ success: boolean, quote: Object|null, error: Error|null }>}
 */
export async function createCleaningRequest({
  service,
  roomCount,
  slotDate,
  slotLabel,
  location,
  phone,
  note,
}) {
  const serviceDef = cleaningServiceById(service);
  const quote = cleaningQuote(service, roomCount);
  if (!serviceDef || !quote) {
    return { success: false, quote: null, error: new Error("Choose a cleaning type.") };
  }
  if (!slotDate || slotDate < todayInputValue()) {
    return { success: false, quote: null, error: new Error("Choose today or a later date.") };
  }
  if (!CLEANING_SLOTS.includes(slotLabel)) {
    return { success: false, quote: null, error: new Error("Choose a time slot. Cleaning starts after 2 PM.") };
  }

  const cleanLocation = String(location || "").trim();
  if (cleanLocation.length < 3) {
    return { success: false, quote: null, error: new Error("Enter the location for the cleaning.") };
  }

  const digits = String(phone || "").replace(/\D/g, "");
  if (!/^[0-9]{10}$/.test(digits)) {
    return { success: false, quote: null, error: new Error("Enter a 10-digit mobile number.") };
  }

  const cleanNote = String(note || "").trim();
  if (cleanNote.length > 500) {
    return { success: false, quote: null, error: new Error("Keep the personal request under 500 characters.") };
  }

  if (!supabase) {
    return { success: false, quote: null, error: new Error("[Roomdhundo] Supabase client is not configured.") };
  }

  const { data: userData } = await supabase.auth.getUser();
  const { error } = await supabase.from("cleaning_requests").insert({
    service: serviceDef.id,
    room_count: quote.rooms,
    amount: quote.amount,
    advance_amount: quote.advance,
    slot_date: slotDate,
    slot_label: slotLabel,
    location: cleanLocation,
    phone: digits,
    note: cleanNote || null,
    status: "pending",
    created_by: userData?.user?.id || null,
  });

  return { success: !error, quote, error };
}

export async function fetchAdminCleaningRequests(statusFilter = "all") {
  if (!supabase) {
    return { data: null, error: new Error("[Roomdhundo] Supabase client is not configured.") };
  }

  let query = supabase
    .from("cleaning_requests")
    .select("id, service, room_count, amount, advance_amount, slot_date, slot_label, location, phone, note, status, created_at")
    .order("created_at", { ascending: false });

  if (statusFilter && statusFilter !== "all") {
    query = query.eq("status", statusFilter);
  }

  const { data, error } = await query;
  return { data: data || [], error };
}

export async function updateAdminCleaningStatus(requestId, status) {
  const next = String(status || "").toLowerCase();
  if (!requestId) {
    return { success: false, error: new Error("Request ID is required.") };
  }
  if (!["pending", "approved", "rejected"].includes(next)) {
    return { success: false, error: new Error("Choose pending, approved, or rejected.") };
  }
  if (!supabase) {
    return { success: false, error: new Error("[Roomdhundo] Supabase client is not configured.") };
  }

  const { error } = await supabase
    .from("cleaning_requests")
    .update({ status: next })
    .eq("id", requestId);

  return { success: !error, error };
}
