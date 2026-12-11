import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  GoogleMap,
  MarkerF,
  PolylineF,
  useJsApiLoader,
} from "@react-google-maps/api";
import { axiosCallToLatitudeAndLongitudeCoordinates } from "./AirportAxiosQuery";

import DestinationAutocomplete from "./CityAutocomplete";

const locationErrors = {
  1: "Location access is blocked. Check this site's location permission and your device's location settings.",
  2: "Your device could not determine its location. Check that location services are on, then try again.",
  3: "Getting your location timed out. Try again or enter a starting point.",
};

const mapContainerStyle = {
  width: "100%",
  height: "320px",
};

function getLookupKey(stop) {
  const airportCode = stop.airportCode?.trim().toUpperCase();

  if (stop.type === "airport" && airportCode) {
    return `airport:${airportCode}`;
  }

  // City stops can have a personal title, such as "beach".
  const place = stop.type === "city" ? stop.city || stop.name : stop.name;
  const address = [
    ...new Set(
      [place, stop.city, stop.state, stop.country]
        .map(value => value?.trim())
        .filter(Boolean),
    ),
  ].join(", ");

  return address ? `address:${address}` : null;
}

async function getPosition(key, geocoder) {
  if (key.startsWith("airport:")) {
    const airportCode = key.slice("airport:".length);
    const coordinates = await axiosCallToLatitudeAndLongitudeCoordinates(
      "iata",
      airportCode,
    );

    const { lat, lng } = coordinates ?? {};

    if (
      lat == null ||
      lng == null ||
      String(lat).trim() === "" ||
      String(lng).trim() === "" ||
      !(Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180)
    ) {
      return null;
    }

    return { lat: Number(lat), lng: Number(lng) };
  }

  const address = key.slice("address:".length);
  const { results } = await geocoder.geocode({ address });

  return results[0]?.geometry.location.toJSON() ?? null;
}

export default function TripMap({
  stops,
  selection,
  onSelectionChange,
  onSelectStop,
}) {
  const fieldId = useId();
  const latestRequest = useRef(0);
  const locationRequest = useRef(0);
  const [locationStatus, setLocationStatus] = useState(null);
  const [routeState, setRouteState] = useState(null);
  const [lookup, setLookup] = useState(null);
  const [map, setMap] = useState(null);

  const { isLoaded, loadError } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: process.env.REACT_APP_API_KEY,
  });

  useEffect(
    () => () => {
      locationRequest.current += 1;
    },
    [],
  );

  const setStartingAddress = useCallback(
    address => {
      locationRequest.current += 1;
      setLocationStatus(null);
      onSelectionChange({ address, originCoordinates: null });
    },
    [onSelectionChange],
  );

  function useCurrentLocation() {
    if (!window.isSecureContext) {
      setLocationStatus({
        error:
          "Open FlightInRange over HTTPS or localhost to use your location.",
      });
      return;
    }

    if (!navigator.geolocation) {
      setLocationStatus({
        error: "Location is unavailable. Search or enter a starting point.",
      });
      return;
    }

    const request = ++locationRequest.current;
    setLocationStatus({ busy: true });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== locationRequest.current) return;
        onSelectionChange({
          address: "",
          originCoordinates: { lat: coords.latitude, lng: coords.longitude },
        });
        setLocationStatus(null);
      },
      ({ code }) => {
        if (request !== locationRequest.current) return;
        setLocationStatus({
          error:
            locationErrors[code] ??
            "Could not get your location. Search or enter a starting point.",
        });
      },
      { timeout: 15000, maximumAge: 60000 },
    );
  }

  // Location edits trigger new lookups. Reordering only changes pin labels.
  const lookupKey = JSON.stringify(
    [...new Set(stops.map(getLookupKey).filter(Boolean))].sort(),
  );

  useEffect(() => {
    if (!isLoaded || loadError) return;

    let active = true;

    async function loadPositions() {
      const keys = JSON.parse(lookupKey);
      const geocoder = new window.google.maps.Geocoder();

      const results = await Promise.allSettled(
        keys.map(key => getPosition(key, geocoder)),
      );

      if (!active) return;

      const positions = new Map();

      results.forEach((result, index) => {
        if (result.status === "fulfilled" && result.value) {
          positions.set(keys[index], result.value);
        }
      });

      setLookup({ key: lookupKey, positions });
    }

    loadPositions();

    return () => {
      active = false;
    };
  }, [isLoaded, loadError, lookupKey]);

  const positions = lookup?.key === lookupKey ? lookup.positions : null;

  useEffect(() => {
    if (!map || !positions?.size) return;

    const points = [...positions.values()];

    if (
      points.every(
        point => point.lat === points[0].lat && point.lng === points[0].lng,
      )
    ) {
      map.setCenter(points[0]);
      map.setZoom(10);
      return;
    }

    const bounds = new window.google.maps.LatLngBounds();
    points.forEach(point => bounds.extend(point));
    map.fitBounds(bounds, 40);
  }, [map, positions]);

  const pins = [];
  const unavailableStops = [];

  stops.forEach((stop, index) => {
    const position = positions?.get(getLookupKey(stop));

    if (position) {
      pins.push({ stop, position, number: index + 1 });
    } else if (positions) {
      unavailableStops.push(stop.name);
    }
  });

  const fromStop = stops.find(stop => stop.id === selection.fromId);
  const toStop = stops.find(stop => stop.id === selection.toId);
  const origin = selection.useAddress
    ? (selection.originCoordinates ?? selection.address.trim())
    : fromStop && positions?.get(getLookupKey(fromStop));
  const destination = toStop && positions?.get(getLookupKey(toStop));
  const routeKey = JSON.stringify([origin, destination]);
  const currentRoute = routeState?.key === routeKey ? routeState : null;
  const route = currentRoute?.route;

  useEffect(() => {
    latestRequest.current += 1;
    setRouteState(null);
  }, [routeKey]);

  useEffect(() => {
    if (!map || !route?.path.length) return;
    const bounds = new window.google.maps.LatLngBounds();
    route.path.forEach(point => bounds.extend(point));
    map.fitBounds(bounds, 40);
  }, [map, route]);

  async function checkRoute(event) {
    event.preventDefault();
    if (!origin || !destination || currentRoute?.busy || locationStatus?.busy)
      return;

    const requestId = ++latestRequest.current;
    setRouteState({ key: routeKey, busy: true });

    try {
      const { Route } = await window.google.maps.importLibrary("routes");
      const { routes } = await Route.computeRoutes({
        origin,
        destination,
        travelMode: "DRIVING",
        fields: ["path", "distanceMeters", "durationMillis"],
      });
      if (requestId !== latestRequest.current) return;

      const result = routes?.[0];
      if (
        !result?.path?.length ||
        !Number.isFinite(result.distanceMeters) ||
        !Number.isFinite(result.durationMillis)
      ) {
        setRouteState({ key: routeKey, error: "No driving route was found." });
        return;
      }

      setRouteState({ key: routeKey, route: result });
    } catch {
      if (requestId === latestRequest.current) {
        setRouteState({
          key: routeKey,
          error:
            "Unable to check this route. Verify the starting location and try again.",
        });
      }
    }
  }

  const minutes = route && Math.round(route.durationMillis / 60000);
  const distance = route && (route.distanceMeters / 1609.344).toFixed(1);

  const directionsParams =
    route &&
    new URLSearchParams({
      api: "1",
      origin:
        typeof origin === "string" ? origin : `${origin.lat},${origin.lng}`,
      destination: `${destination.lat},${destination.lng}`,
      travelmode: "driving",
    });

  return (
    <section className="mb-4" aria-label="Trip map and route planner">
      {loadError ? (
        <p className="text-muted mb-0" role="status">
          The trip map couldn’t load.
        </p>
      ) : !positions ? (
        <p className="text-muted mb-0" role="status">
          Loading trip map…
        </p>
      ) : pins.length > 0 ? (
        <GoogleMap
          mapContainerStyle={mapContainerStyle}
          onLoad={setMap}
          onUnmount={() => setMap(null)}
        >
          {pins.map(({ stop, position, number }) => (
            <MarkerF
              key={stop.id}
              position={position}
              label={
                !selection.useAddress && selection.fromId === stop.id
                  ? "A"
                  : selection.toId === stop.id
                    ? "B"
                    : String(number)
              }
              onClick={() => onSelectStop(stop.id)}
              title={`${number}. ${stop.name}`}
            />
          ))}
          {route && (
            <PolylineF
              path={route.path}
              options={{ strokeColor: "#0d6efd", strokeWeight: 5 }}
            />
          )}
          {route && selection.useAddress && (
            <MarkerF
              position={route.path[0]}
              label="A"
              title={
                selection.originCoordinates
                  ? "Current location"
                  : selection.address
              }
            />
          )}
        </GoogleMap>
      ) : null}

      {unavailableStops.length > 0 && (
        <p className="text-muted mt-2 mb-0" role="status">
          Map location unavailable for {unavailableStops.join(", ")}.
        </p>
      )}
      <form className="border rounded p-3 mt-3" onSubmit={checkRoute}>
        <h3 className="h5">Check travel time</h3>
        <p className="small text-muted">
          Choose a numbered pin or an itinerary stop.
        </p>
        <div className="d-flex flex-column gap-2">
          <div>
            <label className="form-label" htmlFor={`${fieldId}-from`}>
              From
            </label>
            <select
              id={`${fieldId}-from`}
              className="form-select"
              value={selection.useAddress ? "address" : (fromStop?.id ?? "")}
              onChange={event => {
                const value = event.target.value;
                locationRequest.current += 1;
                setLocationStatus(null);
                onSelectionChange({
                  useAddress: value === "address",
                  fromId: value === "address" ? "" : value,
                  toId: selection.toId === value ? "" : selection.toId,
                  picking: value ? "to" : "from",
                });
              }}
            >
              <option value="">Choose a starting stop</option>
              {pins.map(({ stop, number }) => (
                <option key={stop.id} value={stop.id}>
                  {number}. {stop.name}
                </option>
              ))}
              <option value="address">Search or enter a starting point</option>
            </select>
            {selection.useAddress && (
              <div className="mt-2">
                {!locationStatus?.busy && (
                  <DestinationAutocomplete
                    onSelect={setStartingAddress}
                    forRoute
                  />
                )}

                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm mt-2"
                  disabled={locationStatus?.busy}
                  onClick={useCurrentLocation}
                >
                  {locationStatus?.busy
                    ? "Getting location…"
                    : "Use my location"}
                </button>
                {locationStatus?.error && (
                  <p className="form-text mb-0" role="status">
                    {locationStatus.error}
                  </p>
                )}
                {selection.originCoordinates && (
                  <p className="form-text mb-0" role="status">
                    Using your current location.
                  </p>
                )}
              </div>
            )}
            <div className="d-flex flex-wrap gap-3 mt-1">
              {!selection.useAddress && (
                <button
                  type="button"
                  className="btn btn-link btn-sm px-0"
                  aria-pressed={selection.picking === "from"}
                  onClick={() => onSelectionChange({ picking: "from" })}
                >
                  Pick From on map or itinerary
                </button>
              )}
              <button
                type="button"
                className="btn btn-link btn-sm px-0"
                disabled={!fromStop && !selection.useAddress}
                onClick={() => {
                  locationRequest.current += 1;
                  setLocationStatus(null);
                  onSelectionChange({
                    fromId: "",
                    address: "",
                    originCoordinates: null,
                    useAddress: false,
                    picking: "from",
                  });
                }}
              >
                Clear From
              </button>
            </div>
          </div>
          <div>
            <label className="form-label" htmlFor={`${fieldId}-to`}>
              To
            </label>
            <select
              id={`${fieldId}-to`}
              className="form-select"
              value={toStop?.id ?? ""}
              onChange={event =>
                onSelectionChange({ toId: event.target.value, picking: "to" })
              }
            >
              <option value="">Choose a destination stop</option>
              {pins.map(({ stop, number }) => (
                <option
                  key={stop.id}
                  value={stop.id}
                  disabled={
                    !selection.useAddress && selection.fromId === stop.id
                  }
                >
                  {number}. {stop.name}
                </option>
              ))}
            </select>
            <div className="d-flex flex-wrap gap-3 mt-1">
              <button
                type="button"
                className="btn btn-link btn-sm px-0"
                aria-pressed={selection.picking === "to"}
                onClick={() => onSelectionChange({ picking: "to" })}
              >
                Pick To on map or itinerary
              </button>
              <button
                type="button"
                className="btn btn-link btn-sm px-0"
                disabled={!toStop}
                onClick={() => onSelectionChange({ toId: "", picking: "to" })}
              >
                Clear To
              </button>
            </div>
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={
              !origin ||
              !destination ||
              currentRoute?.busy ||
              locationStatus?.busy
            }
          >
            {currentRoute?.busy ? "Checking route…" : "Check route"}
          </button>
        </div>
        {currentRoute?.error && (
          <p role="alert" className="text-danger mt-2 mb-0">
            {currentRoute.error}
          </p>
        )}
        {route && (
          <div className="alert alert-primary d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3 mb-0">
            <span role="status">
              Driving estimate · {distance} mi ·{" "}
              {minutes < 60
                ? `${minutes} min`
                : `${Math.floor(minutes / 60)} hr ${minutes % 60} min`}
            </span>
            <a
              className="btn btn-outline-primary btn-sm"
              href={`https://www.google.com/maps/dir/?${directionsParams}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open directions in Google Maps"
            >
              View Map
            </a>
          </div>
        )}
      </form>
    </section>
  );
}
