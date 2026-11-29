-- Run this once in phpMyAdmin with the tipidtracker database selected.
ALTER TABLE accounts
  ADD COLUMN password_reset_token_hash CHAR(64) NULL,
  ADD COLUMN password_reset_expires_at DATETIME NULL;
