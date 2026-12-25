-- The whole analysis: download, clean, count, check and save.
-- Run it from this folder with: duckdb -f run.sql
.read sql/01_rules.sql
.read sql/02_download.sql
.read sql/03_clean.sql
.read sql/04_days.sql
.read sql/05_years.sql
.read sql/06_months_and_hours.sql
.read sql/07_streaks.sql
.read sql/08_wind.sql
.read sql/09_page.sql
.read sql/10_checks.sql
.read sql/11_export.sql
SELECT * FROM cleaning_report;
