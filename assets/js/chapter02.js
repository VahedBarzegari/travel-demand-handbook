/* Discrete-choice examples. Runs as a classic script from a local file. */
"use strict";

(function () {
  const modes = ["Car", "Bus", "Metro"];
  const nestModes = [...modes, "Tram"];
  const workedMnl = [-1, -1.6, -1.3];
  const workedNest = [-1, -1, -1.5, -2];
  const sum = values => values.reduce((total, value) => total + value, 0);

  function utility(constant, betaTime, time, betaCost, cost) {
    return constant + betaTime * time + betaCost * cost;
  }

  function mnl(values, available = values.map(() => true)) {
    const maximum = Math.max(...values.filter((_, index) => available[index]));
    if (maximum === -Infinity) return null;
    const weights = values.map((value, index) => available[index] ? Math.exp(value - maximum) : 0);
    const denominator = sum(weights);
    return weights.map(weight => weight / denominator);
  }

  function nested(values, lambda, available = values.map(() => true)) {
    if (!(lambda > 0 && lambda <= 1)) throw new RangeError("Lambda must be in (0, 1].");
    const transit = values.slice(1);
    const offered = available.slice(1);
    const maximum = Math.max(...transit.filter((_, index) => offered[index]));
    const hasTransit = maximum !== -Infinity;
    // Center before division by lambda. Compute root utility without multiplying back a large logsum.
    const weights = transit.map((value, index) => offered[index] ? Math.exp((value - maximum) / lambda) : 0);
    const denominator = sum(weights);
    const conditional = weights.map(weight => denominator ? weight / denominator : 0);
    const logSum = hasTransit ? maximum / lambda + Math.log(denominator) : -Infinity;
    const adjusted = hasTransit ? maximum + lambda * Math.log(denominator) : -Infinity;
    const root = mnl([values[0], adjusted], [available[0], hasTransit]);
    return { root, conditional, logSum, adjusted, final: root && [root[0], ...conditional.map(p => p * root[1])] };
  }

  function covariance(rho) {
    if (!(Math.abs(rho) < 1)) throw new RangeError("Absolute correlation must be below one.");
    return [[1, 0, 0], [0, 1, rho], [0, rho, 1]];
  }

  function winningIndex(values) {
    return values.reduce((best, value, index) => value > values[best] ? index : best, 0);
  }

  function randomUniform(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6D2B79F5) | 0;
      let value = Math.imul(state ^ (state >>> 15), state | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return (((value ^ (value >>> 14)) >>> 0) + 0.5) / 4294967296;
    };
  }

  function standardNormal(uniform) {
    return Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
  }

  function gaussianErrors(uniform, rho) {
    const car = standardNormal(uniform);
    const bus = standardNormal(uniform);
    const metro = rho * bus + Math.sqrt((1 - rho) * (1 + rho)) * standardNormal(uniform);
    return [car, bus, metro];
  }

  function simulate(values, replications, seed, distribution, rho = 0) {
    const uniform = randomUniform(seed);
    const counts = [0, 0, 0];
    const sample = [];
    for (let draw = 0; draw < replications; draw += 1) {
      const errors = distribution === "probit"
        ? gaussianErrors(uniform, rho)
        : values.map(() => -Math.log(-Math.log(uniform())));
      const totals = values.map((value, index) => value + errors[index]);
      const winner = winningIndex(totals);
      counts[winner] += 1;
      if (draw < 5) sample.push({ errors, totals, winner });
    }
    return { counts, probabilities: counts.map(count => count / replications), sample };
  }

  function normalCdf(value) {
    const x = Math.abs(value);
    if (x >= 8) return value < 0 ? 0 : 1;
    // For this chart's range, integrate the density using a convergent positive-term series.
    let term = x;
    let integral = term;
    for (let denominator = 3; term > Number.EPSILON * integral; denominator += 2) {
      term *= x * x / denominator;
      integral += term;
    }
    const offset = Math.exp(-x * x / 2) * integral / Math.sqrt(2 * Math.PI);
    return 0.5 + Math.sign(value) * offset;
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { utility, mnl, nested, covariance, randomUniform, gaussianErrors, simulate, normalCdf, winningIndex };
  }
  if (typeof document === "undefined") return;

  const two = value => Number(value).toFixed(2).replace("-", "−");
  const four = value => Number(value).toFixed(4).replace("-", "−");
  const five = value => Number(value).toFixed(5).replace("-", "−");
  const percent = value => `${two(100 * value)}%`;
  const integer = new Intl.NumberFormat("en");
  const range = (label, value, min, max, step) => ({ label, value, min, max, step, type: "range" });
  const numeric = (label, value, min = -10000, max = 10000, step = 0.1) => ({ label, value, min, max, step, type: "number" });
  const check = (label, value = true) => ({ label, value, type: "checkbox" });
  const select = (label, value, options) => ({ label, value, options, type: "select" });
  const utilities = (names, values) => names.map((name, i) => numeric(`${name} utility`, values[i], -10000, 10000, "any"));
  const offers = names => names.map(name => check(`Offer ${name.toLowerCase()}`));
  const lambdaControl = (value = 0.50) => range("Transit dissimilarity λ", value, 0.05, 1, 0.01);
  const rhoControl = range("Bus–metro correlation ρ", 0.8, -0.98, 0.98, 0.01);
  const drawCount = select("Replications", 2500, [[100, "100"], [500, "500"], [2500, "2,500"], [10000, "10,000"], [40000, "40,000"]]);
  const seedControl = value => numeric("Random seed", value, 0, 4294967295, 1);
  const emptyChoice = ["No alternative is available.", "<p>Offer at least one alternative to define a probability distribution.</p>"];

  function table(caption, columns, rows) {
    const header = columns.map(value => `<th scope="col">${value}</th>`).join("");
    const body = rows.map(([label, ...cells]) =>
      `<tr><th scope="row">${label}</th>${cells.map(value => `<td>${value}</td>`).join("")}</tr>`).join("");
    return `<div class="table-wrap"><table class="content-table compact"><caption>${caption}</caption>
      <thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  function bars(names, probabilities) {
    return `<ul class="choice-bars">${names.map((name, i) => `<li><strong>${name}</strong>
      <span class="choice-bar" aria-hidden="true"><span style="width:${probabilities[i] * 100}%"></span></span>
      <span>${percent(probabilities[i])}</span></li>`).join("")}</ul>`;
  }

  function svg(title, description, contents, size) {
    return `<div class="chart choice-chart"><svg viewBox="0 0 ${size}" role="img">
      <title>${title}</title><desc>${description}</desc>${contents}</svg></div>`;
  }

  function plot({ title, description, xMin, xMax, yMin, yMax, xTicks, yTicks, xLabel, yLabel, lines = [], dots = [], square = false }) {
    const plotWidth = square ? 250 : 480;
    const plotHeight = square ? plotWidth : 190;
    const bottom = 25 + plotHeight;
    const x = value => 56 + plotWidth * (value - xMin) / (xMax - xMin);
    const y = value => bottom - plotHeight * (value - yMin) / (yMax - yMin);
    const horizontal = yTicks.map(value => `<line class="gridline" x1="56" x2="${56 + plotWidth}" y1="${y(value)}" y2="${y(value)}"/>
      <text x="48" y="${y(value) + 5}" text-anchor="end">${value}</text>`).join("");
    const vertical = xTicks.map(value => `<line class="gridline" x1="${x(value)}" x2="${x(value)}" y1="25" y2="${bottom}"/>
      <text x="${x(value)}" y="${bottom + 22}" text-anchor="middle">${value}</text>`).join("");
    const curves = lines.map(({ points, plain }) => `<polyline class="${plain ? "chart-line-plain" : "chart-line-damped"}"
      points="${points.map(([a, b]) => `${x(a).toFixed(2)},${y(b).toFixed(2)}`).join(" ")}" fill="none" stroke-width="2.6"/>`).join("");
    const markers = dots.map(([a, b]) => `<circle class="choice-point" cx="${x(a).toFixed(2)}" cy="${y(b).toFixed(2)}" r="3"/>`).join("");
    return svg(title, description, horizontal + vertical + curves + markers +
      `<text x="${56 + plotWidth / 2}" y="${bottom + 46}" text-anchor="middle">${xLabel}</text>
      <text transform="translate(15 ${25 + plotHeight / 2}) rotate(-90)" text-anchor="middle">${yLabel}</text>`,
      `${80 + plotWidth} ${bottom + 55}`);
  }

  const linePoints = (start, step, count, fn) => Array.from({ length: count }, (_, index) => {
    const x = start + step * index;
    return [x, fn(x)];
  });
  const legend = (solid, plain) => `<div class="chart-legend"><span><i></i>${solid}</span><span><i class="plain"></i>${plain}</span></div>`;

  function utilitiesTable(values, errors, totals) {
    return table("Utility components", ["Mode", "Systematic", "Error", "Total"],
      modes.map((mode, index) => [mode, two(values[index]), two(errors[index]), two(totals[index])]));
  }

  const demonstrations = {
    random: {
      controls: [...utilities(modes, [0.8, 0.3, 0.5]), ...modes.map((mode, i) => numeric(`${mode} error`, [-0.6, 0.7, -0.1][i]))],
      render(values) {
        const systematic = values.slice(0, 3);
        const errors = values.slice(3);
        const totals = systematic.map((value, index) => value + errors[index]);
        const maximum = Math.max(...totals);
        const winners = modes.filter((_, index) => Math.abs(totals[index] - maximum) < 1e-9);
        return [winners.length === 1 ? `${winners[0]} wins at total utility ${two(maximum)}.` : `Tie at ${two(maximum)} between ${winners.join(" and ")}.`,
          utilitiesTable(systematic, errors, totals)];
      }
    },
    utility: {
      controls: [range("Time (minutes)", 30, 0, 100, 1), range("Cost (dollars)", 3, 0, 20, 0.25),
        range("Time coefficient (per minute)", -0.06, -0.2, 0.10, 0.01),
        range("Cost coefficient (per dollar)", -0.2, -1, 0.5, 0.05), range("Constant", 0.4, -2, 2, 0.05)],
      render([time, cost, betaTime, betaCost, constant]) {
        return [`Systematic utility is ${two(utility(constant, betaTime, time, betaCost, cost))}.`,
          table("Utility contributions", ["Term", "Calculation", "Contribution"],
            [["Constant", "α", two(constant)], ["Time", `${two(betaTime)} × ${time} min`, two(betaTime * time)],
              ["Cost", `${two(betaCost)} × $${two(cost)}`, two(betaCost * cost)]])];
      }
    },
    mnl: {
      controls: [...utilities(modes, workedMnl), ...offers(modes)],
      render(values) {
        const available = values.slice(3);
        const probabilities = mnl(values.slice(0, 3), available);
        if (!probabilities) return emptyChoice;
        const labels = modes.map((mode, i) => available[i] ? mode : `${mode} (unavailable)`);
        return [`Probability mass across offered modes is ${percent(sum(probabilities))}.`, bars(labels, probabilities)];
      }
    },
    asc: {
      controls: [range("Bus constant", 0, -3, 3, 0.05), range("Metro constant", 0.6, -3, 3, 0.05)],
      render([bus, metro]) {
        const probabilities = mnl([0, bus, metro]);
        return [`At equal attributes, metro-to-car odds are ${two(Math.exp(metro))} to 1.`, bars(modes, probabilities)];
      }
    },
    location: {
      controls: [range("Common utility shift", 2, -10, 10, 0.25)],
      render([shift]) {
        const shifted = workedMnl.map(value => value + shift);
        const original = mnl(workedMnl);
        const probabilities = mnl(shifted);
        return [`Adding ${two(shift)} changes all utilities by the same amount. The probabilities match to displayed precision.`,
          table("Before and after a common shift", ["Mode", "Original V", "Shifted V", "Original P", "Shifted P"],
            modes.map((mode, i) => [mode, two(workedMnl[i]), two(shifted[i]), percent(original[i]), percent(probabilities[i])]))];
      }
    },
    scale: {
      controls: [range("Positive scale multiplier", 2, 0.25, 4, 0.05)],
      render([scale]) {
        const scenario = (label, systematic, errors, errorScale) => {
          const totals = systematic.map((v, i) => v + errors[i]);
          const probabilities = mnl(systematic.map(v => v / errorScale));
          return [label, totals.map(two).join(" / "), ["Mode 1", "Mode 2"][winningIndex(totals)], percent(probabilities[0])];
        };
        return [`Multiplier ${two(scale)}. Scaling both components preserves the winner and probability.`,
          table("One draw and its model probability", ["Scenario", "Total U (1 / 2)", "Winner", "P(mode 1)"], [
            scenario("Original", [1, 0], [-0.8, 0.3], 1),
            scenario("Scale V and ε", [scale, 0], [-0.8 * scale, 0.3 * scale], scale),
            scenario("Scale V only", [scale, 0], [-0.8, 0.3], 1)
          ])];
      }
    },
    iia: {
      controls: [check("Offer an identical blue bus", false)],
      render([blue]) {
        const probabilities = mnl([0, 0, 0], [true, true, blue]);
        return [`Car-to-red-bus odds are 1 to 1. Total bus probability is ${percent(probabilities[1] + probabilities[2])}.`,
          bars(["Car", "Red bus", blue ? "Blue bus" : "Blue bus (unavailable)"], probabilities)];
      }
    }
  };

  function exponential(logValue) {
    if (logValue === -Infinity) return "0";
    if (logValue > 14 || logValue < -9) {
      return `<math><msup><mi mathvariant="normal">e</mi><mn>${two(logValue)}</mn></msup></math>`;
    }
    return five(Math.exp(logValue));
  }

  demonstrations.nested = {
    controls: [...utilities(nestModes, workedNest), lambdaControl(), ...offers(nestModes)],
    render(values) {
      const systematic = values.slice(0, 4);
      const lambda = values[4];
      const available = values.slice(5);
      const model = nested(systematic, lambda, available);
      if (!model.final) return emptyChoice;
      const branch = model.root[1];
      const hasTransit = available.slice(1).some(Boolean);
      const tree = `<div class="choice-tree">
        <p class="choice-root"><strong>Root</strong> · scale 1</p>
        <div class="choice-branches"><div><p><strong>Car</strong> · ${percent(model.root[0])}</p></div>
        <div><p><strong>Public transit</strong> · ${percent(branch)}</p>
          <ul>${nestModes.slice(1).map((mode, i) => `<li>${mode}<strong>${percent(model.final[i + 1])}</strong></li>`).join("")}</ul>
        </div></div>
      </div>`;
      const quantities = table("Transit branch calculations", ["Quantity", "Value"], [
        ['Sum <math><mi>S</mi></math> of transit weights', exponential(model.logSum)],
        ['Inclusive value <math><mi>I</mi><mo>=</mo><mi>ln</mi><mo>⁡</mo><mi>S</mi></math>', hasTransit ? five(model.logSum) : "—"],
        ['Adjusted root utility <math><mi>λ</mi><mi>I</mi></math>', hasTransit ? five(model.adjusted) : "—"],
        ["Car root weight", exponential(available[0] ? systematic[0] : -Infinity)],
        ["Transit root weight", exponential(model.adjusted)]
      ]);
      const leaves = table("Leaf probabilities", ["Mode", "Transit weight", "P(mode | PT)", "Final P"],
        nestModes.map((mode, i) => [available[i] ? mode : `${mode} (off)`,
          i > 0 ? exponential(available[i] ? systematic[i] / lambda : -Infinity) : "—",
          i > 0 && hasTransit ? percent(model.conditional[i - 1]) : "—", percent(model.final[i])]));
      return [hasTransit ? `At λ = ${two(lambda)}, transit receives ${percent(branch)} of root probability.`
        : "Transit has no offered modes and is excluded from the root.", tree + quantities + leaves];
    }
  };

  demonstrations.dissimilarity = {
    controls: [lambdaControl()],
    render([lambda]) {
      const rho = 1 - lambda * lambda;
      const conditional = nested(workedNest, lambda).conditional;
      const chart = plot({ title: "Implied within-nest error correlation",
        description: "Correlation follows one minus lambda squared. Horizontal zero is a limiting value.",
        xMin: 0, xMax: 1, yMin: 0, yMax: 1, xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [0, 0.5, 1],
        xLabel: "Transit dissimilarity λ", yLabel: "Implied correlation",
        lines: [{ points: linePoints(0, 0.02, 51, x => 1 - x * x) }], dots: [[lambda, rho]] });
      return [`At λ = ${two(lambda)}, the implied within-nest error correlation is ${four(rho)}.`,
        chart + "<p class='caption'>Below are the probabilities conditional on transit for the worked example.</p>" +
        bars(nestModes.slice(1), conditional)];
    }
  };

  demonstrations.equivalence = {
    controls: [lambdaControl(1)],
    render([lambda]) {
      const logit = mnl(workedNest);
      const nl = nested(workedNest, lambda).final;
      const gap = Math.max(...logit.map((value, i) => Math.abs(value - nl[i])));
      return [`At λ = ${two(lambda)}, the largest probability difference is ${two(gap * 100)} percentage points.`,
        table("Identical utilities and availability", ["Mode", "MNL", "Nested Logit", "NL − MNL (pp)"],
          nestModes.map((mode, i) => [mode, percent(logit[i]), percent(nl[i]), two((nl[i] - logit[i]) * 100)]))];
    }
  };

  demonstrations.covariance = {
    controls: [rhoControl, seedControl(29)],
    render([rho, seed]) {
      const matrix = covariance(rho);
      const uniform = randomUniform(seed);
      const dots = Array.from({ length: 180 }, () => gaussianErrors(uniform, rho).slice(1));
      const extent = Math.max(4, Math.ceil(Math.max(...dots.flat().map(Math.abs))));
      const curve = plot({ title: "Simulated bus and metro utility errors",
        description: "The 180 seeded Gaussian draws plot bus error horizontally and metro error vertically.",
        xMin: -extent, xMax: extent, yMin: -extent, yMax: extent, xTicks: [-extent, 0, extent], yTicks: [-extent, 0, extent],
        xLabel: "Bus error", yLabel: "Metro error", dots, square: true });
      return [`At ρ = ${two(rho)}, the smallest covariance eigenvalue is ${two(1 - Math.abs(rho))}. Seed ${seed}.`,
        table("Latent covariance Σ", ["Mode", ...modes], modes.map((mode, i) => [mode, ...matrix[i].map(two)])) + curve];
    }
  };

  demonstrations.binary = {
    controls: [range("Utility difference Δ", 1, -6, 6, 0.1)],
    render([difference]) {
      const logit = gap => mnl([gap, 0])[0];
      const probit = gap => normalCdf(gap / Math.SQRT2);
      const chart = plot({ title: "Binary logit and probit choice curves",
        description: "The solid unit-scale logit and dashed independent unit-error-variance probit curves both cross one-half at zero.",
        xMin: -6, xMax: 6, yMin: 0, yMax: 1, xTicks: [-6, -3, 0, 3, 6], yTicks: [0, 0.5, 1],
        xLabel: "Utility difference Δ", yLabel: "P(mode 1)",
        lines: [{ points: linePoints(-6, 0.1, 121, logit) }, { points: linePoints(-6, 0.1, 121, probit), plain: true }],
        dots: [[difference, logit(difference)], [difference, probit(difference)]] });
      return [`At Δ = ${two(difference)}, logit gives ${percent(logit(difference))} and probit gives ${percent(probit(difference))}.`,
        chart + legend("Logit (unit Gumbel scale)", "Probit (unit error variance)")];
    }
  };

  function simulationRows(result, replications) {
    return modes.map((mode, i) => {
      const probability = result.probabilities[i];
      const error = Math.sqrt(probability * (1 - probability) / replications);
      return [mode, result.counts[i], percent(probability), probability > 0 && probability < 1 ? two(100 * error) : "—"];
    });
  }

  demonstrations["probit-simulation"] = {
    controls: [...utilities(modes, workedMnl), rhoControl, drawCount, seedControl(27)],
    render(values) {
      const [rho, replications, seed] = values.slice(3);
      const result = simulate(values.slice(0, 3), replications, seed, "probit", rho);
      const outcomes = table("Estimated probabilities", ["Mode", "Wins", "Frequency", "MC SE (pp)"], simulationRows(result, replications));
      const traces = table("First five draws (car / bus / metro)", ["Draw", "Errors", "Realized utilities", "Winner"],
        result.sample.map((row, i) => [i + 1, row.errors.map(two).join(" / "), row.totals.map(two).join(" / "), modes[row.winner]]));
      return [`${integer.format(replications)} Gaussian draws at ρ = ${two(rho)} and seed ${seed}.`, outcomes + traces];
    }
  };

  demonstrations["logit-simulation"] = {
    controls: [...utilities(modes, workedMnl), drawCount, seedControl(27)],
    render(values) {
      const [replications, seed] = values.slice(3);
      const systematic = values.slice(0, 3);
      const exact = mnl(systematic);
      const result = simulate(systematic, replications, seed, "logit");
      const rows = simulationRows(result, replications).map(([mode, count, p, se], i) =>
        [mode, count, percent(exact[i]), p, two(100 * (result.probabilities[i] - exact[i])), se]);
      return [`${integer.format(replications)} independent Gumbel draws with seed ${seed}.`,
        table("Exact probabilities and simulated frequencies", ["Mode", "Wins", "Exact", "Simulated", "Gap (pp)", "MC SE (pp)"], rows)];
    }
  };

  const exampleLoss = { MNL: 0.980, "Nested Logit": 0.940, "Multinomial Probit": 0.935 };
  const comparison = [
    { candidate: "Nested Logit", reference: "MNL", low: -0.060, high: -0.020 },
    { candidate: "Multinomial Probit", reference: "Nested Logit", low: -0.014, high: 0.004 }
  ];

  demonstrations["model-comparison"] = {
    controls: [select("Paired comparison", 0, comparison.map(({ candidate, reference }, index) => [index, `${candidate} − ${reference}`]))],
    render([index]) {
      const { candidate, reference, low, high } = comparison[index];
      const difference = exampleLoss[candidate] - exampleLoss[reference];
      const label = `${candidate} − ${reference}`;
      const three = value => value.toFixed(3).replace("-", "−");
      const brackets = `[${three(low)}, ${three(high)}]`;
      const chart = plot({ title: "Hypothetical paired difference in log loss",
        description: `${label} is ${three(difference)} nats per trip with illustrative 95% interval ${brackets}.`,
        xMin: -0.07, xMax: 0.015, yMin: 0, yMax: 1, xTicks: [-0.06, -0.04, -0.02, 0, 0.01], yTicks: [],
        xLabel: "Candidate − reference (nats per trip)", yLabel: "",
        lines: [{ points: [[low, 0.5], [high, 0.5]] }, { points: [[0, 0], [0, 1]], plain: true }],
        dots: [[low, 0.5], [difference, 0.5], [high, 0.5]] });
      const interpretation = high < 0 ? "The interval is below zero." : "The interval includes zero.";
      const scores = table("Hypothetical held-out log loss", ["Model", "Nats per trip"],
        [candidate, reference].map(model => [model, three(exampleLoss[model])]));
      return [`${label} is ${three(difference)} with an illustrative 95% interval of ${brackets}. ${interpretation}`,
        scores + chart + legend("Paired interval", "Zero difference")];
    }
  };

  function controlMarkup(control, id) {
    const { label, value, min, max, step, type } = control;
    if (type === "checkbox") {
      return `<label class="check-control"><input type="checkbox"${value ? " checked" : ""}> <span>${label}</span></label>`;
    }
    const name = `<label for="${id}">${label}</label>`;
    if (type === "select") {
      const options = control.options.map(([key, text]) =>
        `<option value="${key}"${key === value ? " selected" : ""}>${text}</option>`).join("");
      return `<div class="choice-field">${name}<select id="${id}">${options}</select></div>`;
    }
    const output = type === "range" ? `<output for="${id}" aria-hidden="true">${value}</output>` : "";
    return `<div class="choice-field">${name}${output}<input id="${id}" type="${type}" value="${value}" min="${min}" max="${max}" step="${step}" required></div>`;
  }

  for (const container of document.querySelectorAll("[data-choice-demo]")) {
    const id = container.dataset.choiceDemo;
    const demo = demonstrations[id];
    const controls = container.querySelector(".choice-controls");
    const summary = container.querySelector(".choice-result");
    const display = container.querySelector(".choice-display");
    controls.innerHTML = demo.controls.map((control, index) => controlMarkup(control, `choice-${id}-${index + 1}`)).join("");
    const fields = [...controls.querySelectorAll("input, select")];
    function update() {
      const raw = fields.map(field => {
        if (field.type === "checkbox") return field.checked;
        if (field.type === "range") {
          field.parentElement.querySelector("output").value = field.value;
        }
        return Number(field.value);
      });
      if (fields.some(field => !field.validity.valid)) {
        summary.textContent = "Enter a value within the stated input range.";
        display.replaceChildren();
        return;
      }
      const [status, graphic] = demo.render(raw);
      summary.textContent = status;
      display.innerHTML = graphic;
    }
    controls.addEventListener("input", update);
    update();
  }
})();
