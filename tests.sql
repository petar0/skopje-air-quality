-- Tests: small made-up data with known answers goes through the same SQL files.
-- Run them from this folder with: duckdb -f tests.sql
.read sql/01_rules.sql

-- The same columns as in the files of the European Environment Agency.
CREATE TABLE raw (Samplingpoint TEXT, Start TIMESTAMP, Value DOUBLE, Validity INTEGER);

-- 2022 is a whole year: 35 polluted days in Centar and 36 in Karposh.
INSERT INTO raw
SELECT
    'MK/SPO-' || station_code || '_00005_100',
    day + INTERVAL (hour) HOUR,
    CASE WHEN day < DATE '2022-01-01' + polluted_days THEN 80 ELSE 20 END,
    1
FROM (VALUES ('MK0047A', 35), ('MK0048A', 36)) AS plan (station_code, polluted_days)
CROSS JOIN range(DATE '2022-01-01', DATE '2023-01-01', INTERVAL 1 DAY) AS calendar (day)
CROSS JOIN range(24) AS clock (hour);

-- 2023 has only a few days, all in Centar.
INSERT INTO raw
SELECT 'MK/SPO-MK0047A_00005_100', day + INTERVAL (hour) HOUR, pm10, 1
FROM (VALUES
    (DATE '2023-01-01', 80.0, 24),
    (DATE '2023-01-02', 80.0, 18),  -- just enough hours
    (DATE '2023-01-03', 80.0, 17),  -- too few hours, so this day does not count
    (DATE '2023-01-04', 50.0, 24),  -- exactly 50 is not above the limit
    (DATE '2023-01-05', 50.1, 24)
) AS plan (day, pm10, hours)
CROSS JOIN range(24) AS clock (hour)
WHERE hour < hours;

INSERT INTO raw VALUES
    ('MK/SPO-MK0047A_00005_100', '2023-02-01 12:00', 40, 1),
    ('MK/SPO-MK0047A_00005_101', '2023-02-01 12:00', 60, 1),     -- a late copy, so it does not count
    ('MK/SPO-MK0048A_00005_101', '2023-02-01 12:00', 30, 1),     -- here 101 is the only record
    ('MK/SPO-MK0047A_00005_100', '2023-02-01 13:00', -999, -1),  -- the instrument did not work
    ('MK/SPO-MK0047A_00005_100', '2023-02-01 14:00', 75, -1),    -- looks normal, but it is invalid
    ('MK/SPO-MK0047A_00005_100', '2023-02-01 15:00', -5, 1);     -- valid, but impossible

-- The page needs the table with the wind, the tests do not.
CREATE TABLE weather (day DATE, wind_kmh DOUBLE);

.read sql/03_clean.sql
.read sql/04_days.sql
.read sql/05_years.sql
.read sql/06_months_and_hours.sql
.read sql/07_streaks.sql
.read sql/08_wind.sql
.read sql/09_page.sql

-- Every test must say 'ok'.
SELECT
    CASE
        WHEN (SELECT LIST(pm10 ORDER BY station_code) FROM measurements WHERE measured_at >= '2023-02-01')
           = [40, 30] THEN 'ok'
        ELSE error('Invalid hours and copies must be removed')
    END AS cleaning,
    CASE
        WHEN (SELECT LIST(day ORDER BY day) FROM days WHERE day >= '2023-01-01')
           = [DATE '2023-01-01', DATE '2023-01-02', DATE '2023-01-04', DATE '2023-01-05'] THEN 'ok'
        ELSE error('A day must have at least 18 valid hours')
    END AS enough_hours,
    CASE
        WHEN (SELECT LIST(is_polluted ORDER BY day) FROM days WHERE day >= '2023-01-04') = [false, true] THEN 'ok'
        ELSE error('Exactly 50 must not count as polluted')
    END AS daily_limit,
    CASE
        WHEN (SELECT LIST(above_allowed ORDER BY station) FROM yearly_days WHERE year = 2022) = [false, true] THEN 'ok'
        ELSE error('35 polluted days are allowed and 36 are not')
    END AS allowed_days,
    CASE
        WHEN (SELECT LIST(status ORDER BY year) FROM yearly_days WHERE station = 'Centar')
           = ['complete', 'in progress'] THEN 'ok'
        ELSE error('Only a finished year with enough days is complete')
    END AS year_status,
    CASE
        WHEN (SELECT LIST(days_in_a_row ORDER BY first_day) FROM streaks WHERE station = 'Centar')
           = [35, 2, 1] THEN 'ok'
        ELSE error('A streak must stop at a clean or a missing day')
    END AS streaks,
    CASE
        WHEN (SELECT days FROM calendar WHERE station = 'Centar' AND year = 2023) = '80 80 - 50 51'
         AND (SELECT len(string_split(days, ' ')) FROM calendar WHERE station = 'Karposh' AND year = 2022) = 365 THEN 'ok'
        ELSE error('The calendar must have every day, also the ones without data')
    END AS calendar;
