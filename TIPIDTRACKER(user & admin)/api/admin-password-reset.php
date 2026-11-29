<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
header('Content-Type: application/json; charset=utf-8');

function resetRespond(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data);
    exit;
}

function validNewPassword(string $password): bool
{
    return strlen($password) >= 6
        && strlen($password) <= 72
        && preg_match('/[A-Z]/', $password) === 1
        && preg_match('/[0-9]/', $password) === 1
        && strpbrk($password, '!@#$%^&*(),.?":{}|<>_-+=/[]~`') !== false;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    resetRespond(405, ['message' => 'Method not allowed.']);
}
$input = json_decode(file_get_contents('php://input'), true);
if (!is_array($input)) {
    resetRespond(400, ['message' => 'Invalid request body.']);
}
$action = $input['action'] ?? '';

try {
    $pdo = getDatabaseConnection();
    if ($action === 'request') {
        resetRespond(503, ['message' => 'Admin email reset is unavailable because email delivery is not configured. Create the admin account in phpMyAdmin or ask another admin for help.']);
    }

    $token = (string) ($input['token'] ?? '');
    if (!preg_match('/^[a-f0-9]{64}$/', $token)) {
        resetRespond(422, ['message' => 'This confirmation link is invalid or has expired.']);
    }
    $find = $pdo->prepare("SELECT id, email FROM accounts WHERE password_reset_token_hash = ? AND password_reset_expires_at > NOW() AND role = 'admin' AND status = 'active' LIMIT 1");
    $find->execute([hash('sha256', $token)]);
    $admin = $find->fetch();
    if (!$admin) {
        resetRespond(410, ['message' => 'This confirmation link is invalid or has expired. Please request another.']);
    }

    if ($action === 'validate') {
        resetRespond(200, ['email' => $admin['email']]);
    }
    if ($action !== 'reset') {
        resetRespond(422, ['message' => 'Unknown password reset action.']);
    }
    $password = (string) ($input['newPassword'] ?? '');
    if (!validNewPassword($password)) {
        resetRespond(422, ['message' => 'Password must have 6+ characters, an uppercase letter, a number, and a special character.']);
    }

    $update = $pdo->prepare('UPDATE accounts SET password_hash = ?, password_reset_token_hash = NULL, password_reset_expires_at = NULL WHERE id = ?');
    $update->execute([password_hash($password, PASSWORD_DEFAULT), $admin['id']]);
    resetRespond(200, ['message' => 'Password reset successfully. Redirecting to admin login...']);
} catch (PDOException $e) {
    error_log($e->getMessage());
    resetRespond(500, ['message' => 'Could not reset the password. Please try again.']);
}
