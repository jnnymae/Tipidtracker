<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
header('Content-Type: application/json; charset=utf-8');
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_start();
}

function respond(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(405, ['message' => 'Method not allowed.']);
}

$input = json_decode(file_get_contents('php://input'), true);
$email = strtolower(trim((string) ($input['email'] ?? '')));
$password = (string) ($input['password'] ?? '');

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') {
    respond(422, ['message' => 'Enter your email and password.']);
}

try {
    $pdo = getDatabaseConnection();
    $stmt = $pdo->prepare('SELECT id, full_name, email, password_hash, role, status FROM accounts WHERE email = :email LIMIT 1');
    $stmt->execute([':email' => $email]);
    $account = $stmt->fetch();

    if (!$account || !password_verify($password, $account['password_hash'])) {
        respond(401, ['message' => 'Incorrect email or password.']);
    }
    if ($account['role'] !== 'user') {
        respond(403, ['message' => 'This is an admin account. Check the email and password, then try again.']);
    }
    if ($account['status'] !== 'active') {
        respond(403, ['message' => 'This account has been suspended. Please contact an administrator.']);
    }

    session_regenerate_id(true);
    $_SESSION['account_id'] = (int) $account['id'];

    respond(200, ['user' => ['id' => (int) $account['id'], 'fullName' => $account['full_name'], 'email' => $account['email']]]);
} catch (PDOException $e) {
    error_log($e->getMessage());
    respond(500, ['message' => 'Could not log in right now. Please try again.']);
}
