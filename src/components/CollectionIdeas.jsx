import { useId, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api/axios";
import IdeaBrowser from "./IdeaBrowser";
import { FaChevronDown, FaChevronUp } from "react-icons/fa";

export default function CollectionIdeas({
  collection,
  catalog,
  savedIdeas,
  suggestedCities,
  onUpdate,
  renderSavedPlaces,
}) {
  const navigate = useNavigate();
  const createFields = useId();
  const [tripDraft, setTripDraft] = useState(null);
  const tripField = useId();
  const [showSavedPlaces, setShowSavedPlaces] = useState(true);
  const [showBrowser, setShowBrowser] = useState(false);
  const [trips, setTrips] = useState(null);
  const [tripId, setTripId] = useState("");
  const [ideaId, setIdeaId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [addedTrip, setAddedTrip] = useState(null);

  const savedIds = collection.savedIdeas ?? [];

  const selectedIds = savedIdeas
    .filter(idea => tripDraft?.ideaIds.includes(idea.id))
    .map(idea => idea.id);

  function openTripDraft() {
    setError("");
    setIdeaId("");
    setTripDraft({
      name: collection.name,
      ideaIds: savedIdeas.map(idea => idea.id),
    });
  }

  async function createTrip(event) {
    event.preventDefault();
    const name = tripDraft.name.trim();
    if (busy || !name || !selectedIds.length) return;

    setBusy(true);
    setError("");
    try {
      const { data } = await api.post("/api/trips", {
        name,
        collectionId: collection._id,
        ideaIds: selectedIds,
      });
      navigate(`/my-trips/${data.trip._id}`);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to create a trip from this collection.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function updateSavedIdea(id, remove = false) {
    setBusy(true);
    setError("");
    const path = `/api/collections/${collection._id}/ideas`;

    try {
      const { data } = remove
        ? await api.delete(`${path}/${id}`)
        : await api.post(path, { ideaId: id });
      onUpdate(data.savedIdeas);
      if (remove && ideaId === id) setIdeaId("");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update saved ideas.");
    } finally {
      setBusy(false);
    }
  }

  async function chooseTrip(id) {
    setError("");
    setAddedTrip(null);
    setIdeaId(id);
    setTripId("");
    if (trips !== null) return;

    setBusy(true);
    try {
      const { data } = await api.get("/api/trips");
      setTrips(data.trips);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load your trips.");
    } finally {
      setBusy(false);
    }
  }

  async function addToTrip(event) {
    event.preventDefault();
    if (!tripId || !ideaId || busy) return;

    setBusy(true);
    setError("");
    try {
      await api.post(`/api/trips/${tripId}/ideas`, { ideaId });
      setAddedTrip(trips.find(trip => trip._id === tripId));
      setIdeaId("");
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to add this idea to your trip.",
      );
    } finally {
      setBusy(false);
    }
  }

  function renderIdeaActions(savedIdeaId) {
    return (
      <div className="mt-3">
        <div className="d-flex gap-2 flex-wrap">
          <button
            type="button"
            className="btn btn-outline-primary btn-sm"
            disabled={busy || Boolean(tripDraft)}
            onClick={() => chooseTrip(savedIdeaId)}
          >
            Add to trip
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            disabled={busy || Boolean(tripDraft)}
            onClick={() => updateSavedIdea(savedIdeaId, true)}
          >
            Unsave
          </button>
        </div>
        {ideaId === savedIdeaId &&
          trips &&
          (trips.length ? (
            <form className="mt-3" onSubmit={addToTrip}>
              <label className="form-label" htmlFor={tripField}>
                Save to trip ideas
              </label>
              <select
                id={tripField}
                className="form-select"
                value={tripId}
                disabled={busy}
                onChange={event => setTripId(event.target.value)}
                required
              >
                <option value="">Choose a trip</option>
                {trips.map(trip => (
                  <option key={trip._id} value={trip._id}>
                    {trip.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="btn btn-primary btn-sm mt-2 me-2"
                disabled={!tripId || busy}
              >
                Save to trip
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm mt-2"
                disabled={busy}
                onClick={() => setIdeaId("")}
              >
                Cancel
              </button>
            </form>
          ) : (
            <p className="mt-3 mb-0">
              <Link to="/my-trips">Create a trip in My Trips</Link> to save this
              idea there.
            </p>
          ))}
      </div>
    );
  }

  return (
    <section className="mt-4" aria-labelledby="saved-places-heading">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 border border-1 rounded">
        <div className="d-flex flex-column flex-lg-row align-items-center justify-content-lg-between gap-2  w-100">
          <h2
            id="saved-places-heading"
            className="h3 mb-0 p-0 w-100 align-items-sm-center"
          >
            <button
              type="button"
              className="btn btn-link p-3 text-reset text-decoration-none fs-5 d-inline-flex align-items-center gap-2"
              aria-expanded={showSavedPlaces}
              aria-controls="saved-places-content"
              onClick={() => setShowSavedPlaces(open => !open)}
            >
              Saved Places
              {showSavedPlaces ? (
                <FaChevronUp size={12} aria-hidden="true" />
              ) : (
                <FaChevronDown size={12} aria-hidden="true" />
              )}
            </button>
          </h2>
          <div className="container d-flex flex-wrap gap-2 justify-content-center justify-content-lg-end align-items-center">
            {savedIdeas.length > 0 && !tripDraft && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy}
                onClick={openTripDraft}
              >
                Create trip from collection
              </button>
            )}

            <button
              type="button"
              className="btn btn-outline-primary btn-sm"
              aria-expanded={showBrowser}
              onClick={() => setShowBrowser(open => !open)}
            >
              {showBrowser ? "Hide Idea Search" : "Find Ideas"}
            </button>
            <Link
              to="/my-trips"
              className="btn btn-outline-secondary btn-sm me-4"
            >
              View trips
            </Link>
          </div>
        </div>
        {/* Link to trips from collections pages  */}
      </div>

      {error && (
        <p className="text-danger" role="alert">
          {error}
        </p>
      )}
      {addedTrip && (
        <p role="status">
          Saved to{" "}
          <Link to={`/my-trips/${addedTrip._id}`}>{addedTrip.name}</Link>.
        </p>
      )}
      {tripDraft && (
        <form className="border rounded p-3 mb-3" onSubmit={createTrip}>
          <fieldset disabled={busy}>
            <legend className="h6">Create trip from collection</legend>
            <label className="form-label" htmlFor={`${createFields}-name`}>
              Trip name
            </label>
            <input
              id={`${createFields}-name`}
              className="form-control mb-3"
              value={tripDraft.name}
              onChange={event =>
                setTripDraft({ ...tripDraft, name: event.target.value })
              }
              maxLength={100}
              required
            />
            <fieldset className="mb-3">
              <legend className="fs-6">Ideas to bring into the trip</legend>
              {savedIdeas.map(idea => {
                const inputId = `${createFields}-${idea.id}`;
                return (
                  <div className="form-check" key={idea.id}>
                    <input
                      id={inputId}
                      type="checkbox"
                      className="form-check-input"
                      checked={selectedIds.includes(idea.id)}
                      onChange={event => {
                        const ideaIds = event.target.checked
                          ? [...tripDraft.ideaIds, idea.id]
                          : tripDraft.ideaIds.filter(id => id !== idea.id);
                        setTripDraft({ ...tripDraft, ideaIds });
                      }}
                    />
                    <label className="form-check-label" htmlFor={inputId}>
                      {idea.name}
                    </label>
                  </div>
                );
              })}
            </fieldset>
            <button
              type="submit"
              className="btn btn-primary btn-sm me-2"
              disabled={!tripDraft.name.trim() || !selectedIds.length}
            >
              {busy ? "Creating…" : "Create trip"}
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm"
              onClick={() => setTripDraft(null)}
            >
              Cancel
            </button>
          </fieldset>
        </form>
      )}
      {showBrowser && (
        <div className="border rounded p-3 mb-3">
          <IdeaBrowser
            catalog={catalog}
            suggestedCities={suggestedCities}
            hiddenIds={savedIds}
            busy={busy || Boolean(tripDraft)}
            onSave={updateSavedIdea}
          />
        </div>
      )}

      {savedIds.length > 0 && catalog.error && !showBrowser && (
        <p className="text-danger" role="alert">
          {catalog.error}
        </p>
      )}
      {savedIds.length > 0 && catalog.loading && !showBrowser && (
        <p role="status">Loading saved ideas…</p>
      )}
      <div id="saved-places-content" hidden={!showSavedPlaces}>
        {renderSavedPlaces(renderIdeaActions)}
      </div>
    </section>
  );
}
