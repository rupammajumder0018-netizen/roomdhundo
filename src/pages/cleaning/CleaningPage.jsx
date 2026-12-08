import React from "react";
import { Link } from "react-router-dom";
import { CLEANING_SERVICES, formatRupees } from "../../services/cleaning/index.js";

export function CleaningPage() {
  return (
    <main className="cleaning-page">
      <h1>Cleaning</h1>
      <p className="cleaning-lead">
        Pick the cleaning you need. Visits start after 2 PM. The request stays on hold until an admin approves it.
      </p>
      <div className="cleaning-choices">
        {CLEANING_SERVICES.map((service) => (
          <Link key={service.id} to={`/cleaning/${service.id}`} className="cleaning-choice">
            <strong>{service.name}</strong>
            <em>{service.perRoom ? `${formatRupees(service.price)} per room` : formatRupees(service.price)}</em>
            <span>{service.description}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}

export default CleaningPage;
