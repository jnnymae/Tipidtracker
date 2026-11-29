(() => {
  const loader = document.currentScript;
  const pageScript = loader?.dataset.page;

  function loadPage() {
    if (!pageScript) return;
    const page = document.createElement('script');
    page.src = pageScript;
    page.onerror = () => console.error(`Could not load ${pageScript}.`);
    document.body.append(page);
  }

  async function refreshAdminCache() {
    const response = await fetch('../api/admin-data.php');
    const data = await response.json();
    if (response.status === 401) {
      window.location.replace('admin-login.html');
      throw new Error('Admin login session expired. Redirecting to login.');
    }
    if (!response.ok) throw new Error(data.message || 'Could not load database data.');

    const prefixes = ['tipidTrackerBudget:', 'tipidTrackerExpenses:', 'tipidTrackerSavingGoals:'];
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key && prefixes.some((prefix) => key.startsWith(prefix))) localStorage.removeItem(key);
    }
    localStorage.setItem('registeredUsers', JSON.stringify(data.users));
    data.users.forEach((user) => {
      const email = user.email.toLowerCase();
      if (data.budgets[email]) {
        localStorage.setItem(`tipidTrackerBudget:${email}`, JSON.stringify(data.budgets[email]));
      }
      localStorage.setItem(`tipidTrackerExpenses:${email}`, JSON.stringify(data.expenses[email] || []));
      localStorage.setItem(`tipidTrackerSavingGoals:${email}`, JSON.stringify(data.goals[email] || []));
    });
  }

  refreshAdminCache()
    .then(loadPage)
    .catch((error) => {
      console.error('Could not refresh admin data from the database.', error);
      if (error.message.includes('Redirecting to login')) return;
      const notice = document.createElement('p');
      notice.setAttribute('role', 'alert');
      notice.textContent = `Could not load the latest database data: ${error.message}`;
      notice.style.cssText = 'margin:24px;padding:16px;border:1px solid #b42318;color:#b42318;background:#fff;font:16px sans-serif';
      document.body.prepend(notice);
      loadPage();
    });
})();
