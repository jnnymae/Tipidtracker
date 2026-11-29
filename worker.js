/**
 * TipidTracker API on Cloudflare Workers + D1.
 *
 * This is a port of the original PHP endpoints that lived in api/*.php (kept in
 * legacy/php-api for reference). Routes, request bodies, response shapes and
 * validation messages match the PHP version, so the existing pages under
 * public/user and public/admin keep working without JavaScript changes.
 *
 * The D1 schema is created on the first API request (see SCHEMA below), so a
 * brand new database is usable without running migrations by hand.
 */

const SESSION_COOKIE = 'tipid_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const PASSWORD_ITERATIONS = 100000;
const SPECIAL_CHARACTERS = '!@#$%^&*(),.?":{}|<>_-+=/[]~`';
const MAX_IMAGE_DATA_URL_BYTES = 1_900_000;
const BUDGET_PERIODS = ['daily', 'weekly', 'monthly'];

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    phone_number TEXT,
    department TEXT,
    profile_photo TEXT,
    password_reset_token_hash TEXT,
    password_reset_expires_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_accounts_role ON accounts (role, status)`,
  `CREATE TABLE IF NOT EXISTS budgets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    period TEXT NOT NULL CHECK (period IN ('daily', 'weekly', 'monthly')),
    selected_period TEXT NOT NULL DEFAULT 'daily' CHECK (selected_period IN ('daily', 'weekly', 'monthly')),
    allowance TEXT NOT NULL DEFAULT '0',
    period_start TEXT NOT NULL DEFAULT '',
    period_end TEXT NOT NULL DEFAULT '',
    UNIQUE (account_id, period)
  )`,
  `CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    description TEXT NOT NULL DEFAULT '',
    amount TEXT NOT NULL DEFAULT '0',
    category TEXT NOT NULL DEFAULT '',
    expense_date TEXT,
    note TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_expenses_account ON expenses (account_id, expense_date)`,
  `CREATE TABLE IF NOT EXISTS savings_goals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    name TEXT NOT NULL DEFAULT '',
    target_amount TEXT NOT NULL DEFAULT '0',
    saved_amount TEXT NOT NULL DEFAULT '0',
    goal_date TEXT,
    description TEXT,
    image_path TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_savings_goals_account ON savings_goals (account_id)`,
  `CREATE TABLE IF NOT EXISTS savings_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    goal_id INTEGER NOT NULL REFERENCES savings_goals (id) ON DELETE CASCADE,
    amount TEXT NOT NULL DEFAULT '0',
    contributed_on TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_savings_contributions_goal ON savings_contributions (goal_id)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    account_id INTEGER REFERENCES accounts (id) ON DELETE CASCADE,
    admin_account_id INTEGER REFERENCES accounts (id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at)`,
  `CREATE TABLE IF NOT EXISTS app_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
];

let schemaReady;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = normalizePath(url.pathname);

    if (path === '/') {
      return Response.redirect(new URL('/user/log-in.html', url).toString(), 302);
    }

    if (!path.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    try {
      await ensureSchema(env);
      return await routeApi(request, env, url, path);
    } catch (error) {
      console.error(`[tipidtracker] ${path} failed:`, error?.stack || error);
      return json(500, { message: 'Could not reach the database. Please try again.' });
    }
  },
};

/* ------------------------------------------------------------------ schema */

function ensureSchema(env) {
  if (!schemaReady) {
    schemaReady = initializeDatabase(env).catch((error) => {
      schemaReady = undefined;
      throw error;
    });
  }
  return schemaReady;
}

async function initializeDatabase(env) {
  await env.DB.batch(SCHEMA.map((statement) => env.DB.prepare(statement)));
  await env.DB.prepare(
    "DELETE FROM accounts WHERE email = 'admin@tipidtracker.edu' AND role = 'admin'",
  ).run();
}

/* ----------------------------------------------------------------- routing */

function normalizePath(pathname) {
  if (pathname === '/') return '/';
  return pathname.replace(/\/+$/, '');
}

async function routeApi(request, env, url, path) {
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && isCrossOrigin(request)) {
    console.warn(`[tipidtracker] blocked cross-origin ${method} ${path}`);
    return json(403, { message: 'Cross-site request blocked.' });
  }

  switch (path) {
    case '/api/register.php':
      return handleRegister(request, env, method);
    case '/api/login.php':
      return handleLogin(request, env, url, method);
    case '/api/logout.php':
      return handleLogout(request, env);
    case '/api/data.php':
      return handleData(request, env, method);
    case '/api/profile.php':
      return handleProfile(request, env, method);
    case '/api/user-password-reset.php':
      return handleUserPasswordReset(request, env, method);
    case '/api/admin-login.php':
      return handleAdminLogin(request, env, url, method);
    case '/api/admin-data.php':
      return handleAdminData(request, env, method);
    case '/api/admin-change-password.php':
      return handleAdminChangePassword(request, env, method);
    case '/api/admin-password-reset.php':
      return handleAdminPasswordReset(request, env, method, url);
    case '/api/admin-email-settings.php':
      return handleAdminEmailSettings(request, env, method);
    case '/api/test-db.php':
      return handleTestDatabase(env);
    default:
      return json(404, { message: 'Not found.' });
  }
}

/**
 * CSRF guard for state-changing requests.
 *
 * Fetch Metadata (`Sec-Fetch-Site`) is the primary signal because the browser
 * computes it itself: it stays `same-origin` when a hosted proxy rewrites the
 * Host header, which the Origin/Host comparison cannot see. Browsers that do
 * not send the header fall back to comparing Origin against Host.
 */
function isCrossOrigin(request) {
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite) {
    return secFetchSite !== 'same-origin' && secFetchSite !== 'none';
  }
  const origin = request.headers.get('origin');
  if (!origin || origin === 'null') return false;
  try {
    return new URL(origin).host !== (request.headers.get('host') ?? '');
  } catch {
    return true;
  }
}

/* ----------------------------------------------------------------- handlers */

async function handleRegister(request, env, method) {
  if (method !== 'POST') return methodNotAllowed();

  const input = await readJson(request);
  const fullName = String(input?.fullName ?? '').trim();
  const email = String(input?.email ?? '').trim().toLowerCase();
  const password = typeof input?.password === 'string' ? input.password : '';

  if (fullName === '' || !isEmail(email) || password === '') {
    return json(422, { message: 'Please provide a valid name, email, and password.' });
  }
  if (!isSchoolEmail(email)) {
    return json(422, { message: 'Please use a school email ending in .edu or .edu.ph.' });
  }
  if ([...fullName].length > 120 || password.length > 72) {
    return json(422, { message: 'Name or password is too long.' });
  }

  try {
    await env.DB.prepare(
      "INSERT INTO accounts (full_name, email, password_hash, role, status) VALUES (?, ?, ?, 'user', 'active')",
    )
      .bind(fullName, email, await hashPassword(password))
      .run();
    return json(201, { message: 'Registration successful.' });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return json(409, { message: 'This email is already registered. Please log in instead.' });
    }
    console.error('[tipidtracker] register failed:', error?.stack || error);
    return json(500, { message: 'Could not create the account. Please try again.' });
  }
}

async function handleLogin(request, env, url, method) {
  if (method !== 'POST') return methodNotAllowed();

  const input = await readJson(request);
  const email = String(input?.email ?? '').trim().toLowerCase();
  const password = typeof input?.password === 'string' ? input.password : '';
  if (!isEmail(email) || password === '') {
    return json(422, { message: 'Enter your email and password.' });
  }

  const account = await env.DB.prepare(
    'SELECT id, full_name, email, password_hash, role, status FROM accounts WHERE email = ? LIMIT 1',
  )
    .bind(email)
    .first();

  if (!account || !(await verifyPassword(password, account.password_hash))) {
    return json(401, { message: 'Incorrect email or password.' });
  }
  if (account.role !== 'user') {
    return json(403, { message: 'This is an admin account. Check the email and password, then try again.' });
  }
  if (account.status !== 'active') {
    return json(403, { message: 'This account has been suspended. Please contact an administrator.' });
  }

  const session = await startSession(env, request, url, { accountId: Number(account.id) });
  return json(
    200,
    { user: { id: Number(account.id), fullName: account.full_name, email: account.email } },
    { 'Set-Cookie': session.cookie },
  );
}

async function handleLogout(request, env) {
  const sessionId = parseCookies(request.headers.get('cookie'))[SESSION_COOKIE];
  if (sessionId) {
    await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run();
  }
  return new Response(null, {
    status: 204,
    headers: { 'Set-Cookie': clearSessionCookie(request), 'Cache-Control': 'no-store' },
  });
}

async function handleData(request, env, method) {
  const session = await getSession(request, env);
  if (!session?.account_id) {
    return json(401, { message: 'Please log in again.' });
  }
  const accountId = Number(session.account_id);

  if (method === 'GET') {
    const account = await env.DB.prepare(
      "SELECT id, full_name, email, created_at, phone_number, department, profile_photo FROM accounts WHERE id = ? AND role = 'user' AND status = 'active'",
    )
      .bind(accountId)
      .first();
    if (!account) {
      return json(401, { message: 'Account is unavailable. Please log in again.' });
    }

    const budgetRows = await env.DB.prepare(
      'SELECT period, selected_period, allowance, period_start, period_end FROM budgets WHERE account_id = ?',
    )
      .bind(accountId)
      .all();

    const periodBudgets = {};
    let selectedPeriod = 'daily';
    for (const row of budgetRows.results ?? []) {
      selectedPeriod = row.selected_period;
      periodBudgets[row.period] = {
        allowance: String(row.allowance),
        range: `${row.period_start}:${row.period_end}`,
      };
    }

    const expenseRows = await env.DB.prepare(
      'SELECT id, description, amount, category, expense_date, note FROM expenses WHERE account_id = ? ORDER BY expense_date, id',
    )
      .bind(accountId)
      .all();
    const expenses = (expenseRows.results ?? []).map((row) => ({
      id: String(row.id),
      description: row.description,
      amount: String(row.amount),
      category: row.category,
      date: row.expense_date,
      note: row.note ?? '',
    }));

    const goalRows = await env.DB.prepare(
      'SELECT id, name, target_amount, saved_amount, goal_date, description, image_path, created_at FROM savings_goals WHERE account_id = ? ORDER BY id',
    )
      .bind(accountId)
      .all();

    const goals = [];
    const goalIds = [];
    for (const row of goalRows.results ?? []) {
      const id = String(row.id);
      goalIds.push(Number(row.id));
      goals.push({
        id,
        name: row.name,
        target: String(row.target_amount),
        savedAmount: String(row.saved_amount),
        date: row.goal_date,
        description: row.description ?? '',
        image: row.image_path ? row.image_path : null,
        contributions: [],
        createdAt: row.created_at,
      });
    }

    if (goalIds.length > 0) {
      const byId = new Map(goals.map((goal) => [goal.id, goal]));
      for (const chunk of chunkArray(goalIds, 90)) {
        const marks = placeholders(chunk.length);
        const contributionRows = await env.DB.prepare(
          `SELECT id, goal_id, amount, contributed_on, created_at FROM savings_contributions WHERE goal_id IN (${marks}) ORDER BY id`,
        )
          .bind(...chunk)
          .all();
        for (const row of contributionRows.results ?? []) {
          const goal = byId.get(String(row.goal_id));
          if (!goal) continue;
          goal.contributions.push({
            id: String(row.id),
            amount: String(row.amount),
            date: row.contributed_on,
            createdAt: row.created_at,
          });
        }
      }
    }

    return json(200, {
      user: {
        fullName: account.full_name,
        email: account.email,
        dateJoined: account.created_at ? String(account.created_at).slice(0, 10) : null,
        phoneNumber: account.phone_number ?? '',
        department: account.department ?? '',
        profilePhoto: account.profile_photo ? account.profile_photo : null,
      },
      budget: {
        period: selectedPeriod,
        allowance: periodBudgets[selectedPeriod]?.allowance ?? '0',
        periodBudgets,
      },
      expenses,
      goals,
    });
  }

  if (method !== 'POST') return methodNotAllowed();

  const input = await readJson(request);
  if (!isPlainObject(input)) {
    return json(400, { message: 'Invalid request body.' });
  }
  const type = typeof input.type === 'string' ? input.type : '';
  const data = input.data;
  if (data === null || typeof data !== 'object') {
    return json(422, { message: 'Invalid data.' });
  }

  try {
    if (type === 'budget') {
      if (Array.isArray(data)) return json(422, { message: 'Invalid budget data.' });
      return await saveBudget(env, accountId, data);
    }
    if (type === 'expenses') {
      if (!Array.isArray(data)) return json(422, { message: 'Invalid data.' });
      return await saveExpenses(env, accountId, data);
    }
    if (type === 'goals') {
      if (!Array.isArray(data)) return json(422, { message: 'Invalid data.' });
      return await saveGoals(env, accountId, data);
    }
    return json(422, { message: 'Unknown data type.' });
  } catch (error) {
    if (error instanceof ValidationError) {
      return json(422, { message: error.message });
    }
    throw error;
  }
}

async function saveBudget(env, accountId, data) {
  const periodBudgets = data.periodBudgets;
  if (!isPlainObject(periodBudgets)) {
    return json(422, { message: 'Invalid budget data.' });
  }
  const selectedPeriod = typeof data.period === 'string' ? data.period : 'daily';
  if (!BUDGET_PERIODS.includes(selectedPeriod)) {
    throw new ValidationError('Invalid selected budget period.');
  }

  const rows = [];
  for (const period of BUDGET_PERIODS) {
    const item = periodBudgets[period];
    if (!isPlainObject(item) || item.allowance === undefined || item.range === undefined) continue;
    const range = String(item.range).split(':');
    const allowance = String(item.allowance);
    if (range.length !== 2 || !isNumeric(allowance) || Number(allowance) < 0) {
      throw new ValidationError('Invalid budget period values.');
    }
    rows.push([period, selectedPeriod, allowance, range[0], range[1]]);
  }

  const statements = [env.DB.prepare('DELETE FROM budgets WHERE account_id = ?').bind(accountId)];
  for (const row of rows) {
    statements.push(
      env.DB.prepare(
        'INSERT INTO budgets (account_id, period, selected_period, allowance, period_start, period_end) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(accountId, ...row),
    );
  }
  await env.DB.batch(statements);
  return json(200, { message: 'Saved to the database.' });
}

async function saveExpenses(env, accountId, data) {
  const statements = [env.DB.prepare('DELETE FROM expenses WHERE account_id = ?').bind(accountId)];
  const insert = env.DB.prepare(
    'INSERT INTO expenses (account_id, description, amount, category, expense_date, note) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const expense of data) {
    if (!isPlainObject(expense)) throw new ValidationError('Invalid expense record.');
    statements.push(
      insert.bind(
        accountId,
        String(expense.description ?? '').trim(),
        textOrZero(expense.amount),
        String(expense.category ?? '').trim(),
        optionalText(expense.date),
        String(expense.note ?? ''),
      ),
    );
  }
  await env.DB.batch(statements);
  return json(200, { message: 'Saved to the database.' });
}

async function saveGoals(env, accountId, data) {
  const goalInsert = env.DB.prepare(
    'INSERT INTO savings_goals (account_id, name, target_amount, saved_amount, goal_date, description, image_path) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const statements = [
    env.DB.prepare(
      'DELETE FROM savings_contributions WHERE goal_id IN (SELECT id FROM savings_goals WHERE account_id = ?)',
    ).bind(accountId),
    env.DB.prepare('DELETE FROM savings_goals WHERE account_id = ?').bind(accountId),
  ];

  data.forEach((goal) => {
    if (!isPlainObject(goal)) throw new ValidationError('Invalid saving goal.');
    const image = goal.image === undefined || goal.image === null ? null : goal.image;
    if (image !== null && (typeof image !== 'string' || !isImageDataUrl(image))) {
      throw new ValidationError('A saving goal image is invalid.');
    }
    if (typeof image === 'string' && image.length > MAX_IMAGE_DATA_URL_BYTES) {
      throw new ValidationError('A saving goal image is too large to save. Choose an image under 1.4 MB.');
    }
    statements.push(
      goalInsert.bind(
        accountId,
        String(goal.name ?? '').trim(),
        textOrZero(goal.target),
        textOrZero(goal.savedAmount),
        optionalText(goal.date),
        String(goal.description ?? ''),
        image,
      ),
    );
  });

  await env.DB.batch(statements);

  // D1 has no interactive transactions, so goals are inserted first and their
  // contributions are attached using the ids just written, in insertion order.
  const inserted = await env.DB.prepare('SELECT id FROM savings_goals WHERE account_id = ? ORDER BY id')
    .bind(accountId)
    .all();
  const insertedIds = (inserted.results ?? []).map((row) => Number(row.id));
  const contributionStatements = [];
  const contributionInsert = env.DB.prepare(
    'INSERT INTO savings_contributions (goal_id, amount, contributed_on) VALUES (?, ?, ?)',
  );
  data.forEach((goal, index) => {
    const goalId = insertedIds[index];
    if (goalId === undefined) return;
    const contributions = Array.isArray(goal.contributions) ? goal.contributions : [];
    for (const contribution of contributions) {
      if (!isPlainObject(contribution)) continue;
      contributionStatements.push(
        contributionInsert.bind(goalId, textOrZero(contribution.amount), optionalText(contribution.date) ?? today()),
      );
    }
  });

  if (contributionStatements.length > 0) {
    try {
      await env.DB.batch(contributionStatements);
    } catch (error) {
      // Keep the account's goals consistent if the contributions cannot be written.
      await env.DB.prepare('DELETE FROM savings_goals WHERE account_id = ?').bind(accountId).run().catch(() => {});
      throw error;
    }
  }

  return json(200, { message: 'Saved to the database.' });
}

async function handleProfile(request, env, method) {
  const session = await getSession(request, env);
  if (!session?.account_id) {
    return json(401, { message: 'Please log in again.' });
  }
  if (method !== 'POST') return methodNotAllowed();

  const input = await readJson(request);
  if (!isPlainObject(input)) {
    return json(400, { message: 'Invalid request body.' });
  }
  const phone = String(input.phoneNumber ?? '').trim();
  const department = String(input.department ?? '').trim();
  const photo = input.profilePhoto ?? null;
  if (phone.length > 30 || department.length > 480) {
    return json(422, { message: 'Phone number or department is too long.' });
  }
  if (
    photo !== null &&
    (typeof photo !== 'string' || photo.length > MAX_IMAGE_DATA_URL_BYTES || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo))
  ) {
    return json(422, { message: 'The profile photo is invalid or too large.' });
  }

  await env.DB.prepare(
    "UPDATE accounts SET phone_number = ?, department = ?, profile_photo = ? WHERE id = ? AND role = 'user' AND status = 'active'",
  )
    .bind(phone, department, photo, Number(session.account_id))
    .run();
  return json(200, { message: 'Profile saved to the database.' });
}

async function handleUserPasswordReset(request, env, method) {
  if (method !== 'POST') return methodNotAllowed();

  const input = await readJson(request);
  if (!isPlainObject(input)) {
    return json(400, { message: 'Invalid request body.' });
  }
  const action = typeof input.action === 'string' ? input.action : '';

  if (action === 'request') {
    if (!(await isResetEmailEnabled(env)) || !isResetEmailConfigured(env)) {
      return json(503, { message: 'Password reset email is unavailable. Ask the administrator to configure and enable email delivery.' });
    }
    const email = String(input.email ?? '').trim().toLowerCase();
    if (!isEmail(email)) {
      return json(422, { message: 'Enter a valid email address.' });
    }
    const account = await env.DB.prepare(
      "SELECT id, full_name FROM accounts WHERE email = ? AND role = 'user' AND status = 'active'",
    )
      .bind(email)
      .first();
    if (!account) {
      return json(200, { message: 'If that active account exists, a password reset email has been sent.' });
    }
    const token = randomHex(32);
    await env.DB.prepare(
      'UPDATE accounts SET password_reset_token_hash = ?, password_reset_expires_at = ? WHERE id = ?',
    )
      .bind(await sha256Hex(token), expiresAt(30), Number(account.id))
      .run();
    const resetUrl = new URL('/user/forgot-pass.html', request.url);
    resetUrl.searchParams.set('token', token);
    const delivered = await sendPasswordResetEmail(env, email, account.full_name, resetUrl.toString());
    if (!delivered) {
      await clearResetToken(env, Number(account.id));
      return json(502, { message: 'Could not send the reset email. Check Resend configuration and try again.' });
    }
    return json(200, { message: 'If that active account exists, a password reset email has been sent.' });
  }

  const token = typeof input.token === 'string' ? input.token : '';
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return json(422, { message: 'This confirmation link is invalid or has expired.' });
  }
  const account = await findAccountByResetToken(env, token, 'user');
  if (!account) {
    return json(410, { message: 'This confirmation link is invalid or has expired. Please request another.' });
  }
  if (action === 'validate') {
    return json(200, { email: account.email });
  }
  if (action !== 'reset') {
    return json(422, { message: 'Unknown password reset action.' });
  }

  const password = typeof input.newPassword === 'string' ? input.newPassword : '';
  if (!isStrongPassword(password)) {
    return json(422, {
      message: 'Password must have 6+ characters, an uppercase letter, a number, and a special character.',
    });
  }
  await env.DB.prepare(
    'UPDATE accounts SET password_hash = ?, password_reset_token_hash = NULL, password_reset_expires_at = NULL WHERE id = ?',
  )
    .bind(await hashPassword(password), Number(account.id))
    .run();
  return json(200, { message: 'Password reset successfully. Redirecting to login...' });
}

async function handleAdminLogin(request, env, url, method) {
  if (method !== 'POST') return methodNotAllowed();

  const input = await readJson(request);
  const email = String(input?.email ?? '').trim().toLowerCase();
  const password = typeof input?.password === 'string' ? input.password : '';
  if (!isEmail(email) || password === '') {
    return json(422, { message: 'Enter your admin email and password.' });
  }

  let admin = await env.DB.prepare(
    "SELECT id, full_name, email, password_hash, status FROM accounts WHERE email = ? AND role = 'admin' LIMIT 1",
  )
    .bind(email)
    .first();

  if (!admin || !(await verifyPassword(password, admin.password_hash))) {
    return json(401, {
      message: 'Incorrect admin email or password. Ensure your admin account exists in the accounts table.',
    });
  }
  if (admin.status !== 'active') {
    return json(403, { message: 'This admin account is inactive.' });
  }

  const session = await startSession(env, request, url, { adminId: Number(admin.id) });
  return json(
    200,
    { admin: { email: admin.email, fullName: admin.full_name } },
    { 'Set-Cookie': session.cookie },
  );
}

async function handleAdminData(request, env, method) {
  const session = await getSession(request, env);
  if (!session?.admin_account_id) {
    return json(401, { message: 'Please log in to the admin account again.' });
  }
  const adminId = Number(session.admin_account_id);
  const admin = await env.DB.prepare("SELECT id FROM accounts WHERE id = ? AND role = 'admin' AND status = 'active'")
    .bind(adminId)
    .first();
  if (!admin) {
    return json(401, { message: 'Admin access is unavailable. Please log in again.' });
  }

  if (method === 'GET') {
    const accountRows = await env.DB.prepare(
      "SELECT id, full_name, email, status, created_at, phone_number, department, profile_photo FROM accounts WHERE role = 'user' ORDER BY created_at DESC, id DESC",
    ).all();

    const users = [];
    const emailById = new Map();
    for (const account of accountRows.results ?? []) {
      const id = Number(account.id);
      const email = String(account.email).toLowerCase();
      emailById.set(id, email);
      users.push({
        id,
        fullName: account.full_name,
        email,
        status: account.status === 'suspended' ? 'Suspended' : 'Active',
        role: 'Student',
        dateJoined: account.created_at ? String(account.created_at).slice(0, 10) : null,
        phoneNumber: account.phone_number ?? '',
        department: account.department ?? '',
        profilePhoto: account.profile_photo ? account.profile_photo : null,
      });
    }

    const budgets = {};
    const expensesByEmail = {};
    const goalsByEmail = {};
    const ids = [...emailById.keys()];

    for (const chunk of chunkArray(ids, 90)) {
      const marks = placeholders(chunk.length);

      const budgetRows = await env.DB.prepare(
        `SELECT account_id, period, selected_period, allowance, period_start, period_end FROM budgets WHERE account_id IN (${marks}) ORDER BY account_id, period`,
      )
        .bind(...chunk)
        .all();
      for (const row of budgetRows.results ?? []) {
        const email = emailById.get(Number(row.account_id));
        budgets[email] ??= {
          period: row.selected_period,
          allowance: String(row.allowance),
          periodBudgets: {},
        };
        budgets[email].periodBudgets[row.period] = {
          allowance: String(row.allowance),
          range: `${row.period_start}:${row.period_end}`,
        };
        if (row.period === row.selected_period) {
          budgets[email].period = row.selected_period;
          budgets[email].allowance = String(row.allowance);
        }
      }

      const expenseRows = await env.DB.prepare(
        `SELECT id, account_id, description, amount, category, expense_date, note FROM expenses WHERE account_id IN (${marks}) ORDER BY expense_date, id`,
      )
        .bind(...chunk)
        .all();
      for (const row of expenseRows.results ?? []) {
        const email = emailById.get(Number(row.account_id));
        (expensesByEmail[email] ??= []).push({
          id: String(row.id),
          description: row.description,
          amount: String(row.amount),
          category: row.category,
          date: row.expense_date,
          note: row.note ?? '',
        });
      }

      const goalRows = await env.DB.prepare(
        `SELECT id, account_id, name, target_amount, saved_amount, goal_date, description, image_path, created_at FROM savings_goals WHERE account_id IN (${marks}) ORDER BY id`,
      )
        .bind(...chunk)
        .all();
      for (const row of goalRows.results ?? []) {
        const email = emailById.get(Number(row.account_id));
        (goalsByEmail[email] ??= []).push({
          id: String(row.id),
          name: row.name,
          target: String(row.target_amount),
          savedAmount: String(row.saved_amount),
          date: row.goal_date,
          description: row.description ?? '',
          image: row.image_path ? row.image_path : null,
          contributions: [],
          createdAt: row.created_at,
        });
      }
    }

    const goalOwner = new Map();
    for (const [email, goals] of Object.entries(goalsByEmail)) {
      goals.forEach((goal, index) => goalOwner.set(goal.id, { email, index }));
    }

    for (const chunk of chunkArray(ids, 90)) {
      const marks = placeholders(chunk.length);
      const contributionRows = await env.DB.prepare(
        `SELECT c.id, c.goal_id, c.amount, c.contributed_on, c.created_at
           FROM savings_contributions c
           JOIN savings_goals g ON g.id = c.goal_id
          WHERE g.account_id IN (${marks})
          ORDER BY c.id`,
      )
        .bind(...chunk)
        .all();
      for (const row of contributionRows.results ?? []) {
        const owner = goalOwner.get(String(row.goal_id));
        if (!owner) continue;
        goalsByEmail[owner.email][owner.index].contributions.push({
          id: String(row.id),
          amount: String(row.amount),
          date: row.contributed_on,
          createdAt: row.created_at,
        });
      }
    }

    return json(200, { users, budgets, expenses: expensesByEmail, goals: goalsByEmail });
  }

  if (method !== 'POST') return methodNotAllowed();

  const input = await readJson(request);
  if (!isPlainObject(input) || input.type !== 'statuses' || !Array.isArray(input.users)) {
    return json(422, { message: 'Invalid admin update.' });
  }

  const statements = [];
  const update = env.DB.prepare("UPDATE accounts SET status = ? WHERE email = ? AND role = 'user'");
  for (const user of input.users) {
    if (!isPlainObject(user) || !isEmail(String(user.email ?? ''))) continue;
    const status = user.status === 'Suspended' ? 'suspended' : 'active';
    statements.push(update.bind(status, String(user.email).trim().toLowerCase()));
  }
  if (statements.length > 0) {
    await env.DB.batch(statements);
  }
  return json(200, { message: 'Account statuses saved.' });
}

async function handleAdminChangePassword(request, env, method) {
  const session = await getSession(request, env);
  if (!session?.admin_account_id) {
    return json(401, { message: 'Please log in to the admin account again.' });
  }
  if (method !== 'POST') return methodNotAllowed();

  const input = await readJson(request);
  const currentPassword = typeof input?.currentPassword === 'string' ? input.currentPassword : '';
  const newPassword = typeof input?.newPassword === 'string' ? input.newPassword : '';
  if (currentPassword === '' || !isStrongPassword(newPassword)) {
    return json(422, {
      message: 'New password must have 6+ characters, an uppercase letter, a number, and a special character.',
    });
  }

  const adminId = Number(session.admin_account_id);
  const account = await env.DB.prepare(
    "SELECT password_hash FROM accounts WHERE id = ? AND role = 'admin' AND status = 'active'",
  )
    .bind(adminId)
    .first();
  if (!account || !(await verifyPassword(currentPassword, account.password_hash))) {
    return json(401, { message: 'Current password is incorrect.' });
  }
  if (await verifyPassword(newPassword, account.password_hash)) {
    return json(422, { message: 'Choose a password different from your current one.' });
  }
  await env.DB.prepare('UPDATE accounts SET password_hash = ? WHERE id = ?')
    .bind(await hashPassword(newPassword), adminId)
    .run();
  return json(200, { message: 'Password changed successfully.' });
}

async function handleAdminPasswordReset(request, env, method, url) {
  if (method !== 'POST') return methodNotAllowed();

  const input = await readJson(request);
  if (!isPlainObject(input)) {
    return json(400, { message: 'Invalid request body.' });
  }
  const action = typeof input.action === 'string' ? input.action : '';

  if (action === 'request') {
    if (!(await isResetEmailEnabled(env)) || !isResetEmailConfigured(env)) {
      return json(503, { message: 'Admin password reset email is unavailable. Ask an administrator to configure and enable email delivery.' });
    }
    const email = String(input.email ?? '').trim().toLowerCase();
    if (!isEmail(email)) return json(422, { message: 'Enter a valid admin email address.' });
    const adminForReset = await env.DB.prepare(
      "SELECT id, full_name FROM accounts WHERE email = ? AND role = 'admin' AND status = 'active' LIMIT 1",
    )
      .bind(email)
      .first();
    if (!adminForReset) return json(200, { message: 'If that active admin account exists, a reset email has been sent.' });

    const resetToken = randomHex(32);
    await env.DB.prepare(
      'UPDATE accounts SET password_reset_token_hash = ?, password_reset_expires_at = ? WHERE id = ?',
    )
      .bind(await sha256Hex(resetToken), expiresAt(30), Number(adminForReset.id))
      .run();
    const resetUrl = new URL('/admin/admin-forgot-password.html', url.origin);
    resetUrl.searchParams.set('token', resetToken);
    const delivered = await sendPasswordResetEmail(env, email, adminForReset.full_name, resetUrl.toString());
    if (!delivered) {
      await clearResetToken(env, Number(adminForReset.id));
      return json(502, { message: 'Could not send the reset email. Check Resend configuration and try again.' });
    }
    return json(200, { message: 'If that active admin account exists, a reset email has been sent.' });
  }

  const token = typeof input.token === 'string' ? input.token : '';
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return json(422, { message: 'This confirmation link is invalid or has expired.' });
  }
  const admin = await findAccountByResetToken(env, token, 'admin');
  if (!admin) {
    return json(410, { message: 'This confirmation link is invalid or has expired. Please request another.' });
  }
  if (action === 'validate') {
    return json(200, { email: admin.email });
  }
  if (action !== 'reset') {
    return json(422, { message: 'Unknown password reset action.' });
  }

  const password = typeof input.newPassword === 'string' ? input.newPassword : '';
  if (!isStrongPassword(password)) {
    return json(422, {
      message: 'Password must have 6+ characters, an uppercase letter, a number, and a special character.',
    });
  }
  await env.DB.prepare(
    'UPDATE accounts SET password_hash = ?, password_reset_token_hash = NULL, password_reset_expires_at = NULL WHERE id = ?',
  )
    .bind(await hashPassword(password), Number(admin.id))
    .run();
  return json(200, { message: 'Password reset successfully. Redirecting to admin login...' });
}

async function handleAdminEmailSettings(request, env, method) {
  const session = await getSession(request, env);
  if (!session?.admin_account_id) {
    return json(401, { message: 'Please log in to the admin account again.' });
  }
  const admin = await env.DB.prepare(
    "SELECT id FROM accounts WHERE id = ? AND role = 'admin' AND status = 'active'",
  )
    .bind(Number(session.admin_account_id))
    .first();
  if (!admin) return json(401, { message: 'Admin access is unavailable. Please log in again.' });

  const configured = isResetEmailConfigured(env);
  if (method === 'GET') {
    return json(200, { enabled: await isResetEmailEnabled(env), configured });
  }
  if (method !== 'POST') return methodNotAllowed();

  const input = await readJson(request);
  if (typeof input?.enabled !== 'boolean') {
    return json(422, { message: 'Choose whether password reset email delivery should be enabled.' });
  }
  if (input.enabled && !configured) {
    return json(503, { message: 'Configure the RESET_KEY secret and RESEND_FROM_EMAIL setting before enabling email delivery.' });
  }
  await env.DB.prepare(
    "INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('password_reset_email_enabled', ?, datetime('now')) ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = datetime('now')",
  )
    .bind(input.enabled ? '1' : '0')
    .run();
  return json(200, { enabled: input.enabled, configured });
}

function isResetEmailConfigured(env) {
  return typeof getResendApiKey(env) === 'string'
    && getResendApiKey(env).trim() !== ''
    && typeof env.RESEND_FROM_EMAIL === 'string'
    && isEmail(env.RESEND_FROM_EMAIL.trim());
}

function getResendApiKey(env) {
  return typeof env.RESET_KEY === 'string' && env.RESET_KEY.trim() !== ''
    ? env.RESET_KEY
    : env.RESEND_API_KEY;
}

async function isResetEmailEnabled(env) {
  const setting = await env.DB.prepare(
    "SELECT setting_value FROM app_settings WHERE setting_key = 'password_reset_email_enabled' LIMIT 1",
  ).first();
  return setting?.setting_value === '1';
}

async function clearResetToken(env, accountId) {
  await env.DB.prepare(
    'UPDATE accounts SET password_reset_token_hash = NULL, password_reset_expires_at = NULL WHERE id = ?',
  )
    .bind(accountId)
    .run();
}

async function sendPasswordResetEmail(env, recipient, fullName, resetUrl) {
  if (!isResetEmailConfigured(env)) return false;
  const displayName = String(fullName || 'there');
  const escapeHtml = (value) => value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
  const safeName = escapeHtml(displayName);
  const safeUrl = escapeHtml(resetUrl);

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${getResendApiKey(env)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `TipidTracker <${env.RESEND_FROM_EMAIL.trim()}>`,
        to: [recipient],
        subject: 'Reset your TipidTracker password',
        html: `<p>Hi ${safeName},</p><p>Use the link below to reset your TipidTracker password. It expires in 30 minutes and can only be used once.</p><p><a href="${safeUrl}">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`,
        text: `Hi ${displayName},\n\nReset your TipidTracker password using this link (expires in 30 minutes):\n${resetUrl}\n\nIf you did not request this, ignore this email.`,
      }),
    });
    if (!response.ok) {
      console.error('[tipidtracker] Resend request failed:', response.status, await response.text());
      return false;
    }
    return true;
  } catch (error) {
    console.error('[tipidtracker] Resend request failed:', error);
    return false;
  }
}

async function handleTestDatabase(env) {
  await env.DB.prepare('SELECT 1 AS ok').first();
  return new Response('Connected to the database!', {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

/* ----------------------------------------------------------------- sessions */

async function startSession(env, request, url, { accountId = null, adminId = null }) {
  const previousId = parseCookies(request.headers.get('cookie'))[SESSION_COOKIE];
  const id = randomHex(32);
  const expires = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  const statements = [env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(new Date().toISOString())];
  if (previousId) {
    statements.push(env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(previousId));
  }
  statements.push(
    env.DB.prepare('INSERT INTO sessions (id, account_id, admin_account_id, expires_at) VALUES (?, ?, ?, ?)').bind(
      id,
      accountId,
      adminId,
      expires,
    ),
  );
  await env.DB.batch(statements);
  return { id, cookie: sessionCookie(id, request, url) };
}

async function getSession(request, env) {
  const id = parseCookies(request.headers.get('cookie'))[SESSION_COOKIE];
  if (!id) return null;
  return env.DB.prepare('SELECT id, account_id, admin_account_id FROM sessions WHERE id = ? AND expires_at > ?')
    .bind(id, new Date().toISOString())
    .first();
}

function sessionCookie(value, request, url) {
  const parts = [`${SESSION_COOKIE}=${value}`, 'Path=/', 'HttpOnly', `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`];
  if (isSecureRequest(request, url)) {
    parts.push('Secure', 'SameSite=None');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function clearSessionCookie(request) {
  const parts = [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  parts.push('SameSite=Lax');
  return parts.join('; ');
}

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    try {
      cookies[name] = decodeURIComponent(value);
    } catch {
      cookies[name] = value;
    }
  }
  return cookies;
}

function isSecureRequest(request, url) {
  if (url.protocol === 'https:') return true;
  const forwarded = request.headers.get('x-forwarded-proto');
  if (forwarded && forwarded.split(',')[0].trim() === 'https') return true;
  const host = url.hostname;
  return host !== 'localhost' && host !== '127.0.0.1' && host !== '::1' && host !== '[::1]';
}

/* ----------------------------------------------------------------- passwords */

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await pbkdf2(password, salt, PASSWORD_ITERATIONS, 32);
  return `pbkdf2$${PASSWORD_ITERATIONS}$${toBase64(salt)}$${toBase64(derived)}`;
}

async function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1000) return false;
  let salt;
  let expected;
  try {
    salt = fromBase64(parts[2]);
    expected = fromBase64(parts[3]);
  } catch {
    return false;
  }
  const derived = await pbkdf2(password, salt, iterations, expected.length);
  return timingSafeEqual(derived, expected);
}

async function pbkdf2(password, salt, iterations, length) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

function timingSafeEqual(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function toBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function randomHex(byteLength) {
  return [...crypto.getRandomValues(new Uint8Array(byteLength))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function isStrongPassword(password) {
  return (
    password.length >= 6 &&
    password.length <= 72 &&
    /[A-Z]/.test(password) &&
    /[0-9]/.test(password) &&
    [...password].some((character) => SPECIAL_CHARACTERS.includes(character))
  );
}

/* ------------------------------------------------------------------- helpers */

async function findAccountByResetToken(env, token, role) {
  return env.DB.prepare(
    "SELECT id, email FROM accounts WHERE password_reset_token_hash = ? AND password_reset_expires_at > ? AND role = ? AND status = 'active' LIMIT 1",
  )
    .bind(await sha256Hex(token), new Date().toISOString(), role)
    .first();
}

function json(status, payload, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

function methodNotAllowed() {
  return json(405, { message: 'Method not allowed.' });
}

async function readJson(request) {
  try {
    const body = await request.json();
    return isPlainObject(body) ? body : null;
  } catch {
    return null;
  }
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEmail(value) {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

function isSchoolEmail(email) {
  const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();
  return /(?:^|\.)edu(?:\.ph)?$/.test(domain);
}

function isNumeric(value) {
  return typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value));
}

function isImageDataUrl(value) {
  return /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(value);
}

function isUniqueViolation(error) {
  const message = String(error?.message ?? '');
  return /UNIQUE constraint failed|SQLITE_CONSTRAINT/i.test(message);
}

function optionalText(value) {
  if (value === undefined || value === null || value === '') return null;
  return String(value);
}

function textOrZero(value) {
  if (value === undefined || value === null || value === '') return '0';
  return String(value);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function expiresAt(minutes) {
  return new Date(Date.now() + minutes * 60 * 1000).toISOString();
}

function placeholders(count) {
  return Array.from({ length: count }, () => '?').join(',');
}

function chunkArray(items, size) {
  const chunks = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

class ValidationError extends Error {}
