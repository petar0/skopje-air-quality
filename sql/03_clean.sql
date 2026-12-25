-- Validity below 1 means that the instrument did not work.
-- Those hours hold fake values such as -999, so they must not enter the averages.
-- 'MK/SPO-MK0047A_00005_100' -> station 'MK0047A', record '100'
CREATE VIEW valid_rows AS
SELECT
    regexp_extract(Samplingpoint, 'MK\d{4}A')    AS station_code,
    right(Samplingpoint, 3)                      AS record,
    Start                                        AS measured_at,
    Value                                        AS pm10
FROM raw
WHERE Validity > 0 AND Value >= 0;

-- Some stations send the same measurement twice, as two records. Before 2021 the copy
-- is one or two hours late, so using both would give wrong days.
-- We keep one record for every station and year: the lowest number that has data.
CREATE VIEW main_records AS
SELECT
    station_code,
    YEAR(measured_at)    AS year,
    MIN(record)          AS record
FROM valid_rows
GROUP BY station_code, YEAR(measured_at);

-- One value per station and hour. The primary key does not allow a second one.
-- DECIMAL is exact. With DOUBLE the averages could change a little from run to run.
CREATE TABLE measurements (
    station_code  TEXT          NOT NULL REFERENCES stations (station_code),
    measured_at   TIMESTAMP     NOT NULL,
    pm10          DECIMAL(9, 3) NOT NULL CHECK (pm10 >= 0),
    PRIMARY KEY (station_code, measured_at)
);

-- When a year is finished, the EEA can have it in both folders. AVG makes one row of it.
INSERT INTO measurements
SELECT
    v.station_code,
    v.measured_at,
    AVG(v.pm10)
FROM valid_rows AS v
JOIN main_records AS m
    ON m.station_code = v.station_code
   AND m.year = YEAR(v.measured_at)
   AND m.record = v.record
GROUP BY v.station_code, v.measured_at;

-- How many rows did the cleaning remove?
CREATE VIEW cleaning_report AS
WITH counts AS (
    SELECT
        (SELECT COUNT(*) FROM raw)          AS raw_rows,
        (SELECT COUNT(*) FROM valid_rows)   AS valid_rows,
        (SELECT COUNT(*) FROM measurements) AS clean_rows
)
SELECT
    raw_rows,
    raw_rows - valid_rows   AS invalid_rows,
    valid_rows - clean_rows AS duplicate_rows,
    clean_rows
FROM counts;
