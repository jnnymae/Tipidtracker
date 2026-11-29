-- Run this once in phpMyAdmin with the tipidtracker database selected.
ALTER TABLE accounts
  ADD COLUMN phone_number VARCHAR(30) NULL,
  ADD COLUMN department VARCHAR(120) NULL,
  ADD COLUMN profile_photo MEDIUMTEXT NULL;

ALTER TABLE budgets
  ADD COLUMN selected_period ENUM('daily', 'weekly', 'monthly') NOT NULL DEFAULT 'daily' AFTER period;

-- Existing accounts are assigned the period with the largest saved allowance.
UPDATE budgets AS b
JOIN (
  SELECT account_id,
         SUBSTRING_INDEX(
           GROUP_CONCAT(period ORDER BY allowance DESC, FIELD(period, 'daily', 'weekly', 'monthly')),
           ',', 1
         ) AS chosen_period
  FROM budgets
  GROUP BY account_id
) AS chosen ON chosen.account_id = b.account_id
SET b.selected_period = chosen.chosen_period;
