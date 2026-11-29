-- Run once in phpMyAdmin if the old demo admin exists in the MySQL database.
DELETE FROM accounts
WHERE email = 'admin@tipidtracker.edu'
  AND role = 'admin';
