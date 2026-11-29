const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2
});

const categoryColors = {
  Food: "#a94316",
  Drinks: "#17649a",
  Transport: "#3556c7",
  School: "#397243",
  Entertainment: "#a134a0",
  Other: "#4a1975"
};
const profilePhotoPattern = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;

function readArray(key) {
  const value = JSON.parse(localStorage.getItem(key) || "[]");
  return Array.isArray(value) ? value : [];
}

function getScopedStorageKey(prefix, scope) {
  return scope ? `${prefix}:${scope}` : prefix;
}

function getLocalDateValue(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function getPeriodRange(period, date = new Date()) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (period === "weekly") {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  } else if (period === "monthly") {
    start.setDate(1);
  } else if (period !== "daily") {
    throw new Error("Saved budget does not contain a valid allowance period.");
  }

  const end = new Date(start);
  if (period === "weekly") {
    end.setDate(end.getDate() + 6);
  } else if (period === "monthly") {
    end.setMonth(end.getMonth() + 1, 0);
  }

  return { start: getLocalDateValue(start), end: getLocalDateValue(end) };
}

function readBudget(scope) {
  const savedText = localStorage.getItem(getScopedStorageKey("tipidTrackerBudget", scope));
  if (!savedText) {
    return null;
  }

  const budget = JSON.parse(savedText);
  if (!budget || typeof budget !== "object" || Array.isArray(budget)) {
    throw new TypeError("Saved budget must be an object.");
  }
  return budget;
}

function getAllowance(budget) {
  if (!budget) {
    return 0;
  }

  const periodBudget = budget.periodBudgets?.[budget.period];
  const amountText = periodBudget?.allowance ?? budget.allowance ?? budget.amount;
  const amount = Number(amountText);
  if (
    amountText === undefined
    || amountText === null
    || String(amountText).trim() === ""
    || !Number.isFinite(amount)
    || amount < 0
  ) {
    throw new Error("Saved budget does not contain a valid allowance.");
  }

  if (periodBudget && periodBudget.range !== undefined) {
    const range = getPeriodRange(budget.period);
    if (periodBudget.range !== `${range.start}:${range.end}`) {
      return 0;
    }
  }

  return amount;
}

function getPeriodSavings(goals, start, end) {
  // Contribution records ang gamiton aron masala ang savings sumala sa active period.
  const seenIds = new Set();
  return goals.reduce((total, goal) => {
    if (goal?.contributions === undefined) {
      return total;
    }
    if (!Array.isArray(goal.contributions)) {
      throw new Error("Saved goal contributions must be a list.");
    }

    return goal.contributions.reduce((goalTotal, contribution) => {
      const amount = Number(contribution?.amount);
      if (
        typeof contribution?.id !== "string"
        || !contribution.id
        || !Number.isFinite(amount)
        || amount <= 0
        || typeof contribution.date !== "string"
        || Number.isNaN(new Date(`${contribution.date}T12:00:00`).getTime())
      ) {
        throw new Error("Saved contribution contains invalid details.");
      }
      if (seenIds.has(contribution.id)) {
        return goalTotal;
      }
      seenIds.add(contribution.id);
      return contribution.date >= start && contribution.date <= end
        ? goalTotal + Math.round(amount * 100)
        : goalTotal;
    }, total);
  }, 0) / 100;
}

function getExpenseCategory(expense) {
  if (expense.category === "Food & Drinks") {
    return /\b(water|drinks?|beverages?|coffee|tea|juice|soda|milk)\b/i.test(expense.description || "")
      ? "Drinks"
      : "Food";
  }
  return categoryColors[expense.category] ? expense.category : "Other";
}

function sumAmount(items) {
  return items.reduce((total, item) => total + (Number(item.amount) || 0), 0);
}

function formatDate(value) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

// Kuhaa ang unique account emails una i-total ang ilang budget, gasto, ug savings.
const users = readArray("registeredUsers");
const accountScopes = [...new Set(
  users
    .map((user) => String(user?.email || "").trim().toLowerCase())
    .filter(Boolean),
)];
const allExpenses = accountScopes.flatMap((scope) =>
  readArray(getScopedStorageKey("tipidTrackerExpenses", scope)),
);
const allSavings = accountScopes.flatMap((scope) =>
  readArray(getScopedStorageKey("tipidTrackerSavingGoals", scope)),
);

const accountSummaries = accountScopes.map((scope) => {
  const budget = readBudget(scope);
  const expenses = readArray(getScopedStorageKey("tipidTrackerExpenses", scope));
  const savings = readArray(getScopedStorageKey("tipidTrackerSavingGoals", scope));
  if (!budget) {
    return { allowance: 0, savings: 0, remaining: 0 };
  }

  const allowance = getAllowance(budget);
  const { start, end } = getPeriodRange(budget.period);
  const periodExpenses = expenses
    .filter((expense) => expense.date >= start && expense.date <= end)
    .reduce((total, expense) => total + (Number(expense.amount) || 0), 0);
  const periodSavings = getPeriodSavings(savings, start, end);

  return {
    allowance,
    savings: periodSavings,
    remaining: allowance - periodExpenses - periodSavings,
  };
});

const totalAllowance = accountSummaries.reduce((total, account) => total + account.allowance, 0);
const totalExpenses = sumAmount(allExpenses);
const totalSavings = accountSummaries.reduce((total, account) => total + account.savings, 0);
const totalRemaining = accountSummaries.reduce((total, account) => total + account.remaining, 0);

document.querySelector("#totalUsers").textContent = users.length;
document.querySelector("#totalAllowance").textContent = pesoFormatter.format(totalAllowance);
document.querySelector("#totalExpenses").textContent = pesoFormatter.format(totalExpenses);
document.querySelector("#totalSavings").textContent = pesoFormatter.format(totalSavings);
document.querySelector("#remainingBalances").textContent =
  pesoFormatter.format(totalRemaining);

const categoryTotals = {};
allExpenses.forEach((expense) => {
  const category = getExpenseCategory(expense);
  categoryTotals[category] = (categoryTotals[category] || 0) + (Number(expense.amount) || 0);
});

const desiredCategories = ["Food", "Drinks", "Transport", "School", "Entertainment", "Other"];
const categoryList = document.querySelector("#categoryList");
categoryList.innerHTML = "";
const categoryMaximum = Math.max(
  ...desiredCategories.map((category) => categoryTotals[category] || 0),
  1
);

desiredCategories.forEach((category) => {
  const amount = categoryTotals[category] || 0;
  const row = document.createElement("div");
  row.className = "category-row";
  row.innerHTML = `
    <span>${category}</span>
    <div class="category-bar"><span></span></div>
    <strong>${pesoFormatter.format(amount)}</strong>
  `;
  const fill = row.querySelector(".category-bar span");
  fill.style.width = `${amount ? Math.max((amount / categoryMaximum) * 100, 3) : 0}%`;
  fill.style.background = categoryColors[category];
  categoryList.append(row);
});

const usedPercent = totalAllowance > 0 ? (totalExpenses / totalAllowance) * 100 : 0;
document.querySelector("#budgetUsedPercent").textContent = `${usedPercent.toFixed(1)}%`;
document.querySelector("#budgetUsedFill").style.width = `${Math.min(usedPercent, 100)}%`;

const sortedUsers = [...users].sort((a, b) =>
  String(b.dateJoined || "").localeCompare(String(a.dateJoined || ""))
);

function createRegistrationRow(user) {
  const row = document.createElement("div");
  row.className = "registration-row";
  const name = (user.fullName || user.email || "U").trim();
  const initial = name.charAt(0).toUpperCase();
  const status = user.status === "Suspended" ? "Suspended" : "Active";

  row.innerHTML = `
    <div class="registration-avatar"></div>
    <div class="registration-copy">
      <strong>${name}</strong>
      <span>${formatDate(user.dateJoined)}</span>
    </div>
    <div class="registration-actions">
      <span class="status-pill ${status === "Active" ? "status-active" : "status-suspended"}">${status}</span>
      <a class="view-student">View Student</a>
    </div>
  `;

  const viewLink = row.querySelector(".view-student");
  const detailsUrl = new URL("student details.html", window.location.href);
  detailsUrl.searchParams.set("email", String(user.email || ""));
  viewLink.href = detailsUrl.href;
  viewLink.setAttribute("aria-label", `View ${name}'s details`);

  const avatar = row.querySelector(".registration-avatar");
  if (typeof user.profilePhoto === "string" && profilePhotoPattern.test(user.profilePhoto)) {
    const photo = document.createElement("img");
    photo.src = user.profilePhoto;
    photo.alt = `${name} profile picture`;
    photo.addEventListener("error", () => {
      avatar.textContent = initial;
    });
    avatar.append(photo);
  } else {
    avatar.textContent = initial;
  }

  return row;
}

const registrationList = document.querySelector("#registrationList");
registrationList.innerHTML = "";
const recentUsers = sortedUsers.slice(0, 4);

if (recentUsers.length === 0) {
  registrationList.textContent = "No registered users yet.";
} else {
  recentUsers.forEach((user) => registrationList.append(createRegistrationRow(user)));
}

document.querySelector("#activeUsers").textContent =
  users.filter((user) => user.status !== "Suspended").length;
document.querySelector("#suspendedUsers").textContent =
  users.filter((user) => user.status === "Suspended").length;

const now = new Date();
document.querySelector("#newUsersMonth").textContent = users.filter((user) => {
  const date = new Date(user.dateJoined);
  return !Number.isNaN(date.getTime())
    && date.getFullYear() === now.getFullYear()
    && date.getMonth() === now.getMonth();
}).length;

document.querySelector("#activeGoals").textContent =
  allSavings.filter((goal) => !goal.completed).length;

document.querySelector("#adminDate span").textContent =
  new Date().toLocaleDateString("en-US", {
    month: "numeric",
    day: "numeric",
    year: "2-digit"
  });

document.querySelector("#viewAllUsers").addEventListener("click", () => {
  window.location.href = "users.html";
});
