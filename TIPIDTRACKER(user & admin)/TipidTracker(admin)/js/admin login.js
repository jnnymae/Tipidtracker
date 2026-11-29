const adminLoginForm = document.getElementById("adminLoginForm");
const adminEmail = document.getElementById("adminEmail");
const adminPassword = document.getElementById("adminPassword");
const rememberAdmin = document.getElementById("rememberAdmin");
const loginStatus = document.getElementById("loginStatus");
const toggleAdminPassword = document.getElementById("toggleAdminPassword");

toggleAdminPassword.addEventListener("click", () => {
  const isPasswordHidden = adminPassword.type === "password";
  adminPassword.type = isPasswordHidden ? "text" : "password";
  toggleAdminPassword.setAttribute("aria-label", isPasswordHidden ? "Hide password" : "Show password");
});

const rememberedAdminEmail = localStorage.getItem("rememberedAdminEmail");
if (rememberedAdminEmail) {
  adminEmail.value = rememberedAdminEmail;
  rememberAdmin.checked = true;
}

adminLoginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = adminEmail.value.trim().toLowerCase();
  const password = adminPassword.value;
  if (!email || !password) {
    loginStatus.textContent = "Please enter your email and password.";
    return;
  }

  loginStatus.textContent = "Signing in…";
  try {
    const response = await fetch("../api/admin-login.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const result = await response.json();
    if (!response.ok) {
      loginStatus.textContent = result.message || "Admin login failed.";
      return;
    }

    const dataResponse = await fetch("../api/admin-data.php");
    const data = await dataResponse.json();
    if (!dataResponse.ok) {
      loginStatus.textContent = data.message || "Could not load database records.";
      return;
    }

    // Admin pages currently render from localStorage; hydrate that cache from MySQL.
    const prefixes = ["tipidTrackerBudget:", "tipidTrackerExpenses:", "tipidTrackerSavingGoals:"];
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key && prefixes.some((prefix) => key.startsWith(prefix))) localStorage.removeItem(key);
    }
    localStorage.setItem("registeredUsers", JSON.stringify(data.users));
    data.users.forEach((user) => {
      const scope = user.email.toLowerCase();
      if (data.budgets[scope]) localStorage.setItem(`tipidTrackerBudget:${scope}`, JSON.stringify(data.budgets[scope]));
      localStorage.setItem(`tipidTrackerExpenses:${scope}`, JSON.stringify(data.expenses[scope] || []));
      localStorage.setItem(`tipidTrackerSavingGoals:${scope}`, JSON.stringify(data.goals[scope] || []));
    });

    let admins = [];
    try {
      const saved = JSON.parse(localStorage.getItem("registeredAdmins") || "[]");
      if (Array.isArray(saved)) admins = saved;
    } catch { /* Rebuild an unreadable local admin cache. */ }
    const currentAdmin = admins.find((admin) => admin.email?.toLowerCase() === email) || {
      email,
      role: "Administrator",
      fullName: result.admin.fullName,
    };
    currentAdmin.fullName = result.admin.fullName;
    currentAdmin.lastLoginAt = new Date().toISOString();
    if (!admins.includes(currentAdmin)) admins.push(currentAdmin);
    localStorage.setItem("registeredAdmins", JSON.stringify(admins));

    if (rememberAdmin.checked) localStorage.setItem("rememberedAdminEmail", email);
    else localStorage.removeItem("rememberedAdminEmail");

    sessionStorage.setItem("currentAdminEmail", email);
    sessionStorage.setItem("currentAdminRole", "Administrator");
    window.location.href = "admin dashboard.html";
  } catch (error) {
    console.error("Admin login failed.", error);
    const detail = error instanceof Error ? error.message : String(error);
    loginStatus.textContent = `Login request failed: ${detail}. Open this page through localhost and check Apache/MySQL.`;
  }
});
