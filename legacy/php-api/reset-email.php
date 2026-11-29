<?php
declare(strict_types=1);

function resetEmailIsConfigured(): bool
{
    return trim((string) getenv('RESEND_API_KEY')) !== ''
        && filter_var(trim((string) getenv('RESEND_FROM_EMAIL')), FILTER_VALIDATE_EMAIL) !== false;
}

function resetEmailIsEnabled(PDO $pdo): bool
{
    $stmt = $pdo->prepare("SELECT setting_value FROM app_settings WHERE setting_key = 'password_reset_email_enabled' LIMIT 1");
    $stmt->execute();
    return $stmt->fetchColumn() === '1';
}

function sendPasswordResetEmail(string $recipient, string $name, string $url): bool
{
    if (!resetEmailIsConfigured() || !function_exists('curl_init')) {
        return false;
    }

    $apiKey = trim((string) getenv('RESEND_API_KEY'));
    $from = trim((string) getenv('RESEND_FROM_EMAIL'));
    $safeName = htmlspecialchars($name !== '' ? $name : 'there', ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $safeUrl = htmlspecialchars($url, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $payload = json_encode([
        'from' => 'TipidTracker <' . $from . '>',
        'to' => [$recipient],
        'subject' => 'Reset your TipidTracker password',
        'html' => '<p>Hi ' . $safeName . ',</p><p>Use the link below to reset your TipidTracker password. It expires in 30 minutes and can only be used once.</p><p><a href="' . $safeUrl . '">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>',
        'text' => "Hi " . ($name !== '' ? $name : 'there') . ",\n\nReset your TipidTracker password using this link (expires in 30 minutes):\n" . $url . "\n\nIf you did not request this, ignore this email.",
    ]);
    if ($payload === false) return false;

    $curl = curl_init('https://api.resend.com/emails');
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => [
            'Authorization: Bearer ' . $apiKey,
            'Content-Type: application/json',
        ],
        CURLOPT_POSTFIELDS => $payload,
    ]);
    $response = curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
    if ($response === false) error_log('Resend request failed: ' . curl_error($curl));
    curl_close($curl);
    if ($status < 200 || $status >= 300) {
        error_log('Resend returned HTTP ' . $status . ': ' . (string) $response);
        return false;
    }
    return true;
}

function resetEmailPageUrl(string $relativePage, string $token): string
{
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $origin = ($https ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost');
    $scriptPath = str_replace('\\', '/', (string) ($_SERVER['SCRIPT_NAME'] ?? '/api/reset.php'));
    $projectRoot = rtrim(dirname(dirname($scriptPath)), '/');
    return $origin . $projectRoot . $relativePage . '?token=' . rawurlencode($token);
}
