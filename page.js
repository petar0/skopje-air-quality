// Shows the answers that SQL saved in the data folder. The counting is done in SQL, not here.
// The charts are HTML elements: SQL gives the numbers, and here they become a height or a color.

const TABLES = {
  yearly_days: "Years",
  monthly_days: "Months",
  hourly_pattern: "Hours",
  top_streaks: "Days in a row",
  wind_effect: "Wind",
  official_check: "Check with the Ministry",
};
const FILES = ["facts", "station_summary", "key_numbers", "calendar", ...Object.keys(TABLES)];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

const data = {};
let station = "Centar";
let year = null;

// ---------- Reading the CSV files ----------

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
const ofStation = rows => rows.filter(row => row.station === station);
const ofYear = rows => rows.filter(row => row.year === year);
const number = value => value.toLocaleString("en-US");
const days = count => `${count} ${count === 1 ? "day" : "days"}`;

// "2025-01-14" -> "14 January"
function shortDate(text) {
  const [, month, day] = text.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

// ---------- Title ----------

function showResult(key) {
  const polluted = `<b>${key.polluted_days} polluted ${key.polluted_days === 1 ? "day" : "days"}</b>`;
  find("result").innerHTML = {
    "complete": `${polluted} in ${station} in ${year}`,
    "in progress": `${polluted} in ${station} in ${year}, until ${shortDate(key.last_day)}`,
    "too few days": `<b>${days(key.valid_days)} of data</b> in ${station} in ${year}, too few for a result`,
  }[key.status];
}

// ---------- The two choices, which are also charts ----------

function showStations() {
  const allowed = data.facts[0].allowed_days;
  const rows = ofYear(data.yearly_days);
  const enough = rows.filter(row => row.status !== "too few days");
  const biggest = Math.max(...enough.map(row => row.polluted_days), allowed);
  find("stations").innerHTML = data.station_summary.map(({ station: name }) => {
    const row = rows.find(row => row.station === name);
    const counted = row && row.status !== "too few days";
    return `<button type="button" value="${name}" aria-pressed="${name === station}" class="${counted && !row.above_allowed ? "allowed" : ""}">
      ${name}<strong>${counted ? row.polluted_days : "–"}</strong>
      <small>${counted ? "polluted days" : row ? "too few data" : "no data"}</small>
      <i style="--size: ${counted ? 100 * row.polluted_days / biggest : 0}%"></i></button>`;
  }).join("");
  show("stations-text", `${enough.filter(row => row.above_allowed).length} of ${enough.length} stations were above ${allowed} days in ${year}.`);
}

function showYears(summary) {
  const facts = data.facts[0];
  const rows = ofStation(data.yearly_days);
  const biggest = Math.max(...rows.map(row => row.polluted_days));
  const all = Array.from({ length: facts.last_year - facts.first_year + 1 }, (_, i) => facts.first_year + i);
  find("years").style.setProperty("--limit", `${100 * facts.allowed_days / biggest}%`);
  find("years").innerHTML = all.map(value => {
    const row = rows.find(row => row.year === value);
    const counted = row && row.status !== "too few days";
    const names = [row?.status === "in progress" ? "running" : "", counted && !row.above_allowed ? "allowed" : ""].join(" ");
    return `<button type="button" value="${value}" aria-pressed="${value === year}" class="${names}" ${row ? "" : "disabled"}
      style="--size: ${counted ? 100 * row.polluted_days / biggest : 0}%">
      <b>${counted ? row.polluted_days : "–"}</b><i></i><span><em>${String(value).slice(0, 2)}</em>${String(value).slice(2)}</span></button>`;
  }).join("");
  show("years-text", `${station} had ${days(summary.first_year_days)} in ${summary.first_year} and ${summary.last_year_days} in ${summary.last_year}. `
    + `The dashed line is the allowed ${facts.allowed_days}.`);
}

// ---------- Calendar ----------

function showCalendar() {
  const values = ofYear(ofStation(data.calendar))[0].days.split(" ");
  const months = ofYear(ofStation(data.monthly_days));
  const color = value => {
    if (value === undefined || value === "-") return "empty";
    if (value <= 50) return "clean";
    return value <= 100 ? "level-1" : value <= 150 ? "level-2" : "level-3";
  };
  let next = 0;
  find("calendar").innerHTML = MONTHS.map((name, month) => {
    const length = new Date(year, month + 1, 0).getDate();
    const squares = Array.from({ length }, (_, day) => {
      const value = values[next++];
      return `<i class="${color(value)}" data-text="${day + 1} ${name}: ${value > 0 ? `${value} µg/m³` : "no data"}"></i>`;
    });
    const count = months.find(row => row.month === month + 1)?.polluted_days;
    return `<span>${name.slice(0, 3)}</span>${squares.join("")}<b>${count ?? ""}</b>`;
  }).join("");
  show("calendar-title", `Every day of ${year}, ${station}`);
  showDay();
}

function showDay(square) {
  show("day", square?.dataset.text ?? "Point at a day to see its number");
}

function showFacts(key) {
  const change = key.change_from_last_year;
  const compared = change === null ? "" : change === 0 ? `, same as in ${year - 1}`
    : `, ${Math.abs(change)} ${change > 0 ? "more" : "less"} than in ${year - 1}`;
  const box = (name, value, text) => `<div class="${name}"><strong>${value}</strong>${text}</div>`;
  find("facts").innerHTML =
    box(key.polluted_days > data.facts[0].allowed_days ? "above" : "", `${key.times_the_limit.toFixed(1)}×`, `the allowed ${data.facts[0].allowed_days} days${compared}`)
    + box("month", key.worst_month_days ? MONTHS[key.worst_month - 1] : "None", `worst month, ${days(key.worst_month_days)}`)
    + box("", days(key.longest_streak ?? 0), key.streak_start ? `in a row, from ${shortDate(key.streak_start)}` : "in a row");
  const message = find("message");
  message.hidden = key.status !== "too few days";
  message.textContent = `${station} has only ${key.valid_days} days with valid data in ${year}, so the real number of polluted days is probably higher.`;
}

// ---------- Wind and hours ----------

function showWind() {
  const rows = ofStation(data.wind_effect);
  const group = ({ polluted_pct: count }, text) => `
    <div><div class="dots">${'<i class="level-2"></i>'.repeat(count)}${'<i class="clean"></i>'.repeat(100 - count)}</div>
    <p><strong>${count}</strong> ${text}</p></div>`;
  find("wind").innerHTML = group(rows[0], "on the calmest days") + group(rows.at(-1), "on the windiest days");
  show("wind-text", `Polluted days out of 100 winter days since 2021, ${station}.`);
}

function showHours() {
  const rows = ofYear(ofStation(data.hourly_pattern));
  const biggest = Math.max(...rows.map(row => row.avg_pm10));
  const value = (season, hour) => rows.find(row => row.season === season && row.hour === hour)?.avg_pm10 ?? 0;
  find("hours").innerHTML = Array.from({ length: 24 }, (_, hour) => `
    <div title="${hour}:00, winter ${value("Winter", hour)} and summer ${value("Summer", hour)} µg/m³">
      <i class="winter" style="--size: ${100 * value("Winter", hour) / biggest}%"></i><i class="summer" style="--size: ${100 * value("Summer", hour) / biggest}%"></i>
      ${hour % 3 ? "" : `<span>${hour}</span>`}</div>`).join("");
  const worst = rows.filter(row => row.season === "Winter").toSorted((a, b) => b.avg_pm10 - a.avg_pm10)[0];
  show("hours-text", `Average PM10 by hour, ${station} ${year}.` + (worst ? ` In winter the worst hour was ${worst.hour}:00, with ${Math.round(worst.avg_pm10)} µg/m³.` : ""));
}

// ---------- Texts and tables ----------

function showAbout() {
  const facts = data.facts[0];
  const same = facts.years_equal === facts.years_checked;
  show("about-source", `${number(facts.raw_rows)} official hourly rows from ${facts.stations} stations. ${facts.invalid_pct}% were invalid and ${number(facts.duplicate_rows)} were copies `
    + `of the same measurement, so SQL leaves them out. It runs again every Monday. The newest measurement is from ${shortDate(facts.newest_day)} ${facts.newest_day.slice(0, 4)}.`);
  show("about-check", `${same ? "All" : `${facts.years_equal} of`} ${facts.years_checked} yearly counts are the same as the numbers of the Ministry of Environment.`);
}

function showTable() {
  const name = find("tables").value;
  const rows = ofStation(data[name]);
  const cells = (tag, values) => values.map(value => `<${tag}>${value ?? ""}</${tag}>`).join("");
  find("table").innerHTML = `<table><thead><tr>${cells("th", Object.keys(rows[0]).map(column => column.replaceAll("_", " ")))}</tr></thead>
    <tbody>${rows.map(row => `<tr>${cells("td", Object.values(row))}</tr>`).join("")}</tbody></table>`;
  find("download").href = `data/${name}.csv`;
}

// ---------- Putting the page together ----------

function showPage() {
  const summary = ofStation(data.station_summary)[0];
  if (!ofYear(ofStation(data.key_numbers)).length) year = summary.last_year;
  const key = ofYear(ofStation(data.key_numbers))[0];
  showResult(key);
  showStations();
  showYears(summary);
  showCalendar();
  showFacts(key);
  showWind();
  showHours();
  showTable();
}

async function start() {
  await Promise.all(FILES.map(loadFile));
  find("tables").innerHTML = Object.entries(TABLES).map(([value, text]) => `<option value="${value}">${text}</option>`).join("");
  showAbout();
  showPage();

  find("stations").addEventListener("click", event => {
    const button = event.target.closest("button");
    if (button) { station = button.value; showPage(); }
  });
  find("years").addEventListener("click", event => {
    const button = event.target.closest("button");
    if (button) { year = Number(button.value); showPage(); }
  });
  find("tables").addEventListener("change", showTable);
  find("calendar").addEventListener("pointerover", event => showDay(event.target.closest("i")));
  find("calendar").addEventListener("pointerleave", () => showDay());
}

start().catch(error => {
  find("result").textContent = `The page could not load its data. Please try again. (${error.message})`;
});
