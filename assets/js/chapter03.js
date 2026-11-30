/* Numerical examples for Chapter 03. The exports also run without a browser. */
"use strict";

(function () {
  const sum = values => values.reduce((total, value) => total + value, 0);
  const range = (length, fn) => Array.from({ length }, (_, i) => fn(i));
  // Transit minus car, in minutes and dollars. Choice is 1 for transit.
  const estimationSample = [
    [-15, -2, 1], [-8, -1, 1], [-3, -1, 0], [5, -2, 1], [10, 1, 0], [16, -2, 0]
  ];

  function softplus(x) {
    return Math.max(0, x) + Math.log1p(Math.exp(-Math.abs(x)));
  }

  function logistic(x) {
    return Math.exp(-softplus(-x));
  }

  function logsumexp(values) {
    const max = Math.max(...values);
    if (max === -Infinity) return max;
    return max + Math.log(sum(values.map(value => Math.exp(value - max))));
  }

  function logitChoice(betaTime, betaCost = 0) {
    const rows = estimationSample.map(([time, cost, chosen]) => {
      const difference = betaTime * time + betaCost * cost;
      const logChosen = -softplus((1 - 2 * chosen) * difference);
      const probability = logistic(difference);
      return { time, cost, chosen, logChosen, probability };
    });
    return { rows, likelihood: sum(rows.map(row => row.logChosen)) };
  }

  function likelihoodDerivatives(betaTime, betaCost) {
    let timeScore = 0;
    let costScore = 0;
    let tt = 0;
    let tc = 0;
    let cc = 0;
    for (const row of logitChoice(betaTime, betaCost).rows) {
      const residual = row.chosen - row.probability;
      const weight = row.probability * (1 - row.probability);
      timeScore += row.time * residual;
      costScore += row.cost * residual;
      tt += weight * row.time * row.time;
      tc += weight * row.time * row.cost;
      cc += weight * row.cost * row.cost;
    }
    return { score: [timeScore, costScore], info: [tt, tc, cc] };
  }

  function fitTime() {
    let low = -0.6;
    let high = 0.6;
    for (let i = 0; i < 60; i += 1) {
      const midpoint = (low + high) / 2;
      if (likelihoodDerivatives(midpoint, 0).score[0] > 0) low = midpoint;
      else high = midpoint;
    }
    return (low + high) / 2;
  }

  function fitBoth() {
    let point = [0, 0];
    for (let i = 0; i < 35; i += 1) {
      const { score: [u, v], info: [a, b, c] } = likelihoodDerivatives(...point);
      if (Math.hypot(u, v) < 1e-10) return point;
      const determinant = a * c - b * b;
      const step = [(c * u - b * v) / determinant, (a * v - b * u) / determinant];
      const current = logitChoice(...point).likelihood;
      let fraction = 1;
      while (fraction >= 1 / 1024) {
        const next = point.map((value, j) => value + fraction * step[j]);
        if (logitChoice(...next).likelihood >= current - 1e-14) {
          point = next;
          break;
        }
        fraction /= 2;
      }
    }
    return point;
  }

  function fitMetrics(logLikelihood, observations, parameters, reference) {
    if (observations < 1 || reference >= 0) return null;
    return {
      pseudoR2: 1 - logLikelihood / reference,
      aic: 2 * parameters - 2 * logLikelihood,
      bic: parameters * Math.log(observations) - 2 * logLikelihood
    };
  }

  function predictiveMetrics(probabilities, observed) {
    if (!probabilities.length || probabilities.length !== observed.length ||
        probabilities.some(p => !(p >= 0 && p <= 1)) || observed.some(y => y !== 0 && y !== 1)) return null;
    const n = observed.length;
    const confusion = [[0, 0], [0, 0]];
    const chosen = probabilities.map((p, i) => observed[i] ? p : 1 - p);
    probabilities.forEach((p, i) => { confusion[observed[i]][p >= 0.5 ? 1 : 0] += 1; });
    return {
      accuracy: (confusion[0][0] + confusion[1][1]) / n,
      logLoss: -sum(chosen.map(Math.log)) / n,
      brier: 2 * sum(probabilities.map((p, i) => (p - observed[i]) ** 2)) / n,
      confusion
    };
  }

  function timeElasticity(time, coefficient, busShare) {
    if (!(time > 0 && busShare > 0 && busShare < 1)) return null;
    return {
      own: coefficient * time * (1 - busShare),
      cross: -coefficient * time * busShare
    };
  }

  function timeScenario(time, coefficient, busShare, change) {
    const elasticity = timeElasticity(time, coefficient, busShare);
    if (!elasticity || time + change <= 0) return null;
    const logOdds = Math.log(busShare) - Math.log1p(-busShare);
    const bus = logistic(logOdds + coefficient * change);
    const approximation = busShare * (1 + elasticity.own * change / time);
    return { bus, car: logistic(-logOdds - coefficient * change), approximation };
  }

  function valueOfTime(timeCoefficient, costCoefficient) {
    return timeCoefficient <= 0 && costCoefficient < 0 ? timeCoefficient / costCoefficient : null;
  }

  function generalizedCost(ride, walk, wait, walkWeight, waitWeight, value, fare) {
    if ([ride, walk, wait, walkWeight, waitWeight, value, fare].some(v => !(v >= 0))) return null;
    const equivalent = ride + walkWeight * walk + waitWeight * wait;
    const timeCost = equivalent * value;
    return { physical: ride + walk + wait, equivalent, timeCost, total: timeCost + fare };
  }

  function expectedWait(headways) {
    if (!headways.length || headways.some(value => !(value > 0))) return null;
    return sum(headways.map(h => h * h)) / (2 * sum(headways));
  }

  function waitFromMoments(mean, cv) {
    if (!(mean > 0 && cv >= 0)) return null;
    return mean * (1 + cv * cv) / 2;
  }

  function seededUniform(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6D2B79F5) | 0;
      let value = Math.imul(state ^ (state >>> 15), state | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return (((value ^ (value >>> 14)) >>> 0) + 0.5) / 4294967296;
    };
  }

  function simulateWait(headways, count, seed) {
    if (expectedWait(headways) === null || !Number.isInteger(count) || count < 1) return null;
    const end = [];
    headways.reduce((elapsed, gap) => {
      const boundary = elapsed + gap;
      end.push(boundary);
      return boundary;
    }, 0);
    const random = seededUniform(seed);
    const intervalCounts = headways.map(() => 0);
    let total = 0;
    for (let i = 0; i < count; i += 1) {
      const arrival = random() * end[end.length - 1];
      const gap = end.findIndex(boundary => boundary > arrival);
      intervalCounts[gap] += 1;
      total += end[gap] - arrival;
    }
    return { mean: total / count, intervalCounts };
  }

  function ruleOfHalf(q0, q1, gc0, gc1) {
    if ([q0, q1, gc0, gc1].some(v => !(v >= 0))) return null;
    const saving = gc0 - gc1;
    const change = q1 - q0;
    if (saving * change < 0 || (saving === 0 && change !== 0)) return null;
    const continuing = Math.min(q0, q1) * saving;
    const changing = Math.abs(change) * saving / 2;
    return { continuing, changing, total: continuing + changing };
  }

  function logsumWelfare(car, baseTransit, newTransit, costCoefficient) {
    const scenario = transit => {
      const gap = transit - car;
      return { accessibility: logsumexp([car, transit]), car: logistic(-gap), transit: logistic(gap) };
    };
    const base = scenario(baseTransit);
    const improved = scenario(newTransit);
    const change = improved.accessibility - base.accessibility;
    return { base, improved, change, benefits: costCoefficient < 0 ? change / -costCoefficient : null };
  }

  function presentValue(annual, years, rate) {
    if (!(Number.isInteger(years) && years >= 0 && rate >= 0)) return null;
    const factor = rate === 0 ? years : -Math.expm1(-years * Math.log1p(rate)) / rate;
    return annual * factor;
  }

  if (typeof module === "object" && module.exports) {
    module.exports = {
      estimationSample, logistic, logsumexp, logitChoice, likelihoodDerivatives, fitTime, fitBoth,
      fitMetrics, predictiveMetrics, timeElasticity, timeScenario, valueOfTime, generalizedCost,
      expectedWait, waitFromMoments, simulateWait, ruleOfHalf, logsumWelfare, presentValue
    };
  }
  if (typeof document === "undefined") return;

  const number = new Intl.NumberFormat("en");
  const fixed = (x, decimals = 2) => x.toFixed(decimals).replace("-", "−");
  const pct = x => `${fixed(100 * x, 1)}%`;
  const dollars = x => `${x < 0 ? "−" : ""}$${number.format(Math.round(Math.abs(x) * 100) / 100)}`;
  const millions = x => `${x < 0 ? "−" : ""}$${fixed(Math.abs(x) / 1e6)}m`;
  const slider = (label, value, min, max, step) => ({ label, value, min, max, step });
  const numeric = (label, value, min, max, step) => ({ label, value, min, max, step, type: "number" });
  const choice = (label, value, options) => ({ label, value, options });
  const maxTime = fitTime();
  const maxBoth = fitBoth();

  function table(caption, columns, rows) {
    return `<div class="table-wrap"><table class="content-table compact"><caption>${caption}</caption>
      <thead><tr>${columns.map(column => `<th scope="col">${column}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(([header, ...cells]) => `<tr><th scope="row">${header}</th>${cells.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody>
    </table></div>`;
  }

  function figure(title, description, contents) {
    return `<div class="chart choice-chart method-chart"><svg viewBox="0 0 600 305" role="img">
      <title>${title}</title><desc>${description}</desc>${contents}</svg></div>`;
  }

  function chart({ title, description, xRange, yRange, xTicks, yTicks, xLabel, yLabel, draw }) {
    const x = value => 74 + 488 * (value - xRange[0]) / (xRange[1] - xRange[0]);
    const y = value => 237 - 206 * (value - yRange[0]) / (yRange[1] - yRange[0]);
    const grid = xTicks.map(([v, label]) => `<line class="gridline" x1="${x(v)}" y1="31" x2="${x(v)}" y2="237"/>
      <text x="${x(v)}" y="259" text-anchor="middle">${label}</text>`).join("") +
      yTicks.map(([v, label]) => `<line class="gridline" x1="74" y1="${y(v)}" x2="562" y2="${y(v)}"/>
      <text x="67" y="${y(v) + 5}" text-anchor="end">${label}</text>`).join("");
    const axes = `<path class="method-axis" d="M74 31V237H562"/><text x="318" y="292" text-anchor="middle">${xLabel}</text>
      <text transform="translate(19 134) rotate(-90)" text-anchor="middle">${yLabel}</text>`;
    return figure(title, description, grid + draw(x, y) + axes);
  }

  const trace = (points, x, y, dashed = false) =>
    `<polyline class="${dashed ? "chart-line-plain" : "chart-line-damped"}" fill="none" stroke-width="2.5" points="${points.map(([a, b]) => `${x(a)},${y(b)}`).join(" ")}"/>`;
  const dot = (a, b, x, y, css = "choice-point") => `<circle class="${css}" r="5" cx="${x(a)}" cy="${y(b)}"/>`;
  const legend = (main, dashed) => `<div class="chart-legend"><span><i></i>${main}</span><span><i class="plain"></i>${dashed}</span></div>`;
  const timeCoefficient = slider("Time coefficient (per minute)", -0.05, -0.30, 0.12, 0.001);
  const elasticInputs = [
    slider("Base bus time (minutes)", 40, 5, 100, 1),
    slider("Time coefficient (per minute)", -0.05, -0.15, 0, 0.005),
    slider("Base bus probability (%)", 30, 1, 99, 1)
  ];

  const demonstrations = {
    "calibration-controls": {
      controls: [slider("Transit ASC", 0, -1, 1, 0.01), timeCoefficient],
      render([asc, beta]) {
        const base = logistic(asc + beta * 5);
        const scenario = logistic(asc - beta * 3);
        const matchedAsc = -5 * beta;
        return [`Base transit share ${pct(base)}. With faster transit, ${pct(scenario)}.`,
          table("30-minute car trip and an 8-minute transit improvement", ["Quantity", "Base", "Improved"], [
            ["Transit minutes", 35, 27], ["Transit share at selected ASC", pct(base), pct(scenario)],
            ["Share with ASC set to " + fixed(matchedAsc), "50.0%", pct(logistic(-8 * beta))]
          ])];
      }
    },
    "choice-data": {
      controls: [choice("Data layout", 0, ["Long format", "Wide format"])],
      render([wide]) {
        const records = [
          ["A", "H1", "Bus", [20, 5], [28, 2.5], "1.20"],
          ["B", "H1", "Bus", null, [32, 2.5], "1.20"],
          ["C", "H2", "Car", [18, 4], [33, 2.5], "0.85"]
        ];
        const data = wide
          ? table("One row per decision", ["ID", "HH", "Chosen", "Car (min / $)", "Bus (min / $)", "Weight"],
            records.map(([id, hh, chosen, car, bus, weight]) => [id, hh, chosen, car ? car.join(" / ") : "Unavailable", bus.join(" / "), weight]))
          : table("One row per decision and mode", ["ID", "HH", "Mode", "Available", "Chosen", "Min", "$", "Weight"],
            records.flatMap(([id, hh, chosen, car, bus, weight]) =>
              [["Car", car], ["Bus", bus]].map(([mode, attrs]) =>
                [id, hh, mode, attrs ? 1 : 0, chosen === mode ? 1 : 0, attrs?.[0] ?? "—", attrs?.[1] ?? "—", weight])));
        return [wide ? "Three rows, one per choice occasion." : "Six rows, including the unavailable car for B.", data];
      }
    },
    likelihood: {
      controls: [timeCoefficient],
      render([beta]) {
        const { rows, likelihood } = logitChoice(beta);
        return [`Likelihood ${fixed(Math.exp(likelihood), 6)}. Log-likelihood ${fixed(likelihood, 5)}.`,
          table("Six independent choices, with the cost coefficient fixed at zero",
            ["Traveler", "Transit − car (min)", "Chosen", "P(transit)", "P(chosen)", "ln P(chosen)"],
            rows.map((row, i) => [i + 1, row.time, row.chosen ? "Transit" : "Car", fixed(row.probability, 4),
              fixed(Math.exp(row.logChosen), 4), fixed(row.logChosen, 4)]))];
      }
    },
    "one-surface": {
      controls: [timeCoefficient],
      render([beta]) {
        const value = logitChoice(beta).likelihood;
        const maximum = logitChoice(maxTime).likelihood;
        const bounds = [-0.30, 0.12];
        const points = range(85, i => {
          const x = bounds[0] + i * (bounds[1] - bounds[0]) / 84;
          return [x, logitChoice(x).likelihood];
        });
        const ticks = [[-0.30, "−.30"], [-0.2, "−.20"], [-0.1, "−.10"], [0, "0"], [0.1, ".10"]];
        const picture = chart({ title: "One-parameter log-likelihood", description: "Curve, selected value and maximum. Cost coefficient fixed at zero.",
          xRange: bounds, yRange: [-10, -2], xTicks: ticks, yTicks: [[-10, "−10"], [-6, "−6"], [-2, "−2"]],
          xLabel: "Time coefficient (per minute)", yLabel: "Log-likelihood",
          draw: (x, y) => trace(points, x, y) + dot(maxTime, maximum, x, y) + dot(beta, value, x, y, "method-marker") });
        return [`Maximum at ${fixed(maxTime, 5)} per minute (ℓ = ${fixed(maximum, 5)}). Selected ℓ = ${fixed(value, 5)}.`,
          picture + "<p class='caption'>The filled marker is the optimum. The outlined marker is your selected coefficient.</p>"];
      }
    },
    "two-surface": {
      controls: [timeCoefficient, slider("Cost coefficient (per dollar)", -0.20, -1.5, 0.8, 0.01)],
      render([beta, cost]) {
        const best = logitChoice(...maxBoth).likelihood;
        const xMin = -0.30, xMax = 0.12, yMin = -1.5, yMax = 0.8;
        const count = 32;
        const stepX = (xMax - xMin) / count;
        const stepY = (yMax - yMin) / count;
        const picture = chart({ title: "Joint log-likelihood over time and cost coefficients",
          description: "Heatmap with darker cells nearer the joint maximum. Filled and outlined circles mark the fitted and selected coefficients.",
          xRange: [xMin, xMax], yRange: [yMin, yMax], xTicks: [[-0.3, "−.30"], [-0.2, "−.20"], [-0.1, "−.10"], [0, "0"], [0.1, ".10"]],
          yTicks: [[-1.5, "−1.5"], [-1, "−1.0"], [-0.5, "−.5"], [0, "0"], [0.5, ".5"]],
          xLabel: "Time coefficient (per minute)", yLabel: "Cost coefficient (per dollar)",
          draw(x, y) {
            const shades = range(count, row => range(count, col => {
              const u = xMin + col * stepX;
              const v = yMin + row * stepY;
              const loss = best - logitChoice(u + stepX / 2, v + stepY / 2).likelihood;
              const opacity = 0.09 + 0.84 * Math.exp(-loss / 2.5);
              return `<rect class="method-heat" x="${x(u)}" y="${y(v + stepY)}" width="${x(u + stepX) - x(u) + 0.3}" height="${y(v) - y(v + stepY) + 0.3}" opacity="${opacity.toFixed(3)}"/>`;
            }).join("")).join("");
            return shades + dot(...maxBoth, x, y, "method-optimum") + dot(beta, cost, x, y, "method-marker");
          } });
        const [a, b, c] = likelihoodDerivatives(...maxBoth).info;
        return [`Joint maximum at ${fixed(maxBoth[0], 4)} per minute and ${fixed(maxBoth[1], 4)} per dollar. Selected ℓ = ${fixed(logitChoice(beta, cost).likelihood, 5)}.`,
          picture + `<p class="caption">Stronger color means a higher log-likelihood. The filled point is the joint maximum (ℓ = ${fixed(best, 5)}); the outline marks your selection. The fitted curvature implies a local coefficient correlation of ${fixed(-b / Math.sqrt(a * c))}. Six choices illustrate the geometry.</p>`];
      }
    },
    "uncertainty": {
      controls: [slider("Estimated time coefficient", -0.05, -0.15, 0.15, 0.001), slider("Standard error", 0.018, 0.001, 0.08, 0.001)],
      render([beta, se]) {
        const lower = beta - 1.96 * se;
        const upper = beta + 1.96 * se;
        const chartBody = chart({ title: "Illustrative 95% Wald interval", description: "Point estimate and interval compared with a zero coefficient.",
          xRange: [-0.32, 0.32], yRange: [0, 1], xTicks: [-0.3, -0.15, 0, 0.15, 0.3].map(v => [v, fixed(v)]), yTicks: [],
          xLabel: "Time coefficient (per minute)", yLabel: "",
          draw: (x, y) => trace([[0, 0], [0, 1]], x, y, true) + trace([[lower, 0.5], [upper, 0.5]], x, y) +
            dot(lower, 0.5, x, y) + dot(beta, 0.5, x, y) + dot(upper, 0.5, x, y) });
        return [`Estimate ${fixed(beta, 3)}, SE ${fixed(se, 3)}, 95% CI [${fixed(lower, 3)}, ${fixed(upper, 3)}].`,
          chartBody + legend("Wald interval", "Null of zero") + `<p class="caption">Wald z = ${fixed(beta / se)}. The two-sided 5% test ${Math.abs(beta / se) > 1.96 ? "rejects" : "does not reject"} a zero coefficient under the stated approximation.</p>`];
      }
    },
    "evaluation": {
      controls: [choice("Evaluation sample", 0, ["Held-out choices", "Estimation sample"])],
      render([inSample]) {
        if (inSample) {
          const observations = estimationSample.length;
          const reference = logitChoice(0).likelihood;
          const values = [["Reference", reference, 0], ["Time only", logitChoice(maxTime).likelihood, 1],
            ["Time and cost", logitChoice(...maxBoth).likelihood, 2]];
          const rows = values.map(([model, ll, k]) => {
            const fit = fitMetrics(ll, observations, k, reference);
            return [model, k, fixed(ll, 4), fixed(fit.pseudoR2, 4), fixed(fit.aic, 4), fixed(fit.bic, 4)];
          });
          return ["Compare fits using the same six estimation choices and equal weights.",
            table("Maximum-likelihood fits and the fixed 50/50 reference", ["Model", "k", "Log-likelihood", "Pseudo-R²", "AIC", "BIC"], rows)];
        }
        const observed = [1, 0, 1, 0, 0, 1, 0, 1];
        const forecasts = [[0.72, 0.30, 0.75, 0.20, 0.60, 0.25, 0.18, 0.80], [0.92, 0.08, 0.95, 0.06, 0.96, 0.04, 0.07, 0.93]];
        const label = ["Model A", "Model B"];
        const scores = forecasts.map((values, i) => [label[i], predictiveMetrics(values, observed)]);
        const [[carCar, carTransit], [transitCar, transitTransit]] = scores[0][1].confusion;
        return ["Both models classify 6 of 8 choices correctly. The stronger forecasts in Model B also assign less probability to its mistakes.",
          table("Held-out prediction quality", ["Model", "Accuracy", "Log loss", "Brier"], scores.map(([name, m]) =>
            [name, pct(m.accuracy), fixed(m.logLoss, 4), fixed(m.brier, 4)])) +
          table("Same confusion matrix for both models", ["Observed mode", "Predicted car", "Predicted transit"],
            [["Car", carCar, carTransit], ["Transit", transitCar, transitTransit]]) +
          table("Identical test cases", ["Trip", "Observed", "A: P(transit)", "B: P(transit)"],
            observed.map((value, i) => [i + 1, value ? "Transit" : "Car", fixed(forecasts[0][i]), fixed(forecasts[1][i])]))];
      }
    },
    "reliability": {
      controls: [choice("Forecast style", 0, ["Moderate probabilities", "More extreme probabilities"])],
      render([extreme]) {
        const forecasts = extreme ? [0.03, 0.18, 0.5, 0.86, 0.98] : [0.18, 0.32, 0.5, 0.66, 0.79];
        const counts = [4, 6, 10, 13, 16];
        const labels = [0, 0.25, 0.5, 0.75, 1].map(v => [v, pct(v).replace(".0", "")]);
        const picture = chart({ title: "Observed transit fractions versus forecasts", description: "Points above the diagonal indicate underprediction.",
          xRange: [0, 1], yRange: [0, 1], xTicks: labels, yTicks: labels, xLabel: "Predicted transit probability",
          yLabel: "Observed transit fraction",
          draw: (x, y) => trace([[0, 0], [1, 1]], x, y, true) + forecasts.map((p, i) => dot(p, counts[i] / 20, x, y)).join("") });
        return [`Each point summarizes 20 trips given the same forecast. ${extreme ? "Extreme forecasts separate farther from the diagonal." : "The moderate forecasts lie nearer the diagonal."}`,
          picture + legend("Observed groups", "Perfect calibration") +
          table("Transit frequencies within forecast groups", ["Group", "Forecast", "Observed transit", "Trips"],
            forecasts.map((p, i) => [i + 1, pct(p), counts[i], 20]))];
      }
    },
    "spatial-validation": {
      controls: [choice("Predicted distribution", 0, ["Skewed forecast", "Counts matched station by station"])],
      render([match]) {
        const observed = [400, 350, 250];
        const forecast = match ? observed : [200, 500, 300];
        const stations = ["North", "South", "West"];
        return [`Both totals equal ${number.format(sum(observed))} boardings. Total absolute station error is ${number.format(sum(observed.map((v, i) => Math.abs(v - forecast[i]))))}.`,
          table("Daily boardings", ["Station", "Observed", "Predicted", "Difference"], stations.map((name, i) =>
            [name, observed[i], forecast[i], forecast[i] - observed[i]]))];
      }
    }
  };

  demonstrations.elasticity = {
    controls: elasticInputs,
    render([time, coefficient, share]) {
      const { own, cross } = timeElasticity(time, coefficient, share / 100);
      return [`Bus own elasticity ${fixed(own)}. Car cross elasticity ${fixed(cross)}.`,
        table("Point sensitivities to a 1% increase in bus time", ["Mode", "Initial probability", "Approx. relative change"],
          [["Bus", pct(share / 100), pct(own / 100)], ["Car", pct(1 - share / 100), pct(cross / 100)]])];
    }
  };

  demonstrations["elasticity-scenario"] = {
    controls: [...elasticInputs, slider("Change in bus time (minutes)", -10, -50, 50, 1)],
    render([time, coefficient, share, change]) {
      const result = timeScenario(time, coefficient, share / 100, change);
      if (!result) return ["The scenario needs a positive bus travel time.", ""];
      const { bus, car, approximation } = result;
      const validApproximation = approximation >= 0 && approximation <= 1;
      const values = (base, exact, approximate) => [pct(base), pct(exact),
        validApproximation ? pct(approximate) : "Outside [0%, 100%]", fixed((exact - base) * 100) + " pp"];
      return [`At ${time + change} minutes, the exact bus probability is ${pct(bus)}.`,
        table("Exact versus local approximation", ["Mode", "Base", "Exact", "Approximate", "Exact change"],
          [["Bus", ...values(share / 100, bus, approximation)],
            ["Car", ...values(1 - share / 100, car, 1 - approximation)]]) +
        (validApproximation ? "" : "<p class='caption'>The point approximation has left the valid probability range. The exact probabilities are still valid.</p>")];
    }
  };

  demonstrations["value-of-time"] = {
    controls: [timeCoefficient, slider("Cost coefficient (per dollar)", -0.20, -1, 0.30, 0.01)],
    render([time, cost]) {
      const value = valueOfTime(time, cost);
      if (value === null) return ["A meaningful willingness to pay for time savings needs a negative cost coefficient and a nonpositive time coefficient.", ""];
      return [`Willingness to pay is ${dollars(value)} per minute, or ${dollars(value * 60)} per hour.`,
        table("Hold systematic utility constant", ["Quantity", "Value"], [["Time coefficient", fixed(time, 3) + " per minute"],
          ["Cost coefficient", fixed(cost, 2) + " per dollar"], ["Cost for a 10-minute saving", dollars(10 * value)]])];
    }
  };

  demonstrations["generalized-cost"] = {
    controls: [slider("Riding minutes", 20, 0, 90, 1), slider("Walking minutes", 5, 0, 30, 1),
      slider("Waiting minutes", 5, 0, 30, 1), slider("Walking weight", 2, 0, 6, 0.1), slider("Waiting weight", 3, 0, 6, 0.1),
      slider("In-vehicle value ($/minute)", 0.25, 0, 2, 0.01), slider("Fare ($)", 3, 0, 15, 0.25)],
    render([ride, walk, wait, walkWeight, waitWeight, value, fare]) {
      const result = generalizedCost(ride, walk, wait, walkWeight, waitWeight, value, fare);
      return [`${result.physical} physical minutes become ${fixed(result.equivalent, 1)} equivalent in-vehicle minutes and ${dollars(result.total)} generalized cost.`,
        table("From minutes to generalized dollars", ["Component", "Physical minutes", "Weight", "Equivalent minutes"],
          [["Ride", ride, 1, fixed(ride, 1)], ["Walk", walk, fixed(walkWeight, 1), fixed(walk * walkWeight, 1)],
            ["Wait", wait, fixed(waitWeight, 1), fixed(wait * waitWeight, 1)]]) +
        `<p class="caption">Time disutility equals ${dollars(result.timeCost)} in money units. Add the ${dollars(fare)} fare for total generalized cost.</p>`];
    }
  };

  demonstrations["headway-simulation"] = {
    controls: [slider("First interval of the irregular cycle (min)", 2, 1, 10, 1),
      choice("Passenger arrivals", 1, ["200", "2,000", "10,000"]), numeric("Random seed", 43, 0, 4294967295, 1)],
    render([short, sample, seed]) {
      const count = [200, 2000, 10000][sample];
      const regular = [10, 10];
      const irregular = [short, 20 - short];
      const x = minutes => 100 + minutes * 22;
      const timeline = (gaps, y, name) => {
        const bounds = [0, gaps[0], 20];
        return `<text x="91" y="${y + 5}" text-anchor="end">${name}</text>` +
          gaps.map((gap, i) => `<rect x="${x(bounds[i])}" y="${y - 17}" width="${gap * 22}" height="34" class="${i ? "method-gap-alt" : "method-gap"}"/>
            <text x="${x(bounds[i] + gap / 2)}" y="${y + 5}" text-anchor="middle">${gap} min</text>`).join("") +
          bounds.map(t => `<line class="method-axis" x1="${x(t)}" y1="${y - 23}" x2="${x(t)}" y2="${y + 23}"/>`).join("");
      };
      const picture = figure("Same average headway, different interval lengths",
        "Bars show the share of each 20-minute cycle spent in the first and second service interval.",
        timeline(regular, 80, "Regular") + timeline(irregular, 156, "Irregular") +
        `<text x="320" y="223" text-anchor="middle">Time from the start of the 20-minute cycle</text>` +
        [0, 5, 10, 15, 20].map(t => `<text x="${x(t)}" y="252" text-anchor="middle">${t}</text>`).join(""));
      return [`Both schedules average 10 minutes. Exact waits are 5.00 and ${fixed(expectedWait(irregular))} minutes.`,
        picture + table(`Seed ${seed}, ${number.format(count)} arrivals per schedule`,
          ["Service", "First gap (exact)", "First gap (sim.)", "Exact wait", "Sim. wait"],
          [["Regular", regular], ["Irregular", irregular]].map(([name, gaps]) => {
            const simulation = simulateWait(gaps, count, seed);
            return [name, pct(gaps[0] / 20), pct(simulation.intervalCounts[0] / count),
              fixed(expectedWait(gaps)) + " min", fixed(simulation.mean) + " min"];
          }))];
    }
  };

  demonstrations["headway-variability"] = {
    controls: [slider("Mean headway (minutes)", 10, 1, 60, 1), slider("Coefficient of variation", 0.8, 0, 2, 0.05)],
    render([mean, cv]) {
      const regular = mean / 2;
      const actual = waitFromMoments(mean, cv);
      return [`Expected wait ${fixed(actual)} minutes. Excess wait ${fixed(actual - regular)} minutes versus regular service at the same mean.`,
        table("Time-weighted waiting", ["Quantity", "Value"], [["Mean frequency", fixed(60 / mean) + " departures/hour"],
          ["Headway standard deviation", fixed(mean * cv) + " min"], ["Regular service wait", fixed(regular) + " min"],
          ["Variable service wait", fixed(actual) + " min"]])];
    }
  };

  function surplusPicture(q0, q1, cost0, cost1) {
    const minQ = Math.min(q0, q1);
    const minCost = Math.min(cost0, cost1);
    const maxCost = Math.max(cost0, cost1);
    const qTop = Math.max(1, q0, q1) * 1.22;
    const cTop = Math.max(1, cost0, cost1) * 1.25;
    const formatQuantity = n => number.format(n);
    const ticks = values => [...new Set(values)].sort((a, b) => a - b);
    const quantityTicks = q0 === q1 || Math.abs(q0 - q1) / qTop >= 0.2 ? ticks([0, q0, q1]) : [0, Math.max(q0, q1)];
    const costTicks = cost0 === cost1 || Math.abs(cost0 - cost1) / cTop >= 0.12 ? ticks([0, cost0, cost1]) : [0, maxCost];
    return chart({ title: "Demand segment and user welfare change", description: "The rectangle covers trips made at both endpoints. The triangle covers trips gained or lost.",
      xRange: [0, qTop], yRange: [0, cTop], xTicks: quantityTicks.map(n => [n, formatQuantity(n)]),
      yTicks: costTicks.map(n => [n, dollars(n)]), xLabel: "Daily trips", yLabel: "Generalized cost per trip",
      draw(x, y) {
        const triangle = [[minQ, maxCost], [minQ, minCost], [Math.max(q0, q1), minCost]];
        const points = triangle.map(([a, b]) => `${x(a)},${y(b)}`).join(" ");
        return `<rect class="method-rectangle" x="${x(0)}" y="${y(maxCost)}" width="${x(minQ) - x(0)}" height="${y(minCost) - y(maxCost)}"/>
          <polygon class="method-triangle" points="${points}"/>` +
          trace([[q0, cost0], [q1, cost1]], x, y) + dot(q0, cost0, x, y) + dot(q1, cost1, x, y, "method-marker");
      } });
  }

  demonstrations["rule-of-half"] = {
    controls: [numeric("Base daily trips", 10000, 0, 100000, 1), numeric("Final daily trips", 12000, 0, 100000, 1),
      numeric("Base generalized cost ($)", 10, 0, 50, 0.25), numeric("Final generalized cost ($)", 8, 0, 50, 0.25)],
    render([q0, q1, gc0, gc1]) {
      const result = ruleOfHalf(q0, q1, gc0, gc1);
      if (!result) return ["On a single fixed demand curve, demand must move opposite to cost or stay level. Equal costs require equal demand in this example.", ""];
      const changing = gc0 >= gc1 ? "New trips" : "Forgone trips";
      return [`Total user welfare change ${dollars(result.total)} per day.`,
        surplusPicture(q0, q1, gc0, gc1) +
        `<div class="chart-legend"><span><b class="method-key rectangle"></b>Trips made in both scenarios</span><span><b class="method-key triangle"></b>${changing}</span></div>` +
        table("Daily welfare by area", ["Area", "Trips", "Welfare change"], [
          ["Rectangle", Math.min(q0, q1), dollars(result.continuing)], ["Triangle", Math.abs(q1 - q0), dollars(result.changing)]
        ])];
    }
  };

  demonstrations["logsum-welfare"] = {
    controls: [slider("Car utility in both scenarios", -2, -20, 20, 0.1), slider("Base transit utility", -3, -20, 20, 0.1),
      slider("Final transit utility", -2.5, -20, 20, 0.1), slider("Cost coefficient (per dollar)", -0.20, -1, 0.50, 0.01)],
    render(values) {
      const { base, improved, change, benefits } = logsumWelfare(...values);
      return [benefits === null ? "A negative cost coefficient is required to express the logsum difference in dollars."
        : `Expected welfare change ${dollars(benefits)} per choice occasion.`,
        table("Choice probabilities and accessibility", ["Quantity", "Base", "Final"], [
          ["Logsum", fixed(base.accessibility, 5), fixed(improved.accessibility, 5)],
          ["Car", pct(base.car), pct(improved.car)], ["Transit", pct(base.transit), pct(improved.transit)]
        ]) + `<p class="caption">Logsum difference is ${fixed(change, 5)} utility units.</p>`];
    }
  };

  const investments = [
    { name: "More frequent buses", trips: 12000, gc: 8.5, capital: 6e6, annualCost: 3.4e6 },
    { name: "Bus priority", trips: 11500, gc: 8.8, capital: 22e6, annualCost: 0.6e6 },
    { name: "Rail extension", trips: 15000, gc: 7.6, capital: 95e6, annualCost: 4.5e6 }
  ];

  demonstrations.investments = {
    controls: [slider("Appraisal horizon (years)", 10, 1, 35, 1), slider("Real discount rate (%)", 4, 0, 15, 0.5)],
    render([years, rate]) {
      const rows = investments.map(({ name, trips, gc, capital, annualCost }) => {
        const daily = ruleOfHalf(10000, trips, 10, gc).total;
        const benefits = presentValue(daily * 300, years, rate / 100);
        const costs = capital + presentValue(annualCost, years, rate / 100);
        return [name, number.format(trips), dollars(daily), millions(benefits), millions(costs),
          millions(benefits - costs), fixed(benefits / costs)];
      });
      return [`${years} years at a ${fixed(rate, 1)}% real discount rate. All options serve the same base market.`,
        table("Illustrative annualized service impacts and discounted appraisal", ["Option", "Daily trips", "Daily user benefit",
          "PV benefits", "PV costs", "Net PV", "B/C"], rows) +
        table("Inputs for the investment scenarios", ["Option", "Cost per trip", "Capital at year 0", "Extra operation per year"],
          investments.map(({ name, gc, capital, annualCost }) => [name, dollars(gc), millions(capital), millions(annualCost)])) +
        "<p class='caption'>Base demand is 10,000 trips/day at $10 generalized cost. Each year has 300 equivalent service days. Recurring benefits and operating costs occur at year-end. The toy appraisal includes direct user benefits and incremental capital and operating costs.</p>"];
    }
  };

  function controlMarkup(control, id) {
    const { label, value, min, max, step, options, type = "range" } = control;
    const name = `<label for="${id}">${label}</label>`;
    let element;
    if (options) {
      element = `<select id="${id}">${options.map((option, index) =>
        `<option value="${index}"${index === value ? " selected" : ""}>${option}</option>`).join("")}</select>`;
    } else {
      const output = type === "range" ? `<output for="${id}" aria-hidden="true">${value}</output>` : "";
      element = `${output}<input type="${type}" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" required>`;
    }
    return `<div class="choice-field">${name}${element}</div>`;
  }

  for (const container of document.querySelectorAll("[data-method-demo]")) {
    const id = container.dataset.methodDemo;
    const demo = demonstrations[id];
    const controls = container.querySelector(".choice-controls");
    const summary = container.querySelector(".choice-result");
    const result = container.querySelector(".choice-display");
    controls.innerHTML = demo.controls.map((control, i) => controlMarkup(control, `method-${id}-${i + 1}`)).join("");
    const fields = [...controls.querySelectorAll("input, select")];
    function update() {
      const values = fields.map(field => {
        const output = field.parentElement.querySelector("output");
        if (output) output.value = field.value;
        return Number(field.value);
      });
      if (fields.some(field => !field.validity.valid)) {
        summary.textContent = "Enter a value within the input range.";
        result.replaceChildren();
        return;
      }
      const [message, visual] = demo.render(values);
      summary.textContent = message;
      result.innerHTML = visual;
    }
    controls.addEventListener("input", update);
    update();
  }
})();
