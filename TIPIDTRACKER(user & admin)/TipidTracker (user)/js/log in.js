// Toggle Password Visibility
const togglePassword = document.getElementById('togglePassword');
const passwordInput = document.getElementById('password');
const eyeIcon = document.getElementById('eyeIcon');

if (togglePassword) {
  togglePassword.addEventListener('click', function () {
    const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
    passwordInput.setAttribute('type', type);

    if (type === 'text') {
      eyeIcon.innerHTML = `
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
        <line x1="1" y1="1" x2="23" y2="23"></line>
      `;
    } else {
      eyeIcon.innerHTML = `
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
        <circle cx="12" cy="12" r="3"></circle>
      `;
    }
  });
}

//Automatically fill the email field if the user has previously logged in and checked "Remember Me"
window.addEventListener('DOMContentLoaded', function() {
  const rememberedEmail = localStorage.getItem('rememberedEmail');
  if (rememberedEmail) {
    document.getElementById('email').value = rememberedEmail;
    document.getElementById('rememberMe').checked = true;
  }
});

document.getElementById('loginForm').addEventListener('submit', async function(event) {
  event.preventDefault(); // Prevent default page refresh/form submission

  const emailInput = document.getElementById('email');
  const rememberMeCheckbox = document.getElementById('rememberMe');

  const email = emailInput.value.trim().toLowerCase();
  const password = passwordInput.value;

  // Basic empty fields check
  if (!email || !password) {
    alert('Please fill out all fields.');
    return;
  }

  try {
    // One shared login form serves both account types. The server decides the
    // role; admins are sent to the separate admin area after authentication.
    const adminResponse = await fetch('../api/admin-login.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const adminResult = await adminResponse.json();
    if (adminResponse.ok) {
      const dataResponse = await fetch('../api/admin-data.php');
      const data = await dataResponse.json();
      if (!dataResponse.ok) throw new Error(data.message || 'Could not load admin records.');

      const prefixes = ['tipidTrackerBudget:', 'tipidTrackerExpenses:', 'tipidTrackerSavingGoals:'];
      for (let index = localStorage.length - 1; index >= 0; index -= 1) {
        const key = localStorage.key(index);
        if (key && prefixes.some(prefix => key.startsWith(prefix))) localStorage.removeItem(key);
      }
      localStorage.setItem('registeredUsers', JSON.stringify(data.users));
      data.users.forEach(user => {
        const scope = user.email.toLowerCase();
        if (data.budgets[scope]) localStorage.setItem(`tipidTrackerBudget:${scope}`, JSON.stringify(data.budgets[scope]));
        localStorage.setItem(`tipidTrackerExpenses:${scope}`, JSON.stringify(data.expenses[scope] || []));
        localStorage.setItem(`tipidTrackerSavingGoals:${scope}`, JSON.stringify(data.goals[scope] || []));
      });
      if (rememberMeCheckbox.checked) localStorage.setItem('rememberedEmail', email);
      else localStorage.removeItem('rememberedEmail');
      sessionStorage.setItem('currentAdminEmail', email);
      sessionStorage.setItem('currentAdminRole', 'Administrator');
      window.location.href = '../TipidTracker(admin)/admin dashboard.html';
      return;
    }

    const emailDomain = email.split('@')[1] || '';
    if (!/(?:^|\.)edu(?:\.ph)?$/i.test(emailDomain)) {
      alert('Please log in using your school email address.');
      emailInput.focus();
      return;
    }

    const response = await fetch('../api/login.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const result = await response.json();
    if (!response.ok) {
      alert(result.message || 'Login failed. Please try again.');
      return;
    }

    const dataResponse = await fetch('../api/data.php');
    const accountData = await dataResponse.json();
    if (!dataResponse.ok) {
      alert(accountData.message || 'Could not load your account data. Please log in again.');
      return;
    }

    const accountKey = result.user.email.toLowerCase();
    const storageKeys = {
      budget: `tipidTrackerBudget:${accountKey}`,
      expenses: `tipidTrackerExpenses:${accountKey}`,
      goals: `tipidTrackerSavingGoals:${accountKey}`
    };
    const readStored = (key, fallback) => {
      try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
      catch { return fallback; }
    };
    const localBudget = readStored(storageKeys.budget, null);
    const localExpenses = readStored(storageKeys.expenses, []);
    const localGoals = readStored(storageKeys.goals, []);
    const migrate = async (type, data) => fetch('../api/data.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, data })
    });

    // Move existing browser-only records to MySQL on first login after this update.
    if (!Object.keys(accountData.budget.periodBudgets || {}).length && localBudget?.periodBudgets) {
      const migrated = await migrate('budget', localBudget);
      if (!migrated.ok) throw new Error('Could not migrate your budget.');
      accountData.budget = localBudget;
    } else {
      localStorage.setItem(storageKeys.budget, JSON.stringify(accountData.budget));
    }
    if (!accountData.expenses.length && Array.isArray(localExpenses) && localExpenses.length) {
      const migrated = await migrate('expenses', localExpenses);
      if (!migrated.ok) throw new Error('Could not migrate your expenses.');
      accountData.expenses = localExpenses;
    } else {
      localStorage.setItem(storageKeys.expenses, JSON.stringify(accountData.expenses));
    }
    if (!accountData.goals.length && Array.isArray(localGoals) && localGoals.length) {
      const migrated = await migrate('goals', localGoals);
      if (!migrated.ok) throw new Error('Could not migrate your savings goals.');
      accountData.goals = localGoals;
    } else {
      localStorage.setItem(storageKeys.goals, JSON.stringify(accountData.goals));
    }

    if (rememberMeCheckbox.checked) {
      localStorage.setItem('rememberedEmail', email);
    } else {
      localStorage.removeItem('rememberedEmail');
    }

    // Profile fields and photo are still stored locally; seed a profile record
    // for accounts created through the database-backed registration flow.
    let registeredUsers = [];
    try {
      const savedUsers = JSON.parse(localStorage.getItem('registeredUsers') || '[]');
      if (Array.isArray(savedUsers)) registeredUsers = savedUsers;
    } catch (error) {
      console.warn('Could not read locally saved profile data.', error);
    }
    const localProfile = registeredUsers.find(
      user => typeof user.email === 'string' && user.email.toLowerCase() === result.user.email.toLowerCase()
    );
    if (localProfile) {
      localProfile.fullName = result.user.fullName;
      localProfile.phoneNumber = accountData.user.phoneNumber || localProfile.phoneNumber || '';
      localProfile.department = accountData.user.department || localProfile.department || '';
      localProfile.profilePhoto = accountData.user.profilePhoto || localProfile.profilePhoto;
    } else {
      registeredUsers.push({
        fullName: result.user.fullName,
        email: result.user.email,
        jobTitle: 'Student',
        phoneNumber: accountData.user.phoneNumber || '',
        department: accountData.user.department || '',
        profilePhoto: accountData.user.profilePhoto || null,
        dateJoined: accountData.user.dateJoined || new Date().toISOString().slice(0, 10)
      });
    }
    localStorage.setItem('registeredUsers', JSON.stringify(registeredUsers));
    const savedProfile = registeredUsers.find((user) =>
      typeof user.email === 'string' && user.email.toLowerCase() === result.user.email.toLowerCase()
    );
    if (savedProfile && (
      (!accountData.user.profilePhoto && savedProfile.profilePhoto)
      || (!accountData.user.phoneNumber && savedProfile.phoneNumber)
      || (!accountData.user.department && savedProfile.department)
    )) {
      await fetch('../api/profile.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(savedProfile)
      });
    }

    sessionStorage.setItem('currentUserName', result.user.fullName);
    sessionStorage.setItem('currentUserEmail', result.user.email);
    window.location.href = 'dashboard.html';
  } catch (error) {
    alert('Could not connect to the server. Make sure you opened this page through localhost and Apache is running.');
  }
});
