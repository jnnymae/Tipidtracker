<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
header('Content-Type: application/json; charset=utf-8');
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_start();
}

function adminDataRespond(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data);
    exit;
}

$adminId = (int) ($_SESSION['admin_account_id'] ?? 0);
if ($adminId < 1) {
    adminDataRespond(401, ['message' => 'Please log in to the admin account again.']);
}

try {
    $pdo = getDatabaseConnection();
    $check = $pdo->prepare('SELECT id FROM accounts WHERE id = ? AND role = \'admin\' AND status = \'active\'');
    $check->execute([$adminId]);
    if (!$check->fetchColumn()) {
        adminDataRespond(401, ['message' => 'Admin access is unavailable. Please log in again.']);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $accounts = $pdo->query("SELECT id, full_name, email, status, created_at, phone_number, department, profile_photo FROM accounts WHERE role = 'user' ORDER BY created_at DESC, id DESC")->fetchAll();
        $users = [];
        $ids = [];
        $emailById = [];
        foreach ($accounts as $account) {
            $id = (int) $account['id'];
            $ids[] = $id;
            $email = strtolower($account['email']);
            $emailById[$id] = $email;
            $users[] = [
                'id' => $id,
                'fullName' => $account['full_name'],
                'email' => $email,
                'status' => $account['status'] === 'suspended' ? 'Suspended' : 'Active',
                'role' => 'Student',
                'dateJoined' => $account['created_at'] ? substr($account['created_at'], 0, 10) : null,
                'phoneNumber' => $account['phone_number'] ?? '',
                'department' => $account['department'] ?? '',
                'profilePhoto' => $account['profile_photo'] ?: null,
            ];
        }

        $budgets = [];
        $expensesByEmail = [];
        $goalsByEmail = [];
        if ($ids) {
            $marks = implode(',', array_fill(0, count($ids), '?'));
            $stmt = $pdo->prepare("SELECT account_id, period, selected_period, allowance, period_start, period_end FROM budgets WHERE account_id IN ($marks)");
            $stmt->execute($ids);
            foreach ($stmt->fetchAll() as $row) {
                $email = $emailById[(int) $row['account_id']];
                $budgets[$email] ??= ['period' => $row['selected_period'], 'allowance' => (string) $row['allowance'], 'periodBudgets' => []];
                $budgets[$email]['periodBudgets'][$row['period']] = [
                    'allowance' => (string) $row['allowance'],
                    'range' => $row['period_start'] . ':' . $row['period_end'],
                ];
                if ($row['period'] === $row['selected_period']) {
                    $budgets[$email]['period'] = $row['selected_period'];
                    $budgets[$email]['allowance'] = (string) $row['allowance'];
                }
            }

            $stmt = $pdo->prepare("SELECT id, account_id, description, amount, category, expense_date, note FROM expenses WHERE account_id IN ($marks) ORDER BY expense_date, id");
            $stmt->execute($ids);
            foreach ($stmt->fetchAll() as $row) {
                $email = $emailById[(int) $row['account_id']];
                $expensesByEmail[$email][] = [
                    'id' => (string) $row['id'],
                    'description' => $row['description'],
                    'amount' => (string) $row['amount'],
                    'category' => $row['category'],
                    'date' => $row['expense_date'],
                    'note' => $row['note'] ?? '',
                ];
            }

            $stmt = $pdo->prepare("SELECT id, account_id, name, target_amount, saved_amount, goal_date, description, image_path, created_at FROM savings_goals WHERE account_id IN ($marks) ORDER BY id");
            $stmt->execute($ids);
            $goalIds = [];
            $goalIndex = [];
            foreach ($stmt->fetchAll() as $row) {
                $email = $emailById[(int) $row['account_id']];
                $goalsByEmail[$email] ??= [];
                $goal = [
                    'id' => (string) $row['id'],
                    'name' => $row['name'],
                    'target' => (string) $row['target_amount'],
                    'savedAmount' => (string) $row['saved_amount'],
                    'date' => $row['goal_date'],
                    'description' => $row['description'] ?? '',
                    'image' => $row['image_path'] ?: null,
                    'contributions' => [],
                    'createdAt' => $row['created_at'],
                ];
                $goalsByEmail[$email][] = $goal;
                $goalIds[] = (int) $row['id'];
                $goalIndex[(int) $row['id']] = [$email, array_key_last($goalsByEmail[$email])];
            }
            if ($goalIds) {
                $goalMarks = implode(',', array_fill(0, count($goalIds), '?'));
                $stmt = $pdo->prepare("SELECT id, goal_id, amount, contributed_on, created_at FROM savings_contributions WHERE goal_id IN ($goalMarks) ORDER BY id");
                $stmt->execute($goalIds);
                foreach ($stmt->fetchAll() as $row) {
                    $goalId = (int) $row['goal_id'];
                    if (isset($goalIndex[$goalId])) {
                        [$email, $index] = $goalIndex[$goalId];
                        $goalsByEmail[$email][$index]['contributions'][] = [
                            'id' => (string) $row['id'],
                            'amount' => (string) $row['amount'],
                            'date' => $row['contributed_on'],
                            'createdAt' => $row['created_at'],
                        ];
                    }
                }
            }
        }
        adminDataRespond(200, ['users' => $users, 'budgets' => $budgets, 'expenses' => $expensesByEmail, 'goals' => $goalsByEmail]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        adminDataRespond(405, ['message' => 'Method not allowed.']);
    }
    $input = json_decode(file_get_contents('php://input'), true);
    if (($input['type'] ?? '') !== 'statuses' || !is_array($input['users'] ?? null)) {
        adminDataRespond(422, ['message' => 'Invalid admin update.']);
    }
    $update = $pdo->prepare("UPDATE accounts SET status = ? WHERE email = ? AND role = 'user'");
    foreach ($input['users'] as $user) {
        if (!is_array($user) || !filter_var($user['email'] ?? '', FILTER_VALIDATE_EMAIL)) continue;
        $status = ($user['status'] ?? '') === 'Suspended' ? 'suspended' : 'active';
        $update->execute([$status, strtolower(trim($user['email']))]);
    }
    adminDataRespond(200, ['message' => 'Account statuses saved.']);
} catch (Throwable $e) {
    error_log($e->getMessage());
    adminDataRespond(500, ['message' => 'Could not load or update database records.']);
}
