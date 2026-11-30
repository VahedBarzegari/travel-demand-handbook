/* Standalone teaching examples. All data and scheduling rules are illustrative. */
"use strict";

(function () {
  const tolerance = 1e-9;
  const sum = values => values.reduce((total, value) => total + value, 0);
  const repeat = (count, fn) => Array.from({ length: count }, (_, i) => fn(i));

  function seededUniform(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6D2B79F5) | 0;
      let value = Math.imul(state ^ (state >>> 15), state | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return (((value ^ (value >>> 14)) >>> 0) + 0.5) / 4294967296;
    };
  }

  function sampleCategory(probabilities, uniform) {
    let bound = 0;
    for (let i = 0; i < probabilities.length; i += 1) {
      bound += probabilities[i];
      if (uniform < bound) return i;
    }
    return probabilities.length - 1;
  }

  const frequencyProfiles = [[0.35, 0.45, 0.20], [0.55, 0.35, 0.10]];
  function frequencySample(profile, count, seed) {
    const uniform = seededUniform(seed);
    const probabilities = frequencyProfiles[profile];
    const counts = [0, 0, 0];
    const first = [];
    for (let i = 0; i < count; i += 1) {
      const frequency = sampleCategory(probabilities, uniform());
      counts[frequency] += 1;
      if (i < 12) first.push(frequency);
    }
    return { counts, first };
  }

  function timingSample(joint, count, seed) {
    const uniform = seededUniform(seed);
    let conflicts = 0;
    let first;
    for (let i = 0; i < count; i += 1) {
      const lateWork = uniform() >= 0.5;
      const earlySchoolDraw = uniform() >= 0.5;
      const earlySchool = joint ? lateWork : earlySchoolDraw;
      const work = { name: "Work", start: lateWork ? 720 : 480, duration: 240 };
      const school = { name: "School", start: earlySchool ? 510 : 750, duration: 120 };
      const [a, b] = [work, school].sort((x, y) => x.start - y.start);
      const conflict = a.start + a.duration + 20 > b.start;
      conflicts += Number(conflict);
      if (i === 0) first = { work, school, conflict };
    }
    return { conflicts, first };
  }

  function workplaces(persistent, days, seed) {
    const uniform = seededUniform(seed);
    const draws = repeat(days, () => sampleCategory([0.55, 0.30, 0.15], uniform()));
    return persistent ? draws.map(() => draws[0]) : draws;
  }

  function destinationChoice(times, opportunities, betaTime, betaAttractiveness) {
    if (times.length !== opportunities.length || !times.length ||
        [...times, ...opportunities].some(value => !Number.isFinite(value) || value < 0) ||
        !Number.isFinite(betaTime) || !Number.isFinite(betaAttractiveness)) return null;
    const utilities = times.map((time, i) => opportunities[i] > 0
      ? betaTime * time + betaAttractiveness * Math.log1p(opportunities[i]) : -Infinity);
    const max = Math.max(...utilities);
    if (max === -Infinity) return { utilities, probabilities: null };
    const weights = utilities.map(value => Math.exp(value - max));
    const denominator = sum(weights);
    return { utilities, probabilities: weights.map(weight => weight / denominator) };
  }

  function detour(outbound, inbound, direct) {
    return outbound + inbound - direct;
  }

  function candidateWindow(availableMinutes, duration, kmPerHour, legDistances) {
    if (![availableMinutes, duration, kmPerHour, ...legDistances].every(Number.isFinite) ||
        availableMinutes < 0 || duration < 0 || kmPerHour <= 0 || legDistances.some(d => d < 0)) return null;
    const travel = sum(legDistances) * 60 / kmPerHour;
    const required = travel + duration;
    return { travel, required, slack: availableMinutes - required, feasible: required <= availableMinutes + tolerance };
  }

  // Minute-grid search between immutable reservations. Directions come from the caller's matrix.
  function insertRequests(anchors, requests, travel) {
    const agenda = anchors.map(item => ({ ...item })).sort((a, b) => a.start - b.start);
    const decisions = [];
    for (const request of requests) {
      let best = null;
      for (let i = 1; i < agenda.length; i += 1) {
        const previous = agenda[i - 1], next = agenda[i];
        const first = Math.max(previous.start + previous.duration + travel(previous.site, request.site),
          request.start - request.shift);
        const lastArrival = next.start - travel(request.site, next.site);
        const lastStart = Math.min(request.start + request.shift, lastArrival - request.minimum);
        for (let start = Math.ceil(first); start <= lastStart; start += 1) {
          const duration = Math.min(request.duration, Math.floor(lastArrival - start));
          const score = request.startWeight * Math.abs(start - request.start) +
            request.durationWeight * (request.duration - duration);
          if (!best || score < best.score || (score === best.score && duration > best.duration)) {
            best = { ...request, start, duration, score };
          }
        }
      }
      if (best) {
        agenda.push(best);
        agenda.sort((a, b) => a.start - b.start);
      }
      decisions.push({ request, accepted: best });
    }
    return { agenda, decisions };
  }

  function doorToDoor(components) {
    return components.every(value => Number.isFinite(value) && value >= 0) ? sum(components) : null;
  }

  function modesThatFit(gap, options) {
    if (!Number.isFinite(gap) || gap < 0) return [];
    return options.filter(({ time, available }) => available && Number.isFinite(time) && time >= 0 && time <= gap + tolerance);
  }

  function extractTravel(activities, travel, home, work) {
    if (!activities.length || activities[0].site !== home || activities.at(-1).site !== home) return null;
    const trips = [], tours = [], subtours = [];
    let tourStart = 0;
    let atWork = null;
    for (let i = 1; i < activities.length; i += 1) {
      const from = activities[i - 1], to = activities[i];
      const departure = from.start + from.duration;
      const duration = travel(from.site, to.site);
      if (!Number.isFinite(duration) || duration < 0 || departure + duration > to.start + tolerance) return null;
      if (from.site === to.site) continue;
      trips.push({ from: from.site, to: to.site, departure, arrival: departure + duration });
      if (to.site === home) {
        tours.push({ first: tourStart, pastLast: trips.length });
        tourStart = trips.length;
        atWork = null;
      }
      if (to.site === work) {
        if (atWork !== null && trips.length - atWork > 1) subtours.push({ first: atWork, pastLast: trips.length });
        atWork = trips.length;
      }
    }
    return { trips, tours, subtours };
  }

  function fleetFeasibility(reservations, vehicles) {
    if (!Number.isInteger(vehicles) || vehicles < 0 ||
        reservations.some(r => !Number.isFinite(r.start) || !Number.isFinite(r.end) || r.start >= r.end)) return null;
    const endpoints = reservations.flatMap(({ start, end }) => [[start, 1], [end, -1]]);
    endpoints.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let used = 0, peak = 0;
    for (const [, delta] of endpoints) {
      used += delta;
      peak = Math.max(peak, used);
    }
    return { peak, feasible: peak <= vehicles };
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { frequencySample, timingSample, workplaces, destinationChoice, detour,
      candidateWindow, insertRequests, doorToDoor, modesThatFit, extractTravel, fleetFeasibility };
  }
  if (typeof document === "undefined") return;

  const fixed = (n, digits = 1) => n.toFixed(digits).replace("-", "−");
  const pct = n => fixed(100 * n) + "%";
  const clock = minute => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
  const span = (start, end) => `${clock(start)}–${clock(end)}`;
  const slider = (label, value, min, max, step) => ({ label, value, min, max, step });
  const choices = (label, value, options) => ({ label, value, options });
  const tick = (label, value) => ({ label, value, type: "checkbox" });
  const seedControl = value => ({ label: "Random seed", value, min: 0, max: 4294967295, step: 1, type: "number" });
  const sampleCount = choices("Simulated days", 1, ["100", "1,000", "5,000"]);
  const counts = [100, 1000, 5000];
  const minute = (label, value, max = 90) => slider(label, value, 0, max, 1);

  function table(caption, columns, rows) {
    return `<div class="table-wrap"><table class="content-table compact"><caption>${caption}</caption>
      <thead><tr>${columns.map(col => `<th scope="col">${col}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(([first, ...values]) => `<tr><th scope="row">${first}</th>${values.map(value => `<td>${value}</td>`).join("")}</tr>`).join("")}</tbody>
    </table></div>`;
  }

  function figure(title, desc, body, height = 205) {
    return `<div class="chart choice-chart schedule-chart"><svg viewBox="0 0 600 ${height}" role="img"><title>${title}</title><desc>${desc}</desc>${body}</svg></div>`;
  }

  function timeline(title, lanes, min, max, ticks) {
    const x = t => 120 + 440 * (t - min) / (max - min);
    const height = lanes.length * 48 + 65;
    const rows = lanes.map(({ name, episodes }, i) => {
      const y = 26 + 48 * i;
      const blocks = episodes.map(({ start, duration, label, kind = "" }) => {
        const width = x(start + duration) - x(start);
        return `<rect class="schedule-block ${kind}" x="${x(start)}" y="${y - 12}" width="${Math.max(2, width)}" height="25" rx="3"/>` +
          (label && width > label.length * 9 ? `<text x="${x(start) + width / 2}" y="${y + 5}" text-anchor="middle">${label}</text>` : "");
      }).join("");
      return `<line class="gridline" x1="120" y1="${y}" x2="560" y2="${y}"/><text x="111" y="${y + 5}" text-anchor="end">${name}</text>${blocks}`;
    }).join("");
    return figure(title, "Aligned activity or reservation intervals; exact times appear with the chart.", rows +
      ticks.map(t => `<text x="${x(t)}" y="${height - 19}" text-anchor="middle">${clock(t)}</text>`).join(""), height);
  }

  const people = [
    ["Maya", "42", "Employed", "Not a student", "Adult household member", "Licensed and eligible", "Work, then shopping"],
    ["Sam", "16", "Not employed", "Full-time student", "Maya’s child", "No licence", "School, then recreation"],
    ["Leo", "40", "Employed", "Not a student", "Maya’s partner", "Licensed and eligible", "Work at home"]
  ];

  const outbound = [25, 22], inbound = [20, 10];
  const shopNames = ["Shop A", "Shop B"];
  const workToHome = 30;
  const destinations = ["Zone A", "Zone B", "Zone C"];
  const pair = (start, duration, name, site) => ({ start, duration, name, site });

  const demonstrations = {
    household: {
      inputs: [choices("Household member", 0, people.map(row => row[0]))],
      render([selected]) {
        const [name, age, employment, student, relationship, eligible, outcome] = people[selected];
        return [name + " is part of the same one-car household.",
          table("Household inputs", ["Field", "Value"], [["Household ID", "H-12"], ["Home zone", "H"],
            ["Income", "$78,000 per year"], ["Composition", "Two adults and one teenager"], ["Vehicles", 1]]) +
          table("Person inputs and one hypothetical simulated day", ["Field", name], [["Age", age], ["Employment", employment],
            ["Student status", student], ["Relationship", relationship], ["Driver eligibility", eligible],
            ["Generated day (outcome)", outcome]])];
      }
    },
    "frequency-sample": {
      inputs: [choices("Household context", 0, ["No scheduled work that day", "Work scheduled that day"]), sampleCount, seedControl(17)],
      render([profile, sample, seed]) {
        const count = counts[sample];
        const simulation = frequencySample(profile, count, seed);
        const probabilities = frequencyProfiles[profile];
        const expectation = sum(probabilities.map((p, i) => p * i));
        const mean = sum(simulation.counts.map((n, i) => n * i)) / count;
        return [`Expected shopping count ${fixed(expectation, 2)}. Sample mean ${fixed(mean, 3)} across ${count.toLocaleString()} days.`,
          table("Episodes per simulated person-day", ["Episodes", "Probability", "Count", "Simulated share"],
            probabilities.map((p, i) => [i, pct(p), simulation.counts[i], pct(simulation.counts[i] / count)])) +
          `<p class="caption">First 12 draws at seed ${seed} are ${simulation.first.join(", ")}.</p>`];
      }
    },
    dependency: {
      inputs: [choices("Timing generation", 0, ["Independent", "Joint matched pair"]), sampleCount, seedControl(27)],
      render([joint, sample, seed]) {
        const count = counts[sample];
        const { conflicts, first } = timingSample(Boolean(joint), count, seed);
        const rows = [first.work, first.school];
        return [`${conflicts} of ${count.toLocaleString()} days conflict (${pct(conflicts / count)}). The first drawn day ${first.conflict ? "has a conflict" : "fits"}.`,
          timeline("First sampled mandatory schedule", rows.map(item =>
            ({ name: item.name, episodes: [{ ...item, label: item.name, kind: item.name === "School" ? "schedule-flex" : "" }] })),
            480, 960, [480, 600, 720, 840, 960]) +
          table("First draw and theoretical conflict risk", ["Quantity", "Value"], [
            ...rows.map(item => [item.name, span(item.start, item.start + item.duration)]),
            ["Required travel between activities", "20 min"],
            ["Expected conflict rate", joint ? "0%" : "50%"]
          ])];
      }
    },
    anchors: {
      inputs: [choices("Workplace convention", 0, ["Persistent workplace", "Redraw each day"]), seedControl(43), tick("Work remotely on day 3", true)],
      render([redraw, seed, remote]) {
        const sites = workplaces(!redraw, 5, seed);
        const changes = sites.slice(1).filter((site, i) => site !== sites[i]).length;
        return [`${changes} workplace ${changes === 1 ? "change" : "changes"} across five days. ${remote ? "Day 3 is worked at home." : "All five days include a workplace visit."}`,
          table("Workplace zone and actual visit", ["Day", "Assigned workplace", "Day’s work location"], sites.map((i, day) =>
            [day + 1, destinations[i], remote && day === 2 ? "Home" : destinations[i]]))];
      }
    },
    "destination-choice": {
      inputs: [...destinations.map((name, i) => slider(name + " travel time (min)", [12, 20, 30][i], 1, 60, 1)),
        ...destinations.map((name, i) => slider(name + " opportunities", [15, 35, 55][i], 0, 100, 1)),
        slider("Time slope (per minute)", -0.06, -0.20, 0, 0.01), slider("Opportunity slope", 0.8, 0, 2, 0.05)],
      render(values) {
        const times = values.slice(0, 3), opportunities = values.slice(3, 6);
        const { utilities, probabilities } = destinationChoice(times, opportunities, values[6], values[7]);
        const rows = destinations.map((zone, i) => [zone, times[i], opportunities[i], opportunities[i] ? fixed(utilities[i], 3) : "Excluded",
          probabilities ? pct(probabilities[i]) : "—"]);
        return [probabilities ? `Probabilities sum to ${pct(sum(probabilities))} before display rounding.` : "No feasible destination has a positive opportunity count.",
          table("Hypothetical destination set", ["Destination", "Minutes", "Opportunities", "Utility", "Probability"], rows)];
      }
    },
    context: {
      inputs: [choices("Impedance basis", 2, ["From home", "From previous activity", "Incremental detour"])],
      render([basis]) {
        const values = [[12, 24], outbound, outbound.map((v, i) => detour(v, inbound[i], workToHome))][basis];
        const lowest = values[0] < values[1] ? shopNames[0] : shopNames[1];
        return [`${lowest} has the lower selected impedance (${Math.min(...values)} min).`,
          table("Same candidate shops, different impedance definitions", ["Destination", "Home to shop", "Work to shop",
            "Shop to home", "Detour", "Selected"], shopNames.map((name, i) =>
            [name, [12, 24][i], outbound[i], inbound[i], detour(outbound[i], inbound[i], workToHome), values[i]]))];
      }
    },
    "space-time": {
      inputs: [slider("Available time (minutes)", 60, 15, 120, 1), slider("Shopping duration (minutes)", 30, 5, 70, 1),
        slider("Travel speed (km/h)", 30, 5, 65, 1)],
      render([gap, duration, speed]) {
        const result = outbound.map((v, i) => candidateWindow(gap, duration, speed, [v / 2, inbound[i] / 2]));
        const x = t => 111 + 445 * t / Math.max(gap, ...result.map(r => r.required));
        const picture = figure("Travel and activity duration against the time limit",
          "Each bar shows both required travel legs and shopping. The dashed line is the available window.",
          result.map((row, i) => {
            const y = 45 + 48 * i;
            return `<text x="100" y="${y + 6}" text-anchor="end">${shopNames[i]}</text>
              <rect class="schedule-block" x="111" y="${y - 13}" height="26" width="${x(row.travel) - 111}"/>
              <rect class="schedule-block schedule-flex" x="${x(row.travel)}" y="${y - 13}" height="26" width="${x(row.required)-x(row.travel)}"/>`;
          }).join("") +
          `<line class="chart-line-plain" x1="${x(gap)}" x2="${x(gap)}" y1="16" y2="119" stroke-width="2.5"/>
           <text x="${Math.min(503, Math.max(151, x(gap)))}" y="145" text-anchor="middle">${gap} min available</text>`, 162);
        return [`${result.filter(r => r.feasible).length} of 2 shops fit the time window.`, picture +
          '<div class="chart-legend"><span><i></i>Travel, both legs</span><span><i class="plain"></i>Time limit</span><span>Warm shading is shopping time</span></div>' +
          table("Time budget in minutes", ["Shop", "Travel", "Travel + shop", "Slack", "Feasible"], result.map((row, i) =>
            [shopNames[i], fixed(row.travel), fixed(row.required), fixed(row.slack), row.feasible ? "Yes" : "No"]))];
      }
    }
  };

  function matrixTravel(entries) {
    return (from, to) => from === to ? 0 : entries[from]?.[to] ?? Infinity;
  }

  const insertionTravel = matrixTravel({
    Work: { Grocery: 20, Gym: 20, Home: 20 },
    Grocery: { Gym: 20, Home: 20 },
    Gym: { Grocery: 20, Home: 15 }
  });

  function request(name, start, duration, shift, minimum) {
    return { ...pair(start, duration, name, name), shift, minimum, startWeight: 1, durationWeight: 1 };
  }

  function showInsertion(result, travel, min, max) {
    const active = result.agenda.slice(1, -1);
    const legSlots = result.agenda.slice(0, -1).map((from, i) =>
      ({ start: from.start + from.duration, duration: travel(from.site, result.agenda[i + 1].site), label: "" }));
    return timeline("In-window agenda and required travel", [
      { name: "Activity", episodes: active.map(entry => ({ ...entry, label: entry.name, kind: "schedule-flex" })) },
      { name: "Travel", episodes: legSlots.filter(e => e.duration > 0).map(e => ({ ...e, kind: "schedule-travel" })) }
    ], min, max, [min, (min + max) / 2, max]) +
      table("Insertion decisions in the order tested", ["Activity", "Requested", "Scheduled", "Start shift", "Shortened"],
        result.decisions.map(({ request: item, accepted }) => [item.name, span(item.start, item.start + item.duration),
          accepted ? span(accepted.start, accepted.start + accepted.duration) : "Unresolved",
          accepted ? fixed(accepted.start - item.start, 0) + " min" : "—",
          accepted ? item.duration - accepted.duration + " min" : "—"]));
  }

  demonstrations.insertion = {
    inputs: [choices("First request", 0, ["Grocery first", "Gym first"])],
    render([gymFirst]) {
      const anchors = [pair(540, 450, "Work", "Work"), pair(1080, 60, "Home commitment", "Home")];
      const activities = [request("Grocery", 1020, 25, 0, 25), request("Gym", 1025, 30, 0, 30)];
      if (gymFirst) activities.reverse();
      const result = insertRequests(anchors, activities, insertionTravel);
      const active = result.agenda.slice(1, -1).map(a => a.name).join(", ");
      return [`Scheduled between work and home: ${active}. The second request remains unresolved.`,
        showInsertion(result, insertionTravel, 990, 1080)];
    }
  };

  demonstrations.conflict = {
    inputs: [slider("Maximum start shift (min)", 10, 0, 45, 1), slider("Minimum shopping duration (min)", 25, 5, 30, 1)],
    render([shift, minimum]) {
      const anchors = [pair(540, 480, "Work", "Work"), pair(1080, 20, "Pickup", "School")];
      const travel = matrixTravel({ Work: { Shopping: 15, School: 25 }, Shopping: { School: 20 } });
      const result = insertRequests(anchors, [request("Shopping", 1025, 30, shift, minimum)], travel);
      const accepted = result.decisions[0].accepted;
      return [accepted
        ? `1 of 1 flexible requests retained. Shopping starts at ${clock(accepted.start)} and lasts ${accepted.duration} minutes (J = ${accepted.score}).`
        : "0 of 1 flexible requests retained within the selected bounds. Work and pickup stay fixed.",
        showInsertion(result, travel, 1020, 1080)];
    }
  };

  demonstrations["door-to-door"] = {
    inputs: [minute("Car driving", 20), minute("Parking/search", 3, 30), minute("Car egress walk", 3, 30),
      minute("Transit access walk", 5, 30), minute("Initial wait", 7, 60), minute("Transit riding", 20),
      minute("Extra transfer walk and wait", 0, 60), minute("Transit egress walk", 4, 30)],
    render(values) {
      const car = values.slice(0, 3), transit = values.slice(3);
      return [`Physical door-to-door time is ${doorToDoor(car)} minutes by car and ${doorToDoor(transit)} minutes by transit.`,
        table("Disjoint components, elapsed minutes", ["Car component", "Minutes", "Transit component", "Minutes"], [
          ["Drive", car[0], "Access walk", transit[0]], ["Parking/search", car[1], "Initial wait", transit[1]],
          ["Egress walk", car[2], "Ride, all vehicles", transit[2]], ["—", "—", "Transfer walk + wait", transit[3]],
          ["—", "—", "Egress walk", transit[4]]
        ])];
    }
  };

  demonstrations.multimodal = {
    inputs: [slider("Travel window (min)", 30, 0, 65, 1), tick("Car and eligible driver available", true),
      tick("Bicycle available", true)],
    render([gap, car, bike]) {
      const options = [
        { mode: "Car", time: 15, available: car }, { mode: "Transit", time: 25, available: true },
        { mode: "Bicycle", time: 20, available: bike }, { mode: "Walk", time: 45, available: true }
      ];
      const feasible = new Set(modesThatFit(gap, options).map(entry => entry.mode));
      return [feasible.size ? `Physically feasible for this leg: ${[...feasible].join(", ")}.` : "No available mode reaches the next activity in time.",
        table("One-leg screen using physical minutes", ["Mode", "Minutes", "Slack", "Result"], options.map(({ mode, time, available }) =>
          [mode, time, gap - time, !available ? "Resource unavailable" : feasible.has(mode) ? "Fits" : "Too slow"]))];
    }
  };

  const dayTravel = matrixTravel({
    Home: { Work: 30, Shop: 12 },
    Work: { Home: 30, Lunch: 10, Shop: 15 },
    Lunch: { Work: 10 },
    Shop: { Home: 12 }
  });

  function teachingDay(lunch, shopping) {
    const work = lunch ? [pair(540, 180, "Work", "Work"), pair(740, 35, "Lunch", "Lunch"),
      pair(795, 225, "Work", "Work")] : [pair(540, 480, "Work", "Work")];
    const evening = [
      [pair(1060, 200, "Home", "Home")],
      [pair(1050, 30, "Shop", "Shop"), pair(1105, 155, "Home", "Home")],
      [pair(1060, 30, "Home", "Home"), pair(1110, 30, "Shop", "Shop"), pair(1160, 100, "Home", "Home")]
    ][shopping];
    return [pair(450, 50, "Home", "Home"), ...work, ...evening];
  }

  demonstrations["trip-tour"] = {
    inputs: [tick("Include lunch away from work", false),
      choices("Shopping pattern", 1, ["No shopping", "Shop on the way home", "Return home before shopping"])],
    render([lunch, shopping]) {
      const agenda = teachingDay(lunch, shopping);
      const { trips, tours, subtours } = extractTravel(agenda, dayTravel, "Home", "Work");
      function tripList({ first, pastLast }) {
        return [trips[first].from, ...trips.slice(first, pastLast).map(trip => trip.to)].join(" → ");
      }
      const diagram = timeline("Activities and derived travel", [
        { name: "Activities", episodes: agenda.map(episode => ({ ...episode, label: episode.name,
          kind: episode.site === "Home" ? "" : "schedule-flex" })) },
        { name: "Travel", episodes: trips.map(trip => ({ start: trip.departure, duration: trip.arrival - trip.departure, kind: "schedule-travel" })) }
      ], 450, 1260, [480, 720, 960, 1200]);
      return [`${trips.length} trips, ${tours.length} home-based ${tours.length === 1 ? "tour" : "tours"}, ${subtours.length} at-work ${subtours.length === 1 ? "subtour" : "subtours"}.`,
        diagram + table("Derived movements", ["Trip", "Origin → destination", "Departure", "Arrival"], trips.map((trip, i) =>
          [i + 1, trip.from + " → " + trip.to, clock(trip.departure), clock(trip.arrival)])) +
        table("Chains and nested subtours", ["Chain", "Path", "Number of legs"],
          [...tours.map((tour, i) => ["Home tour " + (i + 1), tripList(tour), tour.pastLast - tour.first]),
            ...subtours.map((tour, i) => ["Work subtour " + (i + 1), tripList(tour), tour.pastLast - tour.first])])];
    }
  };

  demonstrations.fleet = {
    inputs: [slider("Vehicles at home", 1, 0, 2, 1), slider("Second driver leaves (hour)", 9, 8, 18, 1),
      slider("Second driver’s reservation (hours)", 4, 2, 6, 1)],
    render([vehicles, departure, duration]) {
      const reservations = [{ start: 480, end: 1020 }, { start: departure * 60, end: (departure + duration) * 60 }];
      const result = fleetFeasibility(reservations, vehicles);
      const individual = vehicles > 0 ? "Each request fits when considered alone." : "Neither request can use a vehicle.";
      return [`${individual} Peak simultaneous demand is ${result.peak}. The household ${result.feasible ? "can" : "cannot"} serve both.`,
        timeline("Vehicle requests for one home-based fleet", reservations.map(({ start, end }, i) =>
          ({ name: "Worker " + (i + 1), episodes: [{ start, duration: end - start, kind: i ? "schedule-flex" : "", label: "" }] })),
          480, Math.max(1080, reservations[1].end), [480, 720, 960]) +
        table("Both workers start and return at home", ["Driver", "Reserved interval"],
          reservations.map(({ start, end }, i) => ["Worker " + (i + 1), span(start, end)]))];
    }
  };

  function controlMarkup(control, id) {
    const { label, value, min, max, step, options, type = "range" } = control;
    if (type === "checkbox") {
      return `<label class="check-control"><input type="checkbox"${value ? " checked" : ""}> <span>${label}</span></label>`;
    }
    const name = `<label for="${id}">${label}</label>`;
    const element = options ? `<select id="${id}">${options.map((option, i) =>
      `<option value="${i}"${i === value ? " selected" : ""}>${option}</option>`).join("")}</select>`
      : `${type === "range" ? `<output for="${id}" aria-hidden="true">${value}</output>` : ""}
          <input id="${id}" type="${type}" min="${min}" max="${max}" step="${step}" value="${value}" required>`;
    return `<div class="choice-field">${name}${element}</div>`;
  }

  for (const container of document.querySelectorAll("[data-schedule-demo]")) {
    const id = container.dataset.scheduleDemo;
    const demo = demonstrations[id];
    const controls = container.querySelector(".choice-controls");
    const summary = container.querySelector(".choice-result");
    const display = container.querySelector(".choice-display");
    controls.innerHTML = demo.inputs.map((control, i) => controlMarkup(control, `schedule-${id}-${i + 1}`)).join("");
    const fields = [...controls.querySelectorAll("input, select")];
    function update() {
      const values = fields.map(field => {
        if (field.type === "checkbox") return field.checked;
        const output = field.parentElement.querySelector("output");
        if (output) output.value = field.value;
        return Number(field.value);
      });
      if (fields.some(field => !field.validity.valid)) {
        summary.textContent = "Enter a value within the stated input range.";
        display.replaceChildren();
        return;
      }
      const [message, visual] = demo.render(values);
      summary.textContent = message;
      display.innerHTML = visual;
    }
    controls.addEventListener("input", update);
    update();
  }
})();
