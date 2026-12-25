-- The counting rules, in one row. Change a number here and everything is counted again.
CREATE TABLE rules AS
SELECT
    50   AS daily_limit,        -- EU daily limit for PM10, in µg/m³
    35   AS allowed_days,       -- days per year that may be above the limit
    18   AS min_hours_per_day,  -- a day counts with at least 75% of its 24 hours
    0.75 AS min_year_coverage;  -- a year is compared with at least 75% of its days

CREATE TABLE stations (
    station_code  TEXT PRIMARY KEY,
    station       TEXT NOT NULL UNIQUE
);

INSERT INTO stations VALUES
    ('MK0030A', 'Gazi Baba'),
    ('MK0031A', 'Lisice'),
    ('MK0043A', 'Rektorat'),
    ('MK0045A', 'Miladinovci'),
    ('MK0047A', 'Centar'),
    ('MK0048A', 'Karposh');

-- Yearly numbers published by the Ministry of Environment. We use them as a check.
CREATE TABLE official_days AS
SELECT * FROM read_csv('data/official_days.csv');
