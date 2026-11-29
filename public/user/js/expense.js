const expensesTableBody = document.querySelector(".expenses-table tbody");
const expenseTotal = document.querySelector("#expense-total");
const expenseStatus = document.querySelector("#expense-status");
const expenseDialog = document.querySelector("#add-expense-dialog");
const openExpenseDialogButton = document.querySelector("#open-expense-dialog");
const closeExpenseDialogButton = document.querySelector("#close-expense-dialog");
const cancelExpenseButton = document.querySelector("#cancel-expense");
const expenseForm = document.querySelector("#expense-form");
const expenseFormTitle = document.querySelector("#add-expense-title");
const saveExpenseButton = document.querySelector(".save-expense-btn");
const expensePagination = document.querySelector("#expenses-pagination");
const paginationSummary = document.querySelector("#pagination-summary");
const paginationControls = document.querySelector("#pagination-controls");
const baseExpenseStorageKey = "tipidTrackerExpenses";
const signedInEmail = sessionStorage.getItem("currentUserEmail")?.trim().toLowerCase();
const expenseStorageKey = signedInEmail
  ? `${baseExpenseStorageKey}:${signedInEmail}`
  : baseExpenseStorageKey;
const expensesPerPage = 5;
let currentPage = 1;
const expenseCurrencyFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});
const expenseDateFormatter = new Intl.DateTimeFormat("en-PH", {
  month: "long",
  day: "numeric",
  year: "numeric",
});

function createCell(text, className = "") {
  const cell = document.createElement("td");
  cell.textContent = text;
  if (className) {
    cell.className = className;
  }
  return cell;
}

function getExpenseCategory(expense) {
  // Ang karaang records nga Food & Drinks bahinon base sa description kung ilimnon ba.
  if (expense.category === "Food & Drinks") {
    return /\b(water|drinks?|beverages?|coffee|tea|juice|soda|milk)\b/i.test(expense.description)
      ? "Drinks"
      : "Food";
  }

  return expense.category;
}

function readExpenses() {
  const savedExpensesText = localStorage.getItem(expenseStorageKey);
  const expenses = savedExpensesText ? JSON.parse(savedExpensesText) : [];
  if (!Array.isArray(expenses)) {
    throw new Error("Saved expenses must be a list.");
  }
  return expenses;
}

function deleteExpense(id) {
  // Pagtangtang gamit ang stable ID imbis row number nga mausab sa pagination.
  try {
    localStorage.setItem(
      expenseStorageKey,
      JSON.stringify(readExpenses().filter((expense) => expense?.id !== id)),
    );
    renderExpenses();
  } catch (error) {
    console.error("Could not delete the expense.", error);
    if (expenseStatus) {
      expenseStatus.textContent = "Could not delete the expense. Please try again.";
    }
  }
}

function editExpense(expense) {
  if (!expenseForm || !expenseDialog) {
    return;
  }

  expenseForm.reset();
  expenseForm.dataset.expenseId = expense.id;
  document.querySelector("#expense-description").value = expense.description;
  document.querySelector("#expense-amount").value = String(expense.amount);
  document.querySelector("#expense-category").value = getExpenseCategory(expense);
  document.querySelector("#expense-date").value = expense.date;
  document.querySelector("#expense-note").value = expense.note ?? "";
  expenseFormTitle.textContent = "Edit Expense";
  saveExpenseButton.textContent = "Update Expense";
  document.querySelector("#expense-form-status").textContent = "";
  expenseDialog.showModal();
  document.querySelector("#expense-description").focus();
}

function createActionButton(action, expense) {
  const button = document.createElement("button");
  button.className = `${action}-expense-btn`;
  button.type = "button";
  button.textContent = action === "edit" ? "Edit" : "Delete";
  button.setAttribute(
    "aria-label",
    `${action === "edit" ? "Edit" : "Delete"} ${expense.description}`,
  );
  button.title = `${action === "edit" ? "Edit" : "Delete"} expense`;
  button.addEventListener("click", () => {
    if (action === "edit") {
      editExpense(expense);
    } else {
      deleteExpense(expense.id);
    }
  });
  return button;
}

function renderPagination(expenseCount) {
  // I-rebuild ang page controls base sa gidaghanon sa filtered expenses.
  if (!expensePagination || !paginationSummary || !paginationControls) {
    return;
  }

  const pageCount = Math.max(1, Math.ceil(expenseCount / expensesPerPage));
  expensePagination.hidden = false;
  paginationControls.replaceChildren();

  if (expenseCount === 0) {
    paginationSummary.textContent = "Showing 0 expenses";
  } else {
    const firstItem = (currentPage - 1) * expensesPerPage + 1;
    const lastItem = Math.min(currentPage * expensesPerPage, expenseCount);
    paginationSummary.textContent = `Showing ${firstItem}–${lastItem} of ${expenseCount} expenses`;
  }

  const addPageButton = (label, page, options = {}) => {
    const button = document.createElement("button");
    button.className = "pagination-btn";
    button.type = "button";
    button.textContent = label;
    button.disabled = Boolean(options.disabled);
    if (options.current) {
      button.setAttribute("aria-current", "page");
      button.setAttribute("aria-label", `Page ${page}, current page`);
    } else {
      button.setAttribute("aria-label", options.label ?? `Page ${page}`);
    }
    button.addEventListener("click", () => {
      currentPage = page;
      renderExpenses();
    });
    paginationControls.append(button);
  };

  addPageButton("Previous", Math.max(1, currentPage - 1), {
    disabled: currentPage === 1,
    label: "Previous page",
  });
  for (let page = 1; page <= pageCount; page += 1) {
    addPageButton(String(page), page, { current: page === currentPage });
  }
  addPageButton("Next", Math.min(pageCount, currentPage + 1), {
    disabled: currentPage === pageCount,
    label: "Next page",
  });
}

function renderExpenses() {
  if (!expensesTableBody || !expenseTotal || !expenseStatus || !expensePagination) {
    return;
  }

  try {
    const expenses = readExpenses();

    const validExpenses = expenses.map((expense) => {
      const amount = Number(expense?.amount);
      const date = new Date(`${expense?.date}T12:00:00`);
      if (
        typeof expense?.id !== "string"
        || typeof expense.description !== "string"
        || !expense.description.trim()
        || typeof expense.category !== "string"
        || !Number.isFinite(amount)
        || amount <= 0
        || Number.isNaN(date.getTime())
      ) {
        throw new Error("Saved expense contains invalid details.");
      }

      return { ...expense, amount, category: getExpenseCategory(expense), parsedDate: date };
    });

    expensesTableBody.replaceChildren();
    expenseStatus.textContent = "";
    if (validExpenses.length === 0) {
      currentPage = 1;
      renderPagination(0);
      const emptyRow = document.createElement("tr");
      emptyRow.className = "empty-expenses-row";
      const emptyCell = createCell("No expenses yet. Add your first expense to get started.");
      emptyCell.colSpan = 6;
      emptyRow.append(emptyCell);
      expensesTableBody.append(emptyRow);
      expenseTotal.textContent = expenseCurrencyFormatter.format(0);
      return;
    }

    const total = validExpenses.reduce((sum, expense) => sum + expense.amount, 0);
    validExpenses.sort((left, right) => right.parsedDate - left.parsedDate);
    const pageCount = Math.ceil(validExpenses.length / expensesPerPage);
    currentPage = Math.min(currentPage, pageCount);
    renderPagination(validExpenses.length);
    const pageExpenses = validExpenses.slice(
      (currentPage - 1) * expensesPerPage,
      currentPage * expensesPerPage,
    );
    pageExpenses.forEach((expense) => {
      const row = document.createElement("tr");
      row.append(
        createCell(expenseDateFormatter.format(expense.parsedDate)),
        createCell(expense.description),
      );
      const categoryCell = createCell("", "expense-category");
      categoryCell.dataset.category = expense.category;
      const categoryBadge = document.createElement("span");
      categoryBadge.className = "expense-category-badge";
      categoryBadge.textContent = expense.category;
      categoryCell.append(categoryBadge);
      row.append(
        categoryCell,
        createCell(expense.note?.trim() || "—", "expense-note-cell"),
        createCell(expenseCurrencyFormatter.format(expense.amount)),
      );

      const actionCell = document.createElement("td");
      actionCell.className = "expense-actions";
      actionCell.append(
        createActionButton("edit", expense),
        createActionButton("delete", expense),
      );
      row.append(actionCell);
      expensesTableBody.append(row);
    });

    expenseTotal.textContent = expenseCurrencyFormatter.format(total);
  } catch (error) {
    console.error("Could not load expenses.", error);
    expenseStatus.textContent = "Could not load expenses. Check the saved expense data.";
    expensesTableBody.replaceChildren();
    expenseTotal.textContent = "Unavailable";
    renderPagination(0);
  }
}

renderExpenses();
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
openExpenseDialogButton?.addEventListener("click", () => {
  if (!expenseDialog) {
    return;
  }

  expenseDialog.showModal();
  document.querySelector("#expense-description")?.focus();
});

function closeExpenseDialog() {
  if (expenseDialog?.open) {
    expenseDialog.close();
    openExpenseDialogButton?.focus();
  }
}

function resetExpenseDialog() {
  expenseForm?.reset();
  if (expenseForm) {
    delete expenseForm.dataset.expenseId;
  }
  if (expenseFormTitle) {
    expenseFormTitle.textContent = "Add New Expense";
  }
  if (saveExpenseButton) {
    saveExpenseButton.textContent = "Save Expense";
  }
  const dateInput = document.querySelector("#expense-date");
  if (dateInput) {
    const now = new Date();
    dateInput.value = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");
  }
}

closeExpenseDialogButton?.addEventListener("click", closeExpenseDialog);
cancelExpenseButton?.addEventListener("click", closeExpenseDialog);
expenseDialog?.addEventListener("click", (event) => {
  if (event.target === expenseDialog) {
    closeExpenseDialog();
  }
});
expenseDialog?.addEventListener("close", () => {
  resetExpenseDialog();
  openExpenseDialogButton?.focus();
});
window.addEventListener("tipidtracker-expenses-updated", () => {
  currentPage = 1;
  renderExpenses();
});
window.addEventListener("storage", (event) => {
  if (event.key === expenseStorageKey || event.key === null) {
    renderExpenses();
  }
});
