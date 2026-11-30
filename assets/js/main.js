/* Classic script so all examples also work when opened directly from disk. */
"use strict";

(function () {
  const ZONES = ["A · Riverside", "B · Exchange", "C · Hillcrest"];
  const JOBS = [1200, 4500, 2300];
  const MATRICES = {
    demand: [[40, 90, 70], [30, 60, 30], [30, 50, 50]],
    auto: [[6, 14, 24], [16, 5, 13], [23, 12, 7]],
    transit: [[8, 22, 37], [24, 9, 19], [38, 17, 10]],
    cost: [[1, 3, 5], [3.5, 1, 2.5], [5, 2, 1]]
  };

  const CITY_DAY = {
    separate: [
      ["Home", 480, 510], ["Work", 540, 720], ["Home", 750, 765], ["Shop", 780, 810],
      ["Home", 840, 855], ["Gym", 870, 930], ["Home", 960, 990]
    ],
    chained: [["Home", 480, 510], ["Work", 540, 720], ["Shop", 780, 810],
      ["Gym", 870, 930], ["Home", 960, 990]]
  };

  function dayCounts(schedule) {
    let trips = 0;
    let tours = 0;
    for (let i = 1; i < schedule.length; i += 1) {
      const [previous] = schedule[i - 1];
      const [current] = schedule[i];
      trips += Number(previous !== current);
      tours += Number(previous !== "Home" && current === "Home");
    }
    return { trips, tours, activities: schedule.filter(([name]) => name !== "Home").length };
  }

  const CAR_PLACES = ["Home", "Work", "Shop", "Work", "Home"];

  function checkCar(modes) {
    let parked = "Home";
    let reason = "";
    const status = modes.map((mode, index) => {
      const start = CAR_PLACES[index];
      const end = CAR_PLACES[index + 1];
      if (reason) return { text: "Leg not evaluated after the infeasible move.", parked };
      if (mode === "drive" && parked !== start) {
        reason = `Leg ${index + 1} cannot start by car. It is parked at ${parked.toLowerCase()}.`;
        return { text: reason, parked };
      }
      if (mode === "drive") parked = end;
      const action = { drive: "Drive", transit: "Take transit", walk: "Walk" }[mode];
      return { text: `${action} from ${start.toLowerCase()} to ${end.toLowerCase()}.`, parked };
    });
    if (!reason && parked !== "Home") {
      reason = `The traveler reaches home, but the car remains at ${parked.toLowerCase()}.`;
    }
    return { feasible: !reason, reason, status };
  }

  function opportunities(origin, mode, bound) {
    const times = MATRICES[mode][origin];
    const reached = times.map(time => time <= bound);
    const total = JOBS.reduce((count, jobs, i) => count + (reached[i] ? jobs : 0), 0);
    return { times, reached, total };
  }

  function expectedWait(headway) {
    return headway / 2;
  }

  function feedback(alpha, capacity, iterations = 12) {
    let share = 0.5;
    const rows = [];
    for (let i = 0; i <= iterations; i += 1) {
      const autoTime = 12 + 30 * (1000 * share / capacity) ** 2;
      const target = 1 / (1 + Math.exp(0.26 * (autoTime - 28)));
      rows.push({ share, autoTime, target, residual: Math.abs(target - share) });
      share = (1 - alpha) * share + alpha * target;
    }
    return rows;
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { MATRICES, CITY_DAY, dayCounts, checkCar, opportunities, expectedWait, feedback };
  }
  if (typeof document === "undefined") return;

  const byId = id => document.getElementById(id);
  const number = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
  const percent = value => `${(100 * value).toFixed(1)}%`;
  const pp = value => `${(100 * value).toFixed(2)} pp`;
  const clock = minute => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

  function readLocal(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function saveLocal(key, value) {
    try { localStorage.setItem(key, value); } catch { /* Local-file storage is browser dependent. */ }
  }

  function theme() {
    const button = document.querySelector(".theme-toggle");
    const colors = window.matchMedia("(prefers-color-scheme: dark)");
    const key = "travel-handbook-theme";
    let explicit = readLocal(key);

    function apply(dark) {
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      button.setAttribute("aria-pressed", String(dark));
    }

    apply(explicit === "dark" || (explicit !== "light" && colors.matches));
    button.addEventListener("click", () => {
      explicit = button.getAttribute("aria-pressed") === "true" ? "light" : "dark";
      saveLocal(key, explicit);
      apply(explicit === "dark");
    });
    colors.addEventListener("change", event => {
      if (!explicit) apply(event.matches);
    });
  }

  function sidebar() {
    const rail = byId("chapter-sidebar");
    if (!rail) return;
    const layout = rail.closest(".book-layout");
    const toggle = document.querySelector(".rail-toggle");
    const narrow = window.matchMedia("(max-width: 840px)");
    toggle.hidden = false;

    function set(open) {
      rail.classList.toggle("is-collapsed", !open);
      layout.classList.toggle("rail-collapsed", !open);
      toggle.setAttribute("aria-expanded", String(open));
    }

    set(!narrow.matches);
    narrow.addEventListener("change", event => set(!event.matches));
    toggle.addEventListener("click", () => set(toggle.getAttribute("aria-expanded") === "false"));
    rail.addEventListener("click", event => {
      if (!narrow.matches || !event.target.closest('a[href^="#"]')) return;
      set(false);
      toggle.focus({ preventScroll: true });
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true" && rail.contains(document.activeElement)) {
        set(false);
        toggle.focus();
      }
    });
  }

  function readingProgress() {
    for (const resume of document.querySelectorAll("[data-resume-chapter]")) {
      const number = resume.dataset.resumeChapter;
      const saved = readLocal("travel-handbook-chapter" + number);
      if (saved && /^[a-z-]+$/.test(saved)) {
        resume.setAttribute("href", resume.getAttribute("href") + "#" + saved);
        resume.querySelector("[data-resume-label]").textContent = `Continue Chapter ${number}`;
      }
    }
    const chapter = document.querySelector(".chapter-article");
    if (!chapter) return;
    const number = document.body.dataset.chapter.padStart(2, "0");
    const key = "travel-handbook-chapter" + number;
    const links = Array.from(document.querySelectorAll(".section-rail a"));
    const sections = Array.from(chapter.children);
    const progress = byId("reading-progress");
    const text = byId("progress-count");
    let frame = 0;
    let lastSection = "";

    function update() {
      frame = 0;
      const y = window.scrollY;
      const view = window.innerHeight;
      const box = chapter.getBoundingClientRect();
      const max = Math.min(y + box.bottom - view, document.documentElement.scrollHeight - view);
      const start = y + box.top - 100;
      const value = Math.round(100 * Math.max(0, Math.min(1, (y - start) / Math.max(1, max - start))));
      progress.value = value;
      progress.textContent = `${value}%`;
      text.textContent = `${value}% read`;
      const current = sections.reduce((active, section) => section.getBoundingClientRect().top <= 150 ? section : active, null);
      const id = current?.id || "";
      if (id !== lastSection) {
        for (const link of links) {
          if (link.hash === "#" + id) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        }
        if (id) saveLocal(key, id);
        lastSection = id;
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    update();
  }

  function updateChapterAvailability() {
    // The earlier chapter pages retain their original markup.
    for (const number of ["03", "04", "05", "06", "07"]) {
      const page = `chapter${number}.html`;
      document.querySelectorAll(`.chapter-nav a[href="${page}"] small`).forEach(label => label.remove());
      const next = document.querySelector(`.next-chapter a[href="${page}"] small`);
      if (next) {
        next.textContent = `Chapter ${number}`;
        next.dataset.chapterPublished = "";
      }
    }
  }

  function chooseButtons(container, key, update) {
    const buttons = Array.from(container.querySelectorAll(`button[data-${key}]`));
    const activate = selected => {
      for (const button of buttons) button.setAttribute("aria-pressed", String(button === selected));
      update(selected.getAttribute("data-" + key));
    };
    for (const button of buttons) button.addEventListener("click", () => activate(button));
    activate(buttons.find(button => button.getAttribute("aria-pressed") === "true") || buttons[0]);
  }

  function headwayDemo() {
    const input = byId("headway");
    const update = () => {
      const headway = Number(input.value);
      byId("headway-value").value = `${headway} min`;
      byId("wait-result").innerHTML = `With ${headway} minutes between services, the expected wait is <strong>${number.format(expectedWait(headway))} minutes</strong>.`;
    };
    input.addEventListener("input", update);
    update();
  }

  function stepDemo(container) {
    const stages = [
      ["How many trips start and end in each zone?", "Households, land use and trip-rate relationships.",
        "A/B/C starts of 200/120/130 and ends of 100/200/150. There are 450 person trips."],
      ["Which origins and destinations pair up?", "Zonal starts and ends, and a measure of travel impedance.",
        "A balanced OD matrix allocates 90 of the 450 trips from A to B."],
      ["Which modes serve the A-to-B trips?", "OD person trips, travel times, costs and traveler characteristics.",
        "90 person trips divide into 54 auto and 36 transit person trips."],
      ["Which routes carry the A-to-B movement?", "Mode-specific flows, an auto occupancy of 1.5, and route and service networks.",
        "36 vehicles divide into 24 north-route and 12 south-route vehicles. The transit route carries 36 passengers."]
    ];
    chooseButtons(container, "step", index => {
      const [question, input, output] = stages[Number(index)];
      byId("step-detail").innerHTML = `<h4>${question}</h4><dl><div><dt>Inputs</dt><dd>${input}</dd></div><div><dt>Outputs</dt><dd>${output}</dd></div></dl>`;
    });
  }

  function timelineDemo(container) {
    const at = minute => 25 + (minute - 480) * 1.46;
    chooseButtons(container, "schedule", key => {
      const day = CITY_DAY[key];
      const { trips, tours, activities } = dayCounts(day);
      const ticks = [480, 540, 600, 660, 720, 780, 840, 900, 960];
      const axis = ticks.map(t => `<line class="tick" x1="${at(t)}" x2="${at(t)}" y1="89" y2="99"/><text x="${at(t)}" y="114" text-anchor="middle" font-size="13">${clock(t)}</text>`).join("");
      const stops = day.map(([name, start, end], i) => {
        const x = at(start);
        const width = at(end) - x;
        const labelY = name === "Home" && i > 0 && i < day.length - 1 ? 26 : 49;
        const link = i ? `<line class="movement" x1="${at(day[i-1][2])}" x2="${x}" y1="67" y2="67"/>` : "";
        const guide = labelY === 26 ? `<line class="tick" x1="${x + width / 2}" x2="${x + width / 2}" y1="31" y2="56"/>` : "";
        return `${link}${guide}<rect class="${name === "Home" ? "home-block" : "activity-block"}" x="${x}" y="56" width="${width}" height="22" rx="4"/><text class="activity-name" x="${x + width/2}" y="${labelY}" font-size="13" text-anchor="middle">${name}</text>`;
      }).join("");
      const description = day.map(([name,start,end]) => `${name} ${clock(start)} to ${clock(end)}`).join(", ");
      byId("timeline-output").innerHTML = `
       <div class="metrics-strip" aria-live="polite"><span><strong>${activities}</strong> away activities</span><span><strong>${trips}</strong> trips</span><span><strong>${tours}</strong> ${tours === 1 ? "tour" : "tours"}</span></div>
       <div class="timeline-wrap" tabindex="0" role="region" aria-label="Scrollable time diagram">
        <svg class="timeline-svg" viewBox="0 0 790 127" role="img"><title>Activity intervals and travel gaps</title><desc>${description}. Dashed connectors are movements.</desc>${stops}<line class="tick" x1="25" x2="769" y1="95" y2="95"/>${axis}</svg>
       </div>`;
    });
  }

  function architectureDemo(container) {
    const data = {
      trip: [["Person-trip demand", "OD and mode", "Network paths"],
        "The basic records are movements such as home to work and work to shop. The model may estimate totals by purpose and period without explicitly linking each traveler’s day."],
      tour: [["Home-based outing", "Stops and departure times", "Feasible trip modes"],
        "An outing anchored at home is the organizing unit. A work tour can include a grocery stop before returning home. A separate recreation tour can still be generated."],
      activity: [["Work, shop and gym episodes", "Feasible time and place schedule", "Derived trips and tours"],
        "Place the three episodes before deriving the travel. In the connected example, the schedule needs four movements and yields one home-based tour."]
    };
    chooseButtons(container, "architecture", key => {
      const [stages, text] = data[key];
      byId("architecture-output").innerHTML = `<ol class="stage-flow">${stages.map(label => `<li>${label}</li>`).join("")}</ol><p>${text}</p>`;
    });
  }

  function vehicleDemo(container) {
    const fields = Array.from(container.querySelectorAll("select[data-leg]"));
    function update() {
      const result = checkCar(fields.map(field => field.value));
      const heading = result.feasible ? "Feasible itinerary. The car is at home at the end." : result.reason;
      byId("vehicle-output").innerHTML = `<p class="status-note${result.feasible ? "" : " warn"}">${heading}</p>
       <ol class="vehicle-list">${result.status.map(leg => `<li>${leg.text} <strong>Car location: ${leg.parked.toLowerCase()}.</strong></li>`).join("")}</ol>`;
    }
    for (const field of fields) field.addEventListener("change", update);
    for (const button of container.querySelectorAll("[data-car-preset]")) {
      button.addEventListener("click", () => {
        const last = button.dataset.carPreset === "valid" ? "drive" : "transit";
        ["drive", "transit", "transit", last].forEach((mode, i) => { fields[i].value = mode; });
        update();
      });
    }
    update();
  }

  function accessDemo() {
    const origin = byId("access-origin");
    const mode = byId("access-mode");
    const threshold = byId("threshold");
    function update() {
      const time = Number(threshold.value);
      byId("threshold-value").value = `${time} min`;
      const zoneIndex = Number(origin.value);
      const travelMode = mode.value === "auto" ? "auto" : "transit";
      const values = opportunities(zoneIndex, travelMode, time);
      const rows = ZONES.map((zone, i) => {
        const reached = values.reached[i];
        return `<li class="${reached ? "reachable" : "unreachable"}"><strong>${zone}</strong><span>${values.times[i]} min</span><span class="opportunity-bar" aria-hidden="true"><span style="width:${100 * JOBS[i] / 4500}%"></span></span><span>${number.format(JOBS[i])} jobs<br>${reached ? "In reach" : "Out of reach"}</span></li>`;
      }).join("");
      byId("access-output").innerHTML = `<p class="live-result"><strong>${number.format(values.total)}</strong> of 8,000 jobs within ${time} minutes by ${travelMode} from ${ZONES[zoneIndex]}</p><ul class="opportunity-list">${rows}</ul>`;
    }
    for (const control of [origin, mode]) control.addEventListener("change", update);
    threshold.addEventListener("input", update);
    update();
  }

  function matrixDemo(container) {
    const labels = {
      demand: ["Person trips", "90 A-to-B trips and 30 B-to-A trips.", value => number.format(value)],
      auto: ["Auto time (minutes)", "A to B takes 14 minutes. B to A takes 16.", value => String(value)],
      transit: ["Transit time (minutes)", "A to B takes 22 minutes. B to A takes 24.", value => String(value)],
      cost: ["Auto monetary cost (hypothetical CAD per trip)", "A to B costs $3.00. B to A costs $3.50.", value => "$" + value.toFixed(2)]
    };
    chooseButtons(container, "matrix", key => {
      const values = MATRICES[key];
      const [title, excerpt, format] = labels[key];
      const max = Math.max(...values.flat());
      const rows = values.map((row, i) => `<tr><th scope="row">${ZONES[i][0]}</th>${row.map((value, j) =>
        `<td class="${i === 0 && j === 1 ? "highlight" : ""}" style="--tint:${Math.round(100 * value / max)}%">${format(value)}</td>`).join("")}</tr>`).join("");
      byId("matrix-output").innerHTML = `<table class="content-table matrix-table"><caption>${title}</caption>
       <thead><tr><th scope="col">Origin</th><th scope="col">To A</th><th scope="col">To B</th><th scope="col">To C</th></tr></thead><tbody>${rows}</tbody></table>
       <p class="live-result">${excerpt}</p>`;
    });
  }

  function feedbackDemo() {
    const damping = byId("damping");
    const expansion = byId("expansion");
    function update() {
      const alpha = Number(damping.value);
      const capacity = expansion.checked ? 1250 : 1000;
      byId("damping-value").value = alpha.toFixed(2);
      const regular = feedback(1, capacity);
      const damped = feedback(alpha, capacity);
      const plotX = i => 50 + 47 * i;
      const plotY = share => 186 - 163 * share;
      const trace = path => path.map((row, index) => `${plotX(index)},${plotY(row.share).toFixed(2)}`).join(" ");
      const horizontal = [0, 0.25, 0.5, 0.75, 1].map(value => {
        const y = plotY(value);
        return `<line class="gridline" x1="50" x2="614" y1="${y}" y2="${y}"/><text x="42" y="${y+4}" text-anchor="end" font-size="12">${100*value}%</text>`;
      }).join("");
      const vertical = [0, 3, 6, 9, 12].map(i => `<text x="${plotX(i)}" y="206" text-anchor="middle" font-size="12">${i}</text>`).join("");
      byId("feedback-chart").innerHTML = `<div class="chart"><svg viewBox="0 0 635 235" role="img"><title>Auto share by feedback iteration</title><desc>Both updates start at 50 percent. Exact values for each curve are in the iteration table.</desc>${horizontal}${vertical}
       <polyline class="chart-line-plain" points="${trace(regular)}" fill="none" stroke-width="2.6"/><polyline class="chart-line-damped" points="${trace(damped)}" fill="none" stroke-width="2.8"/>
       <text x="335" y="228" text-anchor="middle" font-size="13">Iteration</text></svg></div>
       <div class="chart-legend"><span><i class="plain"></i>Undamped</span><span><i></i>Damped</span></div>`;
      const last = (label, rows) => {
        const { share, residual } = rows[rows.length - 1];
        const status = residual <= 0.005 ? "Meets tolerance" : "Outside tolerance";
        return `<p><strong>${label}</strong><br>${percent(share)} auto · ${pp(residual)} residual<br>${status}</p>`;
      };
      byId("feedback-output").innerHTML = `<p class="caption">Capacity is ${number.format(capacity)} vehicles per period. The damped update uses α = ${alpha.toFixed(2)}.</p>
       <div class="feedback-stats">${last("Undamped", regular)}${last("Damped", damped)}</div>`;
      byId("feedback-history").innerHTML = `<div class="table-wrap"><table class="content-table"><caption>Auto shares and congestion times</caption><thead><tr><th scope="col">Step</th><th scope="col">Undamped share</th><th scope="col">Auto min</th><th scope="col">Damped share</th><th scope="col">Auto min</th></tr></thead>
       <tbody>${regular.map((row, i) => `<tr><th scope="row">${i}</th><td>${percent(row.share)}</td><td>${row.autoTime.toFixed(2)}</td><td>${percent(damped[i].share)}</td><td>${damped[i].autoTime.toFixed(2)}</td></tr>`).join("")}</tbody></table></div>`;
    }
    damping.addEventListener("input", update);
    expansion.addEventListener("change", update);
    update();
  }

  theme();
  sidebar();
  updateChapterAvailability();
  readingProgress();
  const examples = {
    headway: headwayDemo, "four-step": stepDemo, timeline: timelineDemo,
    architecture: architectureDemo, vehicle: vehicleDemo, access: accessDemo,
    matrix: matrixDemo, feedback: feedbackDemo
  };
  for (const container of document.querySelectorAll("[data-demo]")) {
    examples[container.dataset.demo]?.(container);
  }
})();
