import { useLoaderData } from "react-router-dom";
import api from "../api/axios";

export async function sharedItineraryLoader({ params, request }) {
  try {
    const { data } = await api.get(
      `/api/trips/shared/${encodeURIComponent(params.token)}`,
      { signal: request.signal, withCredentials: false },
    );
    return data;
  } catch (error) {
    if (error.response?.status === 404) return null;
    throw error;
  }
}

const tripDateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});

function formatTripDate(value) {
  if (!value) return "";

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : tripDateFormatter.format(date);
}

function formatTripDates(startValue, endValue) {
  const start = formatTripDate(startValue);
  const end = formatTripDate(endValue);

  if (start && end) return start === end ? start : `${start} – ${end}`;
  if (start) return `Starts ${start}`;
  if (end) return `Ends ${end}`;
  return "";
}

function formatTravelDetails(gettingThere) {
  if (gettingThere?.mode === "drive") return "Drive";
  if (gettingThere?.mode !== "flight") return "";

  const airport = [
    gettingThere.arrivalAirportCode,
    gettingThere.arrivalAirportName,
  ]
    .filter(Boolean)
    .join(" – ");

  return airport ? `Fly into ${airport}` : "Flight";
}

export default function SharedItinerary() {
  const itinerary = useLoaderData();

  if (!itinerary) {
    return (
      <main className="container py-4">
        <h1 className="h3">Shared itinerary not found</h1>
        <p>This link may have been revoked.</p>
      </main>
    );
  }

  const tripDates = formatTripDates(itinerary.startDate, itinerary.endDate);

  return (
    <main className="container py-4">
      <h1 className="h3">{itinerary.name}</h1>
      {tripDates && <p className="text-muted">{tripDates}</p>}

      {itinerary.stops.length === 0 ? (
        <p>No stops have been added yet.</p>
      ) : (
        <ol className="list-group list-group-numbered">
          {itinerary.stops.map((stop, index) => {
            const location = [stop.city, stop.state, stop.country]
              .filter(Boolean)
              .join(", ");

            const travelDetails = formatTravelDetails(stop.gettingThere);

            return (
              <li key={index} className="list-group-item">
                <strong>{stop.name}</strong>
                {stop.airportCode && <span> ({stop.airportCode})</span>}
                {location && <div className="text-muted">{location}</div>}
                {travelDetails && <div>{travelDetails}</div>}
              </li>
            );
          })}
        </ol>
      )}
    </main>
  );
}
