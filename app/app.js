"use strict";

const CATEGORIES = {
  macros: [
    "EnergyConsumed", "Protein", "Carbohydrates", "FatTotal", "FatSaturated",
    "FatMonounsaturated", "FatPolyunsaturated", "Cholesterol", "Fiber", "Sugar",
  ],
  vitamins: [
    "VitaminA", "VitaminB6", "VitaminB12", "VitaminC", "VitaminD", "VitaminE",
    "VitaminK", "Thiamin", "Riboflavin", "Niacin", "Folate", "Biotin",
    "PantothenicAcid",
  ],
  minerals: [
    "Calcium", "Iron", "Magnesium", "Phosphorus", "Potassium", "Sodium",
    "Zinc", "Copper", "Manganese", "Selenium", "Iodine", "Chromium",
    "Molybdenum",
  ],
};

const NICE_NAMES = {
  EnergyConsumed: "Energy",
  FatTotal: "Total Fat",
  FatSaturated: "Saturated Fat",
  FatMonounsaturated: "Monounsaturated Fat",
  FatPolyunsaturated: "Polyunsaturated Fat",
  PantothenicAcid: "Pantothenic Acid (B5)",
  Thiamin: "Thiamin (B1)",
  Riboflavin: "Riboflavin (B2)",
  Niacin: "Niacin (B3)",
  Folate: "Folate (B9)",
  VitaminB6: "Vitamin B6",
  VitaminB12: "Vitamin B12",
  VitaminA: "Vitamin A",
  VitaminC: "Vitamin C",
  VitaminD: "Vitamin D",
  VitaminE: "Vitamin E",
  VitaminK: "Vitamin K",
};

function niceName(key) {
  return NICE_NAMES[key] || key.replace(/([a-z])([A-Z])/g, "$1 $2");
}

function categoryOf(key) {
  if (CATEGORIES.macros.includes(key)) return "macros";
  if (CATEGORIES.vitamins.includes(key)) return "vitamins";
  if (CATEGORIES.minerals.includes(key)) return "minerals";
  return "other";
}

// Anchor periods on the most recent logged day so a stale export still shows data.
const allDates = Object.keys(NUTRITION_DATA.days).sort();
const lastDate = allDates[allDates.length - 1];

let currentPeriod = 30;

function dateNDaysBefore(isoDate, n) {
  // Do the math in UTC so the result never shifts with the local timezone.
  const d = new Date(isoDate + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

function computeAverages(periodDays) {
  const startDate = dateNDaysBefore(lastDate, periodDays - 1);
  const dates = allDates.filter((d) => d >= startDate);
  const totals = {};
  const daysWithNutrient = {};
  for (const d of dates) {
    for (const [nutrient, value] of Object.entries(NUTRITION_DATA.days[d])) {
      totals[nutrient] = (totals[nutrient] || 0) + value;
      daysWithNutrient[nutrient] = (daysWithNutrient[nutrient] || 0) + 1;
    }
  }
  const averages = {};
  for (const [nutrient, total] of Object.entries(totals)) {
    averages[nutrient] = {
      avgPerLoggedDay: total / daysWithNutrient[nutrient],
      daysLogged: daysWithNutrient[nutrient],
      unit: NUTRITION_DATA.units[nutrient] || "",
    };
  }
  return { averages, loggedDays: dates.length, periodDays, startDate, endDate: lastDate };
}

function fmt(value) {
  if (value >= 100) return Math.round(value).toLocaleString();
  if (value >= 10) return value.toFixed(1);
  if (value >= 1) return value.toFixed(2);
  return value.toPrecision(2);
}

function sortKey(nutrient, category) {
  const order = CATEGORIES[category];
  if (!order) return nutrient;
  const i = order.indexOf(nutrient);
  return i === -1 ? String(100 + order.length) : String(100 + i);
}

function render() {
  const result = computeAverages(currentPeriod);

  document.getElementById("subtitle").textContent =
    `${result.startDate} to ${result.endDate} - ${result.loggedDays} day${result.loggedDays === 1 ? "" : "s"} with logged food - averages are per logged day`;

  const buckets = { macros: [], vitamins: [], minerals: [], other: [] };
  for (const [nutrient, info] of Object.entries(result.averages)) {
    buckets[categoryOf(nutrient)].push([nutrient, info]);
  }

  for (const [category, entries] of Object.entries(buckets)) {
    entries.sort((a, b) =>
      sortKey(a[0], category).localeCompare(sortKey(b[0], category)) ||
      a[0].localeCompare(b[0]));
    const grid = document.getElementById(category);
    grid.innerHTML = "";
    document.getElementById(category + "-section").classList.toggle("empty", entries.length === 0);
    for (const [nutrient, info] of entries) {
      const card = document.createElement("div");
      card.className = "card";
      card.innerHTML = `
        <div class="name">${niceName(nutrient)}</div>
        <div class="value">${fmt(info.avgPerLoggedDay)}<span class="unit">${info.unit}/day</span></div>
        <div class="coverage">${info.daysLogged}/${result.loggedDays} days logged</div>`;
      card.addEventListener("click", () => openModal(nutrient));
      grid.appendChild(card);
    }
  }
}

function buildJsonSummary() {
  const result = computeAverages(currentPeriod);
  const nutrients = {};
  const ordered = Object.keys(result.averages).sort((a, b) => {
    const ca = categoryOf(a), cb = categoryOf(b);
    if (ca !== cb) return ca.localeCompare(cb);
    return sortKey(a, ca).localeCompare(sortKey(b, cb)) || a.localeCompare(b);
  });
  for (const nutrient of ordered) {
    const info = result.averages[nutrient];
    nutrients[niceName(nutrient)] = {
      averagePerLoggedDay: Number(info.avgPerLoggedDay.toFixed(2)),
      unit: info.unit,
      daysLogged: info.daysLogged,
    };
  }
  return JSON.stringify({
    source: "Apple Health export - daily dietary intake averages",
    period: `last ${result.periodDays} days (${result.startDate} to ${result.endDate})`,
    daysWithLoggedFood: result.loggedDays,
    note: "Averages are computed over days where the nutrient was logged, not over calendar days.",
    nutrients,
  }, null, 2);
}

// --- Nutrient detail modal ---

function calendarDates(startDate, endDate) {
  const dates = [];
  const d = new Date(startDate + "T00:00:00Z");
  const end = new Date(endDate + "T00:00:00Z");
  while (d <= end) {
    dates.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return dates;
}

// Least-squares slope over logged points (x = day index), used for the trend line.
function linearRegression(points) {
  const n = points.length;
  if (n < 2) return null;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const [x, y] of points) {
    sx += x; sy += y; sxx += x * x; sxy += x * y;
  }
  const denom = n * sxx - sx * sx;
  if (denom === 0) return null;
  const slope = (n * sxy - sx * sy) / denom;
  const intercept = (sy - slope * sx) / n;
  return { slope, intercept };
}

function movingAverage(values, window) {
  // values: array of numbers or null (unlogged days); averages logged days in the window
  const out = [];
  for (let i = 0; i < values.length; i++) {
    let sum = 0, count = 0;
    for (let j = Math.max(0, i - window + 1); j <= i; j++) {
      if (values[j] !== null) { sum += values[j]; count++; }
    }
    out.push(count > 0 ? sum / count : null);
  }
  return out;
}

function buildChartSvg(dates, values, unit) {
  const W = 800, H = 300;
  const PAD = { top: 16, right: 12, bottom: 28, left: 52 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const n = dates.length;
  const maxVal = Math.max(...values.filter((v) => v !== null)) * 1.08;
  const x = (i) => PAD.left + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v) => PAD.top + plotH - (v / maxVal) * plotH;
  const barW = Math.max(1.5, Math.min(18, (plotW / n) * 0.7));

  let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="inherit">`;

  // y-axis gridlines + labels
  for (let t = 0; t <= 4; t++) {
    const v = (maxVal / 4) * t;
    const yy = y(v);
    svg += `<line x1="${PAD.left}" y1="${yy}" x2="${W - PAD.right}" y2="${yy}" stroke="#2a2e3d" stroke-width="1"/>`;
    svg += `<text x="${PAD.left - 8}" y="${yy + 4}" text-anchor="end" font-size="11" fill="#8a90a4">${fmt(v)}</text>`;
  }

  // x-axis labels (~6 evenly spaced)
  const step = Math.max(1, Math.round(n / 6));
  for (let i = 0; i < n; i += step) {
    svg += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#8a90a4">${dates[i].slice(5)}</text>`;
  }

  // bars with hover tooltips
  for (let i = 0; i < n; i++) {
    if (values[i] === null) continue;
    const yy = y(values[i]);
    svg += `<rect x="${x(i) - barW / 2}" y="${yy}" width="${barW}" height="${PAD.top + plotH - yy}" fill="#4f8cff" opacity="0.55" rx="1.5">` +
      `<title>${dates[i]}: ${fmt(values[i])} ${unit}</title></rect>`;
  }

  // 7-day moving average line
  const ma = movingAverage(values, 7);
  let path = "", pen = "M";
  for (let i = 0; i < n; i++) {
    if (ma[i] === null) { pen = "M"; continue; }
    path += `${pen}${x(i).toFixed(1)},${y(ma[i]).toFixed(1)}`;
    pen = "L";
  }
  svg += `<path d="${path}" fill="none" stroke="#3ecf8e" stroke-width="2.5" stroke-linejoin="round"/>`;

  // trend line over logged days
  const pts = values.map((v, i) => [i, v]).filter(([, v]) => v !== null);
  const reg = linearRegression(pts);
  if (reg) {
    const y0 = Math.min(Math.max(reg.intercept, 0), maxVal);
    const y1 = Math.min(Math.max(reg.intercept + reg.slope * (n - 1), 0), maxVal);
    svg += `<line x1="${x(0)}" y1="${y(y0)}" x2="${x(n - 1)}" y2="${y(y1)}" stroke="#ff8f6b" stroke-width="2" stroke-dasharray="6 5" opacity="0.9"/>`;
  }

  svg += "</svg>";
  return { svg, reg };
}

function openModal(nutrient) {
  const result = computeAverages(currentPeriod);
  const dates = calendarDates(result.startDate, result.endDate);
  const values = dates.map((d) => {
    const day = NUTRITION_DATA.days[d];
    return day && day[nutrient] !== undefined ? day[nutrient] : null;
  });
  const logged = values.filter((v) => v !== null);
  const unit = NUTRITION_DATA.units[nutrient] || "";

  document.getElementById("modal-title").textContent = niceName(nutrient);

  if (logged.length === 0) {
    document.getElementById("modal-period").textContent =
      `${result.startDate} to ${result.endDate} - no data in this period`;
    document.getElementById("modal-stats").innerHTML = "";
    document.getElementById("modal-chart").innerHTML =
      `<p style="color: var(--muted); text-align: center; padding: 40px 0;">No logged data for this period.</p>`;
    document.getElementById("modal-overlay").classList.remove("hidden");
    return;
  }
  document.getElementById("modal-period").textContent =
    `${result.startDate} to ${result.endDate} - ${logged.length} day${logged.length === 1 ? "" : "s"} logged`;

  const { svg, reg } = buildChartSvg(dates, values, unit);
  document.getElementById("modal-chart").innerHTML = svg;

  const avg = logged.reduce((a, b) => a + b, 0) / logged.length;
  // Trend: regression slope expressed as % of the average, per week
  let trendHtml = `<b class="flat">not enough data</b>`;
  if (reg && logged.length >= 4 && avg > 0) {
    const pctPerWeek = (reg.slope * 7 / avg) * 100;
    const cls = pctPerWeek > 2 ? "up" : pctPerWeek < -2 ? "down" : "flat";
    const arrow = pctPerWeek > 2 ? "↗" : pctPerWeek < -2 ? "↘" : "→";
    trendHtml = `<b class="${cls}">${arrow} ${pctPerWeek > 0 ? "+" : ""}${pctPerWeek.toFixed(1)}%/week</b>`;
  }

  document.getElementById("modal-stats").innerHTML = `
    <div class="stat">Average<b>${fmt(avg)} ${unit}/day</b></div>
    <div class="stat">Min<b>${fmt(Math.min(...logged))} ${unit}</b></div>
    <div class="stat">Max<b>${fmt(Math.max(...logged))} ${unit}</b></div>
    <div class="stat">Days logged<b>${logged.length}/${dates.length}</b></div>
    <div class="stat">Trend${trendHtml}</div>`;

  document.getElementById("modal-overlay").classList.remove("hidden");
}

function closeModal() {
  document.getElementById("modal-overlay").classList.add("hidden");
}

document.getElementById("modal-close").addEventListener("click", closeModal);
document.getElementById("modal-overlay").addEventListener("click", (e) => {
  if (e.target === e.currentTarget) closeModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeModal();
});

document.getElementById("periods").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-days]");
  if (!btn) return;
  currentPeriod = Number(btn.dataset.days);
  document.querySelectorAll("#periods button").forEach((b) => b.classList.toggle("active", b === btn));
  render();
});

document.getElementById("copy-json").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  const text = buildJsonSummary();
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // clipboard API can fail on file:// in some browsers - fallback
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  btn.textContent = "Copied!";
  btn.classList.add("copied");
  setTimeout(() => {
    btn.textContent = "Copy JSON summary";
    btn.classList.remove("copied");
  }, 1500);
});

render();
