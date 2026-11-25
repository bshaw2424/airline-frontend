import { useEffect, useRef, useState } from "react";
import { useJsApiLoader } from "@react-google-maps/api";

export default function CityAutocomplete({ onSelect, disabled }) {
  const containerRef = useRef(null);
  const widgetRef = useRef(null);
  const [error, setError] = useState("");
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
        await place.fetchFields({ fields: ["addressComponents"] });
        if (!active || currentSelection !== selection) return;

        const addressPart = type =>
          place.addressComponents?.find(part => part.types.includes(type))
            ?.longText ?? "";

        const city = addressPart("locality") || addressPart("postal_town");

        if (!city) {
          setError("City details are unavailable. Enter the location below.");
          return;
        }

        onSelect({
          city,
          state: addressPart("administrative_area_level_1"),
          country: addressPart("country"),
        });
      } catch {
        if (active && currentSelection === selection) {
          setError("Could not load city details. Enter the location below.");
        }
      }
    };

    const handleSearchError = () => {
      setError("City search is unavailable. Enter the location below.");
    };

    const initialize = async () => {
      try {
        const { PlaceAutocompleteElement } =
          await window.google.maps.importLibrary("places");

        if (!active) return;

        widget = new PlaceAutocompleteElement({
          includedPrimaryTypes: ["(cities)"],
        });
        widget.placeholder = "Search for a city";
        widget.description = "Search for a city to fill the location fields";
        widget.addEventListener("gmp-select", handleSelect);
        widget.addEventListener("gmp-error", handleSearchError);
        widgetRef.current = widget;
        container.appendChild(widget);
      } catch (error) {
        if (active) {
          console.error("City autocomplete initialization failed:", error);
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
      widgetRef.current = null;
    };
  }, [isLoaded, onSelect]);

  useEffect(() => {
    const container = containerRef.current;
    if (container) container.inert = disabled;
  }, [disabled]);

  return (
    <div className="mb-3">
      <div className="form-label">Find a city (optional)</div>
      <div ref={containerRef} />
      {(loadError || error) && (
        <p role="status" className="form-text">
          {error || "City search is unavailable. Enter the location below."}
        </p>
      )}
    </div>
  );
}
