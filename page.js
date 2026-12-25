// Shows the answers that SQL saved in the data folder. The counting is done in SQL, not here.

const TABLES = {
  // file name: name on the button in the tables section
  yearly_days: "Years",
  monthly_days: "Months",
  hourly_pattern: "Hours",
  top_streaks: "Streaks",
  wind_effect: "Wind",
  official_check: "Check with the Ministry",
};
const FILES = ["facts", "station_summary", "key_numbers", ...Object.keys(TABLES)];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

const data = {};    // file name -> rows
const charts = {};  // charts that are on the page now
let station = "Centar";
let year = null;

// ---------- Reading the CSV files ----------

// "170" -> 170, "true" -> true, "" -> null. Other text stays text.
function convert(value) {
  if (value === "") return null;
  if (value === "true" || value === "false") return value === "true";
  return isNaN(value) ? value : Number(value);
}

// "station,year\nCentar,2013" -> [{ station: "Centar", year: 2013 }]
function parseCsv(text) {
  const [names, ...lines] = text.trim().split(/\r?\n/).map(line => line.split(","));
  return lines.map(values =>
    Object.fromEntries(names.map((name, i) => [name, convert(values[i])])));
}

async function loadFile(name) {
  const response = await fetch(`data/${name}.csv`);
  if (!response.ok) throw new Error(`data/${name}.csv was not found`);
  data[name] = parseCsv(await response.text());
}

// ---------- Small helpers ----------

const find = id => document.getElementById(id);
const show = (id, text) => { find(id).textContent = text; };
const icon = name => `<span class="icon" aria-hidden="true">${name}</span>`;
const color = name => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
const ofStation = rows => rows.filter(row => row.station === station);
const ofYear = rows => rows.filter(row => row.year === year);

// "2025-01-14" -> "14 January 2025"
function longDate(text) {
  const [y, m, d] = text.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

// A row of radio buttons that look like normal buttons
function radioButtons(name, options, chosen) {
  return Object.entries(options).map(([value, text]) => `
    <label><input type="radio" name="${name}" value="${value}" ${value === chosen ? "checked" : ""}><span>${text}</span></label>`).join("");
}

function table(rows) {
  const names = Object.keys(rows[0]);
  const cells = (tag, values) => values.map(value => `<${tag}>${value ?? ""}</${tag}>`).join("");
  return `<table><thead><tr>${cells("th", names)}</tr></thead>
    <tbody>${rows.map(row => `<tr>${cells("td", Object.values(row))}</tr>`).join("")}</tbody></table>`;
}

// ---------- Texts, cards and tables ----------

function showFacts() {
  const facts = data.facts[0];
  const number = value => value.toLocaleString("en-US");
  show("fact-stations", `${facts.stations} stations`);
  show("fact-years", `${facts.first_year}–${facts.last_year}`);
  show("fact-rows", `${number(facts.raw_rows)} hourly rows`);
  const allEqual = facts.years_equal === facts.years_checked;
  show("quality-check", `${allEqual ? "All" : `${facts.years_equal} of`} ${facts.years_checked} yearly counts are the same `
    + `as the numbers of the Ministry of Environment.`
    + (allEqual ? "" : ` The others differ by at most ${facts.max_difference} days.`));
  show("quality-cleaning", `${facts.invalid_pct}% of the hourly rows were invalid and were removed. `
    + `${number(facts.duplicate_rows)} rows were copies of the same measurement and were left out.`);
  show("quality-update", `the SQL files run again every Monday and check themselves. `
    + `The newest measurement is from ${longDate(facts.newest_day)}.`);
}

function showMessage(row) {
  const message = find("message");
  message.hidden = row.status === "complete";
  message.classList.toggle("warning", row.status === "too few days");
  message.innerHTML = row.status === "in progress"
    ? `${icon("hourglass_top")} ${year} is not finished. The data ends on ${longDate(row.last_day)}.`
    : `${icon("warning")} ${station} has only ${row.valid_days} days with valid data in ${year}, `
      + `so the real number of polluted days is probably higher.`;
}

function showNumbers(row) {
  const change = row.change_from_last_year;
  let changeLabel = "";
  if (change === 0) changeLabel = `<span class="label">same as ${year - 1}</span>`;
  if (change > 0) changeLabel = `<span class="label worse">↑ ${change} more than in ${year - 1}</span>`;
  if (change < 0) changeLabel = `<span class="label better">↓ ${-change} less than in ${year - 1}</span>`;

  const card = (iconName, title, value, label) =>
    `<div class="card"><p>${icon(iconName)} ${title}</p><strong>${value}</strong>${label}</div>`;
  find("numbers").innerHTML =
    card("masks", "Days above the limit", row.polluted_days, changeLabel)
    + card("gavel", "Compared with the EU rule", `${row.times_the_limit.toFixed(1)}×`,
      `<span class="label">${data.facts[0].allowed_days} days are allowed</span>`)
    + card("calendar_month", "Worst month", row.worst_month_days ? MONTHS[row.worst_month - 1] : "None",
      `<span class="label">${row.worst_month_days} polluted days</span>`)
    + card("date_range", "Longest streak", `${row.longest_streak ?? 0} days`,
      row.streak_start ? `<span class="label">from ${longDate(row.streak_start)}</span>` : "");
}

function showStreaks(summary) {
  const rows = ofYear(ofStation(data.top_streaks)).map(row => ({
    Days: row.days_in_a_row, From: longDate(row.first_day), To: longDate(row.last_day),
  }));
  show("streaks-title", `Longest streaks, ${station} ${year}`);
  find("streaks-table").innerHTML = rows.length ? table(rows) : "<p>No polluted days in this year.</p>";
  show("streaks-note", `The longest streak at ${station} in all years is ${summary.record_streak} days, `
    + `from ${longDate(summary.record_start)} to ${longDate(summary.record_end)}.`);
}

function showTable() {
  const name = document.querySelector("#tables input:checked").value;
  show("tables-legend", `Numbers for ${station}. Choose a table`);
  find("table").innerHTML = table(ofStation(data[name]));
  find("download").href = `data/${name}.csv`;
}

// ---------- Charts (Vega-Lite) ----------

async function draw(id, height, chart) {
  const axis = { labelColor: color("muted"), titleColor: color("muted"), gridColor: "#E8EFF2",
    labelFontSize: 12, titleFontSize: 13, titleFontWeight: "normal", domain: false, ticks: false, labelPadding: 8, labelSeparation: 5 };
  charts[id]?.finalize();  // removes the old chart
  charts[id] = await vegaEmbed(`#${id}`, {
    width: "container",
    height,
    background: "transparent",
    config: { font: "'Source Sans 3', sans-serif", view: { stroke: null }, axis, text: { color: color("text"), fontSize: 12 },
      legend: { orient: "top", title: null, labelColor: color("muted"), labelFontSize: 13 } },
    ...chart,
  }, { actions: false, renderer: "svg" });
}

// Dashed line at the allowed number of days, with its text
function allowedLine(axis, textPosition) {
  const days = data.facts[0].allowed_days;
  return {
    data: { values: [{}] },
    encoding: { [axis]: { datum: days } },
    layer: [
      { mark: { type: "rule", color: color("text"), strokeWidth: 1.5, strokeDash: [6, 4] } },
      { mark: { type: "text", align: "left", text: `Allowed: ${days} days`, ...textPosition } },
    ],
  };
}

// A vertical line that follows the mouse and lists all values at that place
function mouseLine(x, groups, value) {
  return {
    transform: [{ pivot: groups.field, value, groupby: [x.field] }],
    params: [{ name: "mouse", select: { type: "point", on: "pointerover", nearest: true, fields: [x.field], clear: "pointerout" } }],
    mark: { type: "rule", color: color("text") },
    encoding: {
      x,
      opacity: { condition: { param: "mouse", empty: false, value: 0.5 }, value: 0 },
      tooltip: [{ field: x.field, title: groups.title }, ...groups.names.map(name => ({ field: name }))],
    },
  };
}

function yearsChart(summary) {
  // Text in the tooltip, for example "63 (until 24 December)"
  const describe = row => ({
    "complete": String(row.polluted_days),
    "in progress": `${row.polluted_days} (until ${longDate(row.last_day).slice(0, -5)})`,
    "too few days": `no result, only ${row.valid_days} valid days`,
  })[row.status];
  const rows = data.yearly_days.map(row => ({
    ...row,
    text: describe(row),
    finished: row.status === "complete" ? row.polluted_days : null,  // null makes a gap in the line
    running: row.status === "in progress" ? row.polluted_days : null,
  }));
  const x = { field: "year", type: "ordinal", title: null, axis: { labelAngle: 0, labelOverlap: true } };
  const y = field => ({ field, type: "quantitative", title: "Days above the limit" });
  const lines = (filter, lineColor, size) => ({
    transform: [{ filter }],
    layer: [
      { mark: { type: "line", color: lineColor, strokeWidth: 2, point: { color: lineColor, size } },
        encoding: { x, y: y("finished"), detail: { field: "station" } } },
      { mark: { type: "point", filled: false, fill: "white", stroke: lineColor, strokeWidth: 2, size: 70, opacity: 1 },
        encoding: { x, y: y("running") } },
    ],
  });
  return {
    description: `Polluted days per year at ${station} and at the other stations`,
    data: { values: rows },
    layer: [
      allowedLine("y", { x: 4, dy: 12 }),
      lines({ field: "station", oneOf: data.station_summary.map(row => row.station).filter(name => name !== station) }, color("gray"), 25),
      lines({ field: "station", equal: station }, color("main"), 70),
      { transform: [{ filter: { and: [{ field: "station", equal: station }, { field: "year", equal: summary.last_year }] } }],
        mark: { type: "text", dy: -14, fontSize: 13, fontWeight: "bold" },
        encoding: { x, y: y("finished"), text: { field: "finished" } } },
      mouseLine(x, { field: "station", title: "Polluted days in", names: data.station_summary.map(row => row.station) }, "text"),
    ],
  };
}

function rankingChart(rows) {
  const y = { field: "station", type: "nominal", title: null, sort: rows.map(row => row.station) };
  const x = { field: "polluted_days", type: "quantitative", title: "Days above the limit" };
  const tooltip = [{ field: "station", title: "Station" }, { field: "polluted_days", title: "Polluted days" },
    { field: "valid_days", title: "Days with valid data" }];
  return {
    description: `Polluted days at every station in ${year}`,
    layer: [
      { data: { values: rows }, mark: { type: "bar", height: 18, cornerRadiusEnd: 4 },
        encoding: { x, y, tooltip, color: { condition: { test: { field: "station", equal: station }, value: color("main") }, value: color("gray") } } },
      { data: { values: rows }, mark: { type: "text", align: "left", dx: 6 }, encoding: { x, y, text: { field: "polluted_days" } } },
      allowedLine("x", { y: -8, dx: 5 }),
    ],
  };
}

function monthsChart(rows, key) {
  const shortNames = MONTHS.map(name => name.slice(0, 3));
  const x = { field: "name", type: "ordinal", title: null, scale: { domain: shortNames }, axis: { labelAngle: 0, labelOverlap: true } };
  const y = { field: "polluted_days", type: "quantitative", title: "Days above the limit", scale: { domain: [0, 31] } };
  return {
    description: `Polluted days in every month of ${year} at ${station}`,
    data: { values: rows.map(row => ({ ...row, name: shortNames[row.month - 1] })) },
    layer: [
      { mark: { type: "bar", width: { band: 0.6 }, cornerRadiusEnd: 4, color: color("main") },
        encoding: { x, y, tooltip: [{ field: "name", title: "Month" }, { field: "polluted_days", title: "Polluted days" },
          { field: "valid_days", title: "Days with valid data" }, { field: "avg_pm10", title: "Average PM10 (µg/m³)" }] } },
      { transform: [{ filter: { field: "month", equal: key.worst_month } }],
        mark: { type: "text", dy: -10 }, encoding: { x, y, text: { field: "polluted_days" } } },
    ],
  };
}

function windChart(rows) {
  const names = ["calmest days", "", "", "windiest days"];
  const x = { field: "wind", type: "ordinal", title: "Average wind of the day (km/h)", sort: null, axis: { labelAngle: 0, labelExpr: "split(datum.label, '|')" } };
  const y = { field: "polluted_pct", type: "quantitative", title: "Polluted days (%)", scale: { domain: [0, 100] } };
  return {
    description: `Share of polluted winter days at ${station}, by wind`,
    data: { values: rows.map((row, i) => ({ ...row, wind: `${row.from_kmh}–${row.to_kmh}|${names[i]}`, text: `${row.polluted_pct}%` })) },
    encoding: { x, y },
    layer: [
      { mark: { type: "bar", width: { band: 0.6 }, cornerRadiusEnd: 4, color: color("main") },
        encoding: { tooltip: [{ field: "polluted_days", title: "Polluted days" }, { field: "days", title: "All days in this group" }] } },
      { mark: { type: "text", dy: -10 }, encoding: { text: { field: "text" } } },
    ],
  };
}

function hoursChart(rows) {
  const x = { field: "hour", type: "ordinal", title: "Hour of the day", axis: { labelAngle: 0, labelOverlap: true } };
  const seasons = ["Winter", "Summer"];
  return {
    description: `Average PM10 in every hour of the day at ${station} in ${year}`,
    data: { values: rows },
    layer: [
      { mark: { type: "line", strokeWidth: 2 },
        encoding: { x, y: { field: "avg_pm10", type: "quantitative", title: "Average PM10 (µg/m³)" },
          color: { field: "season", scale: { domain: seasons, range: [color("main"), color("accent")] } } } },
      mouseLine(x, { field: "season", title: "Average PM10 at hour", names: seasons }, "avg_pm10"),
    ],
  };
}

// ---------- Putting the page together ----------

function showYear() {
  const key = ofYear(ofStation(data.key_numbers))[0];
  const summary = ofStation(data.station_summary)[0];
  const ranking = ofYear(data.yearly_days).filter(row => row.status !== "too few days")
    .toSorted((a, b) => b.polluted_days - a.polluted_days);
  const months = ofYear(ofStation(data.monthly_days));
  const hours = ofYear(ofStation(data.hourly_pattern));
  const wind = ofStation(data.wind_effect);
  const allowed = data.facts[0].allowed_days;

  showMessage(key);
  showNumbers(key);
  showStreaks(summary);
  showTable();

  show("years-title", `${station}: ${summary.first_year_days} polluted days in ${summary.first_year}, `
    + `${summary.last_year_days} in ${summary.last_year}`);
  draw("years-chart", 300, yearsChart(summary));

  show("ranking-title", `Stations in ${year}`);
  const hidden = data.station_summary.map(row => row.station).filter(name => !ranking.some(row => row.station === name));
  show("ranking-note", `${ranking.filter(row => row.above_allowed).length} of ${ranking.length} stations are above the allowed ${allowed} days.`
    + (hidden.length ? ` Not shown, because of too few valid days: ${hidden.join(", ")}.` : ""));
  draw("ranking-chart", 200, rankingChart(ranking));

  show("months-title", `Months, ${station} ${year}`);
  const empty = MONTHS.filter((name, i) => !months.some(row => row.month === i + 1));
  show("months-note", empty.length ? `No valid data in: ${empty.join(", ")}.` : "");
  draw("months-chart", 200, monthsChart(months, key));

  show("wind-title", `${station}: ${wind[0].polluted_pct}% of calm winter days are polluted, ${wind[3].polluted_pct}% of windy ones`);
  draw("wind-chart", 200, windChart(wind));

  show("hours-title", `Hours, ${station} ${year}`);
  draw("hours-chart", 200, hoursChart(hours));
}

function showStation() {
  const rows = ofStation(data.key_numbers).toReversed();  // the newest year first
  const years = rows.map(row => row.year);
  if (!years.includes(year)) year = ofStation(data.station_summary)[0].last_year;
  find("year").innerHTML = years.map(value => `<option ${value === year ? "selected" : ""}>${value}</option>`).join("");
  showYear();
}

async function start() {
  // The charts measure their texts, so the font must be ready too. Without it they still work.
  await Promise.all([...FILES.map(loadFile), document.fonts.load("12px 'Source Sans 3'").catch(() => {})]);
  const names = data.station_summary.map(row => row.station);
  find("stations").innerHTML = radioButtons("station", Object.fromEntries(names.map(name => [name, name])), station);
  find("tables").innerHTML = radioButtons("table", TABLES, "yearly_days");

  find("stations").addEventListener("change", event => { station = event.target.value; showStation(); });
  find("year").addEventListener("change", event => { year = Number(event.target.value); showYear(); });
  find("tables").addEventListener("change", showTable);
  showFacts();
  showStation();
}

start().catch(error => {
  const message = find("message");
  message.hidden = false;
  message.classList.add("warning");
  message.textContent = `The page could not load its data. Please try again. (${error.message})`;
});
