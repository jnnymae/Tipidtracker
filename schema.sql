-- TipidTracker D1 schema.
--
-- The Worker in worker.js creates these tables automatically on the first API
-- request. This file mirrors that definition so the schema can also be applied
-- by hand (for example: npx wrangler d1 execute tipidtracker-db --local --file=schema.sql).
--
-- Money-ish columns are stored as TEXT because the API returns the exact value
-- strings the browser stored, the same way the PHP endpoints returned MySQL
-- DECIMAL values as strings. Timestamps use SQLite's datetime() format, so the
-- original substr(created_at, 1, 10) date handling still produces YYYY-MM-DD.

CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  phone_number TEXT,
  department TEXT,
  profile_photo TEXT,
  password_reset_token_hash TEXT,
  password_reset_expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_accounts_role ON accounts (role, status);

CREATE TABLE IF NOT EXISTS budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  period TEXT NOT NULL CHECK (period IN ('daily', 'weekly', 'monthly')),
  selected_period TEXT NOT NULL DEFAULT 'daily' CHECK (selected_period IN ('daily', 'weekly', 'monthly')),
  allowance TEXT NOT NULL DEFAULT '0',
  period_start TEXT NOT NULL DEFAULT '',
  period_end TEXT NOT NULL DEFAULT '',
  UNIQUE (account_id, period)
);

CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  description TEXT NOT NULL DEFAULT '',
  amount TEXT NOT NULL DEFAULT '0',
  category TEXT NOT NULL DEFAULT '',
  expense_date TEXT,
  note TEXT
);
CREATE INDEX IF NOT EXISTS idx_expenses_account ON expenses (account_id, expense_date);

CREATE TABLE IF NOT EXISTS savings_goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '',
  target_amount TEXT NOT NULL DEFAULT '0',
  saved_amount TEXT NOT NULL DEFAULT '0',
  goal_date TEXT,
  description TEXT,
  image_path TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_savings_goals_account ON savings_goals (account_id);

CREATE TABLE IF NOT EXISTS savings_contributions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_id INTEGER NOT NULL REFERENCES savings_goals (id) ON DELETE CASCADE,
  amount TEXT NOT NULL DEFAULT '0',
  contributed_on TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_savings_contributions_goal ON savings_contributions (goal_id);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  account_id INTEGER REFERENCES accounts (id) ON DELETE CASCADE,
  admin_account_id INTEGER REFERENCES accounts (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at);
