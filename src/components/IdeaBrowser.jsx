import { useEffect, useId, useState } from "react";
import api from "../api/axios";

export function useIdeaCatalog() {
  const [catalog, setCatalog] = useState({
    ideas: [],
    loading: true,
    error: "",
  });

  useEffect(() => {
    const controller = new AbortController();

    api.get("/api/ideas", { signal: controller.signal }).then(
      ({ data }) =>
        setCatalog({ ideas: data.ideas, loading: false, error: "" }),
      () => {
        if (!controller.signal.aborted) {
          setCatalog({
            ideas: [],
            loading: false,
            error: "Unable to load ideas.",
          });
        }
      },
    );

    return () => controller.abort();
  }, []);

  return catalog;
}

export default function IdeaBrowser({
  catalog,
  suggestedCities,
  airportCodes = [],
  itineraryStops = [],
  hiddenIds,
  busy,
  onSave,
}) {
  const fieldId = useId();
  const [city, setCity] = useState(null);
  const [airportSuggestion, setAirportSuggestion] = useState(null);
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const { ideas, error, loading } = catalog;
  const cities = [...new Set(ideas.map(idea => idea.city))];

  // Check the suggested cities in itinerary order.
  const suggestedCity = suggestedCities
    .map(value =>
      cities.find(
        candidate => value?.trim().toLowerCase() === candidate.toLowerCase(),
      ),
    )
    .find(Boolean);

  const airportCodeKey = [
    ...new Set(
      airportCodes
        .map(code => code?.trim().toUpperCase())
        .filter(code => /^[A-Z0-9]{3}$/.test(code ?? "")),
    ),
  ].join(",");

  useEffect(() => {
    if (loading || error || city !== null || suggestedCity || !airportCodeKey) {
      return;
    }

    const controller = new AbortController();

    // Use the first airport whose city has ideas in the catalog.
    async function findAirportCity() {
      for (const code of airportCodeKey.split(",")) {
        try {
          const { data } = await api.get("/api/destinations/search", {
            params: { q: code },
            signal: controller.signal,
          });

          if (controller.signal.aborted) return;

          const airport = data.find(
            result => result.airport_code?.trim().toUpperCase() === code,
          );
          const airportCity = airport?.city?.trim().toLowerCase();
          const matchingIdea = ideas.find(
            idea => idea.city.toLowerCase() === airportCity,
          );

          if (matchingIdea) {
            setAirportSuggestion({
              key: airportCodeKey,
              city: matchingIdea.city,
            });
            return;
          }
        } catch {
          if (controller.signal.aborted) return;
          // Continue to the next airport after a failed lookup.
        }
      }
    }

    findAirportCity();
    return () => controller.abort();
  }, [airportCodeKey, city, error, ideas, loading, suggestedCity]);

  const airportCity =
    airportSuggestion?.key === airportCodeKey ? airportSuggestion.city : "";
  const selectedCity = city ?? suggestedCity ?? airportCity;
  const localIdeas = ideas.filter(idea => idea.city === selectedCity);
  const categories = ["All", ...new Set(localIdeas.map(idea => idea.category))];

  const activeSearch =
    search?.city === selectedCity && search.category === category
      ? search
      : null;
  const matchingIdeas =
    activeSearch?.ideas ??
    localIdeas.filter(idea => category === "All" || idea.category === category);
  const hiddenIdeaIds = new Set(hiddenIds);

  const selectedCityKey = selectedCity.trim().toLowerCase();
  const neighborhoodNames = new Set(
    itineraryStops
      .filter(stop => stop.city?.trim().toLowerCase() === selectedCityKey)
      .map(stop => stop.name?.trim().toLowerCase())
      .filter(Boolean),
  );

  const visibleIdeas = matchingIdeas
    .filter(idea => !hiddenIdeaIds.has(idea.id))
    .sort(
      (first, second) =>
        Number(
          neighborhoodNames.has(second.neighborhood?.trim().toLowerCase()),
        ) -
        Number(neighborhoodNames.has(first.neighborhood?.trim().toLowerCase())),
    );

  function clearSearch() {
    setSearch(null);
    setSearchError("");
  }

  async function searchIdeas(event) {
    event.preventDefault();
    const request = query.trim();
    if (!request || searching) return;

    clearSearch();
    setSearching(true);
    try {
      const { data } = await api.post("/api/ideas/search", {
        city: selectedCity,
        category,
        query: request,
      });
      setSearch({ city: selectedCity, category, ...data });
    } catch (err) {
      setSearchError(
        err.response?.data?.message || "Unable to search ideas. Try again.",
      );
    } finally {
      setSearching(false);
    }
  }

  if (loading) return <p role="status">Loading ideas…</p>;
  if (error)
    return (
      <p role="alert" className="text-danger">
        {error}
      </p>
    );

  return (
    <>
      <label className="form-label" htmlFor={fieldId}>
        Destination
      </label>
      <select
        id={fieldId}
        className="form-select mb-3"
        value={selectedCity}
        disabled={searching}
        onChange={event => {
          setCity(event.target.value);
          setCategory("All");
          clearSearch();
        }}
      >
        <option value="">Choose a city</option>
        {cities.map(option => (
          <option key={option}>{option}</option>
        ))}
      </select>

      {!selectedCity && (
        <p className="text-muted mb-0">Choose a city to see available ideas.</p>
      )}

      {selectedCity && (
        <>
          <div
            role="group"
            aria-label="Filter ideas by interest"
            className="d-flex flex-wrap gap-2 mb-3"
          >
            {categories.map(option => (
              <button
                key={option}
                type="button"
                className={`btn btn-sm ${category === option ? "btn-primary" : "btn-outline-primary"}`}
                aria-pressed={category === option}
                disabled={searching}
                onClick={() => {
                  setCategory(option);
                  clearSearch();
                }}
              >
                {option}
              </button>
            ))}
          </div>
          <form onSubmit={searchIdeas} className="mb-3">
            <label className="form-label" htmlFor={`${fieldId}-search`}>
              What are you in the mood for?
            </label>
            <div className="d-flex flex-wrap gap-2">
              <input
                id={`${fieldId}-search`}
                type="search"
                className="form-control flex-fill w-auto"
                placeholder="A beach for a morning walk"
                value={query}
                maxLength={200}
                disabled={searching}
                onChange={event => {
                  setQuery(event.target.value);
                  clearSearch();
                }}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!query.trim() || searching}
              >
                Search ideas
              </button>
              {activeSearch && (
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => {
                    setQuery("");
                    clearSearch();
                  }}
                >
                  Clear search
                </button>
              )}
            </div>
          </form>
          {searching && <p role="status">Searching ideas…</p>}
          {searchError && (
            <p role="alert" className="text-danger">
              {searchError}
            </p>
          )}
          {!searching && (activeSearch || !visibleIdeas.length) && (
            <p role="status" className="small text-muted">
              {visibleIdeas.length
                ? `${visibleIdeas.length} ${activeSearch?.mode === "ai" ? "AI-ranked" : "keyword"} ${visibleIdeas.length === 1 ? "match" : "matches"}`
                : matchingIdeas.length
                  ? "All matching ideas are already saved or added."
                  : "No matching ideas in this catalog. Try another search or clear your filters."}
            </p>
          )}
          <div className="row row-cols-1 row-cols-sm-2 g-3">
            {!searching &&
              visibleIdeas.map(idea => (
                <div key={idea.id} className="col">
                  <article className="card h-100">
                    <div className="card-body">
                      <h4 className="h6">{idea.name}</h4>
                      <p className="small text-muted">{idea.category}</p>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        disabled={busy}
                        onClick={() => onSave(idea.id)}
                        aria-label={`Save ${idea.name}`}
                      >
                        Save
                      </button>
                    </div>
                  </article>
                </div>
              ))}
          </div>
        </>
      )}
    </>
  );
}
