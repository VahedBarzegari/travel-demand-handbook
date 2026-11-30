/* Standalone educational examples. No simulator or empirical parameters are used. */
"use strict";

(function () {
  const modes = ["Car", "Transit", "Walk"];
  const legs = ["Home → Work", "Work → Shopping", "Shopping → Home"];
  const utilityExample = [[-2, -3, -5], [-2, -1, -1.5], [-1, -2, -3]];
  const sum = values => values.reduce((total, value) => total + value, 0);
  const sequence = values => values.map(i => modes[i]).join(" → ");
  const preference = row => row.indexOf(Math.max(...row));
  const format = (value, digits = 1) => Number(value.toFixed(digits)).toLocaleString("en-CA").replace("-", "−");
  const percent = (x, digits = 1) => (x * 100).toFixed(digits) + "%";
  const clock = hour => String(hour).padStart(2, "0") + ":00";

  function randomNormals(seed) {
    let state = seed >>> 0;
    function uniform() {
      state = (state + 0x6D2B79F5) | 0;
      let value = Math.imul(state ^ (state >>> 15), state | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return (((value ^ (value >>> 14)) >>> 0) + 0.5) / 4294967296;
    }
    return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
  }

  function traceChain(itinerary, chain, canDrive, retrieval) {
    const home = itinerary[0];
    let car = home;
    if (!retrieval && chain.includes(0) && !chain.every(mode => mode === 0)) {
      return "Mixed car chain excluded by the all-car rule";
    }
    for (let i = 0; i < chain.length; i += 1) {
      if (chain[i] !== 0) continue;
      if (!canDrive) return "No car or eligible driver";
      if (itinerary[i] !== car) return `Leg ${i + 1}: car is at ${car}, not ${itinerary[i]}`;
      car = itinerary[i + 1];
    }
    return car === home ? null : `Car remains at ${car} at tour end`;
  }

  function chainCandidates(itinerary, offered, canDrive, retrieval) {
    let combinations = [[]];
    for (let i = 1; i < itinerary.length; i += 1) {
      combinations = combinations.flatMap(chain => offered.map(mode => [...chain, mode]));
    }
    return combinations.map(chain => ({ chain, reason: traceChain(itinerary, chain, canDrive, retrieval) }));
  }

  function chainValue(matrix, chain) {
    return sum(chain.map((mode, trip) => matrix[trip][mode]));
  }

  function peakDemand(requests) {
    const points = requests.flatMap(({ start, end }) => [[start, 1], [end, -1]]);
    points.sort((a,b) => a[0] - b[0] || a[1] - b[1]);
    let active = 0, peak = 0;
    for (const [, change] of points) {
      active += change;
      peak = Math.max(peak, active);
    }
    return peak;
  }

  function exactAllocation(tours, fleet) {
    let best = { selected: [], gain: 0 };
    function visit(i, selected, gain) {
      if (i === tours.length) {
        if (gain > best.gain) best = { selected: [...selected], gain };
        return;
      }
      visit(i + 1, selected, gain);
      const tour = tours[i];
      if (tour.gain <= 0) return;
      selected.push(tour);
      if (peakDemand(selected) <= fleet) visit(i + 1, selected, gain + tour.gain);
      selected.pop();
    }
    visit(0, [], 0);
    return best;
  }

  function greedyAllocation(tours, fleet) {
    const selected = [];
    for (const tour of [...tours].sort((a,b) => b.gain - a.gain)) {
      if (tour.gain > 0 && peakDemand([...selected, tour]) <= fleet) selected.push(tour);
    }
    return { selected, gain: sum(selected.map(tour => tour.gain)) };
  }

  function weightedIntervals(tours) {
    const ordered = [...tours].sort((a,b) => a.end - b.end || a.start - b.start);
    const rows = [{ value: 0 }];
    for (const [index, tour] of ordered.entries()) {
      const j = index + 1;
      let predecessor = index;
      while (predecessor > 0 && ordered[predecessor - 1].end > tour.start) predecessor -= 1;
      const take = tour.gain + rows[predecessor].value;
      const skip = rows[j - 1].value;
      rows.push({ j, tour, predecessor, take, skip, value: Math.max(take, skip) });
    }
    const selected = [];
    for (let j = ordered.length; j > 0;) {
      const row = rows[j];
      if (row.take > row.skip) {
        selected.push(row.tour);
        j = row.predecessor;
      } else {
        j -= 1;
      }
    }
    return { selected: selected.reverse(), gain: rows.at(-1).value, rows };
  }

  function correlation(points) {
    const avgX = sum(points.map(([x]) => x)) / points.length;
    const avgY = sum(points.map(([, y]) => y)) / points.length;
    const squaresX = sum(points.map(([x]) => (x - avgX) ** 2));
    const squaresY = sum(points.map(([, y]) => (y - avgY) ** 2));
    const denominator = Math.sqrt(squaresX * squaresY);
    return denominator > 0 ? sum(points.map(([x,y]) => (x - avgX) * (y - avgY))) / denominator : null;
  }

  function drawMatrix(systematic, sdPersistent, sdTrip, normal) {
    const persistent = modes.map(() => sdPersistent * normal());
    return systematic.map(row => row.map((v,m) => v + persistent[m] + sdTrip * normal()));
  }

  function errorExperiment(persistentVariance, tripVariance, repetitions, seed) {
    const normal = randomNormals(seed);
    const sdPersistent = Math.sqrt(persistentVariance);
    const sdTrip = Math.sqrt(tripVariance);
    const points = [], pairs = Array(4).fill(0);
    for (let r = 0; r < repetitions; r += 1) {
      const persistent = sdPersistent * normal();
      const a = persistent + sdTrip * normal();
      const b = persistent + sdTrip * normal();
      points.push([a,b]);
      pairs[2 * Number(a < 0) + Number(b < 0)] += 1;
    }
    return { points, pairs, empirical: correlation(points),
      theoretical: persistentVariance + tripVariance > 0 ? persistentVariance / (persistentVariance + tripVariance) : null };
  }

  const sharedChains = [[1,2,1], [1,1,2], [1,2,2]];
  function sharedExperiment(copies, repetitions, seed) {
    const fixed = randomNormals(seed);
    const incorrect = randomNormals((seed + 7421) >>> 0);
    const matrices = sharedChains.concat(Array(copies).fill(sharedChains[0]));
    const correct = [], redraw = [];
    let wins = 0, redrawWins = 0;
    for (let r = 0; r < repetitions; r += 1) {
      const matrix = drawMatrix(utilityExample.map(row => row.map(() => 0)), 0, 1, fixed);
      const scores = matrices.map(chain => chainValue(matrix, chain));
      const wrongScores = matrices.map(chain => sum(chain.map(() => incorrect())));
      correct.push(scores.slice(0,2));
      redraw.push(wrongScores.slice(0,2));
      const firstFamily = i => i === 0 || i >= 3;
      wins += Number(firstFamily(preference(scores)));
      redrawWins += Number(firstFamily(preference(wrongScores)));
    }
    return { correct, redraw, wins, redrawWins, correctCorrelation: correlation(correct), redrawCorrelation: correlation(redraw) };
  }

  function bestTour(matrix, id, start, end) {
    const car = matrix.map(() => 0);
    const nonCar = matrix.map(([, transit, walk]) => transit >= walk ? 1 : 2);
    return { id, start, end, car, nonCar, gain: chainValue(matrix, car) - chainValue(matrix, nonCar) };
  }

  const travelerTwo = [[-1.8, -2.2, -4], [-1.2, -2.4, -2.9]];
  function householdDraw(normal, sdPersistent, sdTrip, vehicles, carShift = 0) {
    const systematic = utilityExample.map(([car, transit, walk]) => [car + carShift, transit, walk]);
    const a = bestTour(drawMatrix(systematic, sdPersistent, sdTrip, normal), "A", 8, 17);
    const b = bestTour(drawMatrix(travelerTwo, sdPersistent, sdTrip, normal), "B", 9, 13);
    const allocation = exactAllocation([a,b], vehicles);
    const receivesCar = tour => allocation.selected.includes(tour);
    return [a,b].map(tour => receivesCar(tour) ? tour.car : tour.nonCar);
  }

  function simulate(repetitions, seed, sdPersistent, sdTrip, vehicles, carShift = 0) {
    const normal = randomNormals(seed);
    const counts = [0,0,0], checkpoints = [];
    let first;
    for (let r = 1; r <= repetitions; r += 1) {
      const result = householdDraw(normal, sdPersistent, sdTrip, vehicles, carShift);
      if (r === 1) first = result;
      counts[result[0][0]] += 1;
      if (r === repetitions || r % Math.max(1, Math.round(repetitions / 100)) === 0) {
        checkpoints.push({ r, probabilities: counts.map(n => n / r) });
      }
    }
    return { counts, checkpoints, first };
  }

  function shareRide(detour, saving, driverWeight, passengerWeight, driverSlack, passengerSlack, pickup, dropoff) {
    const driver = -detour * driverWeight, passenger = saving * passengerWeight;
    const failures = [];
    if (!pickup) failures.push("pickup cannot be served");
    if (!dropoff) failures.push("drop-off cannot be served");
    if (detour > driverSlack) failures.push("driver misses the next activity");
    if (32 - saving > 20 + passengerSlack) failures.push("passenger misses the activity");
    return { driver, passenger, household: driver + passenger, failures };
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { traceChain, chainCandidates, chainValue, peakDemand, exactAllocation, greedyAllocation,
      weightedIntervals, randomNormals, drawMatrix, errorExperiment, sharedExperiment, simulate, shareRide };
  }
  if (typeof document === "undefined") return;

  const number = (label, value, min, max, step = 1) => ({ label, value, min, max, step, type: "number" });
  const range = (label, value, min, max, step = 1) => ({ label, value, min, max, step, type: "range" });
  const choices = (label, value, options) => ({ label, value, options });
  const tick = (label, value = true) => ({ label, value, type: "checkbox" });
  const seedInput = value => number("Random seed", value, 0, 4294967295);
  const utility = (label, value) => range(label, value, -12, 8, 0.5);

  function table(caption, columns, rows) {
    return `<div class="table-wrap"><table class="content-table compact"><caption>${caption}</caption>
      <thead><tr>${columns.map(column => `<th scope="col">${column}</th>`).join("")}</tr></thead><tbody>
      ${rows.map(([name,...values]) => `<tr><th scope="row">${name}</th>${values.map(v=>`<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  function chart(label, description, body, height = 220) {
    return `<div class="chart choice-chart"><svg viewBox="0 0 600 ${height}" role="img"><title>${label}</title><desc>${description}</desc>${body}</svg></div>`;
  }

  function scatter(points) {
    const sample = points.slice(0, 200);
    const range = Math.max(1, ...sample.flat().map(Math.abs));
    const x = v => 300 + 245 * v / range;
    const y = v => 102 - 77 * v / range;
    return chart("Errors for two trips", "One dot per draw, with Trip 1 on the horizontal axis and Trip 2 on the vertical axis.",
      `<path class="method-axis" d="M55 102H545M300 19V184"/><text x="520" y="130">Trip 1</text><text x="312" y="22">Trip 2</text>
       ${sample.map(([a,b])=>`<circle class="choice-point" fill-opacity=".46" cx="${x(a)}" cy="${y(b)}" r="3"/>`).join("")}`, 191);
  }

  function timeline(tours, selected) {
    const x = h => 56 + (h - 5) * 32;
    const height = 45 + tours.length * 33;
    return chart("Vehicle reservation timeline", "Solid rectangles are selected. Dashed rectangles show declined or unrequested tours.",
      `<path class="method-axis" d="M56 ${height-24}H566"/>
      ${[5,8,11,14,17,20].map(h=>`<text x="${x(h)}" y="${height-4}" text-anchor="middle">${clock(h)}</text>`).join("")}
      ${tours.map(({ id, start, end },i) => {
        const y = 6 + 33 * i;
        return `<text x="23" y="${y+18}">${id}</text><rect class="schedule-block ${selected.some(t=>t.id===id)?"":"schedule-travel"}" x="${x(start)}" y="${y}" width="${(end-start)*32}" height="23" rx="3"/>`;
      }).join("")}`, height);
  }

  function convergence(checkpoints) {
    const last = checkpoints.at(-1).r;
    const x = r => 60 + 490 * r / last;
    const y = p => 176 - 151 * p;
    return chart("Cumulative mode probability estimates", "Three lines show the running share of car, transit and walking on Traveler 1’s first trip.",
      `<path class="method-axis" d="M60 25V176H550"/>
      ${[0,.5,1].map(p=>`<text x="53" y="${y(p)+5}" text-anchor="end">${percent(p,0)}</text>`).join("")}
      <text x="60" y="205" text-anchor="middle">0</text><text x="550" y="205" text-anchor="end">${last.toLocaleString()} draws</text>
      ${["chart-line-damped","chart-line-plain","tour-walk-line"].map((cls,m)=>
        `<polyline class="${cls}" fill="none" stroke-width="2.2" points="${checkpoints.map(d=>`${x(d.r)},${y(d.probabilities[m])}`).join(" ")}"/>`).join("")}`, 216) +
      '<div class="chart-legend"><span><i></i>Car</span><span><i class="plain"></i>Transit</span><span><i class="tour-walk-key"></i>Walk</span></div>';
  }

  const tourExamples = [
    { id: "A", start: 8, end: 17, gain: 10 }, { id: "B", start: 8, end: 12, gain: 6 },
    { id: "C", start: 13, end: 16, gain: 7 }
  ];
  const reservations = [{ id: "A", start: 7, end: 13, gain: 4 }, { id: "B", start: 14, end: 19, gain: 7 },
    { id: "C", start: 10, end: 16, gain: 9 }];
  const tourFields = tours => tours.flatMap(tour => [
    number(tour.id + " start (hour)", tour.start, 5, 20),
    number(tour.id + " end (hour)", tour.end, 6, 21),
    number(tour.id + " auto advantage", tour.gain, -20, 30)
  ]);
  const fromFields = values => tourExamples.map(({ id },i) =>
    ({ id, start: values[i*3], end: values[i*3+1], gain: values[i*3+2] }));
  const invalidIntervals = tours => tours.some(tour => tour.end <= tour.start);
  const setNames = selected => selected.map(tour=>tour.id).join(", ") || "none";
  const conflictPeriods = (tours, fleet) => {
    const points = [...new Set(tours.flatMap(({start,end})=>[start,end]))].sort((a,b)=>a-b);
    return points.slice(0,-1).flatMap((point,i)=>tours.filter(tour=>tour.start<=point&&point<tour.end).length>fleet
      ? [clock(point) + "–" + clock(points[i+1])] : []);
  };

  const demos = {
    combinations: {
      inputs: [choices("Tour itinerary",1,["2 trips: Home–Work–Home", "3 trips: Home–Work–Shop–Home",
        "4 trips: Home–Work–Shop–Work–Home","5 trips: Home–Work–Shop–Café–Work–Home"]),
        ...modes.map(mode=>tick("Offer " + mode)), tick("Car and eligible driver available"), tick("Allow parked-car retrieval")],
      render([index,car,transit,walk,eligible,retrieval]) {
        const itinerary = [["Home","Work","Home"],["Home","Work","Shopping","Home"],
          ["Home","Work","Shopping","Work","Home"],["Home","Work","Shopping","Café","Work","Home"]][index];
        const offered = [car,transit,walk].flatMap((active,i)=>active?[i]:[]);
        const results = chainCandidates(itinerary, offered, eligible, retrieval);
        const feasible = results.filter(r=>!r.reason).length;
        const reasons = new Map();
        results.filter(r=>r.reason).forEach(({ reason })=>reasons.set(reason, (reasons.get(reason) || 0) + 1));
        const detail = results.length ? `<details class="method-advanced"><summary>Inspect all ${results.length} combinations</summary>${table("Mode sequences",["Sequence","Result"],results.map(({chain,reason})=>[sequence(chain),reason||"Feasible"]))}</details>` : "";
        return [`${results.length} unconstrained, ${feasible} feasible, ${results.length-feasible} infeasible.`,
          `<p class="caption">${itinerary.join(" → ")}</p>` +
          (reasons.size ? table("First rejection per infeasible chain",["Reason","Count"],[...reasons]) : "") + detail];
      }
    },
    matrix: {
      inputs: utilityExample.flatMap((row,i)=>row.map((v,m)=>utility(`Trip ${i+1} · ${modes[m]}`,v))),
      render(values) {
        const matrix = utilityExample.map((_,i)=>values.slice(i*3,i*3+3));
        const independent = matrix.map(preference);
        const itinerary = ["Home","Work","Shopping","Home"];
        const feasible = chainCandidates(itinerary,[0,1,2],true,false).filter(r=>!r.reason)
          .map(({chain})=>({ chain, score: chainValue(matrix,chain) })).sort((a,b)=>b.score-a.score);
        const { chain, score } = feasible[0];
        const ties = feasible.filter(entry=>entry.score===score).length;
        return [`Best feasible chain: ${sequence(chain)} (${format(score)}).${ties>1?` ${ties} chains tie for first.`:""}`,
          table("Independent trip choices",["Trip","Mode","Utility"],legs.map((leg,i)=>[leg,modes[independent[i]],format(matrix[i][independent[i]])])) +
          `<p>${sequence(independent)} sums to ${format(chainValue(matrix,independent))} and is ${traceChain(itinerary,independent,true,false)?"infeasible":"feasible"} under the all-car rule.</p>` +
          table("All feasible chains, ranked",["Sequence","Utility"],feasible.map(r=>[sequence(r.chain),format(r.score)]))];
      }
    },
    preferences: {
      inputs: [utility("Work · Car systematic",-2), utility("Work · Walk systematic",-8),
        utility("Park · Car systematic",-3), utility("Park · Walk systematic",-0.5),
        utility("Car persistent component",1), utility("Walk persistent component",0),
        utility("Work · Car trip error",0), utility("Work · Walk trip error",0),
        utility("Park · Car trip error",0), utility("Park · Walk trip error",0)],
      render(values) {
        const persistent = values.slice(4,6);
        const items = ["Work","Park"].map((trip,i)=>{
          const scores = persistent.map((mu,m)=>values[2*i+m] + mu + values[6+2*i+m]);
          return [trip,...scores.map(x=>format(x)), scores[0]===scores[1]?"Tie":scores[0]>scores[1]?"Car":"Walk"];
        });
        return [`Work: ${items[0][3]}. Park: ${items[1][3]}.`,table("Systematic + persistent + trip-specific",["Decision","Car","Walk","Choice"],items)];
      }
    },
    correlation: {
      inputs: [range("Persistent variance",1,0,8,0.25),range("Trip-specific variance",1,0,8,0.25),seedInput(41)],
      render([mu,eta,seed]) {
        const r = errorExperiment(mu,eta,1000,seed);
        const label = x => x===null?"undefined":x.toFixed(3);
        return [`Theoretical correlation ${label(r.theoretical)}. Sample correlation ${label(r.empirical)} over 1,000 pairs.`,
          scatter(r.points) + table("Repeated choices against a fixed walk utility of zero",["Car-error pair","Count"],
            ["Car both times","Car then walk","Walk then car","Walk both times"].map((name,i)=>[name,r.pairs[i]])) +
          `<p class="caption">Car wins ties. The plot shows the first 200 pairs. The first pair is (${r.points[0].map(x=>format(x,3)).join(", ")}).</p>`];
      }
    },
    shared: {
      inputs: [range("Duplicate entries of the first chain",0,0,4),seedInput(37)],
      render([copies,seed]) {
        const r = sharedExperiment(copies,2000,seed);
        return [`First itinerary or its duplicate wins ${percent(r.wins/2000)} with reuse and ${percent(r.redrawWins/2000)} with separate redraws.`,
          table("2,000 replications with unit-variance trip errors",["Measure","Reuse each pair","Redraw within chain"],
            [["Score correlation, first two distinct chains",r.correctCorrelation.toFixed(3),r.redrawCorrelation.toFixed(3)],
             ["First draw, score of first chain",format(r.correct[0][0],3),format(r.redraw[0][0],3)],
             ["First draw, score of second chain",format(r.correct[0][1],3),format(r.redraw[0][1],3)]]) +
          `<p class="caption">Three distinct chains are ${sharedChains.map(sequence).join(", ")}. Systematic utilities and the persistent term are zero here.</p>`];
      }
    },
    household: {
      inputs: [utility("Person 1 best car",-2),utility("Person 1 best non-car",-4),
        utility("Person 2 best car",-3),utility("Person 2 best non-car",-10)],
      render([car1,non1,car2,non2]) {
        const totals = [non1+non2,car1+non2,non1+car2];
        const assignments = ["No car used","Person 1 receives the car","Person 2 receives the car"];
        const best = totals.map((v,i)=>v===Math.max(...totals)?assignments[i]:"").filter(Boolean);
        return [`Best assignment: ${best.join(" or ")}. Household utility ${format(Math.max(...totals))}.`,
          table("Advantage relative to the best non-car alternative",["Traveler","Car","Non-car","Advantage"],
            [["Person 1",format(car1),format(non1),format(car1-non1)],["Person 2",format(car2),format(non2),format(car2-non2)]]) +
          table("Overlapping tours with one vehicle",["Assignment","Household utility"],assignments.map((name,i)=>[name,format(totals[i])]))];
      }
    },
    timeline: {
      inputs: [range("Household vehicles",1,0,3),...tourFields(reservations)],
      render([fleet,...values]) {
        const tours = fromFields(values);
        if (invalidIntervals(tours)) return ["Every end hour must be later than its start hour.",""];
        const desired = tours.filter(tour=>tour.gain>0);
        const result = exactAllocation(tours, fleet);
        const conflicts = conflictPeriods(desired,fleet);
        return [`Peak requested: ${peakDemand(desired)}. Peak assigned: ${peakDemand(result.selected)}. Selected: ${setNames(result.selected)} (gain ${result.gain}).`,
          timeline(tours,result.selected) +
          `<p class="caption">${conflicts.length?"Request conflicts at "+conflicts.join(", ")+".":"All positive-gain requests fit."} Dashed bars are unassigned.</p>` +
          table("One tour per traveler",["Tour","Interval","Advantage","Assigned"],tours.map(t=>
            [t.id,clock(t.start)+"–"+clock(t.end),format(t.gain),result.selected.includes(t)?"Yes":"No"]))];
      }
    },
    greedy: {
      inputs: tourFields(tourExamples),
      render(values) {
        const tours = fromFields(values);
        if (invalidIntervals(tours)) return ["Every end hour must be later than its start hour.",""];
        const greedy = greedyAllocation(tours,1), optimal = weightedIntervals(tours);
        return [`Greedy: ${setNames(greedy.selected)}, gain ${greedy.gain}. Exact: ${setNames(optimal.selected)}, gain ${optimal.gain}.`,
          timeline(tours,optimal.selected) + table("Dynamic program with F(0) = 0",["j · Tour","p(j)","Skip","Take","F(j)"],
            optimal.rows.slice(1).map(r=>[`${r.j} · ${r.tour.id}`,r.predecessor,r.skip,r.take,r.value]))];
      }
    },
    rideshare: {
      inputs: [range("Added driver time (min)",8,0,35),range("Passenger time savings (min)",20,0,32),
        range("Driver time weight",0.25,0,1,0.05),range("Passenger time weight",0.25,0,1,0.05),
        range("Driver deadline slack (min)",10,0,35),range("Passenger deadline slack (min)",0,0,35),
        tick("Pickup location can be served"),tick("Drop-off location can be served")],
      render(values) {
        const r = shareRide(...values);
        return [`Household utility change ${format(r.household,2)}. ${r.failures.length?"Infeasible: "+r.failures.join(", ")+".":r.household>0?"Feasible and preferred under the stated rule.":"Feasible, with no positive household gain."}`,
          table("Changes relative to traveling separately",["Participant","Utility change"],[
            ["Driver",format(r.driver,2)],["Passenger",format(r.passenger,2)],["Household",format(r.household,2)]]) +
          `<p class="caption">The passenger can leave 12 minutes earlier when traveling alone. The solo trip takes 32 minutes. The later pickup leaves ${20+values[5]} minutes to reach the activity, and shared travel takes ${32-values[1]} minutes. The driver’s detour includes pickup and loading.</p>`];
      }
    },
    monte: {
      inputs: [choices("Replications",2,["50","200","1,000","5,000"]),range("Persistent standard deviation",1,0,4,0.25),
        range("Trip-specific standard deviation",1,0,4,0.25),range("Household vehicles",1,0,2),seedInput(109)],
      render([index,mu,eta,vehicles,seed]) {
        const N = [50,200,1000,5000][index];
        const result = simulate(N,seed,mu,eta,vehicles);
        const probabilities = result.counts.map(count=>count/N);
        return [`Traveler 1’s first trip over ${N.toLocaleString()} draws. Probabilities sum to ${percent(sum(probabilities))} before rounding.`,
          convergence(result.checkpoints) + table("Marginal probabilities and estimated Monte Carlo standard errors",["Mode","Count","Probability","MC SE"],
            modes.map((mode,i)=>{ const p=probabilities[i]; return [mode,result.counts[i],percent(p),percent(Math.sqrt(p*(1-p)/N),2)]; })) +
          `<p class="caption">A zero count yields a zero plug-in standard error. It does not establish a zero choice probability.</p>`];
      }
    },
    operations: {
      inputs: [choices("Simulation objective",0,["Estimate marginal probabilities","Generate one household outcome","Replicate a population scenario"]),seedInput(109)],
      render([option,seed]) {
        if (option===0) {
          const { counts } = simulate(200,seed,1,1,1);
          return ["200 replications of the same household approximate a choice probability for given parameters.",
            table("Traveler 1’s first trip",["Mode","Draws","Share"],modes.map((mode,i)=>[mode,counts[i],percent(counts[i]/200)]))];
        }
        if (option===1) {
          const result = householdDraw(randomNormals(seed),1,1,1);
          return ["A single draw produces two internally consistent realized chains.",
            table("One household decision",["Traveler","Realized chain","Car assigned"],result.map((chain,i)=>
              [i+1,sequence(chain),chain.includes(0)?"Yes":"No"]))];
        }
        const rows = Array.from({length:6},(_,i)=>{
          const runSeed = (seed + 3919*i)>>>0;
          const base = simulate(40,runSeed,1,1,1).counts[0]/40;
          const scenario = simulate(40,runSeed,1,1,1,-0.5).counts[0]/40;
          return [i+1,percent(base),percent(scenario),format(100*(scenario-base))+" pp"];
        });
        return ["Six paired population runs, each with 40 independent copies of the illustrative household.",
          table("Car share for Traveler 1’s first trip",["Paired run","Base","Car penalty","Difference"],rows) +
          '<p class="caption">The scenario reduces Traveler 1’s systematic car utility by 0.5 per trip. Base and scenario use identical error draws within each pair.</p>'];
      }
    },
    transfer: {
      inputs: [range("Number of trips",3,2,8),utility("Tour-level automobile constant",2)],
      render([count,constant]) {
        return [`One tour constant adds ${format(constant)}. Reusing it on ${count} trips adds ${format(count*constant)}.`,
          table("Contribution of the constant alone",["Specification","Tour utility contribution"],
            [["Tour constant applied once",format(constant)],["Same constant applied on every leg",format(count*constant)],
             ["Difference",format((count-1)*constant)]])];
      }
    }
  };

  function inputMarkup({label,value,min,max,step,type,options},id) {
    if (type==="checkbox") return `<label class="check-control"><input type="checkbox"${value?" checked":""}> <span>${label}</span></label>`;
    const widget = options
      ? `<select id="${id}">${options.map((option,i)=>`<option value="${i}"${i===value?" selected":""}>${option}</option>`).join("")}</select>`
      : `${type==="range"?`<output for="${id}" aria-hidden="true">${value}</output>`:""}
         <input id="${id}" type="${type}" min="${min}" max="${max}" step="${step}" value="${value}" required>`;
    return `<div class="choice-field"><label for="${id}">${label}</label>${widget}</div>`;
  }

  for (const element of document.querySelectorAll("[data-tour-demo]")) {
    const key = element.dataset.tourDemo;
    const { inputs, render } = demos[key];
    const controls = element.querySelector(".choice-controls");
    const status = element.querySelector(".choice-result");
    const display = element.querySelector(".choice-display");
    controls.innerHTML = inputs.map((item,i)=>inputMarkup(item,`tour-${key}-${i+1}`)).join("");
    const fields = [...controls.querySelectorAll("input,select")];
    function update() {
      const values = fields.map(field=>{
        const output = field.parentElement.querySelector("output");
        if (output) output.value = field.value;
        return field.type==="checkbox"?field.checked:Number(field.value);
      });
      if (fields.some(field=>!field.validity.valid)) {
        status.textContent = "Enter values within the stated input ranges.";
        display.replaceChildren();
        return;
      }
      const [message, html] = render(values);
      status.textContent = message;
      display.innerHTML = html;
    }
    controls.addEventListener("input",update);
    update();
  }
})();
