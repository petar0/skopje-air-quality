-- Are calm days more polluted? The winter days since 2021 of every station
-- are sorted by wind and split into four groups of the same size.
CREATE VIEW wind_effect AS
WITH winter_days AS (
    SELECT
        d.station_code,
        d.is_polluted,
        w.wind_kmh,
        -- Many days have the same wind. Sorting also by day gives the same groups every time.
        NTILE(4) OVER (PARTITION BY d.station_code ORDER BY w.wind_kmh, d.day) AS wind_group
    FROM days AS d
    JOIN weather AS w USING (day)
    WHERE MONTH(d.day) IN (11, 12, 1, 2)
)
SELECT
    st.station,
    w.wind_group,
    MIN(w.wind_kmh)                                  AS from_kmh,
    MAX(w.wind_kmh)                                  AS to_kmh,
    COUNT(*)                                         AS days,
    COUNT(*) FILTER (WHERE w.is_polluted)            AS polluted_days,
    ROUND(100 * AVG(w.is_polluted::INTEGER))::INTEGER AS polluted_pct
FROM winter_days AS w
JOIN stations AS st USING (station_code)
GROUP BY st.station, w.wind_group;
