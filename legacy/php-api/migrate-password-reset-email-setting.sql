-- Run once in phpMyAdmin with the tipidtracker database selected.
CREATE TABLE IF NOT EXISTS app_settings (
  setting_key VARCHAR(100) NOT NULL PRIMARY KEY,
  setting_value VARCHAR(255) NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT INTO app_settings (setting_key, setting_value)
VALUES ('password_reset_email_enabled', '0')
ON DUPLICATE KEY UPDATE setting_key = VALUES(setting_key);
