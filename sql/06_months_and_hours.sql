-- Polluted days in every month.
CREATE VIEW monthly_days AS
SELECT
    st.station,
    YEAR(d.day)                              AS year,
    MONTH(d.day)                             AS month,
    COUNT(*)                                 AS valid_days,
    COUNT(*) FILTER (WHERE d.is_polluted)    AS polluted_days,
    ROUND(AVG(d.avg_pm10), 1)                AS avg_pm10
FROM days AS d
JOIN stations AS st USING (station_code)
GROUP BY st.station, YEAR(d.day), MONTH(d.day);

-- Average PM10 for every hour of the day, in winter and in summer.
CREATE VIEW hourly_pattern AS
WITH with_season AS (
    SELECT
        station_code,
        measured_at,
        pm10,
        CASE
            WHEN MONTH(measured_at) IN (11, 12, 1, 2) THEN 'Winter'
            WHEN MONTH(measured_at) IN (5, 6, 7, 8)   THEN 'Summer'
        END AS season
    FROM measurements
)
SELECT
    st.station,
    YEAR(w.measured_at)       AS year,
    w.season,
    HOUR(w.measured_at)       AS hour,
    ROUND(AVG(w.pm10), 1)     AS avg_pm10
FROM with_season AS w
JOIN stations AS st USING (station_code)
WHERE w.season IS NOT NULL
GROUP BY st.station, YEAR(w.measured_at), w.season, HOUR(w.measured_at);
