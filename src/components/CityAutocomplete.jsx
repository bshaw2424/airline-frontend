import { useEffect, useRef, useState } from "react";
import { useJsApiLoader } from "@react-google-maps/api";

export default function DestinationAutocomplete({
  onSelect,
  onClear,
  disabled,
  forRoute = false,
}) {
  const manualEntry = forRoute
    ? "Enter the starting point below."
    : "Enter the destination below.";
  const containerRef = useRef(null);
  const [error, setError] = useState("");
  const [resetCount, setResetCount] = useState(0);
  const { isLoaded, loadError } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: process.env.REACT_APP_API_KEY,
  });

  useEffect(() => {
    if (!isLoaded) return;

    const container = containerRef.current;
    let active = true;
    let selection = 0;
    let widget;

    const handleSelect = async ({ placePrediction }) => {
      const currentSelection = ++selection;
      setError("");

      try {
        const place = placePrediction.toPlace();
        await place.fetchFields({
          fields: forRoute
            ? ["formattedAddress"]
            : ["displayName", "addressComponents"],
        });
        if (!active || currentSelection !== selection) return;

        if (forRoute) {
          const address = place.formattedAddress?.trim();
          if (address && address.length <= 250) {
            onSelect(address);
          } else {
            setError(manualEntry);
          }
          return;
        }

        const addressPart = type =>
          place.addressComponents?.find(part => part.types.includes(type))
            ?.longText ?? "";

        const name = place.displayName?.trim();
        if (!name || name.length > 150) {
          setError("Enter the destination name and location below.");
          return;
        }

        onSelect({
          name,
          city:
            addressPart("locality") ||
            addressPart("postal_town") ||
            addressPart("sublocality_level_1") ||
            addressPart("administrative_area_level_3"),
          state: addressPart("administrative_area_level_1"),
          country: addressPart("country"),
        });
      } catch {
        if (active && currentSelection === selection) {
          setError(`Could not load place details. ${manualEntry}`);
        }
      }
    };

    const handleSearchError = () => {
      setError(`Place search is unavailable. ${manualEntry}`);
    };

    const initialize = async () => {
      try {
        const { PlaceAutocompleteElement } =
          await window.google.maps.importLibrary("places");

        if (!active) return;

        widget = new PlaceAutocompleteElement();
        if (onClear) {
          widget.noClearButton = true;
        }
        if (forRoute) {
          widget.style.width = "100%";
          widget.style.minWidth = "0";
          widget.style.boxSizing = "border-box";
        }
        widget.placeholder = forRoute
          ? "Search for a hotel or address"
          : "Search for a city, hotel, or attraction";
        widget.description = forRoute
          ? "Search for a route starting point"
          : "Search for a place to fill the destination fields";
        widget.addEventListener("gmp-select", handleSelect);
        widget.addEventListener("gmp-error", handleSearchError);
        container.appendChild(widget);
      } catch (error) {
        if (active) {
          console.error(
            "Destination autocomplete initialization failed:",
            error,
          );
          handleSearchError();
        }
      }
    };

    initialize();

    return () => {
      active = false;
      widget?.removeEventListener("gmp-select", handleSelect);
      widget?.removeEventListener("gmp-error", handleSearchError);
      widget?.remove();
    };
  }, [isLoaded, onSelect, onClear, forRoute, resetCount, manualEntry]);

  useEffect(() => {
    const container = containerRef.current;
    if (container) container.inert = disabled;
  }, [disabled]);

  return (
    <div className="mb-3">
      <div className="form-label">Find a place (optional)</div>
      <div ref={containerRef} />
      {onClear && isLoaded && !loadError && (
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary mt-2"
          disabled={disabled}
          onClick={() => {
            setError("");
            setResetCount(count => count + 1);
            onClear();
          }}
        >
          Clear place
        </button>
      )}
      {(loadError || error) && (
        <p role="status" className="form-text">
          {error || `Place search is unavailable. ${manualEntry}`}
        </p>
      )}
    </div>
  );
}
