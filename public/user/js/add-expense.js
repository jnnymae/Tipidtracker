(() => {
const expenseForm = document.querySelector("#expense-form");
const expenseStatus = document.querySelector("#expense-form-status");
const baseExpenseStorageKey = "tipidTrackerExpenses";
const signedInEmail = sessionStorage.getItem("currentUserEmail")?.trim().toLowerCase();
const expenseStorageKey = signedInEmail
  ? `${baseExpenseStorageKey}:${signedInEmail}`
  : baseExpenseStorageKey;

window.addEventListener("tipidtracker-db-sync-error", (event) => {
  if (expenseStatus) {
    expenseStatus.textContent = event.detail?.message || "Could not save changes to the database.";
  }
});
window.addEventListener("tipidtracker-db-sync-saved", (event) => {
  if (event.detail?.type === "expenses" && expenseStatus) {
    expenseStatus.textContent = "Changes saved to the database.";
  }
});

function getLocalDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const dateInput = document.querySelector("#expense-date");
if (dateInput) {
  dateInput.value = getLocalDateValue();
}

function getPeriodRange(period, date = new Date()) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const end = new Date(start);

  if (period === "weekly") {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    end.setTime(start.getTime());
    end.setDate(end.getDate() + 6);
  } else if (period === "monthly") {
    start.setDate(1);
    end.setFullYear(start.getFullYear(), start.getMonth() + 1, 0);
  }
  return { start: getLocalDateValue(start), end: getLocalDateValue(end) };
}

function getBudgetWarning(amount, expenseDate) {
  // I-check ang gasto batok sa allowance sa account ug period sa petsa nga gipili.
  if (!signedInEmail) {
    return null;
  }

  const budgetText = localStorage.getItem(`tipidTrackerBudget:${signedInEmail}`);
  if (!budgetText) {
    return null;
  }
  const budget = JSON.parse(budgetText);
  if (!["daily", "weekly", "monthly"].includes(budget.period)) {
    return null;
  }

  const allowance = Number(budget.periodBudgets?.[budget.period]?.allowance ?? budget.allowance);
  if (!Number.isFinite(allowance) || allowance <= 0) {
    return null;
  }

  const selectedDate = new Date(`${expenseDate}T12:00:00`);
  if (Number.isNaN(selectedDate.getTime())) {
    return null;
  }
  const range = getPeriodRange(budget.period, selectedDate);
  if (expenseDate < range.start || expenseDate > range.end) {
    return null;
  }

  const expenses = JSON.parse(localStorage.getItem(`tipidTrackerExpenses:${signedInEmail}`) || "[]");
  const existingExpenses = Array.isArray(expenses) ? expenses : [];
  const expenseId = expenseForm.dataset.expenseId;
  // Sa pag-edit, tangtanga sa total ang daang value aron dili ma-count kaduha.
  const expenseTotal = existingExpenses.reduce((total, expense) => {
    if (expense?.id && expense.id === expenseId) {
      return total;
    }
    const expenseDateValue = expense?.date;
    const expenseAmount = Number(expense?.amount);
    if (
      typeof expenseDateValue === "string"
      && expenseDateValue >= range.start
      && expenseDateValue <= range.end
      && Number.isFinite(expenseAmount)
    ) {
      return total + Math.round(expenseAmount * 100);
    }
    return total;
  }, 0);

  const goals = JSON.parse(localStorage.getItem(`tipidTrackerSavingGoals:${signedInEmail}`) || "[]");
  const savingTotal = Array.isArray(goals)
    ? goals.reduce((goalTotal, goal) => goalTotal + (
      Array.isArray(goal?.contributions)
        ? goal.contributions.reduce((contributionTotal, contribution) => {
          const contributionDate = contribution?.date;
          const contributionAmount = Number(contribution?.amount);
          return typeof contributionDate === "string"
            && contributionDate >= range.start
            && contributionDate <= range.end
            && Number.isFinite(contributionAmount)
            ? contributionTotal + Math.round(contributionAmount * 100)
            : contributionTotal;
        }, 0)
        : 0
    ), 0)
    : 0;

  const projectedCents = expenseTotal + savingTotal + Math.round(amount * 100);
  const allowanceCents = Math.round(allowance * 100);
  const percent = (projectedCents / allowanceCents) * 100;
  if (percent >= 100) {
    return {
      level: "over",
      percent,
      message: `Warning: this expense will use ${Math.round(percent)}% of your allowance, so you will go over budget.`,
    };
  }
  if (percent >= 80) {
    return {
      level: "near",
      percent,
      message: `Warning: this expense will use ${Math.round(percent)}% of your allowance. You are near the budget limit.`,
    };
  }
  return null;
}

function setExpenseStatus(message, level = "") {
  if (expenseStatus) {
    expenseStatus.textContent = message;
    expenseStatus.classList.toggle("is-warning", level === "near");
    expenseStatus.classList.toggle("is-over-limit", level === "over");
  }
}

expenseForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  if (!expenseForm.reportValidity()) {
    return;
  }

  const description = document.querySelector("#expense-description")?.value.trim() ?? "";
  const amountText = document.querySelector("#expense-amount")?.value.trim() ?? "";
  const category = document.querySelector("#expense-category")?.value ?? "";
  const date = dateInput?.value ?? "";
  const note = document.querySelector("#expense-note")?.value.trim() ?? "";
  const amount = Number(amountText);
  const expenseId = expenseForm.dataset.expenseId;

  if (!description || !category || !date || !Number.isFinite(amount) || amount <= 0) {
    setExpenseStatus("Enter a description, valid amount, category, and date.");
    return;
  }

  try {
    const warning = getBudgetWarning(amount, date);
    if (warning) {
      setExpenseStatus(warning.message, warning.level);
      if (
        warning.level === "over"
        && !window.confirm(`${warning.message}\n\nDo you still want to save this expense?`)
      ) {
        return;
      }
    } else {
      setExpenseStatus("");
    }
  } catch (error) {
    console.error("Could not check the budget limit.", error);
  }

  try {
    const savedExpensesText = localStorage.getItem(expenseStorageKey);
    const savedExpenses = savedExpensesText ? JSON.parse(savedExpensesText) : [];
    if (!Array.isArray(savedExpenses)) {
      throw new Error("Saved expenses must be a list.");
    }

    const expense = {
      description,
      amount: amount.toFixed(2),
      category,
      date,
      note,
    };

    if (expenseId) {
      const expenseIndex = savedExpenses.findIndex((savedExpense) => savedExpense?.id === expenseId);
      if (expenseIndex === -1) {
        setExpenseStatus("This expense could not be found. Close the form and try again.");
        return;
      }

      savedExpenses[expenseIndex] = { ...savedExpenses[expenseIndex], ...expense };
    } else {
      savedExpenses.push({
        id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        ...expense,
      });
    }

    localStorage.setItem(expenseStorageKey, JSON.stringify(savedExpenses));
    if (document.querySelector("#add-expense-dialog")) {
      expenseForm.reset();
      delete expenseForm.dataset.expenseId;
      const formTitle = document.querySelector("#add-expense-title");
      const saveButton = document.querySelector(".save-expense-btn");
      if (formTitle) {
        formTitle.textContent = "Add New Expense";
      }
      if (saveButton) {
        saveButton.textContent = "Save Expense";
      }
      if (dateInput) {
        dateInput.value = getLocalDateValue();
      }
      setExpenseStatus("");
      document.querySelector("#add-expense-dialog")?.close();
      window.dispatchEvent(new Event("tipidtracker-expenses-updated"));
    } else {
      window.location.href = "expense.html";
    }
  } catch (error) {
    console.error("Could not save the expense.", error);
    setExpenseStatus("Could not save your expense. Please try again.");
  }
});

})();
