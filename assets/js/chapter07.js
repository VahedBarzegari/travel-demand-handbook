(() => {
  "use strict";
  const data = globalThis.HANDBOOK_CASE;
  if (!data) return;
  const by = (root, selector) => root.querySelector(selector);
  const esc = value => value == null ? "—" : String(value).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const n = (v, d = 2) => v == null ? "—" : Number(v).toFixed(d);
  const pct = (v, d = 2) => v == null ? "—" : n(100*v,d) + "%";
  const count = v => v == null ? "—" : Number(v).toLocaleString("en-US");
  const clock = v => {
    if (v == null) return "—";
    const s = Math.round(v * 60), pad = x => String(x).padStart(2,"0");
    return pad(Math.floor(s/3600)) + ":" + pad(Math.floor(s/60)%60) + (s%60 ? ":" + pad(s%60) : "");
  };
  const label = key => ({
    WALK:"Walk", BIKE:"Bicycle", DRIVEALONEFREE:"Solo auto (free route)", WALK_LOC:"Local transit",
    WALK_LRF:"Light rail", WALK_HVY:"Heavy rail", solo_auto:"Solo auto", other_unsupported:"Other / unsupported",
    home_only:"Home only", home_return:"Intermediate home", L0:"Home-based", "L1-Origin":"Previous origin",
  })[key] ?? (key == null ? "—" : String(key).replaceAll("_", " "));
  const table = (title, headings, items) => items.length ? `<div class="table-wrap case-table" tabindex="0" role="region" aria-label="${esc(title)}">
    <table class="content-table"><caption>${esc(title)}</caption><thead><tr>${headings.map(h => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead>
    <tbody>${items.map(r => `<tr><th scope="row">${esc(r[0])}</th>${r.slice(1).map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
    : `<p class="caption">${esc(title)} · No records</p>`;
  const details = (title, body) => `<details class="case-details"><summary>${esc(title)}</summary>${body}</details>`;
  const figure = (title, body, caption) => `<figure class="case-figure case-chart"><h4>${esc(title)}</h4>${body}<figcaption>${caption}</figcaption></figure>`;
  const svg = (title,w,h,body) => `<svg class="case-svg" role="img" aria-label="${esc(title)}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
  const line = (a,b,c,d,cls="case-gridline") => `<line class="${cls}" x1="${a}" y1="${b}" x2="${c}" y2="${d}"/>`;
  const tick = (x,y,text,anchor="start") => `<text x="${x}" y="${y}" text-anchor="${anchor}">${esc(text)}</text>`;
  const rect = (x,y,w,h,cls,title,opacity=1) => `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}" opacity="${opacity}"><title>${esc(title)}</title></rect>`;
  const dot = (x,y,r,title) => `<circle class="case-dot" cx="${x}" cy="${y}" r="${r}"><title>${esc(title)}</title></circle>`;
  const pair = (a,b) => `<div class="case-pair"><div>${a}</div><div>${b}</div></div>`;

  function bars(title, cats, series, options) {
    const {format = n, unit, caption} = options;
    const max = options.max ?? Math.max(...series.flatMap(s => s.values), .001);
    const legend = series.map((s,i) => `<span><i class="series-${i}"></i>${esc(s.name)}</span>`).join("");
    const marks = cats.map((category,j) => `<div class="case-bar-group"><span>${esc(category)}</span><div>${
      series.map((s,i) => `<div class="case-bar-row"><div class="case-bar-track" aria-hidden="true"><i class="series-${i}" style="--bar-size:${100*s.values[j]/max}%"></i></div>
        <span aria-label="${esc(s.name + ", " + category + ": " + format(s.values[j]))}">${esc(format(s.values[j]))}</span></div>`).join("")}</div></div>`).join("");
    return figure(title, `<div class="case-key">${legend}</div><p class="case-axis-label">${esc(unit)}</p>${marks}`,caption);
  }

  function optionList(select, options, current = options[0][0]) {
    select.replaceChildren(...options.map(([key,title]) => new Option(title,key,false,String(key)===String(current))));
  }
  function control(box,key,title,options,initial,update) {
    const id = `case-${box.dataset.caseDemo}-${key}`;
    const wrapper = document.createElement("label");
    wrapper.htmlFor = id;
    wrapper.textContent = title;
    const select = document.createElement("select");
    select.id = id;
    wrapper.append(select);
    by(box,".choice-controls").append(wrapper);
    optionList(select,options,initial);
    select.addEventListener("change",update);
    return select;
  }
  function show(box,status,html) {
    by(box,".live-result").textContent = status;
    by(box,".case-display").innerHTML = html;
  }

  const components = [
    ["Households and people","Keys, home zone, age, role and vehicle ownership","Complete roster including nontravelers","Start every modeled person-day from their roster row."],
    ["Land use and skims","Zonal opportunities and 826 OMX arrays","Location features and directional physical paths","Feed anchors, destination utilities and travel feasibility."],
    ["Activity request generation","Role, age, vehicle band and development donor pool","Counts, purposes and desired clocks","Share a donor across within-day episodes. Pass all requests to insertion."],
    ["Usual work and school","Home zone, eligible roles, attraction and MD auto time","Persistent anchors","Use the same zone for repeat mandatory visits and across draws."],
    ["Flexible destinations","Purpose-specific attraction, origin and feasible mask","A sampled zone","Compute relative weights from home or the previous activity and normalize inside the slot mask."],
    ["Activity scheduling","Requests, candidate gaps, paths and anchors","Committed clocks, home partition and rejection ledger","Test local insertion while preserving a complete physical day witness."],
    ["Trip and tour derivation","Ordered activities and home returns","Movements and closed home tours","Create edges only between spatially separate places."],
    ["Feasible mode chains","Protected windows, age, fleet size, bike access and network paths","Walk/transit, car or bicycle offers","Use one physical offer per leg and mode. Resources must return home."],
    ["Trip random utility","Physical time, illustrative weights and keyed person/leg effects","Best car and non-car plan per tour","Sum compatible leg utilities. Both plans enter household allocation where feasible."],
    ["Vehicle allocation","Reservation bids, utility gains and available fleet","Feasible household plans and named cars","Dynamic programming optimizes offered choices. Car labels come from interval coloring."],
    ["Final activity–travel patterns","Schedules, selected chains and dispositions","Activities, trips, tours and full ledgers","Hash exports before reference choices enter scoring."],
    ["Independent evaluation","Locked exports and separate ActivitySim reference","Structural checks and paired behavioral comparisons","Reconcile all outcomes, including unsuccessful requests and household cases."],
  ];
  function architecture(box) {
    function draw() {
      const [name,input,output,method] = components[Number(select.value)];
      show(box,name,`<dl class="case-readout"><div><dt>Inputs</dt><dd>${esc(input)}</dd></div>
        <div><dt>Outputs</dt><dd>${esc(output)}</dd></div><div><dt>Method and handoff</dt><dd>${esc(method)}</dd></div></dl>`);
    }
    const select = control(box,"component","Component",components.map(([k],i) => [i,k]),2,draw);
    draw();
  }

  function network(box) {
    const net = data.network;
    const zones = net.zones.map(z => [z,"Zone "+z]);
    const size = zones.length;
    const paths = Object.keys(net.times[net.periods[0]]);
    // Keep each path's color scale stable when comparing departure periods.
    const maxima = Object.fromEntries(paths.map(mode => [mode, Math.ceil(Math.max(1,
      ...net.periods.flatMap(p => net.times[p][mode].map(cell => cell?.[0] ?? 0))))]));
    const ticks = [1,5,10,15,20,25].map(z =>
      tick(53.5+(z-1)*13,365,z,"middle") + tick(39,33+(z-1)*13,z,"end")).join("");
    function draw() {
      const s = Number(origin.value), t = Number(dest.value);
      const i = net.zones.indexOf(s), j = net.zones.indexOf(t);
      const mode = path.value, title = `${label(mode)} · ${period.value}`;
      const cells = net.times[period.value][mode], max = maxima[mode];
      const item = cells[i*size+j];
      const heat = cells.map((cell, k) => {
        const row = Math.floor(k/size), col = k%size;
        const time = cell ? `${n(cell[0])} min` : "unavailable";
        return rect(47+col*13,23+row*13,13,13,cell ? "case-heat" : "case-skim-unavailable",
          `Zone ${net.zones[row]} → ${net.zones[col]}: ${time}`,cell ? .1+.9*cell[0]/max : 1);
      }).join("");
      const matrix = svg(`Origin–destination travel times for ${title}`,405,432,
        '<defs><pattern id="case-skim-hatch" width="5" height="5" patternUnits="userSpaceOnUse">' +
        '<rect class="case-skim-hatch-base" width="5" height="5"/><path class="case-skim-hatch-lines" d="M-1 1L1 -1M0 5L5 0M4 6L6 4"/>' +
        '</pattern><linearGradient id="case-skim-scale"><stop offset="0" stop-opacity=".1"/><stop offset="1"/></linearGradient></defs>' +
        heat + ticks + rect(47+13*j,23+13*i,13,13,"case-cell",`Selected ${s} → ${t}: ${item ? n(item[0])+" min" : "unavailable"}`) +
        '<text x="15" y="186" text-anchor="middle" transform="rotate(-90 15 186)">Origin zone</text>' +
        tick(208,385,"Destination zone","middle") +
        '<rect x="85" y="401" width="118" height="10" fill="url(#case-skim-scale)"/>' +
        tick(80,411,"0","end") + tick(208,411,`${max} min`) +
        '<rect class="case-skim-unavailable" x="269" y="400" width="12" height="12"/>' +
        tick(287,411,"Unavailable"));
      const parts = item ? table("Selected components",["Component","Value"],net.components.map((key,k) =>
        [label(key), key === "transfers" ? count(item[k+1]) : n(item[k+1])])) :
        "<p>Selected path fails the physical service or distance screen for this OD and period.</p>";
      const periodNote = mode === "WALK" || mode === "BIKE" ?
        " This path uses the same distance and speed in every departure period." : "";
      show(box,`${s} → ${t} · ${title} · ${item ? n(item[0])+" min" : "unavailable"}`,
        pair(figure(title,matrix,`Outlined cell: ${s} → ${t}. Stronger shading means longer door-to-door travel time. The color scale is fixed across periods for this path.${periodNote}`),
             "<p>Components use minutes except transfer counts. They describe a home-to-away path before personal eligibility and time-window checks.</p>"+parts));
    }
    const origin = control(box,"origin","Origin",zones,17,draw);
    const dest = control(box,"destination","Destination",zones,2,draw);
    const period = control(box,"period","Departure period",net.periods.map(p => [p,p]),"MD",draw);
    const path = control(box,"path","Network path",paths.map(m => [m,label(m)]),"DRIVEALONEFREE",draw);
    draw();
  }

  const xTime = t => 104 + 540*t/1440;
  const timeAxis = bottom => [0,240,480,720,960,1200,1440].map(t => line(xTime(t),10,xTime(t),bottom) +
    tick(xTime(t),bottom+17,clock(t),"middle")).join("");
  const color = {home:"home",work:"mandatory",school:"mandatory",bicycle:"bike",walk:"travel",transit:"transit",solo_auto:"auto"};
  const timeBar = (start,end,y,purpose,title) =>
    rect(xTime(start),y,Math.max(.7,xTime(end)-xTime(start)),13,"case-block "+(color[purpose] ?? "away"),title);

  function agenda(activities,trips) {
    return figure("Final daily activity and trip clocks",svg("Final commitments and movements across a full day",672,103,
      timeAxis(79) + tick(1,36,"Activities") + tick(1,60,"Trips") +
      activities.map(a => timeBar(a.start,a.end,25,a.purpose,
        `${a.purpose} · zone ${a.zone_id} · ${clock(a.start)}–${clock(a.end)}`)).join("") +
      trips.map(t => timeBar(t.departure,t.arrival,50,t.mode,
        `${label(t.mode)} · ${t.origin_zone} → ${t.destination_zone} · ${clock(t.departure)}–${clock(t.arrival)}`)).join("")),
      "24-hour clock. Grey is home, teal is work or school, and amber is other activities. Trip colors distinguish selected modes. See exact clocks below.");
  }

  function spaceTime(activities,trips) {
    const zones = [...new Set(activities.map(a => a.zone_id))].sort((a,b) => a-b);
    const y = z => 31+24*zones.indexOf(z), bottom = 41+24*zones.length;
    return figure("Space–time witness",svg("Final activity and movement times by categorical zone",672,bottom+24,
      timeAxis(bottom) + zones.map(z => line(104,y(z),644,y(z))+tick(3,y(z)+4,"Zone "+z)).join("") +
      activities.map(a => line(xTime(a.start),y(a.zone_id),xTime(a.end),y(a.zone_id),"case-stay")).join("") +
      trips.map(t => line(xTime(t.departure),y(t.origin_zone),xTime(t.arrival),y(t.destination_zone),"case-move")).join("")),
      "Solid marks are dwell and dashed marks are trips. Zone rows are categorical and vertical spacing carries no distance information.");
  }

  const requestTable = req => table("Requested and realized activities",
    ["Purpose","Request","Desired window","Realized window","Shift / cut (min)","Zone","Site specification","Zones in mask","Disposition"],
    req.map(r => [r.activity_type,r.episode_id,clock(r.desired_start)+"–"+clock(r.desired_start+r.desired_duration),
      r.scheduled_start == null ? "—" : clock(r.scheduled_start)+"–"+clock(r.scheduled_end),
      r.start_shift == null ? "—" : r.start_shift+" / "+r.duration_reduction,
      r.assigned_zone,label(r.location_specification),r.feasible_zone_count,label(r.final_status)]));

  function beforeAfter(req) {
    if (!req.length) return "<p>This resident had no requests for activities away from home.</p>";
    const low = Math.floor(Math.min(...req.map(r => Math.min(r.desired_start,r.scheduled_start ?? Infinity)))/60)*60;
    const high = Math.ceil(Math.max(...req.map(r => Math.max(r.desired_start+r.desired_duration,r.scheduled_end ?? 0)))/60)*60;
    const x = t => 147+499*(t-low)/(high-low), h = req.length*41+47;
    const ticks = Array.from({length:7},(_,i) => Math.round(low+(high-low)*i/6));
    const grid = ticks.map(t => line(x(t),9,x(t),h-25)+tick(x(t),h-8,clock(t),"middle")).join("");
    const marks = req.map((r,i) => {
      const y = 15+i*41;
      return tick(2,y+8,r.activity_type+" · "+r.episode_id) +
        rect(x(r.desired_start),y,Math.max(1,x(r.desired_start+r.desired_duration)-x(r.desired_start)),9,
          "case-desired","Requested "+clock(r.desired_start)) +
        (r.scheduled_start == null ? "" : rect(x(r.scheduled_start),y+13,Math.max(1,x(r.scheduled_end)-x(r.scheduled_start)),9,
          "case-realized","Scheduled "+clock(r.scheduled_start)));
    }).join("");
    const legend = '<div class="case-key"><span><i class="series-1"></i>Requested</span><span><i class="series-0"></i>Realized</span></div>';
    return figure("Before and after insertion",legend+svg("Requested versus realized start and finish by activity",674,h,grid+marks),
      "One row per request in scheduler processing order. The clock zooms to the resident’s request window.");
  }

  const movementTable = trips => table("Derived trips",["Trip","Tour","Activity sequence","OD zones","Depart","Arrive","Path","Minutes","Resource"],trips.map(t =>
    [t.trip_id,t.tour_id,t.origin_activity_sequence+" → "+t.destination_activity_sequence,
     t.origin_zone+" → "+t.destination_zone,clock(t.departure),clock(t.arrival),label(t.path),n(t.physical_minutes),t.resource_id]));
  const toursTable = tours => table("Closed home tours",["Tour","Primary purpose","Destination zone","Departure","Return","Away episodes","Trips","Mode","Utility"],
    tours.map(t => [t.tour_id,t.primary_purpose,t.destination_zone,clock(t.departure),clock(t.return_time),t.away_episodes,t.trips,label(t.mode),n(t.utility,3)]));
  const activityTable = activities => table("Final sequence of activities",["Sequence","Purpose","Zone","Start","End","Type"],
    activities.map(a => [a.activity_sequence,a.purpose,a.zone_id,clock(a.start),clock(a.end),label(a.kind)]));
  const reservationsTable = records => table("Final named reservations",["Vehicle","Person","Tour","Home zone","Depart","Return"],
    records.map(r => [r.vehicle_id,r.person_id,r.tour_id,r.home_zone,clock(r.departure),clock(r.arrival)]));

  function caseSwitcher(box,kind) {
    const examples = data.households, initial = kind === "schedule" ? 1 : 0;
    const members = ex => ex.people.map(p => [p.person_id,"Person "+p.person_id+" · age "+p.age]);
    function draw() {
      const example = examples[Number(house.value)], pid = Number(person.value);
      const p = example.people.find(row => row.person_id===pid);
      const record = key => example[key].filter(r => r.person_id===pid);
      const a = record("activities"), t = record("trips"), tours = record("tours"), req = record("requests");
      let html;
      if (kind === "schedule") {
        html = beforeAfter(req)+requestTable(req)+spaceTime(a,t);
      } else if (kind === "tours") {
        html = agenda(a,t)+toursTable(tours)+movementTable(t)+activityTable(a);
      } else {
        const anchor = record("anchors")[0];
        const employment = ["","Full-time worker","Part-time worker","Non-worker","Under 16"];
        const student = ["","Grade / high school","University","Not enrolled"];
        html = table("Resident and household inputs",["Age","Employment","Enrollment","Home zone","Vehicles","Household income field"],
          [[p.age,employment[p.pemploy],student[p.pstudent],p.home_zone_id,p.auto_ownership,count(p.income)]]) +
          table("Persistent usual locations",["Purpose","Zone","Assignment status"],[
            ["Work",anchor.workplace_zone_id,label(anchor.work_anchor_status)],["School",anchor.school_zone_id,label(anchor.school_anchor_status)]]) +
          agenda(a,t)+requestTable(req)+toursTable(tours)+reservationsTable(record("reservations"))+
          details("Inspect final activity and trip rows",activityTable(a)+movementTable(t));
      }
      show(box,`Household ${example.household} · draw ${example.draw} · person ${pid} · ${t.length} ${t.length===1 ? "trip" : "trips"}, ${tours.length} ${tours.length===1 ? "tour" : "tours"}`,html);
    }
    const households = examples.map((ex,i) => [i,`${ex.household} · draw ${ex.draw} · ${i === 0 ? "shared car" : "timing changes"}`]);
    const house = control(box,"house","Archived household",households,initial,() => {
      optionList(person,members(examples[Number(house.value)]));
      draw();
    });
    const roster = members(examples[initial]);
    const person = control(box,"person","Resident",roster,roster[0][0],draw);
    draw();
  }

  function fleet(box) {
    const ex = data.households[0];
    const bids = ex.offers.filter(o => o.interval && (o.noncar == null || o.drive > o.noncar));
    function draw() {
      const preferred = stage.value === "preferred";
      const shown = preferred ? bids.map(o => ["P"+String(o.person_id).slice(-3),...o.interval])
        : ex.reservations.map(r => ["Vehicle 1",r.departure,r.arrival]);
      const chart = svg("Preferred or assigned car reservations on a 24-hour clock",672,120,timeAxis(94)+shown.map(([name,a,b],i) =>
        tick(2,36+28*i,name)+timeBar(a,b,25+28*i,"solo_auto",name+": "+clock(a)+"–"+clock(b))).join(""));
      const comparison = table("Reconstructed fixed-window tour offers",["Person / tour","Car interval","Car utility","Best non-car utility","Gain","Non-car legs","Offered modes by leg"],ex.offers.map(o =>
        [o.person_id+" / "+o.tour_id,o.interval?.map(clock).join("–"),n(o.drive,3),n(o.noncar,3),
          o.drive == null || o.noncar == null ? "—" : n(o.drive-o.noncar,3),o.noncar_modes.map(label).join(" → "),
          o.leg_modes.map(leg => leg.map(label).join(", ")).join(" · ")]));
      show(box,preferred ? "Preferred demand peaks at two cars with one car available." : "Assigned demand peaks at one car. All five tours remain feasible.",
        figure(preferred ? "Preferred car intervals" : "Assigned car reservation",chart,
          "Home departure to home return. The reconstructed offers match the archived chosen utilities, paths and clocks.")+
        comparison+reservationsTable(ex.reservations));
    }
    const stage = control(box,"stage","Reservation view",[["preferred","Individual preferences"],["assigned","Fleet-constrained assignment"]],"preferred",draw);
    draw();
  }

  const modelNames = ["MNL-T1P","NL-T1P","MNP-C"];
  const paramTable = fit => table("Full-development estimates and household-clustered intervals",["Term","Estimate","95% lower","95% upper","Units"],
    fit.coefficients.map(c => [label(c.parameter),n(c.estimate,5),n(c.ci95_lower,5),n(c.ci95_upper,5),c.units]));

  function forest(fit) {
    const cs = fit.coefficients.filter(c => c.ci95_lower != null && c.units.includes("minute"));
    const lo = Math.min(0,...cs.map(c => c.ci95_lower))-.005;
    const hi = Math.max(0,...cs.map(c => c.ci95_upper))+.005;
    const x = v => 154+397*(v-lo)/(hi-lo), h = 44+cs.length*26;
    const marks = cs.map((c,i) => {
      const y = 21+i*26;
      return tick(2,y+4,label(c.parameter))+line(x(c.ci95_lower),y,x(c.ci95_upper),y,"case-stay")+
        dot(x(c.estimate),y,4,n(c.estimate,5));
    }).join("");
    return figure("Time weights and 95% intervals",svg("Household-clustered time utility coefficients",583,h,
      line(x(0),8,x(0),h-22,"case-move")+marks+[lo,0,hi].map(v => tick(x(v),h-8,n(v,3),"middle")).join("")),
      "Utility per minute in the selected model’s scale. Dashed line marks zero.");
  }

  function reliability(fit,alt) {
    const points = fit.calibration.filter(p => p.alternative_id===alt);
    const x = z => 53+222*z, y = z => 242-222*z;
    const grid = [0,.25,.5,.75,1].map(v => line(x(v),20,x(v),242)+line(53,y(v),275,y(v))+
      tick(x(v),259,n(v,2),"middle")+tick(47,y(v)+4,n(v,2),"end")).join("");
    const chart = svg("Reference choice frequency versus mean predicted probability",300,287,grid+
      line(53,242,275,20,"case-move")+points.map(p => dot(x(p.mean_probability),y(p.observed_frequency),
        Math.min(7,2+Math.sqrt(p.eligible_tours)/8),count(p.eligible_tours)+" eligible tours")).join("")+
      tick(164,281,"Mean predicted probability","middle")+
      '<text x="12" y="131" text-anchor="middle" transform="rotate(-90 12 131)">Reference frequency</text>');
    return figure("OOF reliability · "+label(alt),chart,
      "Occupied bins. Marker size follows eligible tour count. The dashed line marks perfect calibration.")+
      details("Calibration bin counts",table("Pooled OOF bins",["Range","Eligible tours","Mean probability","Reference frequency"],points.map(p =>
        [n(p.bin_lower,1)+"–"+n(p.bin_upper,1),count(p.eligible_tours),pct(p.mean_probability),pct(p.observed_frequency)])));
  }

  function research(box) {
    const alternatives = ["WALK","BIKE","DRIVEALONEFREE","WALK_LOC","WALK_LRF","WALK_HVY"];
    function draw() {
      const fit = data.research[model.value], s = fit.scores;
      const archived = data.research_diagnostics.diversion;
      const diversion = archived[model.value], replay = archived.upstream;
      const scores = table("Common 6,075-tour scope",["OOF log loss","Brier","Accuracy","Full log likelihood"],
        [[n(s.log_loss,5),n(s.brier,5),pct(s.accuracy),n(s.log_likelihood)]]);
      show(box,model.value+" · "+n(s.log_loss,5)+" nats OOF log loss · "+pct(s.accuracy)+" top-1",
        scores+pair(forest(fit),reliability(fit,alt.value))+
        bars("Light-rail withdrawal",["Other transit","Outside transit"],[
          {name:model.value,values:[diversion,1-diversion]},{name:"Tagged replay",values:[replay,1-replay]}
        ],{max:1,format:pct,unit:"Share of the probability lost by light rail",
          caption:"Affected offers with another transit alternative and an outside alternative."})+
        details("All coefficients and intervals",paramTable(fit)));
    }
    const model = control(box,"model","Fitted model",modelNames.map(m => [m,m]),"NL-T1P",draw);
    const alt = control(box,"alternative","Calibration alternative",alternatives.map(m => [m,label(m)]),"WALK_LOC",draw);
    draw();
  }

  const evaluation = data.evaluation, reference = "matched_v4_main_individual";
  const names = {C_full:"Whole-day · full bicycle access", B_full:"Joint mandatory · full bicycle access",
    C_partial:"Whole-day · half bicycle access",C_none:"Whole-day · zero bicycle access",[reference]:"ActivitySim reference"};
  const scenarios = Object.entries(names).filter(([key]) => key!==reference);
  const getMetric = (source,key) => evaluation.primary_metrics.find(r => r.source===source && r.metric===key);
  const getInterval = (source,comparator,key) => evaluation.primary_paired_intervals.find(r =>
    r.source===source && r.comparator===comparator && r.metric===key);
  const rate = key => /^(?:participation_|trip_share_)|retention|completion/.test(key);
  function intervalLabel(row) {
    if (!row?.identified) return "Unavailable";
    const isRate = rate(row.metric), scale = isRate ? 100 : 1;
    const format = v => n(v*scale,isRate ? 2 : 3);
    return format(row.point_delta)+" ["+format(row.lower_95)+", "+format(row.upper_95)+"]"+(isRate ? " pp" : "");
  }
  const metricNames = {household_completion:"Household completion",activity_retention:"Activity retention",
    mandatory_retention:"Mandatory retention",activities_per_person_day:"Activities / person-day",
    trips_per_person_day:"Trips / person-day",tours_per_person_day:"Tours / person-day"};
  const metricLabel = key => metricNames[key] ?? label(key.replace("trip_share_","Trip share · ").replace("participation_","Participation · "));
  const metricValue = r => r?.value == null ? "—" : rate(r.metric) ? pct(r.value) : n(r.value,3);
  const checks = source => evaluation.independent_structure.filter(r => r.source===source);
  const violations = rows => rows.reduce((a,r) => a+r.violations,0);
  const modeNames = ["walk","bicycle","solo_auto","transit","other_unsupported"];
  function modeChart(source) {
    return bars("Trip mode shares",modeNames.map(label),[source,reference].map(s => ({
      name:names[s],values:modeNames.map(m => getMetric(s,"trip_share_"+m).value)
    })),{max:.7,format:pct,unit:"Percent of individual main trips",
         caption:"Unsupported reference modes remain in the reference denominator."});
  }

  function validation(box) {
    function draw() {
      const source = run.value, comp = comparison.value;
      const rows = evaluation.primary_metrics.filter(r => r.source===source);
      const completion = getMetric(source,"household_completion");
      const dispositions = new Map();
      evaluation.request_dispositions.filter(r => r.source===source).forEach(r =>
        dispositions.set(r.final_status,(dispositions.get(r.final_status) ?? 0)+r.requests));
      show(box,count(completion.numerator)+" of "+count(completion.denominator)+" household draws complete · "+
        violations(checks(source))+" structural violations",modeChart(source)+
        table("Registered primary metrics",["Metric","Selected run","Count / denominator","Comparator","Difference [95% interval]"],rows.map(r =>
          [metricLabel(r.metric),metricValue(r),count(r.numerator)+" / "+count(r.denominator),metricValue(getMetric(comp,r.metric)),
           source===comp ? "Same run" : intervalLabel(getInterval(source,comp,r.metric))]))+
        table("All request dispositions",["Outcome","Requests"],[...dispositions].map(([k,v]) => [label(k),count(v)]))+
        details("Inspect structural checks",table("Independent contract checks",["Check","Violations"],checks(source).map(r => [label(r.check),r.violations]))));
    }
    const run = control(box,"scenario","Reserved simulator run",scenarios,"C_full",draw);
    const comparison = control(box,"comparison","Paired comparator",[[reference,names[reference]],["C_full",names.C_full]],reference,draw);
    draw();
  }

  function records() {
    const sets = Object.entries(data.development.example);
    return details("Inspect the linked development records for household 72229",
      sets.map(([name,r]) => table(label(name),Object.keys(r[0]).map(label),r.map(Object.values))).join("")+
      '<p class="caption">Departure fields are hour codes.</p>');
  }

  function population() {
    const plot = (title,record,unit) => {
      const bins = Object.entries(record);
      return bars(title,bins.map(([key]) => key),[{name:unit,values:bins.map(([,v]) => v)}],
        {format:count,unit:unit+" (count)",caption:"Development roster."});
    };
    return pair(plot("Age groups",data.development.age,"People"),plot("Vehicles per household",data.development.fleet,"Households"));
  }

  function generation() {
    const freqs = data.episodes.frequency_distributions;
    const names = [["A","Independent"],["B","Joint mandatory"],["C","Whole-day donors"],["Reference","Development reference"]];
    const frequency = bars("Work activities per development day",["Zero","One","At least two"],names.map(([model,name]) => {
      const x = freqs.filter(r => r.model===model && r.activity_type==="work");
      return {name,values:[0,1,2].map(i => x.filter(r => Math.min(2,r.frequency)===i).reduce((sum,r) => sum+r.share,0))};
    }),{max:.7,format:pct,unit:"Percent of person-days",caption:"OOF development person-draws and the matching roster."});
    const hist = (metric,title,axis) => {
      const rows = data.episodes.timing_histograms.filter(r => r.activity_type==="work" && r.metric===metric && ["C","Reference"].includes(r.model));
      const bins = [...new Set(rows.map(r => r.bin))].sort((a,b) => Number(a)-Number(b));
      const max = Math.max(...rows.map(r => r.share)), w = 440/bins.length;
      const content = bins.map((b,i) => rows.filter(r => r.bin===b).map(p => {
        const h = 115*p.share/max, index = p.model==="C" ? 0 : 1;
        return rect(47+(i+index*.5)*w,139-h,Math.max(1,w/2-1),h,"case-hist-"+index,`Bin ${b} · ${pct(p.share)}`);
      }).join("")+(i % Math.max(1,Math.ceil(bins.length/8))===0 ? tick(47+i*w,156,b) : "")).join("");
      return figure(title,'<div class="case-key"><span><i class="series-0"></i>Whole-day donors</span><span><i class="series-1"></i>Reference</span></div>'+
        svg(title,506,184,line(46,139,488,139)+line(46,24,488,24)+tick(40,27,pct(max,0),"end")+
          tick(40,142,"0%","end")+content+tick(263,179,axis,"middle")),
        "Percent of timed development work episodes per bin.");
    };
    return frequency+pair(hist("start_hour","Requested work start","Start hour"),
      hist("duration_hour","Requested work duration","Duration bin (hours)"));
  }

  function destinations() {
    const rows = data.location.candidates;
    const top = [...rows].sort((a,b) => b.probability-a.probability).slice(0,7);
    const maxTime = Math.max(...rows.map(r => r.auto_time_minutes));
    const maxJobs = Math.max(...rows.map(r => r.attraction));
    const x = value => 57+346*value/maxTime;
    const y = value => 168-134*Math.log1p(value)/Math.log1p(maxJobs);
    const scatter = svg("Destination opportunities and home-based midday solo-auto time",429,212,
      line(57,168,404,168)+line(57,34,57,168)+tick(53,172,"0","end")+tick(53,37,count(maxJobs),"end")+
      rows.map(r => dot(x(r.auto_time_minutes),y(r.attraction),2+11*Math.sqrt(r.probability),
       `Zone ${r.zone_id} · ${n(r.auto_time_minutes)} min · ${count(r.attraction)} jobs · ${pct(r.probability)}`)).join("")+
      tick(57,185,"0")+tick(404,185,n(maxTime),"end")+tick(228,206,"Directional auto minutes from home","middle")+
      '<text x="11" y="106" text-anchor="middle" transform="rotate(-90 11 106)">Jobs (log1p scale)</text>');
    return pair(figure("Opportunities and impedance by zone",scatter,"Dot size follows workplace choice probability."),
      bars("Top workplace probabilities",top.map(r => "Zone "+r.zone_id),[{name:"Work MNL",values:top.map(r => r.probability)}],
        {format:pct,unit:"Share of probability mass",caption:"Home zone 17 and all 25 zones in the denominator."}))+
      details("All 25 workplace probabilities",table("Workplace utility and probability",["Zone","Jobs","Auto minutes","Utility","Probability"],
        rows.map(r => [r.zone_id,count(r.attraction),n(r.auto_time_minutes),n(r.utility,4),pct(r.probability)])));
  }

  function locations() {
    const fits = data.location.comparison.filter(r => ["W0","S0","L0","L1-Hybrid","L0-Stop","L1-Detour","L1-Origin"].includes(r.specification) ||
      r.scope==="discretionary" && r.specification==="ASC");
    const zones = data.location.calibration.filter(r => r.specification==="L0")
      .sort((a,b) => b.observed_share-a.observed_share).slice(0,6);
    return table("OOF location models by task",["Task","Model","Choices","Log loss","Top-1","Top-5"],
      fits.map(r => [label(r.scope),r.specification,count(r.choices),n(r.log_loss,3),pct(r.top1),pct(r.top5)]))+
      bars("Most-chosen discretionary zones",zones.map(r => "Zone "+r.zone_id),[
        {name:"Reference",values:zones.map(r => r.observed_share)},{name:"Home-based OOF",values:zones.map(r => r.predicted_share)}
      ],{max:.3,format:pct,unit:"Share of all 6,369 discretionary choices",
         caption:"Six zones by reference frequency. All zones remain in the denominator."});
  }

  function behavior() {
    const dist = (measure,title,bins,unit) => bars(title,bins,["C_full",reference].map(source => ({
      name:names[source],values:bins.map(b => evaluation.distributions.find(r => r.source===source && r.measure===measure && String(r.bin)===b)?.share ?? 0)
    })),{format:pct,unit,caption:"Pooled simulator draws and single reference day per resident."});
    const timing = evaluation.behavior_activity_timing.filter(r => ["C_full",reference].includes(r.source) && r.quantity==="duration_minute");
    return modeChart("C_full")+pair(
      dist("departure_period","Departure periods",["EA","AM","MD","PM","EV"],"Percent of individual main trips"),
      dist("purpose","Away activity purposes",["work","school","shopping","maintenance","discretionary","eatout","escort","social"],
        "Percent of individual main away activities"))+
      details("Inspect duration distributions by activity purpose",table("Activity duration and timing coverage",
        ["Purpose","Sample","Timed / total","Median (min)","90th percentile (min)"],
        timing.map(r => [r.purpose,names[r.source],count(r.timed)+" / "+count(r.activities),n(r.median,1),n(r.p90,1)])));
  }

  function structure() {
    const nc = evaluation.negative_controls;
    return table("Independent structural audit",["Scenario","Checks","Violations","Registered corruption detections"],
      scenarios.map(([key,name],i) => [name,checks(key).length,violations(checks(key)),
        i===0 ? nc.filter(r => r.detected).length+" / "+nc.length : "Shared control fixture"]));
  }

  function od() {
    const zones = data.network.zones;
    const build = scenario => new Map(evaluation.distributions.filter(r => r.measure==="od" && r.source===scenario)
      .map(r => [r.bin,r.share]));
    const observed = build(reference), simulated = build("C_full");
    const pairs = zones.flatMap((a,i) => zones.map((b,j) => {
      const key = a+"–"+b, ref = observed.get(key) ?? 0, sim = simulated.get(key) ?? 0;
      return {i,j,a,b,ref,sim,delta:sim-ref};
    }));
    const max = Math.max(...pairs.map(p => Math.abs(p.delta)));
    const heat = pairs.map(p => rect(50+p.j*13,23+p.i*13,13,13,p.delta<0 ? "case-hist-1" : "case-heat",
      p.a+" → "+p.b+" · simulator "+pct(p.sim)+" · reference "+pct(p.ref),.06+.94*Math.abs(p.delta)/max)).join("");
    const ticks = [1,5,10,15,20,25].map(z =>
      tick(57.5+(z-1)*13,365,z,"middle")+tick(43,33+(z-1)*13,z,"end")).join("");
    const top = [...pairs].sort((a,b) => Math.abs(b.delta)-Math.abs(a.delta)).slice(0,6);
    return pair(figure("Directional OD share differences",svg("Origin by destination differences in trip shares",405,410,heat+ticks+
      tick(212,387,"Destination zone","middle")+
      '<text x="17" y="187" text-anchor="middle" transform="rotate(-90 17 187)">Origin zone</text>'),
      "Teal denotes higher simulated share and amber higher reference share. Intensity follows the magnitude of the difference."),
      table("Largest absolute OD discrepancies",["OD","Simulator","Reference","Difference (pp)"],
        top.map(p => [p.a+" → "+p.b,pct(p.sim),pct(p.ref),n(100*p.delta)])));
  }

  function sensitivity() {
    const keys = ["C_full","C_partial","C_none"], access = ["Full","Half","Zero"];
    const totalVariation = keys.map(key => evaluation.behavior_distribution_agreement.find(r =>
      r.source===key && r.measure==="mode").total_variation);
    const hours = keys.map(key => evaluation.vehicle_utilization.find(r => r.source===key && r.cars===1).reserved_car_hours);
    return pair(bars("Mode-share distance from ActivitySim",access,[{name:"Whole-day donors",values:totalVariation}],
      {max:1,format:v=>n(v,3),unit:"Total variation (0–1)",caption:"Prespecified access scenarios."}),
      bars("Vehicle utilization with one car",access,[{name:"Whole-day donors",values:hours}],
      {unit:"Reserved car-hours per household draw",caption:"2,200 one-car household draws per access scenario."}));
  }

  function cost() {
    const shifts = data.research_diagnostics.cost;
    return bars("Local transit response on complete-cost offers",
      ["Fare −10%","Fare −20%","Parking +20%","Time −10%, fare −20%"],
      [{name:"C3",values:["fare_minus_10pct","fare_minus_20pct","parking_increase","combined_time_and_fare"].map(k => shifts[k])}],
      {format:v=>n(v,3),unit:"Local transit probability change (percentage points)",
        caption:"Average over all 4,154 tours in the four-way cost sample, holding the fitted vector fixed."})+
      details("Complete-cost C3 utility estimates",paramTable(data.research["MNL-C3"]));
  }

  const demos = {architecture,network,schedule:box => caseSwitcher(box,"schedule"),tours:box => caseSwitcher(box,"tours"),
    research,fleet,household:box => caseSwitcher(box,"household"),validation};
  const charts = {records,population,generation,destinations,"location-results":locations,structure,behavior,od,sensitivity,cost};
  document.querySelectorAll("[data-case-demo]").forEach(box => demos[box.dataset.caseDemo](box));
  document.querySelectorAll("[data-case-chart]").forEach(box => { box.innerHTML = charts[box.dataset.caseChart](); });
  document.querySelectorAll("[data-case-interval]").forEach(cell => {
    cell.textContent = intervalLabel(getInterval("C_full",reference,cell.dataset.caseInterval));
  });
})();
