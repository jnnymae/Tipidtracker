<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
header('Content-Type: application/json; charset=utf-8');
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_start();
}

function profileRespond(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data);
    exit;
}

$accountId = (int) ($_SESSION['account_id'] ?? 0);
if ($accountId < 1) {
    profileRespond(401, ['message' => 'Please log in again.']);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    profileRespond(405, ['message' => 'Method not allowed.']);
}
$input = json_decode(file_get_contents('php://input'), true);
if (!is_array($input)) {
    profileRespond(400, ['message' => 'Invalid request body.']);
}
$phone = trim((string) ($input['phoneNumber'] ?? ''));
$department = trim((string) ($input['department'] ?? ''));
$photo = $input['profilePhoto'] ?? null;
if (strlen($phone) > 30 || strlen($department) > 480) {
    profileRespond(422, ['message' => 'Phone number or department is too long.']);
}
if ($photo !== null && (!is_string($photo) || strlen($photo) > 8_000_000 || !preg_match('/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/', $photo))) {
    profileRespond(422, ['message' => 'The profile photo is invalid or too large.']);
}

try {
    $pdo = getDatabaseConnection();
    $stmt = $pdo->prepare("UPDATE accounts SET phone_number = ?, department = ?, profile_photo = ? WHERE id = ? AND role = 'user' AND status = 'active'");
    $stmt->execute([$phone, $department, $photo, $accountId]);
    profileRespond(200, ['message' => 'Profile saved to MySQL.']);
} catch (PDOException $e) {
    error_log($e->getMessage());
    profileRespond(500, ['message' => 'Could not save the profile. Please try again.']);
}
