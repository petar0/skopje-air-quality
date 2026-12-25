-- Save every answer as a small CSV file. The page reads only these files.
COPY facts TO 'data/facts.csv';
COPY (FROM station_summary ORDER BY station)                     TO 'data/station_summary.csv';
COPY (FROM key_numbers     ORDER BY station, year)               TO 'data/key_numbers.csv';
COPY (FROM calendar        ORDER BY station, year)               TO 'data/calendar.csv';
COPY (FROM yearly_days     ORDER BY station, year)               TO 'data/yearly_days.csv';
COPY (FROM monthly_days    ORDER BY station, year, month)        TO 'data/monthly_days.csv';
COPY (FROM hourly_pattern  ORDER BY station, year, season, hour) TO 'data/hourly_pattern.csv';
COPY (FROM top_streaks     ORDER BY station, year, place)        TO 'data/top_streaks.csv';
COPY (FROM wind_effect     ORDER BY station, wind_group)         TO 'data/wind_effect.csv';
COPY (FROM official_check  ORDER BY station, year)               TO 'data/official_check.csv';
