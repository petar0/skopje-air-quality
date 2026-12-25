-- DuckDB can read files straight from the internet, so SQL does the download too.

-- Hourly PM10 from the European Environment Agency (EEA), for the six stations.
-- 00005 means PM10. 100, 101 and 102 are different instruments at the same station.
SET VARIABLE finished_years = [
    'MK0030A_00005_100', 'MK0030A_00005_101', 'MK0030A_00005_102',
    'MK0031A_00005_100', 'MK0031A_00005_101', 'MK0031A_00005_102',
    'MK0043A_00005_100', 'MK0043A_00005_101',
    'MK0045A_00005_100', 'MK0045A_00005_101',
    'MK0047A_00005_100',
    'MK0048A_00005_100'
];
SET VARIABLE current_year = [
    'MK0030A_00005_100', 'MK0031A_00005_100', 'MK0043A_00005_100',
    'MK0045A_00005_100', 'MK0047A_00005_100', 'MK0048A_00005_100'
];
SET VARIABLE eea = 'https://eeadmz1batchservice02.blob.core.windows.net/';

CREATE TABLE raw AS
SELECT Samplingpoint, Start, Value, Validity
FROM read_parquet(
    [getvariable('eea') || 'airquality-p-e1a/MK/SPO-' || name || '.parquet'
        FOR name IN getvariable('finished_years')]
    || [getvariable('eea') || 'airquality-p/MK/SPO-' || name || '.parquet'
        FOR name IN getvariable('current_year')]
);

-- Average wind of every day in Skopje, from the Open-Meteo weather model.
-- The newest days are not ready yet, so we stop three days ago.
SET VARIABLE weather_url =
    'https://archive-api.open-meteo.com/v1/archive?latitude=41.9981&longitude=21.4254'
    || '&start_date=2021-01-01&end_date=' || (current_date - 3)
    || '&daily=wind_speed_10m_mean&timezone=Europe/Skopje&format=csv';

CREATE TABLE weather AS
SELECT "time" AS day, "wind_speed_10m_mean (km/h)" AS wind_kmh
FROM read_csv(getvariable('weather_url'), skip = 3);
