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

$accountId = (int) ($_SESSION['account_id'] ?? 0);
if ($accountId < 1) {
    respond(401, ['message' => 'Please log in again.']);
}

try {
    $pdo = getDatabaseConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $stmt = $pdo->prepare('SELECT id, full_name, email, created_at, phone_number, department, profile_photo FROM accounts WHERE id = :id AND role = \'user\' AND status = \'active\'');
        $stmt->execute([':id' => $accountId]);
        $account = $stmt->fetch();
        if (!$account) {
            respond(401, ['message' => 'Account is unavailable. Please log in again.']);
        }

        $stmt = $pdo->prepare('SELECT period, selected_period, allowance, period_start, period_end FROM budgets WHERE account_id = :account_id');
        $stmt->execute([':account_id' => $accountId]);
        $periodBudgets = [];
        $selectedPeriod = 'daily';
        foreach ($stmt->fetchAll() as $row) {
            $selectedPeriod = $row['selected_period'];
            $periodBudgets[$row['period']] = [
                'allowance' => (string) $row['allowance'],
                'range' => $row['period_start'] . ':' . $row['period_end'],
            ];
        }

        $stmt = $pdo->prepare('SELECT id, description, amount, category, expense_date, note FROM expenses WHERE account_id = :account_id ORDER BY expense_date, id');
        $stmt->execute([':account_id' => $accountId]);
        $expenses = array_map(static fn(array $row): array => [
            'id' => (string) $row['id'],
            'description' => $row['description'],
            'amount' => (string) $row['amount'],
            'category' => $row['category'],
            'date' => $row['expense_date'],
            'note' => $row['note'] ?? '',
        ], $stmt->fetchAll());

        $stmt = $pdo->prepare('SELECT id, name, target_amount, saved_amount, goal_date, description, image_path, created_at FROM savings_goals WHERE account_id = :account_id ORDER BY id');
        $stmt->execute([':account_id' => $accountId]);
        $goals = [];
        $goalIds = [];
        foreach ($stmt->fetchAll() as $row) {
            $id = (string) $row['id'];
            $goalIds[] = (int) $row['id'];
            $goals[$id] = [
                'id' => $id,
                'name' => $row['name'],
                'target' => (string) $row['target_amount'],
                'savedAmount' => (string) $row['saved_amount'],
                'date' => $row['goal_date'],
                'description' => $row['description'] ?? '',
                'image' => $row['image_path'] ?: null,
                'contributions' => [],
                'createdAt' => $row['created_at'],
            ];
        }
        if ($goalIds) {
            $marks = implode(',', array_fill(0, count($goalIds), '?'));
            $stmt = $pdo->prepare("SELECT id, goal_id, amount, contributed_on, created_at FROM savings_contributions WHERE goal_id IN ($marks) ORDER BY id");
            $stmt->execute($goalIds);
            foreach ($stmt->fetchAll() as $row) {
                $goalKey = (string) $row['goal_id'];
                if (isset($goals[$goalKey])) {
                    $goals[$goalKey]['contributions'][] = [
                        'id' => (string) $row['id'],
                        'amount' => (string) $row['amount'],
                        'date' => $row['contributed_on'],
                        'createdAt' => $row['created_at'],
                    ];
                }
            }
        }

        respond(200, [
            'user' => [
                'fullName' => $account['full_name'],
                'email' => $account['email'],
                'dateJoined' => $account['created_at'] ? substr($account['created_at'], 0, 10) : null,
                'phoneNumber' => $account['phone_number'] ?? '',
                'department' => $account['department'] ?? '',
                'profilePhoto' => $account['profile_photo'] ?: null,
            ],
            'budget' => [
                'period' => $selectedPeriod,
                'allowance' => $periodBudgets[$selectedPeriod]['allowance'] ?? '0',
                'periodBudgets' => $periodBudgets,
            ],
            'expenses' => $expenses,
            'goals' => array_values($goals),
        ]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        respond(405, ['message' => 'Method not allowed.']);
    }
    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input)) {
        respond(400, ['message' => 'Invalid request body.']);
    }

    $type = $input['type'] ?? '';
    $data = $input['data'] ?? null;
    if (!is_array($data)) {
        respond(422, ['message' => 'Invalid data.']);
    }

    $pdo->beginTransaction();
    if ($type === 'budget') {
        $periodBudgets = $data['periodBudgets'] ?? [];
        if (!is_array($periodBudgets)) {
            respond(422, ['message' => 'Invalid budget data.']);
        }
        $pdo->prepare('DELETE FROM budgets WHERE account_id = ?')->execute([$accountId]);
        $selectedPeriod = $data['period'] ?? 'daily';
        if (!in_array($selectedPeriod, ['daily', 'weekly', 'monthly'], true)) {
            throw new InvalidArgumentException('Invalid selected budget period.');
        }
        $insert = $pdo->prepare('INSERT INTO budgets (account_id, period, selected_period, allowance, period_start, period_end) VALUES (?, ?, ?, ?, ?, ?)');
        foreach (['daily', 'weekly', 'monthly'] as $period) {
            $item = $periodBudgets[$period] ?? null;
            if (!is_array($item) || !isset($item['allowance'], $item['range'])) {
                continue;
            }
            $range = explode(':', (string) $item['range']);
            if (count($range) !== 2 || !is_numeric($item['allowance']) || (float) $item['allowance'] < 0) {
                throw new InvalidArgumentException('Invalid budget period values.');
            }
            $insert->execute([$accountId, $period, $selectedPeriod, $item['allowance'], $range[0], $range[1]]);
        }
    } elseif ($type === 'expenses') {
        $pdo->prepare('DELETE FROM expenses WHERE account_id = ?')->execute([$accountId]);
        $insert = $pdo->prepare('INSERT INTO expenses (account_id, description, amount, category, expense_date, note) VALUES (?, ?, ?, ?, ?, ?)');
        foreach ($data as $expense) {
            if (!is_array($expense)) {
                throw new InvalidArgumentException('Invalid expense record.');
            }
            $insert->execute([
                $accountId,
                trim((string) ($expense['description'] ?? '')),
                $expense['amount'] ?? 0,
                trim((string) ($expense['category'] ?? '')),
                $expense['date'] ?? null,
                (string) ($expense['note'] ?? ''),
            ]);
        }
    } elseif ($type === 'goals') {
        $stmt = $pdo->prepare('SELECT id FROM savings_goals WHERE account_id = ?');
        $stmt->execute([$accountId]);
        $oldGoalIds = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
        if ($oldGoalIds) {
            $marks = implode(',', array_fill(0, count($oldGoalIds), '?'));
            $pdo->prepare("DELETE FROM savings_contributions WHERE goal_id IN ($marks)")->execute($oldGoalIds);
        }
        $pdo->prepare('DELETE FROM savings_goals WHERE account_id = ?')->execute([$accountId]);
        $goalInsert = $pdo->prepare('INSERT INTO savings_goals (account_id, name, target_amount, saved_amount, goal_date, description, image_path) VALUES (?, ?, ?, ?, ?, ?, ?)');
        $contributionInsert = $pdo->prepare('INSERT INTO savings_contributions (goal_id, amount, contributed_on) VALUES (?, ?, ?)');
        foreach ($data as $goal) {
            if (!is_array($goal)) {
                throw new InvalidArgumentException('Invalid saving goal.');
            }
            $goalInsert->execute([
                $accountId,
                trim((string) ($goal['name'] ?? '')),
                $goal['target'] ?? 0,
                $goal['savedAmount'] ?? 0,
                !empty($goal['date']) ? $goal['date'] : null,
                (string) ($goal['description'] ?? ''),
                $goal['image'] ?? null,
            ]);
            $newGoalId = (int) $pdo->lastInsertId();
            foreach (($goal['contributions'] ?? []) as $contribution) {
                if (!is_array($contribution)) {
                    continue;
                }
                $contributionInsert->execute([
                    $newGoalId,
                    $contribution['amount'] ?? 0,
                    $contribution['date'] ?? date('Y-m-d'),
                ]);
            }
        }
    } else {
        $pdo->rollBack();
        respond(422, ['message' => 'Unknown data type.']);
    }

    $pdo->commit();
    respond(200, ['message' => 'Saved to database.']);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log($e->getMessage());
    respond(500, ['message' => 'Could not save or load your data. Check the PHP error log.']);
}
