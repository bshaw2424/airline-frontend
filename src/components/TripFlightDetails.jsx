import { createPortal } from "react-dom";
import { createContext, useContext, useLayoutEffect, useRef } from "react";
import "./FlightDialog.css";
import {
  destination,
  suggest,
  types,
  routeLabel,
  outboundAirport,
} from "./flightRoutes";
import FlightConfirmationImport from "./FlightConfirmationImport";
import { useEffect, useId, useState } from "react";
import { MdFlight, MdAdd, MdExpandMore } from "react-icons/md";
import api from "../api/axios";
import "./TripTravel.css";

// Match the carrier names and booking codes in AirlineListDataLinks.
const airlineCodes = {
  "Alaska Airlines": "AS",
  "Allegiant Air": "G4",
  "American Airlines": "AA",
  "Delta Airlines": "DL",
  "Frontier Airlines": "F9",
  "Hawaiian Airlines": "AS",
  "JetBlue Airways": "B6",
  "Southwest Airlines": "WN",
  "Spirit Airlines": "NK",
  "United Airlines": "UA",
};

function carrierName(name = "") {
  return Object.keys(airlineCodes).find(
    key => key.toLowerCase() === name.trim().toLowerCase(),
  );
}

// Older entries may contain either "1234" or "AA 1234".
function flightParts(flight) {
  const name = carrierName(flight.airline);
  const code = name ? airlineCodes[name] : "";
  const raw = (flight.flightNumber || "").toUpperCase().trim();
  const number =
    code && raw.startsWith(code) ? raw.slice(code.length).trim() : raw;
  return { name, code, number };
}

const ShowFlightErrors = createContext(false);

function FlightInput(props) {
  const attempted = useContext(ShowFlightErrors);
  const input = useRef(null);
  const messageId = useId();
  const [message, setMessage] = useState("");
  useLayoutEffect(() => {
    const field = input.current;
    const validity = field.validity;
    let next = "";
    if (attempted && field.willValidate && !validity.valid) {
      if (validity.valueMissing) {
        next =
          field.type === "time"
            ? "Choose a time or clear the date."
            : "Choose a date or clear the time.";
      } else if (validity.rangeUnderflow) {
        next = "Choose " + field.min + " or later.";
      } else {
        next = field.title || field.validationMessage;
      }
    }
    if (message !== next) setMessage(next);
  }, [
    attempted,
    message,
    props.value,
    props.required,
    props.min,
    props.max,
    props.pattern,
    props.type,
    props.disabled,
    props.title,
  ]);
  return (
    <>
      <input
        {...props}
        ref={input}
        aria-invalid={message ? "true" : undefined}
        aria-describedby={message ? messageId : props["aria-describedby"]}
        style={
          message
            ? {
                ...props.style,
                borderColor: "#b42318",
                boxShadow: "0 0 0 2px #b4231826",
              }
            : props.style
        }
      />
      {message && (
        <div id={messageId} className="small text-danger w-100 mt-1">
          {message}
        </div>
      )}
    </>
  );
}

function AirlineFields({ flight, update, formId, disabled }) {
  const id = useId();
  const { name, code, number } = flightParts(flight);
  const [manual, setManual] = useState(false);
  const other = manual || (!name && Boolean(flight.airline));
  const common = { form: formId, disabled };

  function selectCarrier(event) {
    const selected = event.target.value;
    setManual(selected === "other");
    const airline = selected === "other" ? "" : selected;
    const prefix = airline ? airlineCodes[airline] : "";
    update({ airline, flightNumber: number ? prefix + number : "" });
  }

  return (
    <>
      <div className="col-12 col-sm-6">
        <label className="form-label small" htmlFor={id}>
          Airline
        </label>
        <select
          {...common}
          id={id}
          className="form-select"
          value={other ? "other" : name || ""}
          onChange={selectCarrier}
        >
          <option value="">Choose an airline</option>
          {Object.entries(airlineCodes).map(([label, prefix]) => (
            <option key={label} value={label}>
              {label} ({prefix})
            </option>
          ))}
          <option value="other">Other airline</option>
        </select>
        {other && (
          <FlightInput
            {...common}
            className="form-control mt-2"
            aria-label="Other airline name"
            placeholder="Airline name"
            maxLength={100}
            value={flight.airline || ""}
            onChange={e => update({ airline: e.target.value })}
          />
        )}
      </div>
      <div className="col-12 col-sm-6">
        <label className="form-label small" htmlFor={id + "-number"}>
          Flight number
        </label>
        <div className="input-group">
          {code && <span className="input-group-text fw-semibold">{code}</span>}
          <FlightInput
            {...common}
            id={id + "-number"}
            className="form-control"
            aria-label={code ? "Flight number after " + code : "Flight number"}
            inputMode="numeric"
            maxLength={4}
            pattern="[0-9]{1,4}"
            title="Enter 1 to 4 digits without the airline code"
            placeholder="0001"
            value={number}
            onChange={event => {
              const digits = event.target.value;
              if (/^[0-9]{0,4}$/.test(digits)) {
                update({ flightNumber: digits ? code + digits : "" });
              }
            }}
          />
        </div>
      </div>
    </>
  );
}

function AirportField({ label, value, update, disabled, formId }) {
  const original = useRef(value);
  const id = useId();
  const [active, setActive] = useState(false);
  const [results, setResults] = useState([]);
  const [message, setMessage] = useState("");
  const query = value.trim().toLowerCase();

  useEffect(() => {
    setResults([]);
    setMessage("");
    if (disabled || !active || query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setMessage("Searching airports…");
      try {
        const { data } = await api.get("/api/destinations/search", {
          params: { q: query },
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        const airports = data
          .filter(a => /^[a-z0-9]{3}$/i.test(a.airport_code))
          .slice(0, 10);
        setResults(airports);
        setMessage(
          airports.length
            ? ""
            : "No matches. Try another city or enter a three-character code.",
        );
      } catch {
        if (!controller.signal.aborted)
          setMessage(
            "Airport search unavailable. Enter the airport code directly.",
          );
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, active, disabled]);

  return (
    <div className="col-12 col-sm-6">
      <label htmlFor={id} className="form-label small">
        {label}
      </label>
      <FlightInput
        id={id}
        form={formId}
        className="form-control"
        disabled={disabled}
        autoComplete="off"
        maxLength={100}
        placeholder="City, airport name or code"
        value={value}
        pattern="[A-Za-z0-9]{3}"
        title="Choose an airport or enter its three-character code"
        onFocus={() => {
          original.current = value;
          setActive(true);
        }}
        onBlur={e => {
          const code = e.target.value.trim().toUpperCase();
          if (
            original.current !== value &&
            /^[A-Z0-9]{3}$/.test(code) &&
            !e.currentTarget.parentElement.contains(e.relatedTarget)
          )
            update(code, true);
        }}
        onKeyDown={e => {
          if (e.key === "Escape") setActive(false);
        }}
        onChange={e => {
          setActive(true);
          const text = e.target.value;
          update(text);
        }}
      />
      {message && (
        <div role="status" className="form-text">
          {message}
        </div>
      )}
      {active && results.length > 0 && (
        <div
          className="list-group mt-1"
          style={{ maxHeight: 220, overflowY: "auto" }}
        >
          {results.map(airport => (
            <button
              key={airport.airport_code}
              type="button"
              disabled={disabled}
              className="list-group-item list-group-item-action small text-break"
              onClick={() => {
                update(airport.airport_code.toUpperCase(), true);
                document.getElementById(id)?.focus();
                setActive(false);
              }}
            >
              <strong>{airport.airport_code}</strong> ·{" "}
              {[airport.airport_name, airport.city].filter(Boolean).join(", ")}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const MAX_FLIGHTS = 20;
const selectableTypes = Object.entries(types).filter(
  ([key]) => key !== "additionalTraveler",
);

// Older group entries behave as outbound flights without changing stored data.
function displayType(type) {
  return type === "additionalTraveler" ? "outbound" : type;
}
// Only complete local timestamps are sent to the server.
function incomplete(value) {
  return Boolean(value && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value));
}

// Translate departure + one minute into the arrival airport's local clock.
function arrivalFloor(flight, stop) {
  const date = flight.departureTime?.split("T")[0];
  if (!date || incomplete(flight.departureTime)) return { date };
  const airport = destination(flight, stop)?.toUpperCase();
  const zone = zones[airport];
  const start = instant(flight.departureTime, flight.departureAirportCode);
  if (start == null || !zone) return { date };
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(start + 60000).map(p => [p.type, p.value]),
  );
  const localDay = [parts.year, parts.month, parts.day].join("-");
  const time = parts.hour + ":" + parts.minute;
  if (instant(localDay + "T" + time, airport) == null) return { date };
  return { date: localDay, time };
}

function tooEarly(flight, stop) {
  if (!flight.arrivalTime || incomplete(flight.arrivalTime)) return false;
  const floor = arrivalFloor(flight, stop);
  const [day, time] = flight.arrivalTime.split("T");
  return Boolean(
    floor.date &&
    (day < floor.date ||
      (day === floor.date && floor.time && time < floor.time)),
  );
}

function FlightSchedule({ flight, stop, update, disabled, formId }) {
  const showErrors = useContext(ShowFlightErrors);
  const floor = arrivalFloor(flight, stop);
  const [depart = ""] = (flight.departureTime || "").split("T");
  const [arrive = "", arrivalClock = ""] = (flight.arrivalTime || "").split(
    "T",
  );
  const [expanded, setExpanded] = useState(false);
  const different =
    expanded ||
    Boolean((arrive && arrive !== depart) || (!arrive && arrivalClock));
  const separate = different || !depart;
  function toggleDay(checked) {
    setExpanded(checked);
    let date = depart;
    if (checked) {
      const next = new Date(depart + "T00:00:00Z");
      next.setUTCDate(next.getUTCDate() + 1);
      date = next.toISOString().slice(0, 10);
    }
    update({
      arrivalTime: checked || arrivalClock ? date + "T" + arrivalClock : "",
    });
  }
  const id = useId();
  return ["departure", "arrival"].map(side => {
    const key = side + "Time";
    const label = side === "departure" ? "Departure" : "Arrival";
    const [day = "", time = ""] = (flight[key] || "").split("T");
    const missing = incomplete(flight[key]);
    function change(date, clock) {
      const changes = { [key]: date || clock ? date + "T" + clock : "" };
      if (side === "arrival" && !separate) {
        changes.arrivalTime = clock ? depart + "T" + clock : "";
      }
      if (
        side === "departure" &&
        !different &&
        (!arrive || arrive === depart)
      ) {
        changes.arrivalTime = arrivalClock ? date + "T" + arrivalClock : "";
      }
      update(changes);
    }
    return (
      <div
        key={key}
        className="col-12"
        style={{ minWidth: 0, gridColumn: "1 / -1" }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,190px),1fr))",
            gap: 10,
          }}
        >
          {["date", "time"].map(type => {
            const isDate = type === "date";
            if (side === "arrival" && isDate && !separate) return null;
            const inputId = id + side + type;
            const effectiveDay = side === "arrival" && !separate ? depart : day;
            return (
              <div key={type} style={{ minWidth: 0 }}>
                <label
                  className="form-label small fw-semibold"
                  htmlFor={inputId}
                >
                  {label} {type}
                </label>
                <FlightInput
                  className="form-control"
                  style={{ minWidth: 0, width: "100%" }}
                  id={inputId}
                  type={type}
                  form={formId}
                  disabled={disabled}
                  min={
                    side !== "arrival"
                      ? undefined
                      : isDate
                        ? floor.date
                        : effectiveDay === floor.date
                          ? floor.time
                          : undefined
                  }
                  required={Boolean(isDate ? time : day)}
                  aria-describedby={missing ? id + side : undefined}
                  value={isDate ? day : time}
                  onChange={e =>
                    isDate
                      ? change(e.target.value, time)
                      : change(day, e.target.value)
                  }
                />
              </div>
            );
          })}
        </div>
        {side === "arrival" && depart && (
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 9,
              marginTop: 10,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={different}
              disabled={disabled}
              style={{
                width: 18,
                height: 18,
                flexShrink: 0,
                accentColor: "#075e9e",
              }}
              onChange={e => toggleDay(e.target.checked)}
            />
            Arrives on a different day
          </label>
        )}
        {side === "arrival" && floor.date && (
          <div className="form-text">
            Earliest arrival in local time ·{" "}
            {floor.time
              ? formatLocalTime(floor.date + "T" + floor.time)
              : floor.date}
          </div>
        )}
        {missing && !showErrors && (
          <div
            className="form-text text-warning-emphasis"
            role="status"
            id={id + side}
          >
            Enter the {side} {day ? "time" : "date"} or clear both fields.
          </div>
        )}
      </div>
    );
  });
}

const fields = [
  {
    name: "travelers",
    label: "Travelers",
    maxLength: 150,
    placeholder: "Me, Alex, Jordan",
  },
];

// Keep group and connection order intact within each section.
function returnsLast(rows) {
  return [
    ...rows.filter(row => row.flightType !== "return"),
    ...rows.filter(row => row.flightType === "return"),
  ];
}

function chooseAirport(current, code) {
  if (!code || current === code) return undefined;
  if (
    current &&
    !window.confirm("Change Fly into from " + current + " to " + code + "?")
  )
    return undefined;
  return { arrivalAirportCode: code, arrivalAirportName: "" };
}

export function useAirportName(airport, setAirport) {
  const code = airport?.arrivalAirportCode;
  const name = airport?.arrivalAirportName;
  useEffect(() => {
    if (!code || name) return;
    const controller = new AbortController();
    api
      .get("/api/destinations/search", {
        params: { q: code },
        signal: controller.signal,
      })
      .then(({ data }) => {
        const match = data.find(a => a.airport_code?.toUpperCase() === code);
        const label = match?.airport_name?.trim() || match?.name?.trim();
        if (label && !controller.signal.aborted) {
          setAirport(current =>
            current?.arrivalAirportCode === code && !current.arrivalAirportName
              ? { ...current, arrivalAirportName: label }
              : current,
          );
        }
      })
      .catch(() => {
        /* Airport code alone is valid if lookup fails. */
      });
    return () => controller.abort();
  }, [code, name, setAirport]);
}

export function FlightDetailsFields({
  flights,
  single = false,
  revealErrors = false,
  onChange,
  arrivalAirportCode,
  disabled,
  formId,
}) {
  const fieldId = useId();

  const [attempted, setAttempted] = useState(false);
  const [revision, setRevision] = useState(0);

  function changeRows(rows, code) {
    const ordered = returnsLast(rows);
    if (ordered.some((row, i) => row !== rows[i])) setRevision(n => n + 1);
    onChange(ordered, single ? code : chooseAirport(arrivalAirportCode, code));
  }

  function updateFlight(index, changes, commitAirport = false) {
    const next = flights.map((flight, position) =>
      position === index ? { ...flight, ...changes } : flight,
    );
    const code =
      commitAirport &&
      !["return", "other", "additionalTraveler"].includes(
        next[index].flightType,
      )
        ? outboundAirport(next)
        : undefined;
    changeRows(next, code);
  }

  return (
    <ShowFlightErrors.Provider value={attempted || revealErrors}>
      <section
        className="mt-3"
        aria-label="Optional flight details"
        onInvalidCapture={() => setAttempted(true)}
      >
        {!single && (
          <>
            <h4 className="h6 mb-1">Flight details (optional)</h4>
            <p className="small text-muted mb-2">
              Flying through another airport? Enter the layover as your first
              arrival, then add a connection.
            </p>
            {process.env.REACT_APP_FLIGHT_IMPORT === "true" && (
              <FlightConfirmationImport
                flights={flights}
                stop={arrivalAirportCode}
                disabled={disabled}
                append={(rows, code) => changeRows([...flights, ...rows], code)}
              />
            )}
          </>
        )}
        {flights.map((flight, index) => (
          <div
            key={revision + "-" + index}
            className="border rounded-3 p-3 mb-2"
          >
            {!single && (
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <h5 className="h6 mb-0 d-flex align-items-center gap-2">
                  <MdFlight aria-hidden="true" /> Flight {index + 1}
                </h5>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  disabled={disabled}
                  onClick={() => {
                    if (!window.confirm("Remove this flight?")) return;
                    setRevision(value => value + 1);
                    changeRows(
                      flights.filter((_, position) => position !== index),
                    );
                  }}
                >
                  Remove flight {index + 1}
                </button>
              </div>
            )}
            <div className="row g-2">
              <label className="col-12 small">
                Flight type
                <select
                  className="form-select"
                  disabled={disabled}
                  value={displayType(flight.flightType) || ""}
                  onChange={e =>
                    updateFlight(index, { flightType: e.target.value })
                  }
                >
                  {!flight.flightType && (
                    <option value="">Choose type (optional)</option>
                  )}
                  {selectableTypes.map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <AirlineFields
                flight={flight}
                update={changes => updateFlight(index, changes)}
                disabled={disabled}
                formId={formId}
              />
              <AirportField
                label="Departure airport"
                value={flight.departureAirportCode || ""}
                update={value =>
                  updateFlight(index, { departureAirportCode: value })
                }
                disabled={disabled}
                formId={formId}
              />
              <AirportField
                label="Arrival airport"
                value={
                  flight.arrivalAirportCode ??
                  destination(flight, arrivalAirportCode) ??
                  ""
                }
                update={(value, commit) =>
                  updateFlight(index, { arrivalAirportCode: value }, commit)
                }
                disabled={disabled}
                formId={formId}
              />
              <FlightSchedule
                flight={flight}
                stop={arrivalAirportCode}
                disabled={disabled}
                formId={formId}
                update={changes => updateFlight(index, changes)}
              />
              {fields.map(field => {
                const id = `${fieldId}-${index}-${field.name}`;
                return (
                  <div
                    key={field.name}
                    className={
                      field.name === "travelers" ? "col-12" : "col-12 col-sm-6"
                    }
                    style={{ minWidth: 0 }}
                  >
                    <label htmlFor={id} className="form-label small">
                      {field.label}
                    </label>
                    <FlightInput
                      id={id}
                      form={formId}
                      className="form-control"
                      style={{ minWidth: 0, maxWidth: "100%" }}
                      type={field.type ?? "text"}
                      value={flight[field.name] ?? ""}
                      maxLength={field.maxLength}
                      placeholder={field.placeholder}
                      disabled={disabled}
                      onChange={event =>
                        updateFlight(index, {
                          [field.name]: event.target.value,
                        })
                      }
                    />
                  </div>
                );
              })}
            </div>
            <p className="form-text mb-0">
              Enter times in each airport’s local time.
            </p>
          </div>
        ))}
        {!single && flights.length < MAX_FLIGHTS && (
          <AddFlight
            key={
              revision +
              ":" +
              flights.length +
              ":" +
              flights.map(f => f.flightType).join("|")
            }
            flights={flights}
            stop={arrivalAirportCode}
            disabled={disabled}
            add={flight => changeRows([...flights, flight])}
          />
        )}
      </section>
    </ShowFlightErrors.Provider>
  );
}

function AddFlight({ flights, stop, disabled, add }) {
  const [showOptions, setShowOptions] = useState(false);
  const [kind, setKind] = useState("");
  const [selectedFrom, setFrom] = useState(null);
  const lastLeg = flights.reduce(
    (last, row, i) => (row.flightType === "return" ? last : i),
    -1,
  );
  const from = selectedFrom ?? (lastLeg >= 0 ? lastLeg : flights.length - 1);
  const [start, setStart] = useState(null);
  const previous = flights[from];
  const [sameAirline, setSameAirline] = useState(false);
  const carrier = previous?.airline?.trim() || "";
  const origins = flights
    .map((f, i) => i)
    .filter(
      i =>
        i <= from &&
        ["outbound", "additionalTraveler"].includes(flights[i].flightType) &&
        (flights[i].travelers || "") === (previous?.travelers || ""),
    );
  const origin = start ?? origins[origins.length - 1] ?? 0;
  const options = flights.map((f, i) => (
    <option value={i} key={i}>
      {i + 1}. {f.departureAirportCode || "?"} → {destination(f, stop) || "?"}{" "}
      {f.travelers}
    </option>
  ));
  const next = suggest(kind || "outbound", stop, previous, flights[origin]);
  if (sameAirline && carrier) next.airline = carrier;
  if (kind === "connecting" && previous?.arrivalTime?.split("T")[0]) {
    const day = previous.arrivalTime.split("T")[0];
    next.departureTime = day + "T";
  }
  if (flights.length > 0 && !showOptions) {
    return (
      <button
        type="button"
        disabled={disabled}
        className="btn btn-sm btn-outline-primary align-self-start"
        onClick={() => setShowOptions(true)}
      >
        <MdAdd aria-hidden="true" /> Add to flight
      </button>
    );
  }

  function cancelAdd() {
    setShowOptions(false);
    setKind("");
    setSameAirline(false);
    setFrom(null);
    setStart(null);
  }

  return (
    <div className="d-flex flex-column gap-2">
      {flights.length > 0 && (
        <label className="small">
          What are you adding?
          <select
            className="form-select"
            disabled={disabled}
            value={kind}
            onChange={e => {
              setKind(e.target.value);
              setSameAirline(false);
              setFrom(null);
              setStart(null);
            }}
          >
            <option value="">Choose a flight type</option>
            {selectableTypes.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      {flights.length > 1 && ["return", "connecting"].includes(kind) && (
        <label className="small">
          Continue from
          <select
            className="form-select"
            disabled={disabled}
            value={from}
            onChange={e => {
              setFrom(Number(e.target.value));
              setSameAirline(false);
              setStart(null);
            }}
          >
            {options}
          </select>
        </label>
      )}
      {kind === "return" && flights.length > 1 && (
        <label className="small">
          Return to the departure airport of
          <select
            className="form-select"
            disabled={disabled}
            value={origin}
            onChange={e => setStart(Number(e.target.value))}
          >
            {options}
          </select>
        </label>
      )}
      {kind && carrier && (
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 9,
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={sameAirline}
            disabled={disabled}
            style={{
              width: 18,
              height: 18,
              flexShrink: 0,
              accentColor: "#075e9e",
            }}
            onChange={event => setSameAirline(event.target.checked)}
          />
          <span className="text-break">
            Same airline · <strong>{carrier}</strong> (Flight {from + 1})
          </span>
        </label>
      )}
      {kind && (
        <small>
          Suggested route · {next.departureAirportCode || "Choose origin"} →{" "}
          {next.arrivalAirportCode || "Choose arrival"}. Both airports are
          editable.
        </small>
      )}
      <div className="d-flex flex-wrap gap-2">
        <button
          type="button"
          disabled={disabled || (!!flights.length && !kind)}
          className="btn btn-sm btn-outline-primary"
          onClick={() => {
            add(next);
            cancelAdd();
          }}
        >
          <MdAdd aria-hidden="true" />
          {flights.length ? " Add flight" : " Add flight details"}
        </button>

        {flights.length > 0 && showOptions && (
          <button
            type="button"
            disabled={disabled}
            className="btn btn-sm btn-outline-secondary"
            onClick={cancelAdd}
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}

const localTimeFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

function formatLocalTime(value) {
  if (incomplete(value)) {
    const [day, time] = value.split("T");
    return (day || "Date needed") + " · " + (time || "Time needed");
  }
  const date = new Date(value + ":00Z");
  return Number.isNaN(date.getTime()) ? "" : localTimeFormatter.format(date);
}

export function FlightDetailsSummary({
  gettingThere,
  tripId,
  stopId,
  name,
  onSaved,
}) {
  if (!gettingThere) return null;
  const { mode, departurePlace, note } = gettingThere;
  const flying = mode === "flight";
  const travelNote = note?.trim() && (
    <div className="trip-travel-note">
      <strong>Travel note:</strong> {note}
    </div>
  );
  if (!flying && mode !== "drive") return travelNote || null;

  if (flying)
    return (
      <FlightDialog {...{ gettingThere, tripId, stopId, name, onSaved }} />
    );
  const label = (
    <span>
      <strong>Getting there:</strong> Drive
    </span>
  );
  const origin = !flying && departurePlace?.trim();
  if (!origin && !travelNote) return <div>{label}</div>;

  return (
    <details className="trip-travel">
      <summary>
        {label}
        <MdExpandMore aria-hidden="true" size={24} />
      </summary>
      <div className="trip-travel-body">
        {origin && (
          <div>
            <strong>Drive from:</strong> {origin}
          </div>
        )}
        {travelNote}
      </div>
    </details>
  );
}

// Compare only known zones. Local times at a shared airport need no conversion.
const zones = {};
Object.entries({
  "America/Phoenix": "PHX AZA TUS",
  "America/New_York":
    "MIA FLL JFK LGA EWR MCO BOS ATL BWI CLT DCA IAD PHL TPA DTW RDU PBI MLB",
  "America/Chicago": "DFW DAL ORD MDW IAH HOU MSP AUS BNA STL SAT MSY",
  "America/Denver": "DEN SLC ABQ",
  "America/Los_Angeles": "LAX LAS SAN SEA SFO OAK SJC PDX ONT SNA BUR LGB",
  "Pacific/Honolulu": "HNL OGG KOA",
}).forEach(([zone, list]) =>
  list.split(" ").forEach(code => {
    zones[code] = zone;
  }),
);

function instant(local, airport) {
  const zone = zones[airport?.toUpperCase()];
  if (!zone || !local) return null;
  const wall = Date.parse(local + ":00Z");
  if (!Number.isFinite(wall)) return null;
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    timeZoneName: "longOffset",
  });
  const values = new Set();
  for (const hour of [-24, 24]) {
    const offset = fmt
      .formatToParts(wall + hour * 3600000)
      .find(x => x.type === "timeZoneName")?.value;
    if (offset && /^GMT[+-]\d\d:\d\d$/.test(offset))
      values.add(Date.parse(local + offset.slice(3)));
  }
  return values.size === 1 ? [...values][0] : null;
}

function warning(f, previous, stop) {
  if (incomplete(f.departureTime) || incomplete(f.arrivalTime)) return "";
  const start = instant(f.departureTime, f.departureAirportCode);
  const end = instant(f.arrivalTime, destination(f, stop));
  if (start != null && end != null && end <= start)
    return "Check the dates. Arrival is at or before departure.";
  if (
    f.flightType === "connecting" &&
    previous?.arrivalTime &&
    !incomplete(previous.arrivalTime) &&
    f.departureTime &&
    previous.travelers === f.travelers &&
    f.departureAirportCode &&
    destination(previous, stop)?.toUpperCase() ===
      f.departureAirportCode.toUpperCase() &&
    previous.arrivalTime >= f.departureTime
  )
    return "This connection leaves before or at the previous arrival.";
  return "";
}

function FlightDialog({ gettingThere, tripId, stopId, name, onSaved }) {
  const ref = useRef(null);
  const title = useId();
  const saved = gettingThere.flights || [];
  const [airport, setAirport] = useState(null);
  useAirportName(airport, setAirport);
  const stop = airport?.arrivalAirportCode || gettingThere.arrivalAirportCode;
  const [draft, setDraft] = useState(null);
  const [editing, edit] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [failedRow, setFailedRow] = useState(null);
  const [error, setError] = useState("");
  const dirty =
    draft &&
    (stop !== gettingThere.arrivalAirportCode ||
      JSON.stringify(saved) !== JSON.stringify(draft));
  useEffect(() => {
    if (draft === null) return;
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
  }, [draft]);
  useEffect(() => {
    if (editing < 0) return;
    const active = ref.current?.querySelector("[data-active]");
    const invalid =
      failedRow === editing && active?.querySelector("input:invalid");
    (invalid || active?.querySelector("select"))?.focus();
  }, [editing, failedRow]);
  function close() {
    if (busy || (dirty && !window.confirm("Discard unsaved flight changes?")))
      return;
    ref.current.close();
    setDraft(null);
    edit(-1);
    setError("");
  }
  function append(rows, code) {
    const choice = chooseAirport(stop, code);
    if (choice) setAirport(choice);
    const ordered = returnsLast([...draft, ...rows]);
    edit(ordered.indexOf(rows[0]));
    setDraft(ordered);
  }

  function updateRow(index, updated, code) {
    if (code) {
      const choice = chooseAirport(
        stop,
        outboundAirport(draft.map((f, i) => (i === index ? updated : f))),
      );
      if (choice) setAirport(choice);
    }
    setError("");
    const ordered = returnsLast(
      draft.map((row, i) => (i === index ? updated : row)),
    );
    edit(ordered.indexOf(updated));
    setDraft(ordered);
  }
  async function save(event) {
    event.preventDefault();
    if (busy || !dirty) return;
    const partial = draft.findIndex(
      f => incomplete(f.departureTime) || incomplete(f.arrivalTime),
    );
    if (partial >= 0) {
      setFailedRow(partial);
      edit(partial);
      setError(
        "Finish or clear the date and time for flight " + (partial + 1) + ".",
      );
      return;
    }
    const early = draft.findIndex(f => tooEarly(f, stop));
    if (early >= 0) {
      setFailedRow(early);
      edit(early);
      setError(
        "Check flight " + (early + 1) + ". Arrival must follow departure.",
      );
      return;
    }
    const invalid = draft.findIndex(f => {
      const number = flightParts(f).number;
      return (
        (number && !/^[0-9]{1,4}$/.test(number)) ||
        [f.departureAirportCode, f.arrivalAirportCode].some(
          c => c && !/^[a-z0-9]{3}$/i.test(c),
        ) ||
        !Object.keys(f).some(k => k !== "flightType" && f[k]?.trim())
      );
    });
    if (invalid >= 0) {
      setFailedRow(invalid);
      edit(invalid);
      setError(
        "Check flight " +
          (invalid + 1) +
          ". Enter flight details, three-character airport codes and a 1–4 digit number if supplied.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { data } = await api.patch(
        "/api/trips/" + tripId + "/stops/" + stopId,
        { gettingThere: { ...gettingThere, ...airport, flights: draft } },
      );
      if (!data.trip) throw new Error();
      ref.current.close();
      setDraft(null);
      edit(-1);
      onSaved(data.trip);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not save flights. Your changes are still here.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-2">
      <button
        type="button"
        className="btn btn-outline-primary"
        onClick={() => {
          setAirport(null);
          setFailedRow(null);
          setDraft(returnsLast(saved));
        }}
      >
        <MdFlight aria-hidden="true" /> Flight Details ({saved.length})
      </button>
      {draft &&
        createPortal(
          <dialog
            className="fir-dialog"
            ref={ref}
            aria-labelledby={title}
            onCancel={e => {
              e.preventDefault();
              close();
            }}
          >
            <form onSubmit={save}>
              <header>
                <div>
                  <small>FLIGHT DETAILS · {draft.length}</small>
                  <h2 id={title}>{name || "Flights"}</h2>
                </div>
                <button
                  type="button"
                  className="btn"
                  aria-label="Close flight details"
                  disabled={busy}
                  onClick={close}
                >
                  ×
                </button>
              </header>
              <div className="fir-scroll">
                <p className="small">Times are local to each airport.</p>
                {stop && (
                  <p className="small" role="status">
                    Fly into {stop}{" "}
                    {airport?.arrivalAirportName ||
                      (!airport && gettingThere.arrivalAirportName)}
                    {airport && (
                      <button
                        type="button"
                        className="btn btn-sm btn-link"
                        disabled={busy}
                        onClick={() => setAirport(null)}
                      >
                        Undo airport change
                      </button>
                    )}
                  </p>
                )}
                {gettingThere.note && (
                  <p className="text-break">{gettingThere.note}</p>
                )}
                {draft.map((f, i) => {
                  const { code, number } = flightParts(f);
                  const hint = warning(f, draft[i - 1], stop);
                  const open = editing === i;
                  return (
                    <article key={i} data-active={open || undefined}>
                      <div className="fir-line">
                        <small>
                          {routeLabel(
                            { ...f, flightType: displayType(f.flightType) },
                            draft[i - 1],
                          ) || "Flight " + (i + 1)}
                        </small>
                        <div>
                          <button
                            type="button"
                            disabled={busy}
                            aria-expanded={open}
                            className="btn btn-sm btn-link"
                            onClick={() => edit(open ? -1 : i)}
                          >
                            {open ? "Done" : "Edit"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className="btn btn-sm btn-link text-danger"
                            onClick={() => {
                              if (
                                window.confirm(
                                  "Remove flight " +
                                    (i + 1) +
                                    " from this stop?",
                                )
                              ) {
                                setDraft(draft.filter((_, j) => j !== i));
                                edit(-1);
                                setError("");
                              }
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                      <strong>
                        {f.departureAirportCode || "From"} →{" "}
                        {destination(f, stop) || "To"}
                      </strong>
                      <div>
                        {[
                          f.airline,
                          number && [code, number].filter(Boolean).join(" "),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                      {f.departureTime && (
                        <div>Departs {formatLocalTime(f.departureTime)}</div>
                      )}
                      {f.arrivalTime && (
                        <div>Arrives {formatLocalTime(f.arrivalTime)}</div>
                      )}
                      {f.travelers && (
                        <div className="fir-names">{f.travelers}</div>
                      )}
                      {hint && (
                        <div role="status" className="alert alert-warning mt-2">
                          {hint}
                        </div>
                      )}
                      {open && (
                        <FlightDetailsFields
                          single
                          revealErrors={failedRow === i}
                          flights={[f]}
                          disabled={busy}
                          arrivalAirportCode={stop}
                          onChange={(items, code) =>
                            updateRow(i, items[0], code)
                          }
                        />
                      )}
                    </article>
                  );
                })}
                {draft.length < MAX_FLIGHTS && (
                  <>
                    <AddFlight
                      key={
                        draft.map(f => f.flightType).join("|") + draft.length
                      }
                      flights={draft}
                      stop={stop}
                      disabled={busy}
                      add={f => append([f])}
                    />
                    {process.env.REACT_APP_FLIGHT_IMPORT === "true" && (
                      <FlightConfirmationImport
                        flights={draft}
                        stop={stop}
                        append={append}
                        disabled={busy}
                      />
                    )}
                  </>
                )}
              </div>
              {error && (
                <div role="alert" className="text-danger px-3">
                  {error}
                </div>
              )}
              <footer>
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  disabled={busy}
                  onClick={close}
                >
                  {dirty ? "Cancel" : "Close"}
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy || !dirty}
                >
                  {busy ? "Saving…" : "Save flights"}
                </button>
              </footer>
            </form>
          </dialog>,
          document.body,
        )}
    </div>
  );
}
