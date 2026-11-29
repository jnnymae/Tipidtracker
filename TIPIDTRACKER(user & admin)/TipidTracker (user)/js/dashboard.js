const dashboardDate = document.querySelector("#dashboardDate");
const dashboardUserName = document.querySelector("#dashboardUserName");
const signoutLink = document.querySelector(".signout-link");
const dashboardAllowance = document.querySelector("#dashboardAllowance");
const dashboardAllowanceNote = document.querySelector("#dashboardAllowanceNote");
const dashboardSavings = document.querySelector("#dashboardSavings");
const dashboardSavingsNote = document.querySelector("#dashboardSavingsNote");
const dashboardTotalExpenses = document.querySelector("#dashboardTotalExpenses");
const dashboardTotalExpensesNote = document.querySelector("#dashboardTotalExpensesNote");
const recentExpenses = document.querySelector("#recentExpenses");
const dashboardRemainingBalance = document.querySelector("#dashboardRemainingBalance");
const dashboardRemainingBalanceNote = document.querySelector("#dashboardRemainingBalanceNote");
const budgetAllowanceBreakdown = document.querySelector("#budgetAllowanceBreakdown");
const budgetSavingsBreakdown = document.querySelector("#budgetSavingsBreakdown");
const budgetRemainingBreakdown = document.querySelector("#budgetRemainingBreakdown");
const budgetExpensesBreakdown = document.querySelector("#budgetExpensesBreakdown");
const budgetUsage = document.querySelector(".budget-progress");
const budgetUsageFill = document.querySelector(".budget-progress-fill");
const budgetUsagePercentage = document.querySelector(".budget-percentage");
const budgetNote = document.querySelector("#budgetNote");
const dashboardGoalName = document.querySelector(".goal-name-slot");
const dashboardGoalDescription = document.querySelector(".goal-description-text");
const dashboardGoalDescriptionContainer = document.querySelector(".goal-description");
const dashboardGoalTarget = document.querySelector(".goal-target span");
const dashboardGoalSavedAmounts = document.querySelectorAll(".goal-saved-amount strong");
const dashboardGoalProgress = document.querySelector(".goal-progress-track");
const dashboardGoalProgressFill = document.querySelector(".goal-progress-fill");
const dashboardGoalPercentage = document.querySelector(".goal-percentage");
const signedInEmail = sessionStorage.getItem("currentUserEmail")?.trim().toLowerCase();
// Gamit ang account email sa storage key aron tagsa-tagsa ang dashboard data.
const getStorageKey = (key) => signedInEmail ? `${key}:${signedInEmail}` : key;
const budgetStorageKey = getStorageKey("tipidTrackerBudget");
const expenseStorageKey = getStorageKey("tipidTrackerExpenses");
const savingsStorageKey = getStorageKey("tipidTrackerSavingGoals");
const budgetPeriods = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly"
};
let dashboardBudgetRolloverTimer;
const expenseCategoryIcons = {
  Food: "images/Dashboard img/Food icon.png",
  Drinks: "images/Dashboard img/Beverages.png",
  Transport: "images/Dashboard img/Transport icon.png",
  School: "images/Dashboard img/School icon.png",
  Entertainment: "images/Dashboard img/entertainment icon.png"
};
const defaultExpenseIcon = "images/Global images/Expenses icon.png";

function getExpenseCategory(expense) {
  if (expense.category === "Food & Drinks") {
    return /\b(water|drinks?|beverages?|coffee|tea|juice|soda|milk)\b/i.test(expense.description)
      ? "Drinks"
      : "Food";
  }

  return expense.category;
}

function getExpenseIcon(expense) {
  return expenseCategoryIcons[getExpenseCategory(expense)] ?? defaultExpenseIcon;
}

function getSavedExpenses() {
  const savedExpensesText = localStorage.getItem(expenseStorageKey);
  if (!savedExpensesText) {
    return [];
  }

  const savedExpenses = JSON.parse(savedExpensesText);
  if (!Array.isArray(savedExpenses)) {
    throw new Error("Saved expenses must be a list.");
  }

  return savedExpenses.map((expense) => {
    const amount = Number(expense?.amount);
    if (
      typeof expense?.description !== "string"
      || !expense.description.trim()
      || !Number.isFinite(amount)
      || amount <= 0
      || typeof expense.date !== "string"
      || Number.isNaN(new Date(`${expense.date}T12:00:00`).getTime())
    ) {
      throw new Error("Saved expense contains invalid details.");
    }

    return { ...expense, amount };
  });
}

function getLocalDateValue(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function getPeriodRange(period, date = new Date()) {
  // Parehas nga local date range ang gamiton sa budget, gasto, ug savings summary.
  if (period === "weekly") {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return { start: getLocalDateValue(start), end: getLocalDateValue(end) };
  }
  if (period === "monthly") {
    return {
      start: getLocalDateValue(new Date(date.getFullYear(), date.getMonth(), 1)),
      end: getLocalDateValue(new Date(date.getFullYear(), date.getMonth() + 1, 0)),
    };
  }
  const today = getLocalDateValue(date);
  return { start: today, end: today };
}

function scheduleBudgetRollover() {
  // I-reload ang dashboard kung moabot na ang sunod nga boundary sa budget period.
  window.clearTimeout(dashboardBudgetRolloverTimer);
  try {
    const savedBudgetText = localStorage.getItem(budgetStorageKey);
    if (!savedBudgetText) {
      return;
    }

    const period = JSON.parse(savedBudgetText)?.period;
    if (!budgetPeriods[period]) {
      return;
    }

    const { end } = getPeriodRange(period);
    const boundary = new Date(`${end}T12:00:00`);
    boundary.setDate(boundary.getDate() + 1);
    boundary.setHours(0, 0, 0, 0);
    const delay = boundary.getTime() - Date.now() + 50;
    dashboardBudgetRolloverTimer = window.setTimeout(() => {
      renderBudgetAllowance();
      scheduleBudgetRollover();
    }, Math.max(delay, 0));
  } catch (error) {
    console.error("Could not schedule the dashboard budget refresh.", error);
  }
}

function getPeriodSavings(start, end) {
  // I-apil lang ang contributions nga petsa naa sulod sa gipili nga range.
  const savedGoalsText = localStorage.getItem(savingsStorageKey);
  const goals = savedGoalsText ? JSON.parse(savedGoalsText) : [];
  if (!Array.isArray(goals)) {
    throw new Error("Saved saving goals must be a list.");
  }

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

function renderDashboardExpenses() {
  // Ipakita ang recent expenses ug totals base lang sa active user's records.
  if (
    !dashboardTotalExpenses
    || !dashboardTotalExpensesNote
    || !budgetExpensesBreakdown
    || !recentExpenses
  ) {
    return;
  }

  try {
    const expenses = getSavedExpenses();
    const total = expenses.reduce((sum, expense) => sum + expense.amount, 0);
    const formattedTotal = new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP",
      minimumFractionDigits: 2
    }).format(total);
    const hasExpenses = total > 0;

    dashboardTotalExpenses.textContent = hasExpenses ? formattedTotal : "No records yet";
    dashboardTotalExpensesNote.textContent = hasExpenses ? "Recorded expenses" : "Expenses will show here";
    if (expenses.length === 0) {
      if (!recentExpenses.classList.contains("expenses-empty")) {
        recentExpenses.className = "empty-state expenses-empty";
        recentExpenses.replaceChildren();
        const heading = document.createElement("h3");
        heading.textContent = "No expenses to show";
        const message = document.createElement("p");
        message.textContent = "Add an expense to see your latest activity here.";
        recentExpenses.append(heading, message);
      }
    } else {
      recentExpenses.className = "recent-expenses-list";
      recentExpenses.replaceChildren();
      const dateFormatter = new Intl.DateTimeFormat("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric"
      });
      const currencyFormatter = new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: "PHP",
        minimumFractionDigits: 2
      });
      expenses
        .sort((left, right) => right.date.localeCompare(left.date))
        .slice(0, 5)
        .forEach((expense) => {
          const item = document.createElement("div");
          item.className = "recent-expense-item";
          const iconContainer = document.createElement("span");
          iconContainer.className = "recent-expense-icon";
          iconContainer.setAttribute("aria-hidden", "true");
          const icon = document.createElement("img");
          icon.src = getExpenseIcon(expense);
          icon.alt = "";
          iconContainer.append(icon);
          const copy = document.createElement("div");
          copy.className = "recent-expense-copy";
          const description = document.createElement("strong");
          description.textContent = expense.description;
          const details = document.createElement("div");
          details.className = "recent-expense-meta";
          const category = getExpenseCategory(expense) || "Other";
          const categoryLabel = document.createElement("span");
          categoryLabel.className = "recent-expense-category";
          categoryLabel.dataset.category = category;
          categoryLabel.textContent = category;
          const expenseDate = new Date(`${expense.date}T12:00:00`);
          const date = document.createElement("span");
          date.className = "recent-expense-date";
          date.textContent = dateFormatter.format(expenseDate);
          details.append(categoryLabel, date);
          const amount = document.createElement("span");
          amount.className = "recent-expense-amount";
          amount.textContent = currencyFormatter.format(expense.amount);
          copy.append(description, details);
          item.append(iconContainer, copy, amount);
          recentExpenses.append(item);
        });
    }
  } catch (error) {
    console.error("Could not load the dashboard expense total.", error);
    dashboardTotalExpenses.textContent = "Unavailable";
    dashboardTotalExpensesNote.textContent = "Could not load expenses";
    budgetExpensesBreakdown.textContent = "Unavailable";
    recentExpenses.className = "expenses-status";
    recentExpenses.textContent = "Could not load recent expenses.";
  }
}

function renderDashboardGoal() {
  if (
    !dashboardGoalName
    || !dashboardGoalDescription
    || !dashboardGoalDescriptionContainer
    || !dashboardGoalTarget
    || dashboardGoalSavedAmounts.length < 2
    || !dashboardGoalProgress
    || !dashboardGoalProgressFill
    || !dashboardGoalPercentage
  ) {
    return;
  }

  const setEmptyGoal = (message) => {
    dashboardGoalName.textContent = message;
    dashboardGoalDescription.textContent = "";
    dashboardGoalDescriptionContainer.hidden = true;
    dashboardGoalTarget.textContent = "—";
    dashboardGoalSavedAmounts[0].textContent = "—";
    dashboardGoalSavedAmounts[1].textContent = "—";
    dashboardGoalProgressFill.style.width = "0%";
    dashboardGoalProgress.setAttribute("aria-valuenow", "0");
    dashboardGoalProgress.setAttribute("aria-valuetext", message);
    dashboardGoalPercentage.textContent = "—";
  };

  try {
    const savedGoalsText = localStorage.getItem(savingsStorageKey);
    const goals = savedGoalsText ? JSON.parse(savedGoalsText) : [];
    if (!Array.isArray(goals)) {
      throw new Error("Saved saving goals must be a list.");
    }

    if (goals.length === 0) {
      setEmptyGoal("No saving goals yet");
      return;
    }

    const goal = goals[0];
    const target = Number(goal?.target);
    const savedAmount = Number(goal?.savedAmount);
    if (
      typeof goal?.name !== "string"
      || !goal.name.trim()
      || !Number.isFinite(target)
      || target <= 0
      || !Number.isFinite(savedAmount)
      || savedAmount < 0
      || typeof goal.description !== "string"
    ) {
      throw new Error("Saved saving goal contains invalid details.");
    }

    const progress = Math.min(100, (savedAmount / target) * 100);
    const currencyFormatter = new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP",
      minimumFractionDigits: 2,
    });
    const formattedProgress = Math.round(progress);
    dashboardGoalName.textContent = goal.name;
    dashboardGoalDescription.textContent = goal.description.trim() || "-";
    dashboardGoalDescriptionContainer.hidden = false;
    dashboardGoalTarget.textContent = currencyFormatter.format(target);
    dashboardGoalSavedAmounts[0].textContent = currencyFormatter.format(savedAmount);
    dashboardGoalSavedAmounts[1].textContent = currencyFormatter.format(target);
    dashboardGoalProgressFill.style.width = `${progress}%`;
    dashboardGoalProgress.setAttribute("aria-valuenow", String(formattedProgress));
    dashboardGoalProgress.setAttribute(
      "aria-valuetext",
      `${formattedProgress}% of ${goal.name} savings goal`,
    );
    dashboardGoalPercentage.textContent = `${formattedProgress}%`;
  } catch (error) {
    console.error("Could not load the dashboard saving goal.", error);
    setEmptyGoal("Could not load saving goal");
  }
}

function renderBudgetAllowance() {
  if (
    !dashboardAllowance
    || !dashboardAllowanceNote
    || !dashboardSavings
    || !dashboardSavingsNote
    || !budgetExpensesBreakdown
    || !dashboardRemainingBalance
    || !dashboardRemainingBalanceNote
    || !budgetAllowanceBreakdown
    || !budgetSavingsBreakdown
    || !budgetRemainingBreakdown
    || !budgetNote
  ) {
    return;
  }

  function showDisconnectedBudget() {
    dashboardAllowance.textContent = "No record yet";
    dashboardAllowanceNote.textContent = "Your budget will show here";
    dashboardSavings.textContent = "No records yet";
    dashboardSavingsNote.textContent = "Savings will show here";
    dashboardRemainingBalance.textContent = "Not available";
    dashboardRemainingBalanceNote.textContent = "Connect your budget first";
    budgetAllowanceBreakdown.textContent = "—";
    budgetExpensesBreakdown.textContent = "—";
    budgetSavingsBreakdown.textContent = "—";
    budgetRemainingBreakdown.textContent = "—";
    if (budgetUsageFill) budgetUsageFill.style.width = "0%";
    if (budgetUsagePercentage) budgetUsagePercentage.textContent = "—";
    if (budgetUsage) {
      budgetUsage.setAttribute("aria-valuenow", "0");
      budgetUsage.setAttribute("aria-valuetext", "Not available until your budget is connected");
    }
    budgetNote.textContent = "Connect your budget to see your breakdown.";
  }

  try {
    const savedBudgetText = localStorage.getItem(budgetStorageKey);
    if (!savedBudgetText) {
      showDisconnectedBudget();
      return;
    }

    const savedBudget = JSON.parse(savedBudgetText);
    const periodLabel = budgetPeriods[savedBudget?.period];
    const periodBudget = savedBudget?.periodBudgets?.[savedBudget.period];
    let allowanceText = periodBudget?.allowance
      ?? savedBudget?.allowance;
    const { start, end } = getPeriodRange(savedBudget.period);
    if (periodBudget?.range && periodBudget.range !== `${start}:${end}`) {
      allowanceText = "0";
    }
    const allowance = Number(allowanceText);
    if (
      !periodLabel
      || typeof allowanceText !== "string"
      || allowanceText.trim() === ""
      || !Number.isFinite(allowance)
      || allowance < 0
    ) {
      throw new Error("Saved budget does not contain a valid allowance.");
    }

    const expenses = getSavedExpenses()
      .filter((expense) => expense.date >= start && expense.date <= end)
      .reduce((total, expense) => total + expense.amount, 0);
    const savings = getPeriodSavings(start, end);
    const currencyFormatter = new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP",
      minimumFractionDigits: 2
    });
    const formattedAllowance = currencyFormatter.format(allowance);
    const formattedExpenses = currencyFormatter.format(expenses);
    const formattedSavings = currencyFormatter.format(savings);
    const formattedRemaining = currencyFormatter.format(allowance - savings - expenses);
    const usedPercent = allowance > 0 ? (expenses / allowance) * 100 : 0;
    const displayedPercent = Math.round(usedPercent * 10) / 10;

    dashboardAllowance.textContent = formattedAllowance;
    dashboardAllowanceNote.textContent = `${periodLabel} allowance`;
    budgetAllowanceBreakdown.textContent = formattedAllowance;
    budgetExpensesBreakdown.textContent = formattedExpenses;
    dashboardSavings.textContent = formattedSavings;
    dashboardSavingsNote.textContent = `${periodLabel} savings`;
    budgetSavingsBreakdown.textContent = formattedSavings;
    dashboardRemainingBalance.textContent = formattedRemaining;
    dashboardRemainingBalanceNote.textContent = `${periodLabel} after savings and expenses`;
    budgetRemainingBreakdown.textContent = formattedRemaining;
    if (budgetUsageFill) budgetUsageFill.style.width = `${Math.min(usedPercent, 100)}%`;
    if (budgetUsagePercentage) budgetUsagePercentage.textContent = `${displayedPercent.toFixed(1)}%`;
    if (budgetUsage) {
      budgetUsage.setAttribute("aria-valuenow", String(Math.min(displayedPercent, 100)));
      budgetUsage.setAttribute("aria-valuetext", `${displayedPercent.toFixed(1)}% of ${periodLabel} allowance used`);
    }
    budgetNote.textContent = `${periodLabel} balance includes expenses and goal contributions dated within this period.`;
  } catch (error) {
    console.error("Could not load the dashboard budget amounts.", error);
    showDisconnectedBudget();
  }
}

if (dashboardUserName) {
  const signedInName = sessionStorage.getItem("currentUserName");
  dashboardUserName.textContent = signedInName || "there";
}

if (dashboardDate) {
  const today = new Date();
  const dateLabel = dashboardDate.querySelector("span");

  if (dateLabel) {
    dateLabel.textContent = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric"
    }).format(today);
  }

  dashboardDate.dateTime = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0")
  ].join("-");
}

renderBudgetAllowance();
scheduleBudgetRollover();
renderDashboardExpenses();
renderDashboardGoal();
window.addEventListener("storage", (event) => {
  if (event.key === budgetStorageKey || event.key === null) {
    renderBudgetAllowance();
    scheduleBudgetRollover();
  }
  if (event.key === expenseStorageKey || event.key === null) {
    renderDashboardExpenses();
    renderBudgetAllowance();
  }
  if (event.key === savingsStorageKey || event.key === null) {
    renderDashboardGoal();
    renderBudgetAllowance();
  }
});

window.addEventListener("tipidtracker-savings-updated", () => {
  renderDashboardGoal();
  renderBudgetAllowance();
});
window.addEventListener("tipidtracker-expenses-updated", () => {
  renderDashboardExpenses();
  renderBudgetAllowance();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    renderBudgetAllowance();
    scheduleBudgetRollover();
  }
});

