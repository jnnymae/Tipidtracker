<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
header('Content-Type: application/json; charset=utf-8');
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_start();
}

function adminLoginRespond(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    adminLoginRespond(405, ['message' => 'Method not allowed.']);
}
$input = json_decode(file_get_contents('php://input'), true);
$email = strtolower(trim((string) ($input['email'] ?? '')));
$password = (string) ($input['password'] ?? '');
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') {
    adminLoginRespond(422, ['message' => 'Enter your admin email and password.']);
}

try {
    $pdo = getDatabaseConnection();
    $stmt = $pdo->prepare('SELECT id, full_name, email, password_hash, status FROM accounts WHERE email = :email AND role = \'admin\' LIMIT 1');
    $stmt->execute([':email' => $email]);
    $admin = $stmt->fetch();
    // Preserve the demo admin already supplied by the original app, but store
    // it as a real, hashed account the first time it is used.
    if (!$admin && $email === 'admin@tipidtracker.edu' && $password === 'Admin123!') {
        $adminCount = (int) $pdo->query("SELECT COUNT(*) FROM accounts WHERE role = 'admin'")->fetchColumn();
        if ($adminCount === 0) {
            $create = $pdo->prepare("INSERT INTO accounts (full_name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')");
            $create->execute(['TipidTracker Admin', $email, password_hash($password, PASSWORD_DEFAULT)]);
            $stmt->execute([':email' => $email]);
            $admin = $stmt->fetch();
        }
    }
    if (!$admin || !password_verify($password, $admin['password_hash'])) {
        adminLoginRespond(401, ['message' => 'Incorrect admin email or password. Ensure your admin account exists in the accounts table.']);
    }
    if ($admin['status'] !== 'active') {
        adminLoginRespond(403, ['message' => 'This admin account is inactive.']);
    }
    session_regenerate_id(true);
    $_SESSION['admin_account_id'] = (int) $admin['id'];
    adminLoginRespond(200, ['admin' => ['email' => $admin['email'], 'fullName' => $admin['full_name']]]);
} catch (PDOException $e) {
    error_log($e->getMessage());
    adminLoginRespond(500, ['message' => 'Could not log in to the admin account.']);
}
