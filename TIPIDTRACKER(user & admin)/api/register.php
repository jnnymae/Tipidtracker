<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
header('Content-Type: application/json; charset=utf-8');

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
$fullName = trim((string) ($input['fullName'] ?? ''));
$email = strtolower(trim((string) ($input['email'] ?? '')));
$password = (string) ($input['password'] ?? '');

if ($fullName === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') {
    respond(422, ['message' => 'Please provide a valid name, email, and password.']);
}
if (!preg_match('/(?:^|\.)edu(?:\.ph)?$/i', substr(strrchr($email, '@') ?: '', 1))) {
    respond(422, ['message' => 'Please use a school email ending in .edu or .edu.ph.']);
}
if (mb_strlen($fullName) > 120 || strlen($password) > 72) {
    respond(422, ['message' => 'Name or password is too long.']);
}

try {
    $pdo = getDatabaseConnection();
    $stmt = $pdo->prepare('INSERT INTO accounts (full_name, email, password_hash, role, status) VALUES (:name, :email, :hash, \'user\', \'active\')');
    $stmt->execute([
        ':name' => $fullName,
        ':email' => $email,
        ':hash' => password_hash($password, PASSWORD_DEFAULT),
    ]);
    respond(201, ['message' => 'Registration successful.']);
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        respond(409, ['message' => 'This email is already registered. Please log in instead.']);
    }
    error_log($e->getMessage());
    respond(500, ['message' => 'Could not create the account. Please try again.']);
}
