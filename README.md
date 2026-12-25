# Skopje Air Quality

How many days a year is the air in Skopje above the EU limit? This project answers with **SQL**: DuckDB downloads one million official hourly measurements, cleans them, counts the polluted days and checks the result.

**Live page: [petar0.github.io/skopje-air-quality](https://petar0.github.io/skopje-air-quality/)**

[![The page](docs/page.jpg)](https://petar0.github.io/skopje-air-quality/)

## The problem

EU rules allow at most 35 days a year with an average PM10 above 50 µg/m³. The raw data cannot answer this directly: it is split into 18 files, one fifth of the hours are invalid, and some stations sent the same measurement twice, the second time one or two hours late.

## Results

Data until 25 December 2026. The live page has newer numbers.

- **All six stations broke the rule in 2025.** Lisice had 104 polluted days and Centar had 101, while 35 are allowed.
- **Centar improved, then stopped improving.** It went from 170 polluted days in 2013 to 92 in 2019. Since then it has stayed between 86 and 118.
- **The problem is in winter.** From 2021 to 2025, more than half of the days in December, January and February were polluted. From April to September it was 7% or less.
- **Calm days are worse.** Since 2021, 64% of the calmest winter days were polluted, but only 36% of the windiest ones.
- **The longest streak was 39 polluted days in a row**, in Centar, from 8 December 2013 to 15 January 2014.

**Check:** all 58 yearly counts are equal to the official numbers of the Ministry of Environment.

## How it works

```
official files on the internet  ->  SQL in DuckDB  ->  small CSV files  ->  web page
```

| SQL file | What it does | SQL used |
|---|---|---|
| `01_rules.sql` | The counting rules and the stations | `CREATE TABLE`, `INSERT` |
| `02_download.sql` | Reads the air and wind data straight from the internet | `read_parquet`, `read_csv` |
| `03_clean.sql` | Removes invalid hours and copies of the same measurement | `JOIN`, `MIN`, primary and foreign key, `CHECK` |
| `04_days.sql` | What was the average of each day? | `GROUP BY`, `HAVING` |
| `05_years.sql` | How many polluted days a year? Is it better than last year? | CTE, `FILTER`, `CASE`, `RANK`, `LAG` |
| `06_months_and_hours.sql` | Which months and hours are the worst? | `CASE`, `GROUP BY`, `JOIN` |
| `07_streaks.sql` | How many polluted days in a row? | `ROW_NUMBER`, gaps and islands |
| `08_wind.sql` | Are calm days more polluted? | `JOIN` with weather data, `NTILE` |
| `09_page.sql` | The answers that the page shows, and a calendar with every day | first row of each group with `ROW_NUMBER`, `STRING_AGG` |
| `10_checks.sql` | Stops everything if a number looks wrong | subqueries, `CASE` |
| `11_export.sql` | Saves the answers in `data/` | `COPY` |

The page (`index.html`, `style.css`, `page.js`) only shows the CSV files. It does not count anything. There is no chart library: the charts are HTML elements with a height or a color from the data.

Every Monday GitHub Actions runs the SQL with new data and publishes the page again. If a test or a check fails, the old page stays.

## How to run it

You only need [DuckDB](https://duckdb.org/docs/installation/), a free program without a server or a password. On Windows:

```
winget install DuckDB.cli
```

Then open a terminal in this folder:

```
duckdb -f tests.sql      tests with small made-up data
duckdb -f run.sql        the whole analysis, about 10 seconds
duckdb -init run.sql     the same, and then you can write your own queries
```

To see the page on your computer, open the folder with any local web server, for example the Live Server extension in VS Code.

## Data

| Source | Used for |
|---|---|
| [European Environment Agency](https://www.eea.europa.eu/en/datahub/datahubitem-view/778ef9f5-6293-4846-badd-56a29c70880d), CC BY | Hourly PM10 since 2013 |
| [Open-Meteo](https://open-meteo.com/en/docs/historical-weather-api), CC BY 4.0 | Average wind of every day, from a weather model |
| [Ministry of Environment, North Macedonia](https://air.moepp.gov.mk/Pages/DataAnalysis) | Official yearly counts, copied on 23 December 2026 into `data/official_days.csv` |

## Rules and limits

- A day counts only with at least 18 valid hours out of 24.
- A year is compared only when it is finished and at least 75% of its days are valid. Without this rule, Lisice in 2019 would look like the cleanest year, but it has only 14 valid days.
- The wind is one value for the whole city from a weather model, not a measurement at each station.
- In summer, the hours of Centar and Karposh can be one hour ahead, because only these two stations follow summer time. Daily counts still match the official ones.
- The project covers only PM10.
