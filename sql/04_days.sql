-- The average of every day. A day counts only if it has enough valid hours.
CREATE TABLE days AS
SELECT
    m.station_code,
    m.measured_at::DATE            AS day,
    AVG(m.pm10)::DECIMAL(9, 3)     AS avg_pm10,
    COUNT(*)                       AS valid_hours,
    AVG(m.pm10) > r.daily_limit    AS is_polluted
FROM measurements AS m
CROSS JOIN rules AS r
GROUP BY m.station_code, m.measured_at::DATE, r.daily_limit, r.min_hours_per_day
HAVING COUNT(*) >= r.min_hours_per_day;
