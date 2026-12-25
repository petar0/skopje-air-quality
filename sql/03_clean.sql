-- Validity below 1 means that the instrument did not work.
-- Those hours hold fake values such as -999, so they must not enter the averages.
CREATE VIEW valid_rows AS
SELECT * FROM raw
WHERE Validity > 0 AND Value >= 0;

-- One value per station and hour. The primary key does not allow a second one.
-- DECIMAL is exact. With DOUBLE the averages could change a little from run to run.
CREATE TABLE measurements (
    station_code  TEXT          NOT NULL REFERENCES stations (station_code),
    measured_at   TIMESTAMP     NOT NULL,
    pm10          DECIMAL(9, 3) NOT NULL CHECK (pm10 >= 0),
    PRIMARY KEY (station_code, measured_at)
);

-- 'MK/SPO-MK0047A_00005_100' -> 'MK0047A'. Two instruments at the same hour become one average.
INSERT INTO measurements
SELECT
    regexp_extract(Samplingpoint, 'MK\d{4}A') AS station_code,
    Start                                     AS measured_at,
    AVG(Value)                                AS pm10
FROM valid_rows
GROUP BY station_code, measured_at;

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
