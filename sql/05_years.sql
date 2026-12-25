-- Polluted days per station and year, compared with the allowed number of days.
CREATE VIEW yearly_days AS
WITH per_year AS (
    SELECT
        station_code,
        YEAR(day)                              AS year,
        COUNT(*)                               AS valid_days,
        COUNT(*) FILTER (WHERE is_polluted)    AS polluted_days,
        AVG(avg_pm10)                          AS avg_pm10,
        MAX(day)                               AS last_day
    FROM days
    GROUP BY station_code, YEAR(day)
),
with_coverage AS (
    SELECT
        *,
        -- The difference between two 1 Januaries is 365 or 366 days.
        valid_days / (make_date(year + 1, 1, 1) - make_date(year, 1, 1)) AS coverage
    FROM per_year
),
newest AS (
    SELECT MAX(day) AS day FROM days
)
SELECT
    st.station,
    c.year,
    c.valid_days,
    c.polluted_days,
    ROUND(c.avg_pm10, 1)                AS avg_pm10,
    ROUND(100 * c.coverage)::INTEGER    AS coverage_pct,
    c.polluted_days > r.allowed_days    AS above_allowed,
    CASE
        WHEN newest.day < make_date(c.year, 12, 31) THEN 'in progress'
        WHEN c.coverage < r.min_year_coverage       THEN 'too few days'
        ELSE 'complete'
    END                                 AS status,
    c.last_day
FROM with_coverage AS c
JOIN stations AS st USING (station_code)
CROSS JOIN rules AS r
CROSS JOIN newest;

-- Rank of each station and change from the year before. Only complete years count.
CREATE VIEW yearly_ranking AS
SELECT
    station,
    year,
    polluted_days,
    RANK() OVER (PARTITION BY year ORDER BY polluted_days DESC) AS rank_in_year,
    -- LAG gives the previous row, so we check that it is really the previous year.
    CASE
        WHEN LAG(year) OVER by_station = year - 1
        THEN polluted_days - LAG(polluted_days) OVER by_station
    END AS change_from_last_year
FROM yearly_days
WHERE status = 'complete'
WINDOW by_station AS (PARTITION BY station ORDER BY year);

-- Our yearly count next to the count published by the Ministry of Environment.
CREATE VIEW official_check AS
SELECT
    st.station,
    o.year,
    y.polluted_days                      AS our_days,
    o.polluted_days                      AS official_days,
    y.polluted_days - o.polluted_days    AS difference
FROM official_days AS o
JOIN stations AS st USING (station_code)
JOIN yearly_days AS y
    ON y.station = st.station
   AND y.year = o.year;
