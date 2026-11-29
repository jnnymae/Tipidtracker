<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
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
        $email = strtolower(trim((string) ($input['email'] ?? '')));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            userResetRespond(422, ['message' => 'Enter a valid email address.']);
        }
        $find = $pdo->prepare("SELECT id FROM accounts WHERE email = ? AND role = 'user' AND status = 'active'");
        $find->execute([$email]);
        $accountId = $find->fetchColumn();
        if (!$accountId) {
            userResetRespond(404, ['message' => 'No active user account was found for this email.']);
        }
        $token = bin2hex(random_bytes(32));
        $save = $pdo->prepare('UPDATE accounts SET password_reset_token_hash = ?, password_reset_expires_at = DATE_ADD(NOW(), INTERVAL 30 MINUTE) WHERE id = ?');
        $save->execute([hash('sha256', $token), $accountId]);
        userResetRespond(200, [
            'message' => 'Demo confirmation link created. Open the link below to continue.',
            'token' => $token,
        ]);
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
