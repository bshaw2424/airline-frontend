import DestinationSearch from "./DestinationSearch";
import { FlightDetailsFields } from "./TripFlightDetails";
// Each entry describes a text input. The name matches a field on the stop
// and tells TripDetails which value to update when the user types.
const textFields = [
  { name: "name", label: "Name", maxLength: 150, required: true },
  { name: "city", label: "City", maxLength: 150 },
  { name: "state", label: "State / Region", maxLength: 150 },
  { name: "country", label: "Country", maxLength: 150 },
  { name: "airportCode", label: "Airport Code", maxLength: 3 },
];

// TripDetails holds the draft stop and sends the PATCH request.
// This component displays the draft and calls the supplied handlers.
export default function EditTripStop({
  stop,
  destinationTypes,
  isBusy,
  isSaving,
  error,
  onChange,
  onSave,
  onCancel,
  onSelectArrivalAirport,
  onFlightsChange,
  headingRef,
}) {
  return (
    <form
      className="border rounded-3 p-3 mb-3"
      aria-labelledby="edit-trip-stop-heading"
      onSubmit={onSave}
    >
      <h2 ref={headingRef} tabIndex={-1} className="h3">
        Edit: {stop.name}
      </h2>
      {/* Lock the form controls while the save request is in progress. */}
      <fieldset disabled={isSaving}>
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label" htmlFor="edit-stop-type">
              Type
            </label>
            <select
              id="edit-stop-type"
              name="type"
              className="form-select"
              value={stop.type}
              onChange={onChange}
            >
              {/* Use the same destination types as the add-stop form. */}
              {destinationTypes.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {/* Read each input's current value from the draft stop. */}
          {textFields.map(({ name, label, maxLength, required }) => (
            <div key={name} className="col-md-6">
              <label className="form-label" htmlFor={`edit-stop-${name}`}>
                {label}
              </label>
              <input
                id={`edit-stop-${name}`}
                name={name}
                className="form-control"
                value={stop[name]}
                onChange={onChange}
                maxLength={maxLength}
                required={required}
              />
            </div>
          ))}

          <div className="col-12">
            <label className="form-label" htmlFor="edit-stop-note">
              Destination note (optional)
            </label>
            <textarea
              id="edit-stop-note"
              name="note"
              className="form-control"
              rows={2}
              value={stop.note ?? ""}
              onChange={onChange}
              maxLength={300}
              disabled={isBusy}
            />
          </div>

          <div className="mt-3">
            <label htmlFor="edit-travel-mode" className="form-label">
              Getting there (optional)
            </label>
            <select
              id="edit-travel-mode"
              name="travelMode"
              className="form-select"
              value={stop.travelMode}
              onChange={onChange}
              disabled={isBusy}
            >
              <option value="">Skip for now</option>
              <option value="flight">Flight</option>
              <option value="drive">Drive</option>
            </select>

            {stop.travelMode === "flight" && (
              <div className="mt-3">
                <DestinationSearch
                  mode="trip"
                  onSelect={onSelectArrivalAirport}
                  disabled={isBusy}
                />
                {stop.arrivalAirportCode && (
                  <p className="mt-2 mb-0" role="status">
                    Fly into {stop.arrivalAirportCode}
                    {stop.arrivalAirportName && ` - ${stop.arrivalAirportName}`}
                  </p>
                )}
                <FlightDetailsFields
                  flights={stop.flights}
                  arrivalAirportCode={stop.arrivalAirportCode}
                  disabled={isBusy}
                  onChange={onFlightsChange}
                />
              </div>
            )}

            {stop.travelMode === "drive" && (
              <div className="mt-3">
                <label htmlFor="edit-departure-place" className="form-label">
                  Driving from (optional)
                </label>
                <input
                  id="edit-departure-place"
                  name="departurePlace"
                  className="form-control"
                  value={stop.departurePlace}
                  onChange={onChange}
                  maxLength={150}
                  disabled={isBusy}
                />
              </div>
            )}

            {stop.travelMode && (
              <div className="mt-3">
                <label htmlFor="edit-travel-note" className="form-label">
                  Travel note (optional)
                </label>
                <textarea
                  id="edit-travel-note"
                  name="travelNote"
                  className="form-control"
                  value={stop.travelNote}
                  onChange={onChange}
                  maxLength={300}
                  placeholder="Updated Details..."
                  disabled={isBusy}
                />
              </div>
            )}
          </div>

          <div className="col-12 d-flex gap-2">
            {/* Wait for any active itinerary operation before saving. */}
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={isBusy}
            >
              {isSaving ? "Saving…" : "Save changes"}
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm"
              onClick={onCancel}
            >
              Cancel
            </button>
          </div>
        </div>
      </fieldset>

      {/* Show the save error so the user can correct the draft and retry. */}
      {error && (
        <p
          className="text-danger mt-4 mb-0 p-2 text-center border border-danger rounded h5"
          role="alert"
        >
          {error}
        </p>
      )}
    </form>
  );
}
