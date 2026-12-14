import React from "react";
import { Link } from "react-router-dom";
import {
  Sparkles,
  Home,
  ShieldCheck,
  Droplets,
  Bath,
  Clock,
  ArrowRight,
  Layers,
} from "lucide-react";
import { CLEANING_ADVANCE, formatRupees } from "../../services/cleaning/index.js";

const SERVICE_VISUALS = {
  deep_cleaning: {
    Icon: Sparkles,
    badge: "Best Value",
    gradient: "linear-gradient(135deg, #0f766e 0%, #10b981 100%)",
    tags: ["Full Home", "Floor Scrubbing", "Sanitization"],
  },
  house_cleaning: {
    Icon: Home,
    badge: "Per Room",
    gradient: "linear-gradient(135deg, #1d4ed8 0%, #38a3a5 100%)",
    tags: ["Custom Rooms", "Dust & Mop", "1–20 Rooms"],
  },
  toilet_cleaning: {
    Icon: ShieldCheck,
    badge: "Quick Clean",
    gradient: "linear-gradient(135deg, #0369a1 0%, #06b6d4 100%)",
    tags: ["Pan Scrubbing", "Disinfection", "Odor Care"],
  },
  bathroom_cleaning: {
    Icon: Droplets,
    badge: "Deep Scrub",
    gradient: "linear-gradient(135deg, #0e7490 0%, #2dd4bf 100%)",
    tags: ["Tiles & Walls", "Taps & Basin", "Descaling"],
  },
  toilet_bathroom_cleaning: {
    Icon: Layers,
    badge: "Combo Saver",
    gradient: "linear-gradient(135deg, #6d28d9 0%, #38a3a5 100%)",
    tags: ["Complete Washroom", "Toilet + Bath", "Disinfected"],
  },
};

export function CleaningServiceCard({ service }) {
  if (!service) return null;

  const visual = SERVICE_VISUALS[service.id] || {
    Icon: Bath,
    badge: "Service",
    gradient: "linear-gradient(135deg, #22577a 0%, #38a3a5 100%)",
    tags: ["After 2 PM", "Verified Team"],
  };

  const { Icon, badge, gradient, tags } = visual;
  const bookingUrl = `/cleaning/${service.id}`;

  return (
    <article className="property-card home-property-card cleaning-service-card" data-id={service.id}>
      {/* Visual Banner Header */}
      <div className="property-card-media cleaning-card-media" style={{ background: gradient }}>
        <Link to={bookingUrl} className="cleaning-media-link" aria-label={`Book ${service.name}`}>
          <div className="cleaning-media-pattern" aria-hidden="true" />
          <div className="cleaning-media-emblem">
            <Icon size={34} strokeWidth={2.1} />
          </div>
        </Link>

        {/* Top Badges */}
        <div className="property-badges-overlay">
          <span className="property-badge-type">
            <Clock size={11} />
            <span>After 2 PM</span>
          </span>
        </div>

        <span className="cleaning-card-highlight-pill">{badge}</span>
      </div>

      {/* Content Body */}
      <div className="property-content">
        {/* Meta Row */}
        <div className="property-meta-row">
          <div className="property-rating-chip">
            <span className="rating-new">
              <Sparkles size={11} className="sparkle-icon" />
              <span>{formatRupees(CLEANING_ADVANCE)} Advance</span>
            </span>
          </div>

          <div className="property-availability-tag is-available">
            <span className="avail-dot" aria-hidden="true" />
            <span>Slots Open</span>
          </div>
        </div>

        {/* Service Title */}
        <h3 className="property-title">
          <Link to={bookingUrl}>{service.name}</Link>
        </h3>

        {/* Description */}
        <p className="cleaning-card-desc" title={service.description}>
          {service.description}
        </p>

        {/* Feature Chips */}
        <div className="property-amenities-row">
          {tags.map((tag) => (
            <span key={tag} className="property-amenity-chip">
              {tag}
            </span>
          ))}
        </div>

        {/* Divider */}
        <div className="property-card-divider" />

        {/* Footer: Price & CTA */}
        <div className="property-card-footer">
          <div className="property-price-block">
            <span className="price-prefix">{service.perRoom ? "Per Room" : "Fixed Rate"}</span>
            <div className="price-main">
              <strong className="price-amount">{formatRupees(service.price)}</strong>
              {service.perRoom && <span className="price-cycle">/ room</span>}
            </div>
          </div>

          <div className="property-footer-actions">
            <Link
              to={bookingUrl}
              className="property-view-cta"
              aria-label={`Book ${service.name}`}
            >
              <span>Book</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

export default CleaningServiceCard;
