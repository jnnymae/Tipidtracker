const currencyFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});
const pageParams = new URLSearchParams(window.location.search);
const studentEmail = pageParams.get("email")?.trim().toLowerCase();
const requestedStudentIndex = pageParams.has("index") ? Number(pageParams.get("index")) : -1;
const detailsContent = document.querySelector("#studentDetailsContent");
const detailsError = document.querySelector("#detailsError");
const expenseRows = document.querySelector("#studentExpenseRows");
const goalsContainer = document.querySelector("#studentGoals");
const studentProfileImage = document.querySelector("#studentProfileImage");
const statusPill = document.querySelector("#studentStatus");
const suspensionButton = document.querySelector("#toggleSuspension");
const deleteStudentButton = document.querySelector("#deleteStudent");
const profilePhotoPattern = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
let currentStudent;
let currentStudentIndex = -1;
let studentBudgetRolloverTimer;

function getDuplicateKey(user) {
  const fullName = String(user?.fullName || "").trim().toLowerCase();
  const email = String(user?.email || "").trim().toLowerCase();
  return fullName && email ? JSON.stringify([fullName, email]) : null;
}

function hasDuplicateUser(user, registeredUsers, excludedIndex) {
  // I-exclude ang kaugalingong row aron dili maihap ang account isip duplicate sa iyang kaugalingon.
  const duplicateKey = getDuplicateKey(user);
  return duplicateKey !== null && registeredUsers.some(
    (candidate, index) =>
      index !== excludedIndex && getDuplicateKey(candidate) === duplicateKey,
  );
}

function useDefaultProfileIcon() {
  const defaultSource = studentProfileImage.dataset.defaultSrc;
  studentProfileImage.classList.remove("has-custom-photo");
  studentProfileImage.alt = "";
  if (studentProfileImage.getAttribute("src") !== defaultSource) {
    studentProfileImage.src = defaultSource;
  }
}

studentProfileImage.addEventListener("error", useDefaultProfileIcon);

function setStudentProfileImage(user) {
  const photo = user.profilePhoto;
  if (typeof photo === "string" && profilePhotoPattern.test(photo)) {
    studentProfileImage.classList.add("has-custom-photo");
    studentProfileImage.alt = `${user.fullName || "Student"} profile picture`;
    studentProfileImage.src = photo;
  } else {
    useDefaultProfileIcon();
  }
}

function readArray(key, label) {
  const savedText = localStorage.getItem(key);
  const value = savedText ? JSON.parse(savedText) : [];
  if (!Array.isArray(value)) {
    throw new TypeError(`${label} must be a list.`);
  }
  return value;
}

function getStudentStorageKey(prefix) {
  // Parehas ang account-scoped key format nga gigamit sa user side.
  return `${prefix}:${studentEmail}`;
}

function getLocalDateValue(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function getPeriodRange(period) {
  const today = new Date();
  if (period === "weekly") {
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return { start: getLocalDateValue(start), end: getLocalDateValue(end) };
  }
  if (period === "monthly") {
    return {
      start: getLocalDateValue(new Date(today.getFullYear(), today.getMonth(), 1)),
      end: getLocalDateValue(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
    };
  }
  const date = getLocalDateValue(today);
  return { start: date, end: date };
}

function scheduleBudgetRollover() {
  // I-refresh ang detalye sa student sa pagsugod sa bag-ong budget period.
  window.clearTimeout(studentBudgetRolloverTimer);
  if (!studentEmail) {
    return;
  }

  try {
    const budgetText = localStorage.getItem(getStudentStorageKey("tipidTrackerBudget"));
    if (!budgetText) {
      return;
    }

    const period = JSON.parse(budgetText)?.period;
    if (!["daily", "weekly", "monthly"].includes(period)) {
      return;
    }

    const { end } = getPeriodRange(period);
    const boundary = new Date(`${end}T12:00:00`);
    boundary.setDate(boundary.getDate() + 1);
    boundary.setHours(0, 0, 0, 0);
    const delay = boundary.getTime() - Date.now() + 50;
    studentBudgetRolloverTimer = window.setTimeout(() => {
      renderStudent();
      scheduleBudgetRollover();
    }, Math.max(delay, 0));
  } catch (error) {
    console.error("Could not schedule the student budget refresh.", error);
  }
}

function getAllowance(budget) {
  // Kung lahi na ang period range sa saved budget, zero na ang allowance karong period.
  if (!budget) return 0;
  const period = budget.period;
  const periodBudget = budget.periodBudgets?.[period];
  const amountText = periodBudget?.allowance ?? budget.allowance;
  const amount = Number(amountText);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("The student’s saved allowance is invalid.");
  }
  if (periodBudget && periodBudget.range !== undefined) {
    const range = getPeriodRange(period);
    if (periodBudget.range !== `${range.start}:${range.end}`) return 0;
  }
  return amount;
}

function formatDate(value) {
  if (!value) return "Date unavailable";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00`)
    : new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function createTableCell(text) {
  const cell = document.createElement("td");
  cell.textContent = text;
  return cell;
}

function createGoalItem(goal) {
  const item = document.createElement("article");
  item.className = "goal-item";

  const name = document.createElement("h3");
  name.textContent = goal.name || "Untitled goal";

  const amount = document.createElement("p");
  amount.className = "goal-amount";
  amount.textContent = `${currencyFormatter.format(Number(goal.savedAmount) || 0)} / ${currencyFormatter.format(Number(goal.target) || 0)}`;

  const target = Number(goal.target);
  const saved = Number(goal.savedAmount);
  const progress = target > 0 ? Math.min((saved / target) * 100, 100) : 0;
  const progressRow = document.createElement("div");
  progressRow.className = "goal-progress-row";

  const track = document.createElement("div");
  track.className = "goal-progress-track";
  track.setAttribute("role", "progressbar");
  track.setAttribute("aria-label", `${goal.name || "Saving goal"} progress`);
  track.setAttribute("aria-valuemin", "0");
  track.setAttribute("aria-valuemax", "100");
  track.setAttribute("aria-valuenow", String(Math.round(progress)));
  const fill = document.createElement("div");
  fill.className = "goal-progress-fill";
  fill.style.width = `${progress}%`;
  track.append(fill);

  const percent = document.createElement("span");
  percent.className = "goal-progress-percent";
  percent.textContent = `${progress.toFixed(progress % 1 ? 1 : 0)}%`;
  progressRow.append(track, percent);
  item.append(name, amount, progressRow);
  return item;
}

function setStatus(user) {
  const isSuspended = user.status === "Suspended";
  statusPill.className = `user-status ${isSuspended ? "is-suspended" : "is-active"}`;
  statusPill.textContent = isSuspended ? "Suspended" : "Active";
  suspensionButton.className = `user-action ${isSuspended ? "user-action-activate" : "user-action-suspend"}`;
  suspensionButton.textContent = isSuspended ? "Activate" : "Suspend";
}

function showError(message, error) {
  if (error) console.error("Could not load student details.", error);
  detailsError.textContent = message;
  detailsError.hidden = false;
  detailsContent.hidden = true;
}

function renderStudent() {
  // I-load ang profile ug financial data sa student nga gipili pinaagi sa URL email.
  deleteStudentButton.hidden = true;
  if (!studentEmail) {
    showError("No student was selected. Return to Users and choose a student.");
    return;
  }

  try {
    const registeredUsers = readArray("registeredUsers", "Registered users");
    const requestedUser = registeredUsers[requestedStudentIndex];
    currentStudentIndex = Number.isInteger(requestedStudentIndex)
      && requestedStudentIndex >= 0
      && String(requestedUser?.email || "").trim().toLowerCase() === studentEmail
      ? requestedStudentIndex
      : registeredUsers.findIndex(
        (user) => String(user.email || "").trim().toLowerCase() === studentEmail,
      );
    currentStudent = registeredUsers[currentStudentIndex];
    if (!currentStudent) {
      showError("This student could not be found. They may have been deleted.");
      return;
    }
    deleteStudentButton.hidden = !hasDuplicateUser(
      currentStudent,
      registeredUsers,
      currentStudentIndex,
    );

    const expenses = readArray(getStudentStorageKey("tipidTrackerExpenses"), "Student expenses");
    const goals = readArray(getStudentStorageKey("tipidTrackerSavingGoals"), "Student savings goals");
    const budgetText = localStorage.getItem(getStudentStorageKey("tipidTrackerBudget"));
    const budget = budgetText ? JSON.parse(budgetText) : null;
    const allowance = getAllowance(budget);

    const normalizedExpenses = expenses.map((expense) => {
      const amount = Number(expense?.amount);
      if (!Number.isFinite(amount) || amount < 0 || typeof expense.date !== "string") {
        throw new Error("A saved student expense contains invalid details.");
      }
      return { ...expense, amount };
    });
    const savings = goals.reduce((total, goal) => {
      const amount = Number(goal?.savedAmount);
      if (!Number.isFinite(amount) || amount < 0) {
        throw new Error("A student savings goal contains an invalid saved amount.");
      }
      return total + amount;
    }, 0);
    const expensesTotal = normalizedExpenses.reduce((total, expense) => total + expense.amount, 0);
    const currentRange = budget ? getPeriodRange(budget.period) : null;
    const currentPeriodExpenses = currentRange
      ? normalizedExpenses
        .filter((expense) => expense.date >= currentRange.start && expense.date <= currentRange.end)
        .reduce((total, expense) => total + expense.amount, 0)
      : 0;
    const currentPeriodSavings = currentRange
      ? goals.reduce((total, goal) => {
        const contributions = Array.isArray(goal.contributions) ? goal.contributions : [];
        if (contributions.length === 0) return total;
        return total + contributions
          .filter((entry) => entry.date >= currentRange.start && entry.date <= currentRange.end)
          .reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);
      }, 0)
      : 0;

    document.querySelector("#studentName").textContent = currentStudent.fullName || "Name unavailable";
    document.querySelector("#studentEmail").textContent = currentStudent.email || "Email unavailable";
    setStudentProfileImage(currentStudent);
    const joinedDate = document.querySelector("#studentJoined");
    joinedDate.textContent = formatDate(currentStudent.dateJoined);
    if (currentStudent.dateJoined) joinedDate.dateTime = currentStudent.dateJoined;
    setStatus(currentStudent);

    document.querySelector("#studentAllowance").textContent = currencyFormatter.format(allowance);
    document.querySelector("#studentExpensesTotal").textContent = currencyFormatter.format(expensesTotal);
    document.querySelector("#studentSavingsTotal").textContent = currencyFormatter.format(savings);
    document.querySelector("#studentRemaining").textContent =
      currencyFormatter.format(Math.max(allowance - currentPeriodExpenses - currentPeriodSavings, 0));
    document.querySelector("#studentExpenseFooter").textContent = currencyFormatter.format(expensesTotal);

    const recentExpenses = normalizedExpenses
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .slice(-6);
    expenseRows.replaceChildren(...recentExpenses.map((expense) => {
      const row = document.createElement("tr");
      row.append(
        createTableCell(formatDate(expense.date)),
        createTableCell(expense.description || "Expense"),
        createTableCell(expense.category || "Other"),
        createTableCell(currencyFormatter.format(expense.amount)),
      );
      return row;
    }));
    document.querySelector("#noExpenses").hidden = recentExpenses.length > 0;

    goalsContainer.replaceChildren(...goals.map(createGoalItem));
    document.querySelector("#noGoals").hidden = goals.length > 0;
    detailsError.hidden = true;
    detailsContent.hidden = false;
  } catch (error) {
    showError("Student details could not be loaded. Please check the saved account data.", error);
  }
}

function updateStudentStatus(status) {
  try {
    const registeredUsers = readArray("registeredUsers", "Registered users");
    const student = registeredUsers[currentStudentIndex];
    if (
      !student
      || String(student.email || "").trim().toLowerCase() !== studentEmail
      || getDuplicateKey(student) !== getDuplicateKey(currentStudent)
    ) {
      showError("This student could not be found. Return to Users and refresh the list.");
      return;
    }
    student.status = status;
    localStorage.setItem("registeredUsers", JSON.stringify(registeredUsers));
    currentStudent = student;
    setStatus(currentStudent);
    detailsError.hidden = true;
  } catch (error) {
    showError("The student account status could not be updated.", error);
  }
}

suspensionButton.addEventListener("click", () => {
  if (!currentStudent) return;
  updateStudentStatus(currentStudent.status === "Suspended" ? "Active" : "Suspended");
});

deleteStudentButton.addEventListener("click", () => {
  if (!currentStudent) return;

  try {
    const registeredUsers = readArray("registeredUsers", "Registered users");
    const student = registeredUsers[currentStudentIndex];
    if (
      !student
      || String(student.email || "").trim().toLowerCase() !== studentEmail
      || getDuplicateKey(student) !== getDuplicateKey(currentStudent)
    ) {
      showError("This student could not be found. Return to Users and refresh the list.");
      return;
    }
    if (!hasDuplicateUser(student, registeredUsers, currentStudentIndex)) {
      deleteStudentButton.hidden = true;
      showError("Only duplicate accounts with the same name and email can be deleted.");
      return;
    }

    const name = student.fullName || student.email || "this user";
    if (!window.confirm(`Delete this duplicate account for ${name}? This cannot be undone.`)) return;

    registeredUsers.splice(currentStudentIndex, 1);
    localStorage.setItem("registeredUsers", JSON.stringify(registeredUsers));
    window.location.href = "users.html";
  } catch (error) {
    showError("The student account could not be deleted.", error);
  }
});

async function refreshStudentDataFromDatabase() {
  try {
    const response = await fetch("../api/admin-data.php");
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Could not load the database account data.");

    localStorage.setItem("registeredUsers", JSON.stringify(data.users));
    const email = studentEmail;
    const budgetKey = getStudentStorageKey("tipidTrackerBudget");
    if (data.budgets[email]) localStorage.setItem(budgetKey, JSON.stringify(data.budgets[email]));
    else localStorage.removeItem(budgetKey);
    localStorage.setItem(getStudentStorageKey("tipidTrackerExpenses"), JSON.stringify(data.expenses[email] || []));
    localStorage.setItem(getStudentStorageKey("tipidTrackerSavingGoals"), JSON.stringify(data.goals[email] || []));
  } catch (error) {
    console.error("Could not refresh student data from the database.", error);
  }
  renderStudent();
  scheduleBudgetRollover();
}

refreshStudentDataFromDatabase();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    renderStudent();
    scheduleBudgetRollover();
  }
});
