-- Every check must say 'ok'. If one fails, DuckDB stops here and the old results stay.
SELECT
    CASE
        WHEN (SELECT MAX(ABS(difference)) FROM official_check) <= 5 THEN 'ok'
        ELSE error('The numbers are too far from the official ones')
    END AS close_to_official,
    CASE
        WHEN (SELECT MAX(day) FROM days) > current_date - 30 THEN 'ok'
        ELSE error('There is no new data in the last 30 days')
    END AS has_new_data,
    CASE
        WHEN (SELECT SUM(polluted_days) FROM monthly_days)
           = (SELECT SUM(polluted_days) FROM yearly_days) THEN 'ok'
        ELSE error('Months and years do not add up')
    END AS months_add_up,
    CASE
        WHEN (SELECT SUM(days_in_a_row) FROM streaks)
           = (SELECT SUM(polluted_days) FROM yearly_days) THEN 'ok'
        ELSE error('Streaks and years do not add up')
    END AS streaks_add_up;
