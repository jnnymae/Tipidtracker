const periodOptions = {
  daily: {
    label: "Daily",
    note: "Track today's allowance, expenses, and savings.",
  },
  weekly: {
    label: "Weekly",
    note: "Track this week's allowance, expenses, and savings.",
  },
  monthly: {
    label: "Monthly",
    note: "Track this month's allowance, expenses, and savings.",
  },
};

const periodButtons = document.querySelectorAll(".period-btn");
const selectedPeriod = document.querySelector("#selected-period");
const periodNote = document.querySelector("#period-note");
const allowanceInput = document.querySelector("#budget-allowance");
const expensesTotal = document.querySelector("#budget-expenses");
const savingsTotal = document.querySelector("#budget-savings");
const remainingBudget = document.querySelector("#remaining-budget");
const saveButton = document.querySelector(".save-btn");
const resetButton = document.querySelector(".reset-btn");
const saveStatus = document.querySelector("#budget-save-status");
const baseStorageKeys = {
  budget: "tipidTrackerBudget",
  expenses: "tipidTrackerExpenses",
  savings: "tipidTrackerSavingGoals",
};
const signedInEmail = sessionStorage.getItem("currentUserEmail")?.trim().toLowerCase();
// Bulaga ang budget ug records matag account aron dili magkasagol ang data sa lain user.
const storageKeys = Object.fromEntries(
  Object.entries(baseStorageKeys).map(([name, key]) => [
    name,
    signedInEmail ? `${key}:${signedInEmail}` : key,
  ]),
);
const currencyFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});
const maxAmount = 999999999999.99;
const periodBudgets = Object.fromEntries(
  Object.keys(periodOptions).map((period) => [period, { allowance: "0", range: null }]),
);
let periodRolloverTimer;

function getSelectedPeriod() {
  return document.querySelector(".period-btn.is-selected")?.dataset.period;
}

function showStatus(message, isError = false) {
  if (!saveStatus) {
    return;
  }

  saveStatus.textContent = message;
  saveStatus.classList.toggle("is-error", isError);
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year
    && date.getMonth() === month - 1
    && date.getDate() === day;
}

function getLocalDateValue(date) {
  // Gamiton ang local date parts aron dili mausab ang adlaw tungod sa UTC timezone.
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function getPeriodRange(period, date = new Date()) {
  // Ang semana magsugod Lunes; ang bulan kutob sa kataposang adlaw niini.
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (period === "weekly") {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return { start: getLocalDateValue(start), end: getLocalDateValue(end) };
  }
  if (period === "monthly") {
    const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
    const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0);
    return { start: getLocalDateValue(monthStart), end: getLocalDateValue(monthEnd) };
  }

  const today = getLocalDateValue(start);
  return { start: today, end: today };
}

function getPeriodRangeKey(period) {
  const { start, end } = getPeriodRange(period);
  return `${start}:${end}`;
}

function getNextPeriodBoundary(period) {
  const { end } = getPeriodRange(period);
  const boundary = new Date(`${end}T12:00:00`);
  boundary.setDate(boundary.getDate() + 1);
  boundary.setHours(0, 0, 0, 0);
  return boundary;
}

function schedulePeriodRollover() {
  // I-refresh ang totals sa pagsugod sa sunod nga adlaw o budget period.
  window.clearTimeout(periodRolloverTimer);
  const period = getSelectedPeriod();
  if (!periodOptions[period]) {
    return;
  }

  const delay = getNextPeriodBoundary(period).getTime() - Date.now() + 50;
  periodRolloverTimer = window.setTimeout(loadSavedBudget, Math.max(delay, 0));
}

function readExpenses() {
  const savedText = localStorage.getItem(storageKeys.expenses);
  const expenses = savedText ? JSON.parse(savedText) : [];
  if (!Array.isArray(expenses)) {
    throw new Error("Saved expenses must be a list.");
  }

  return expenses.map((expense) => {
    const amount = Number(expense?.amount);
    if (!isValidDate(expense?.date) || !Number.isFinite(amount) || amount <= 0) {
      throw new Error("Saved expense contains invalid details.");
    }
    return { amount, date: expense.date };
  });
}

function readSavingsContributions() {
  // I-total ang tagsa-tagsa ka hulog, dili ang current savedAmount lang sa goal.
  const savedText = localStorage.getItem(storageKeys.savings);
  const goals = savedText ? JSON.parse(savedText) : [];
  if (!Array.isArray(goals)) {
    throw new Error("Saved saving goals must be a list.");
  }

  const seenIds = new Set();
  return goals.flatMap((goal) => {
    if (goal?.contributions === undefined) {
      return [];
    }
    if (!Array.isArray(goal.contributions)) {
      throw new Error("Saved goal contributions must be a list.");
    }

    return goal.contributions.flatMap((contribution) => {
      const amount = Number(contribution?.amount);
      if (
        typeof contribution?.id !== "string"
        || !contribution.id
        || !isValidDate(contribution.date)
        || !Number.isFinite(amount)
        || amount <= 0
      ) {
        throw new Error("Saved contribution contains invalid details.");
      }
      if (seenIds.has(contribution.id)) {
        return [];
      }
      seenIds.add(contribution.id);
      return [{ amount, date: contribution.date }];
    });
  });
}

function showPeriodAmounts(period) {
  if (!allowanceInput || !periodBudgets[period]) {
    return;
  }

  const range = getPeriodRangeKey(period);
  if (periodBudgets[period].range !== range) {
    periodBudgets[period] = { allowance: "0", range };
  }
  allowanceInput.value = periodBudgets[period].allowance;
  renderBudgetTotals();
}

function renderBudgetTotals() {
  // Kuhaa ang gasto ug savings sa selected period, unya ipakita ang nahibilin nga budget.
  if (!allowanceInput || !expensesTotal || !savingsTotal || !remainingBudget) {
    return;
  }

  const period = getSelectedPeriod();
  const allowanceText = allowanceInput.value.trim();
  const allowance = Number(allowanceText);
  if (
    !period
    || !allowanceText
    || !Number.isFinite(allowance)
    || allowance < 0
    || allowance > maxAmount
  ) {
    expensesTotal.textContent = "Unavailable";
    savingsTotal.textContent = "Unavailable";
    remainingBudget.textContent = "Enter a valid allowance to calculate your remaining balance.";
    return;
  }

  try {
    const { start, end } = getPeriodRange(period);
    const expenses = readExpenses()
      .filter((expense) => expense.date >= start && expense.date <= end)
      .reduce((total, expense) => total + Math.round(expense.amount * 100), 0);
    const savings = readSavingsContributions()
      .filter((contribution) => contribution.date >= start && contribution.date <= end)
      .reduce((total, contribution) => total + Math.round(contribution.amount * 100), 0);

    expensesTotal.textContent = currencyFormatter.format(expenses / 100);
    savingsTotal.textContent = currencyFormatter.format(savings / 100);
    const remainingCents = Math.round(allowance * 100) - expenses - savings;
    const usedPercent = allowance > 0 ? ((expenses + savings) / (allowance * 100)) * 100 : 0;
    remainingBudget.textContent = `Remaining balance: ${currencyFormatter.format(remainingCents / 100)}`;
    remainingBudget.classList.remove("is-near-limit", "is-over-limit");
    if (usedPercent >= 100) {
      remainingBudget.textContent += ` — Over budget at ${Math.round(usedPercent)}%.`;
      remainingBudget.classList.add("is-over-limit");
    } else if (usedPercent >= 80) {
      remainingBudget.textContent += ` — Near budget limit at ${Math.round(usedPercent)}%.`;
      remainingBudget.classList.add("is-near-limit");
    }
    showStatus("");
  } catch (error) {
    console.error("Could not calculate the budget totals.", error);
    expensesTotal.textContent = "Unavailable";
    savingsTotal.textContent = "Unavailable";
    remainingBudget.textContent = "Could not calculate your remaining balance. Check saved expense and savings data.";
    showStatus("Could not load expenses or savings. Check your saved data.", true);
  }
}

function loadSavedBudget() {
  try {
    const savedBudgetText = localStorage.getItem(storageKeys.budget);
    if (!savedBudgetText) {
      showPeriodAmounts(getSelectedPeriod());
      return;
    }

    const savedBudget = JSON.parse(savedBudgetText);
    const period = savedBudget?.period;
    let needsMigration = false;
    if (!periodOptions[period]) {
      throw new Error("Saved budget does not contain a valid allowance period.");
    }

    if (savedBudget.periodBudgets) {
      for (const budgetPeriod of Object.keys(periodOptions)) {
        const amounts = savedBudget.periodBudgets[budgetPeriod];
        const allowance = Number(amounts?.allowance);
        if (!amounts || !Number.isFinite(allowance) || allowance < 0 || allowance > maxAmount) {
          throw new Error(`Saved ${budgetPeriod} budget contains an invalid allowance.`);
        }
        const range = getPeriodRangeKey(budgetPeriod);
        if (amounts.range === undefined) {
          periodBudgets[budgetPeriod] = { allowance: String(amounts.allowance), range };
          needsMigration = true;
        } else if (amounts.range === range) {
          periodBudgets[budgetPeriod] = { allowance: String(amounts.allowance), range };
        } else {
          periodBudgets[budgetPeriod] = { allowance: "0", range };
          needsMigration = true;
        }
      }
    } else {
      const allowance = Number(savedBudget.allowance);
      if (!Number.isFinite(allowance) || allowance < 0 || allowance > maxAmount) {
        throw new Error("Saved budget contains an invalid allowance.");
      }
      periodBudgets[period] = {
        allowance: String(savedBudget.allowance),
        range: getPeriodRangeKey(period),
      };
      needsMigration = true;
    }

    periodButtons.forEach((button) => {
      const isSelected = button.dataset.period === period;
      button.classList.toggle("is-selected", isSelected);
      button.setAttribute("aria-pressed", String(isSelected));
    });
    selectedPeriod.textContent = periodOptions[period].label;
    periodNote.textContent = periodOptions[period].note;
    showPeriodAmounts(period);
    if (needsMigration) {
      localStorage.setItem(
        storageKeys.budget,
        JSON.stringify({
          ...savedBudget,
          allowance: periodBudgets[period].allowance,
          periodBudgets,
        }),
      );
    }
  } catch (error) {
    console.error("Could not load the saved budget.", error);
    showStatus("Could not load your saved budget.", true);
  } finally {
    schedulePeriodRollover();
  }
}

periodButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const period = button.dataset.period;
    const option = periodOptions[period];
    if (!option || !selectedPeriod || !periodNote) {
      return;
    }

    if (period === getSelectedPeriod()) {
      return;
    }

    periodButtons.forEach((periodButton) => {
      const isSelected = periodButton === button;
      periodButton.classList.toggle("is-selected", isSelected);
      periodButton.setAttribute("aria-pressed", String(isSelected));
    });
    selectedPeriod.textContent = option.label;
    periodNote.textContent = option.note;
    showPeriodAmounts(period);
    schedulePeriodRollover();
  });
});

allowanceInput?.addEventListener("input", renderBudgetTotals);

resetButton?.addEventListener("click", () => {
  const period = getSelectedPeriod();
  if (!period || !allowanceInput) {
    return;
  }

  periodBudgets[period] = { allowance: "0", range: getPeriodRangeKey(period) };
  allowanceInput.value = "0";
  renderBudgetTotals();
  showStatus("Allowance set to zero. Save to apply this reset.");
});

saveButton?.addEventListener("click", () => {
  const allowance = allowanceInput?.value.trim() ?? "";
  const numericAllowance = Number(allowance);
  const period = getSelectedPeriod();
  if (
    !allowance
    || !Number.isFinite(numericAllowance)
    || numericAllowance < 0
    || numericAllowance > maxAmount
    || !period
  ) {
    showStatus("Enter a valid allowance amount.", true);
    renderBudgetTotals();
    return;
  }

  try {
    periodBudgets[period] = { allowance, range: getPeriodRangeKey(period) };
    localStorage.setItem(
      storageKeys.budget,
      JSON.stringify({
        allowance,
        period,
        periodBudgets,
      }),
    );
    renderBudgetTotals();
    showStatus("Budget saved. Your expenses and savings are included automatically.");
  } catch (error) {
    console.error("Could not save the budget.", error);
    showStatus("Could not save your budget. Please try again.", true);
  }
});

loadSavedBudget();

window.addEventListener("storage", (event) => {
  if (
    event.key === storageKeys.budget
    || event.key === storageKeys.expenses
    || event.key === storageKeys.savings
    || event.key === null
  ) {
    if (event.key === storageKeys.budget || event.key === null) {
      loadSavedBudget();
    } else {
      renderBudgetTotals();
    }
  }
});

window.addEventListener("tipidtracker-expenses-updated", renderBudgetTotals);
window.addEventListener("tipidtracker-savings-updated", renderBudgetTotals);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    loadSavedBudget();
  }
});

window.addEventListener("tipidtracker-db-sync-error", (event) => {
  showStatus(event.detail?.message || "Could not save changes to the database.", true);
});
window.addEventListener("tipidtracker-db-sync-saved", (event) => {
  if (event.detail?.type === "budget") showStatus("Budget saved to the database.");
});

