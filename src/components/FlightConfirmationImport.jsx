import { useState } from "react";
import api from "../api/axios";
import {
  destination,
  matches,
  classifyImport,
  reviewImport,
  routeLabel,
  outboundAirport,
} from "./flightRoutes";

export default function FlightConfirmationImport({
  flights,
  stop,
  append,
  disabled,
}) {
  const [file, choose] = useState(null);
  const [rows, preview] = useState([]);
  const [busy, wait] = useState(false);
  const [message, report] = useState("");
  async function read() {
    preview([]);
    wait(true);
    report("");
    const body = new FormData();
    body.append("confirmation", file);
    try {
      const { data } = await api.post("/api/trips/import-flights", body, {
        timeout: 45000,
      });
      const ordered = classifyImport(data.flights);
      preview(
        ordered.map((flight, i) => ({
          flight,
          selected: ![...flights, ...ordered.slice(0, i)].some(f =>
            matches(flight, f, stop),
          ),
        })),
      );
      if (!ordered.length)
        report("No flights found. Try a different confirmation.");
    } catch (err) {
      report(
        err.response?.data?.message ||
          "Could not read this confirmation. Try entering flights manually.",
      );
    } finally {
      wait(false);
    }
  }
  const reviewed = reviewImport(rows, flights, stop);
  const skipped = reviewed.filter(row => row.duplicate).length;
  const selected = reviewed
    .filter(row => row.selected && !row.duplicate)
    .map(row => row.flight);
  return (
    <details className="my-2 border rounded p-2">
      <summary className="text-primary">Import flight confirmation</summary>
      <p className="small my-2">
        Choose one PDF, JPG or PNG up to 5 MB. Read flights sends the entire
        file to OpenAI for processing. Cover booking codes and payment details
        first. Only upload with permission.
      </p>
      <input
        type="file"
        className="form-control form-control-sm"
        aria-label="Flight confirmation"
        disabled={busy || disabled}
        accept="application/pdf,image/jpeg,image/png"
        onChange={e => {
          const f = e.target.files[0];
          preview([]);
          choose(f);
          report(f?.size > 5242880 ? "Choose a file under 5 MB." : "");
        }}
      />
      <button
        type="button"
        className="btn btn-sm btn-outline-primary my-2"
        disabled={busy || disabled || !file || file.size > 5242880}
        onClick={read}
      >
        {busy ? "Reading flights…" : "Read flights"}
      </button>
      <div role="status">{message}</div>
      {rows.length > 0 && (
        <>
          <p className="small">
            Check each route and local time. Select the flights you want, then
            edit them below before saving.
          </p>
          {skipped > 0 && (
            <p role="status">
              {skipped} duplicate {skipped === 1 ? "flight" : "flights"} will be
              skipped.
            </p>
          )}
          {reviewed.map(
            ({ flight: f, selected: checked, duplicate, possible }, i) => (
              <label key={i} className="d-block mb-2 small text-break">
                <input
                  type="checkbox"
                  checked={checked && !duplicate}
                  disabled={busy || disabled || duplicate}
                  onChange={() =>
                    preview(
                      rows.map((row, j) =>
                        j === i ? { ...row, selected: !checked } : row,
                      ),
                    )
                  }
                />{" "}
                {routeLabel(f, rows[i - 1]?.flight)} · {f.departureAirportCode}{" "}
                → {destination(f, stop)} · {f.airline} {f.flightNumber}
                <br />
                {f.travelers} ·{" "}
                {f.departureTime?.replace("T", " ") || "Check departure"} –{" "}
                {f.arrivalTime?.replace("T", " ") || "Check arrival"}
                {duplicate ? (
                  <strong> · Already included</strong>
                ) : (
                  possible && <strong> · Possible duplicate</strong>
                )}
              </label>
            ),
          )}
          {selected.length + flights.length > 20 && (
            <p>Only {20 - flights.length} spaces left.</p>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={
              busy ||
              disabled ||
              !selected.length ||
              selected.length + flights.length > 20
            }
            onClick={() => {
              const airport = outboundAirport(
                reviewed
                  .filter(r => r.selected || r.duplicate)
                  .map(r => r.flight),
              );
              append(selected, airport);
              preview([]);
              report(
                selected.length +
                  " added to the form. " +
                  skipped +
                  " duplicates skipped. Review before saving.",
              );
            }}
          >
            Add selected to form ({selected.length})
          </button>
          <button
            type="button"
            className="btn btn-link btn-sm"
            onClick={() => preview([])}
          >
            Discard preview
          </button>
        </>
      )}
    </details>
  );
}
