<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
header('Content-Type: application/json; charset=utf-8');
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_start();
}

function passwordRespond(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    passwordRespond(405, ['message' => 'Method not allowed.']);
}
$adminId = (int) ($_SESSION['admin_account_id'] ?? 0);
if ($adminId < 1) {
    passwordRespond(401, ['message' => 'Please log in to the admin account again.']);
}
$input = json_decode(file_get_contents('php://input'), true);
$currentPassword = (string) ($input['currentPassword'] ?? '');
$newPassword = (string) ($input['newPassword'] ?? '');
if ($currentPassword === '' || strlen($newPassword) < 6 || strlen($newPassword) > 72
    || !preg_match('/[A-Z]/', $newPassword)
    || !preg_match('/[0-9]/', $newPassword)
    || strpbrk($newPassword, '!@#$%^&*(),.?":{}|<>_-+=/[]~`') === false) {
    passwordRespond(422, ['message' => 'New password must have 6+ characters, an uppercase letter, a number, and a special character.']);
}

try {
    $pdo = getDatabaseConnection();
    $stmt = $pdo->prepare("SELECT password_hash FROM accounts WHERE id = ? AND role = 'admin' AND status = 'active'");
    $stmt->execute([$adminId]);
    $account = $stmt->fetch();
    if (!$account || !password_verify($currentPassword, $account['password_hash'])) {
        passwordRespond(401, ['message' => 'Current password is incorrect.']);
    }
    if (password_verify($newPassword, $account['password_hash'])) {
        passwordRespond(422, ['message' => 'Choose a password different from your current one.']);
    }
    $update = $pdo->prepare('UPDATE accounts SET password_hash = ? WHERE id = ?');
    $update->execute([password_hash($newPassword, PASSWORD_DEFAULT), $adminId]);
    passwordRespond(200, ['message' => 'Password changed successfully.']);
} catch (PDOException $e) {
    error_log($e->getMessage());
    passwordRespond(500, ['message' => 'Could not change the password. Please try again.']);
}
