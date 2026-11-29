<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/reset-email.php';
header('Content-Type: application/json; charset=utf-8');
if (session_status() !== PHP_SESSION_ACTIVE) session_start();

function emailSettingsRespond(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data);
    exit;
}

$adminId = (int) ($_SESSION['admin_account_id'] ?? 0);
if ($adminId < 1) emailSettingsRespond(401, ['message' => 'Please log in to the admin account again.']);

try {
    $pdo = getDatabaseConnection();
    $adminCheck = $pdo->prepare("SELECT id FROM accounts WHERE id = ? AND role = 'admin' AND status = 'active'");
    $adminCheck->execute([$adminId]);
    if (!$adminCheck->fetchColumn()) emailSettingsRespond(401, ['message' => 'Admin access is unavailable. Please log in again.']);

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        emailSettingsRespond(200, [
            'enabled' => resetEmailIsEnabled($pdo),
            'configured' => resetEmailIsConfigured() && function_exists('curl_init'),
        ]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') emailSettingsRespond(405, ['message' => 'Method not allowed.']);

    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input) || !is_bool($input['enabled'] ?? null)) {
        emailSettingsRespond(422, ['message' => 'Choose whether password reset email delivery should be enabled.']);
    }
    $enabled = $input['enabled'];
    if ($enabled && (!resetEmailIsConfigured() || !function_exists('curl_init'))) {
        emailSettingsRespond(503, ['message' => 'Set RESEND_API_KEY and RESEND_FROM_EMAIL on the server and enable PHP cURL before turning email delivery on.']);
    }

    $save = $pdo->prepare("INSERT INTO app_settings (setting_key, setting_value) VALUES ('password_reset_email_enabled', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)");
    $save->execute([$enabled ? '1' : '0']);
    emailSettingsRespond(200, ['enabled' => $enabled, 'configured' => resetEmailIsConfigured() && function_exists('curl_init')]);
} catch (PDOException $e) {
    error_log($e->getMessage());
    emailSettingsRespond(500, ['message' => 'Could not load or save email settings. Run the password reset email settings migration first.']);
}
