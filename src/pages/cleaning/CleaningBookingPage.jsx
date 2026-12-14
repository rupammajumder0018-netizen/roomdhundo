import React, { useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import {
  CLEANING_SLOTS,
  cleaningQuote,
  cleaningServiceById,
  cleaningWhatsAppUrl,
  createCleaningRequest,
  formatRupees,
} from "../../services/cleaning/index.js";

function todayInputValue() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function CleaningBookingPage() {
  const { serviceId } = useParams();
  const service = useMemo(() => cleaningServiceById(serviceId), [serviceId]);
  const [roomCount, setRoomCount] = useState(1);
  const [slotDate, setSlotDate] = useState(todayInputValue);
  const [slotLabel, setSlotLabel] = useState("");
  const [location, setLocation] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(null);

  const quote = service ? cleaningQuote(service.id, roomCount) : null;

  if (!service || !quote) {
    return <Navigate to="/cleaning" replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await createCleaningRequest({
        service: service.id,
        roomCount,
        slotDate,
        slotLabel,
        location,
        phone,
        note,
      });
      if (!result.success) {
        const message = result.error?.message || "Could not send this request.";
        const missingTable = /cleaning_requests|schema cache|does not exist|room_count|advance_amount/i.test(message);
        throw new Error(
          missingTable
            ? "Cleaning prices are not set up in the database yet. Run database/schemas/cleaning-requests.sql in the Supabase SQL editor, then try again."
            : message
        );
      }
      const digits = phone.replace(/\D/g, "");
      setSent({
        serviceName: service.name,
        perRoom: service.perRoom,
        rooms: result.quote.rooms,
        amount: result.quote.amount,
        advance: result.quote.advance,
        slotDate,
        slotLabel,
        location: location.trim(),
        phone: digits,
        whatsappUrl: cleaningWhatsAppUrl({
          serviceName: service.name,
          rooms: result.quote.rooms,
          perRoom: service.perRoom,
          amount: result.quote.amount,
          slotDate,
          slotLabel,
          location: location.trim(),
          phone: digits,
        }),
      });
    } catch (err) {
      setError(err.message || "Could not send this request.");
    } finally {
      setSaving(false);
    }
  };

  if (sent) {
    return (
      <main className="cleaning-page">
        <section className="cleaning-success">
          <h2>Request on hold</h2>
          <p>
            Your {sent.serviceName}
            {sent.perRoom ? ` for ${sent.rooms} room${sent.rooms === 1 ? "" : "s"}` : ""} on {sent.slotDate}, {sent.slotLabel}, at {sent.location} has been sent.
          </p>
          <p>Total {formatRupees(sent.amount)}. It stays on hold until an admin approves it.</p>
          <p>Pay {formatRupees(sent.advance)} in advance. Open WhatsApp, message the team, and pay them there.</p>
          <a className="cleaning-whatsapp" href={sent.whatsappUrl} target="_blank" rel="noopener noreferrer">
            Pay {formatRupees(sent.advance)} advance on WhatsApp
          </a>
          <Link to="/" className="cleaning-back">Back to home</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="cleaning-page">
      <Link to="/?category=cleaning" className="cleaning-back">← Back to Cleaning services</Link>
      <h1>{service.name}</h1>
      <p className="cleaning-lead">
        {service.perRoom
          ? "Cleaning starts after 2 PM. Add the rooms you want cleaned. Each room is ₹349."
          : "Cleaning starts after 2 PM. Choose a time slot, then add where to come and how to reach you."}
      </p>

      <form className="cleaning-form" onSubmit={handleSubmit}>
        {service.perRoom && (
          <div className="cleaning-rooms">
            <span>Rooms</span>
            <div className="cleaning-room-stepper">
              <button
                type="button"
                onClick={() => setRoomCount((count) => Math.max(1, count - 1))}
                aria-label="Fewer rooms"
              >
                −
              </button>
              <strong>{roomCount}</strong>
              <button
                type="button"
                onClick={() => setRoomCount((count) => Math.min(20, count + 1))}
                aria-label="More rooms"
              >
                +
              </button>
            </div>
            <p>{formatRupees(349)} × {roomCount} = {formatRupees(quote.amount)}</p>
          </div>
        )}

        {!service.perRoom && (
          <p className="cleaning-price-line">Price {formatRupees(quote.amount)}</p>
        )}

        <label>
          Date
          <input
            type="date"
            min={todayInputValue()}
            value={slotDate}
            onChange={(event) => setSlotDate(event.target.value)}
            required
          />
        </label>

        <div>
          <p className="cleaning-lead" style={{ marginBottom: 8 }}>Time slot</p>
          <div className="cleaning-slots" role="radiogroup" aria-label="Cleaning time slot">
            {CLEANING_SLOTS.map((slot) => (
              <button
                key={slot}
                type="button"
                className={`cleaning-slot ${slotLabel === slot ? "is-selected" : ""}`}
                aria-pressed={slotLabel === slot}
                onClick={() => setSlotLabel(slot)}
              >
                {slot}
              </button>
            ))}
          </div>
        </div>

        <label>
          Location
          <input
            type="text"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="Area, landmark, or full address"
            required
          />
        </label>

        <label>
          Mobile number
          <input
            type="tel"
            inputMode="numeric"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="10-digit mobile number"
            required
          />
        </label>

        <label>
          Personal request
          <textarea
            rows={4}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Anything the cleaner should know. Optional."
          />
        </label>

        {error && <p className="cleaning-error" role="alert">{error}</p>}

        <button type="submit" className="cleaning-submit" disabled={saving || !slotLabel}>
          {saving ? "Sending..." : `Send request · ${formatRupees(quote.amount)}`}
        </button>
      </form>
    </main>
  );
}

export default CleaningBookingPage;
