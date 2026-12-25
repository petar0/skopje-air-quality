-- Answers prepared for the page, so the page only has to show them.

-- The five longest streaks of every station and year.
-- A streak can start in December and end in January, so it can belong to two years.
CREATE VIEW top_streaks AS
WITH ranked AS (
    SELECT
        s.station,
        y.year,
        ROW_NUMBER() OVER (
            PARTITION BY s.station, y.year
            ORDER BY s.days_in_a_row DESC, s.first_day
        ) AS place,
        s.days_in_a_row,
        s.first_day,
        s.last_day
    FROM streaks AS s
    JOIN yearly_days AS y
        ON y.station = s.station
       AND y.year BETWEEN YEAR(s.first_day) AND YEAR(s.last_day)
)
SELECT * FROM ranked
WHERE place <= 5;

-- The most important numbers of every station and year.
CREATE VIEW key_numbers AS
WITH months AS (
    SELECT
        *,
        ROW_NUMBER() OVER (
            PARTITION BY station, year
            ORDER BY polluted_days DESC, month
        ) AS place
    FROM monthly_days
)
SELECT
    y.station,
    y.year,
    y.status,
    y.valid_days,
    y.last_day,
    y.polluted_days,
    c.change_from_last_year,
    ROUND(y.polluted_days / r.allowed_days, 1)    AS times_the_limit,
    m.month                                       AS worst_month,
    m.polluted_days                               AS worst_month_days,
    s.days_in_a_row                               AS longest_streak,
    s.first_day                                   AS streak_start
FROM yearly_days AS y
CROSS JOIN rules AS r
JOIN months AS m
    ON m.station = y.station AND m.year = y.year AND m.place = 1
LEFT JOIN yearly_ranking AS c
    ON c.station = y.station AND c.year = y.year
LEFT JOIN top_streaks AS s
    ON s.station = y.station AND s.year = y.year AND s.place = 1;

-- One row per station: the first and the last complete year, and the record streak.
CREATE VIEW station_summary AS
WITH complete_years AS (
    SELECT
        station,
        MIN(year)                       AS first_year,
        ARG_MIN(polluted_days, year)    AS first_year_days,
        MAX(year)                       AS last_year,
        ARG_MAX(polluted_days, year)    AS last_year_days
    FROM yearly_days
    WHERE status = 'complete'
    GROUP BY station
),
records AS (
    SELECT
        *,
        ROW_NUMBER() OVER (
            PARTITION BY station
            ORDER BY days_in_a_row DESC, first_day
        ) AS place
    FROM streaks
)
SELECT
    c.*,
    r.days_in_a_row    AS record_streak,
    r.first_day        AS record_start,
    r.last_day         AS record_end
FROM complete_years AS c
JOIN records AS r
    ON r.station = c.station AND r.place = 1;

-- All days of a year in one text, for example '63 41 - 118'. '-' is a day without enough data.
-- The averages are rounded up, so 50.1 stays above the limit.
CREATE VIEW calendar AS
WITH period AS (
    SELECT date_trunc('year', MIN(day)) AS first_day, MAX(day) AS last_day
    FROM days
),
all_days AS (
    SELECT
        st.station_code,
        st.station,
        UNNEST(generate_series(p.first_day, p.last_day, INTERVAL 1 DAY))::DATE AS day
    FROM stations AS st
    CROSS JOIN period AS p
)
SELECT
    a.station,
    YEAR(a.day) AS year,
    STRING_AGG(COALESCE(CEIL(d.avg_pm10)::INTEGER::TEXT, '-'), ' ' ORDER BY a.day) AS days
FROM all_days AS a
LEFT JOIN days AS d USING (station_code, day)
GROUP BY a.station, YEAR(a.day)
HAVING COUNT(d.day) > 0;

-- One row with the facts about the data.
CREATE VIEW facts AS
SELECT
    r.daily_limit,
    r.allowed_days,
    (SELECT COUNT(*) FROM stations)                                AS stations,
    (SELECT MIN(year) FROM yearly_days)                            AS first_year,
    (SELECT MAX(year) FROM yearly_days)                            AS last_year,
    (SELECT MAX(measured_at)::DATE FROM measurements)              AS newest_day,
    c.raw_rows,
    ROUND(100 * c.invalid_rows / c.raw_rows)::INTEGER              AS invalid_pct,
    c.duplicate_rows,
    (SELECT COUNT(*) FROM official_check)                          AS years_checked,
    (SELECT COUNT(*) FROM official_check WHERE difference = 0)     AS years_equal,
    (SELECT MAX(ABS(difference)) FROM official_check)              AS max_difference
FROM cleaning_report AS c
CROSS JOIN rules AS r;
