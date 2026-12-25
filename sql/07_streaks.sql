-- Polluted days in a row ("gaps and islands").
-- For days in a row, the date and the row number both grow by 1,
-- so (date - row number) stays the same and marks one streak.
CREATE VIEW streaks AS
WITH polluted AS (
    SELECT
        station_code,
        day,
        day - ROW_NUMBER() OVER (PARTITION BY station_code ORDER BY day)::INTEGER AS streak_id
    FROM days
    WHERE is_polluted
)
SELECT
    st.station,
    MIN(p.day)    AS first_day,
    MAX(p.day)    AS last_day,
    COUNT(*)      AS days_in_a_row
FROM polluted AS p
JOIN stations AS st USING (station_code)
GROUP BY st.station, p.streak_id;
