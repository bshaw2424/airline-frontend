export const types = {
  outbound: "Outbound", connecting: "Connection", return: "Return",
  additionalTraveler: "Another traveler", other: "Other flight",
};

export function destination(flight, stop) {
  return flight.arrivalAirportCode ||
    (!flight.flightType || ["outbound", "additionalTraveler"].includes(flight.flightType) ? stop : "");
}

export function suggest(kind, stop, previous, origin) {
  const next = { flightType: kind };
  if (kind === "other") return next;
  if (kind === "additionalTraveler" || kind === "outbound") return { ...next, arrivalAirportCode: stop || "" };
  return {
    ...next, travelers: previous?.travelers || "",
    departureAirportCode: destination(previous || {}, stop) || "",
    arrivalAirportCode: kind === "return" ? origin?.departureAirportCode || "" :
      destination(previous || {}, stop) === stop ? "" : stop || "",
  };
}

export function matches(a, b, stop) {
  const clean = x => (x || "").toUpperCase().replace(/\s/g, "");
  return !!a.departureAirportCode && !!destination(a, stop) &&
    clean(a.departureAirportCode) === clean(b.departureAirportCode) &&
    clean(destination(a, stop)) === clean(destination(b, stop)) &&
    clean(a.travelers) === clean(b.travelers) &&
    ((a.departureTime && a.departureTime === b.departureTime) ||
    (a.flightNumber && clean(a.flightNumber) === clean(b.flightNumber) &&
    (!a.departureTime || !b.departureTime)));
}

const cleanCode = value => String(value || "").toUpperCase().replace(/\s/g, "");
const minute = value => /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value) ? value.slice(0,16) : "";
const person = value => (value || "").trim().toLowerCase().replace(/\s+/g, " ");

export function sameFlight(a, b, stop) {
  const from = cleanCode(a.departureAirportCode);
  const to = cleanCode(destination(a, stop));
  if (!from || !to || from !== cleanCode(b.departureAirportCode) ||
      to !== cleanCode(destination(b, stop)) ||
      person(a.travelers) !== person(b.travelers) ||
      !minute(a.departureTime) || minute(a.departureTime) !== minute(b.departureTime)) return false;
  const number = f => cleanCode(f.flightNumber).replace(/-/g, "");
  const x = number(a), y = number(b);
  if (x && y && x === y && /[A-Z]/.test(x)) return true;
  const carrier = cleanCode(a.airline);
  if (!carrier || carrier !== cleanCode(b.airline)) return false;
  if (x && y) {
    const digits = n => /^\d+$/.test(n) ? n : n.replace(/^[A-Z0-9]{2}(?=\d+$)/, "");
    if (/[A-Z]/.test(x) && /[A-Z]/.test(y)) return false;
    return digits(x) === digits(y);
  }
  return !!minute(a.arrivalTime) && minute(a.arrivalTime) === minute(b.arrivalTime);
}

// Keep the API's return type for every leg on the way home.
export function routeLabel(f, previous) {
  return f.flightType === "return" && previous?.flightType === "return" &&
    previous.arrivalAirportCode && previous.arrivalAirportCode === f.departureAirportCode
    ? "Return connection" : types[f.flightType];
}

export function classifyImport(rows) {
  const legs = rows.map(f => ({...f, departureAirportCode: cleanCode(f.departureAirportCode),
    arrivalAirportCode: cleanCode(f.arrivalAirportCode)}));
  if (legs.every(f => minute(f.departureTime))) {
    legs.sort((a,b) => a.departureTime.localeCompare(b.departureTime));
  }
  // When no return marker was extracted, use a clear overnight stay
  // on a closed route. Compare local clocks only at the same airport.
  let turn = legs.findIndex(f => f.flightType === "return");
  const closed = legs.length > 1 && legs[0].departureAirportCode &&
    legs[legs.length-1].arrivalAirportCode === legs[0].departureAirportCode;
  if (closed && turn < 0) {
    const stays = legs.map((f,i) => {
      const prev = legs[i-1];
      if (!prev?.arrivalAirportCode || prev.arrivalAirportCode !== f.departureAirportCode ||
          !minute(prev.arrivalTime) || !minute(f.departureTime)) return 0;
      return Date.parse(minute(f.departureTime) + "Z") - Date.parse(minute(prev.arrivalTime) + "Z");
    });
    const longest = Math.max(...stays);
    if (longest >= 12 * 3600000 && stays.indexOf(longest) === stays.lastIndexOf(longest)) {
      turn = stays.indexOf(longest);
    }
  }
  let returning = false;
  return legs.map((f,i) => {
    if (["other","additionalTraveler"].includes(f.flightType)) return f;
    const prev = legs[i-1];
    const linked = !!prev?.arrivalAirportCode && prev.arrivalAirportCode === f.departureAirportCode;
    if (!linked) returning = false;
    if (i === turn || f.flightType === "return" || (linked && f.arrivalAirportCode === legs[0].departureAirportCode)) returning = true;
    return {...f, flightType: returning ? "return" : linked ? "connecting" : f.flightType || "outbound"};
  });
}

export function outboundAirport(rows) {
  let last;
  for (const f of rows) {
    if (f.flightType === "return") break;
    if (["other", "additionalTraveler"].includes(f.flightType)) continue;
    if (last && (!last.arrivalAirportCode || cleanCode(last.arrivalAirportCode) !== cleanCode(f.departureAirportCode))) break;
    last = f;
  }
  const code = cleanCode(last?.arrivalAirportCode);
  return /^[A-Z0-9]{3}$/.test(code) ? code : "";
}

export function reviewImport(rows, flights, stop) {
  const seen = [...flights];
  return rows.map(row => {
    const duplicate = seen.some(f => sameFlight(row.flight, f, stop));
    const possible = !duplicate && seen.some(f => matches(row.flight, f, stop));
    if (row.selected && !duplicate) seen.push(row.flight);
    return {...row, duplicate, possible};
  });
}
