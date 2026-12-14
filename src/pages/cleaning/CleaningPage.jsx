import React from "react";
import { CLEANING_SERVICES } from "../../services/cleaning/index.js";
import { CleaningServiceCard } from "../../components/cleaning/CleaningServiceCard.jsx";

export function CleaningPage() {
  return (
    <main className="cleaning-page cleaning-page-wide">
      <div className="home-listings-header" style={{ marginBottom: "24px" }}>
        <div className="home-listings-header-left">
          <h1>Cleaning Services</h1>
          <p className="cleaning-lead" style={{ margin: 0 }}>
            Pick the cleaning package you need. Visits start after 2 PM and stay on hold until an admin confirms.
          </p>
        </div>
      </div>

      <div className="home-results-list">
        {CLEANING_SERVICES.map((service) => (
          <CleaningServiceCard key={service.id} service={service} />
        ))}
      </div>
    </main>
  );
}

export default CleaningPage;
