<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/reset-email.php';
header('Content-Type: application/json; charset=utf-8');

function userResetRespond(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data);
    exit;
}

function userResetPasswordIsValid(string $password): bool
{
    return strlen($password) >= 6
        && strlen($password) <= 72
        && preg_match('/[A-Z]/', $password) === 1
        && preg_match('/[0-9]/', $password) === 1
        && strpbrk($password, '!@#$%^&*(),.?":{}|<>_-+=/[]~`') !== false;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    userResetRespond(405, ['message' => 'Method not allowed.']);
}
$input = json_decode(file_get_contents('php://input'), true);
if (!is_array($input)) {
    userResetRespond(400, ['message' => 'Invalid request body.']);
}
$action = $input['action'] ?? '';

try {
    $pdo = getDatabaseConnection();
    if ($action === 'request') {
        if (!resetEmailIsEnabled($pdo) || !resetEmailIsConfigured() || !function_exists('curl_init')) {
            userResetRespond(503, ['message' => 'Password reset email is unavailable. Ask the administrator to configure and enable email delivery.']);
        }
        $email = strtolower(trim((string) ($input['email'] ?? '')));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            userResetRespond(422, ['message' => 'Enter a valid email address.']);
        }
        $find = $pdo->prepare("SELECT id, full_name FROM accounts WHERE email = ? AND role = 'user' AND status = 'active'");
        $find->execute([$email]);
        $account = $find->fetch();
        if (!$account) userResetRespond(200, ['message' => 'If that active account exists, a password reset email has been sent.']);
        $token = bin2hex(random_bytes(32));
        $save = $pdo->prepare('UPDATE accounts SET password_reset_token_hash = ?, password_reset_expires_at = DATE_ADD(NOW(), INTERVAL 30 MINUTE) WHERE id = ?');
        $save->execute([hash('sha256', $token), $account['id']]);
        $url = resetEmailPageUrl('/TipidTracker%20(user)/forgot%20pass.html', $token);
        if (!sendPasswordResetEmail($email, (string) $account['full_name'], $url)) {
            $clear = $pdo->prepare('UPDATE accounts SET password_reset_token_hash = NULL, password_reset_expires_at = NULL WHERE id = ?');
            $clear->execute([$account['id']]);
            userResetRespond(502, ['message' => 'Could not send the reset email. Check Resend configuration and try again.']);
        }
        userResetRespond(200, ['message' => 'If that active account exists, a password reset email has been sent.']);
    }

    $token = (string) ($input['token'] ?? '');
    if (!preg_match('/^[a-f0-9]{64}$/', $token)) {
        userResetRespond(422, ['message' => 'This confirmation link is invalid or has expired.']);
    }
    $find = $pdo->prepare("SELECT id, email FROM accounts WHERE password_reset_token_hash = ? AND password_reset_expires_at > NOW() AND role = 'user' AND status = 'active' LIMIT 1");
    $find->execute([hash('sha256', $token)]);
    $account = $find->fetch();
    if (!$account) {
        userResetRespond(410, ['message' => 'This confirmation link is invalid or has expired. Please request another.']);
    }
    if ($action === 'validate') {
        userResetRespond(200, ['email' => $account['email']]);
    }
    if ($action !== 'reset') {
        userResetRespond(422, ['message' => 'Unknown password reset action.']);
    }

    $password = (string) ($input['newPassword'] ?? '');
    if (!userResetPasswordIsValid($password)) {
        userResetRespond(422, ['message' => 'Password must have 6+ characters, an uppercase letter, a number, and a special character.']);
    }
    $update = $pdo->prepare('UPDATE accounts SET password_hash = ?, password_reset_token_hash = NULL, password_reset_expires_at = NULL WHERE id = ?');
    $update->execute([password_hash($password, PASSWORD_DEFAULT), $account['id']]);
    userResetRespond(200, ['message' => 'Password reset successfully. Redirecting to login...']);
} catch (PDOException $e) {
    error_log($e->getMessage());
    userResetRespond(500, ['message' => 'Could not reset the password. Please try again.']);
}
