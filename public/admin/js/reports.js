const reportCategories = ["Food", "Drinks", "Transport", "School", "Entertainment", "Other"];
const reportCategoryColors = {
  Food: "#a94316",
  Drinks: "#17649a",
  Transport: "#3556c7",
  School: "#397243",
  Entertainment: "#a134a0",
  Other: "#4a1975",
};
const periodLabels = {
  "this-month": "This Month",
  "last-month": "Last Month",
  "this-year": "This Year",
  "all-time": "All Time",
};
const currencyFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});
const reportPeriod = document.querySelector("#reportPeriod");
const reportCategory = document.querySelector("#reportCategory");
const reportError = document.querySelector("#reportError");
const exportPdfButton = document.querySelector("#exportPdf");
const exportCsvButton = document.querySelector("#exportCsv");
const svgNamespace = "http://www.w3.org/2000/svg";
let currentReportData;

function getStorageKey(prefix, email) {
  return `${prefix}:${email}`;
}

function readArray(key, label) {
  const savedText = localStorage.getItem(key);
  const value = savedText ? JSON.parse(savedText) : [];
  if (!Array.isArray(value)) {
    throw new TypeError(`${label} must be a list.`);
  }
  return value;
}

function readBudget(email) {
  const savedText = localStorage.getItem(getStorageKey("tipidTrackerBudget", email));
  if (!savedText) {
    return null;
  }

  const budget = JSON.parse(savedText);
  if (!budget || typeof budget !== "object" || Array.isArray(budget)) {
    throw new TypeError("A saved student budget must be an object.");
  }
  return budget;
}

function getLocalDateValue(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function getDateKey(value) {
  if (typeof value !== "string" || !value) {
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : getLocalDateValue(date);
}

function getReportDateRange(period, date = new Date()) {
  // Ibalik ang range sa report para parehas ang pag-filter sa expenses ug savings.
  const today = getLocalDateValue(date);
  if (period === "this-month") {
    return {
      start: getLocalDateValue(new Date(date.getFullYear(), date.getMonth(), 1)),
      end: today,
    };
  }
  if (period === "last-month") {
    return {
      start: getLocalDateValue(new Date(date.getFullYear(), date.getMonth() - 1, 1)),
      end: getLocalDateValue(new Date(date.getFullYear(), date.getMonth(), 0)),
    };
  }
  if (period === "this-year") {
    return {
      start: `${date.getFullYear()}-01-01`,
      end: today,
    };
  }
  return { start: null, end: today };
}

function isDateInRange(date, range) {
  const dateKey = getDateKey(date);
  return Boolean(dateKey)
    && (!range.start || dateKey >= range.start)
    && dateKey <= range.end;
}

function normalizeExpenseCategory(expense) {
  if (expense.category === "Food & Drinks") {
    return /\b(water|drinks?|beverages?|coffee|tea|juice|soda|milk)\b/i
      .test(expense.description || "")
      ? "Drinks"
      : "Food";
  }
  return reportCategoryColors[expense.category] ? expense.category : "Other";
}

function getBudgetPeriodRange(period, date = new Date()) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (period === "weekly") {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  } else if (period === "monthly") {
    start.setDate(1);
  } else if (period !== "daily") {
    throw new Error("A student has a budget with an invalid period.");
  }

  const end = new Date(start);
  if (period === "weekly") {
    end.setDate(end.getDate() + 6);
  } else if (period === "monthly") {
    end.setMonth(end.getMonth() + 1, 0);
  }
  return { start: getLocalDateValue(start), end: getLocalDateValue(end) };
}

function getCurrentAllowance(budget) {
  if (!budget) {
    return 0;
  }
  const period = budget.period;
  if (!["daily", "weekly", "monthly"].includes(period)) {
    return 0;
  }

  const periodBudget = budget.periodBudgets?.[period];
  const amountText = periodBudget?.allowance ?? budget.allowance;
  if (amountText === undefined || amountText === null || String(amountText).trim() === "") {
    return 0;
  }
  const amount = Number(amountText);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("A student has an invalid saved allowance.");
  }
  if (periodBudget?.range) {
    const range = getBudgetPeriodRange(period);
    if (periodBudget.range !== `${range.start}:${range.end}`) {
      return 0;
    }
  }
  return amount;
}

function getSavingsInRange(goals, range) {
  // Contributions ang source sa date-based totals; ang legacy savedAmount walay petsa.
  const seenIds = new Set();
  let savedCents = 0;
  let legacyTotal = 0;

  goals.forEach((goal) => {
    if (goal?.contributions === undefined) {
      if (!range.start) {
        const savedAmount = Number(goal?.savedAmount);
        if (Number.isFinite(savedAmount) && savedAmount > 0) {
          legacyTotal += savedAmount;
        }
      }
      return;
    }
    if (!Array.isArray(goal.contributions)) {
      throw new TypeError("Saved goal contributions must be a list.");
    }

    goal.contributions.forEach((contribution) => {
      const amount = Number(contribution?.amount);
      const date = getDateKey(contribution?.date);
      if (
        typeof contribution?.id !== "string"
        || !contribution.id
        || !Number.isFinite(amount)
        || amount <= 0
        || !date
      ) {
        throw new Error("A saved savings contribution contains invalid details.");
      }
      if (seenIds.has(contribution.id)) {
        return;
      }
      seenIds.add(contribution.id);
      if (isDateInRange(date, range)) {
        savedCents += Math.round(amount * 100);
      }
    });
  });

  return savedCents / 100 + legacyTotal;
}

function getRegisteredAccounts() {
  const users = readArray("registeredUsers", "Registered users");
  const accountsByEmail = new Map();
  users.forEach((user) => {
    const email = String(user?.email || "").trim().toLowerCase();
    if (email && !accountsByEmail.has(email)) {
      accountsByEmail.set(email, user);
    }
  });

  return [...accountsByEmail.entries()].map(([email, user]) => ({
    email,
    user,
    budget: readBudget(email),
    expenses: readArray(getStorageKey("tipidTrackerExpenses", email), "Student expenses")
      .map((expense) => {
        const amount = Number(expense?.amount);
        const date = getDateKey(expense?.date);
        if (!Number.isFinite(amount) || amount <= 0 || !date) {
          throw new Error("A saved student expense contains invalid details.");
        }
        return { ...expense, amount, date, reportCategory: normalizeExpenseCategory(expense) };
      }),
    goals: readArray(getStorageKey("tipidTrackerSavingGoals", email), "Student savings goals"),
  }));
}

function getRecentMonthBuckets(accounts, category) {
  // Mag-andam ug upat ka buwan nga buckets, bisan walay transaction sa pipila ka bulan.
  const currentMonth = new Date();
  currentMonth.setDate(1);
  const monthBuckets = [];
  for (let offset = 3; offset >= 0; offset -= 1) {
    const date = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - offset, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    monthBuckets.push({
      key,
      label: date.toLocaleDateString("en-PH", { month: "short" }),
      expenses: 0,
      savings: 0,
    });
  }

  const bucketsByMonth = new Map(monthBuckets.map((bucket) => [bucket.key, bucket]));
  accounts.forEach((account) => {
    account.expenses.forEach((expense) => {
      const bucket = bucketsByMonth.get(expense.date.slice(0, 7));
      if (bucket && (category === "all" || expense.reportCategory === category)) {
        bucket.expenses += expense.amount;
      }
    });

    const seenIds = new Set();
    account.goals.forEach((goal) => {
      if (goal?.contributions === undefined) {
        return;
      }
      if (!Array.isArray(goal.contributions)) {
        throw new TypeError("Saved goal contributions must be a list.");
      }
      goal.contributions.forEach((contribution) => {
        const amount = Number(contribution?.amount);
        const date = getDateKey(contribution?.date);
        if (
          typeof contribution?.id !== "string"
          || !contribution.id
          || !Number.isFinite(amount)
          || amount <= 0
          || !date
        ) {
          throw new Error("A saved savings contribution contains invalid details.");
        }
        if (seenIds.has(contribution.id)) {
          return;
        }
        seenIds.add(contribution.id);
        const bucket = bucketsByMonth.get(date.slice(0, 7));
        if (bucket) {
          bucket.savings += Math.round(amount * 100) / 100;
        }
      });
    });
  });

  return monthBuckets;
}

function getStudentsNearBudgetLimit(accounts) {
  // I-rank ang students base sa gasto ug savings kumpara sa ilang current allowance.
  return accounts.flatMap((account) => {
    const period = account.budget?.period;
    if (!["daily", "weekly", "monthly"].includes(period)) {
      return [];
    }
    const allowance = getCurrentAllowance(account.budget);
    if (allowance <= 0) {
      return [];
    }
    const range = getBudgetPeriodRange(period);
    const spent = account.expenses
      .filter((expense) => isDateInRange(expense.date, range))
      .reduce((total, expense) => total + expense.amount, 0);
    const savings = getSavingsInRange(account.goals, range);
    const used = spent + savings;
    const percent = (used / allowance) * 100;
    if (percent < 80) {
      return [];
    }
    return [{
      name: String(account.user.fullName || account.user.email || "Name unavailable"),
      email: account.email,
      percent,
      status: percent >= 100 ? "Over Budget" : "Near Limit",
    }];
  }).sort((left, right) => right.percent - left.percent);
}

function buildReportData() {
  // Kolektaha ang filtered totals ug chart data gikan sa records sa tanang accounts.
  const accounts = getRegisteredAccounts();
  const period = reportPeriod.value;
  const category = reportCategory.value;
  const range = getReportDateRange(period);
  const filteredExpenses = accounts.flatMap((account) => account.expenses)
    .filter((expense) =>
      isDateInRange(expense.date, range)
      && (category === "all" || expense.reportCategory === category),
    );
  const totalExpenses = filteredExpenses.reduce((total, expense) => total + expense.amount, 0);
  const totalSavings = accounts.reduce(
    (total, account) => total + getSavingsInRange(account.goals, range),
    0,
  );
  const categoryTotals = Object.fromEntries(reportCategories.map((name) => [name, 0]));
  filteredExpenses.forEach((expense) => {
    categoryTotals[expense.reportCategory] += expense.amount;
  });

  return {
    accounts,
    period,
    category,
    range,
    totalExpenses,
    totalSavings,
    averageExpenses: accounts.length ? totalExpenses / accounts.length : 0,
    averageSavings: accounts.length ? totalSavings / accounts.length : 0,
    categoryTotals,
    monthlyTrend: getRecentMonthBuckets(accounts, category),
    nearLimitStudents: getStudentsNearBudgetLimit(accounts),
  };
}

function createSvgElement(tagName, attributes, text) {
  const element = document.createElementNS(svgNamespace, tagName);
  Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, String(value)));
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

function formatCompactAmount(value) {
  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(1)}m`;
  }
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}k`;
  }
  return value >= 10 || Number.isInteger(value) ? String(Math.round(value)) : value.toFixed(1);
}

function renderTrendChart(months) {
  const chart = document.querySelector("#trendChart");
  chart.replaceChildren();
  chart.append(createSvgElement("title", {}, "Monthly expense and savings totals"));

  const width = 640;
  const height = 300;
  const padding = { top: 16, right: 12, bottom: 42, left: 44 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const maximumValue = Math.max(...months.flatMap((month) => [month.expenses, month.savings]), 0);
  if (maximumValue === 0) {
    const baseline = padding.top + plotHeight;
    chart.append(createSvgElement("line", {
      x1: padding.left,
      x2: width - padding.right,
      y1: baseline,
      y2: baseline,
      class: "chart-grid-line",
    }));
    const groupWidth = plotWidth / months.length;
    months.forEach((month, index) => {
      chart.append(createSvgElement("text", {
        x: padding.left + groupWidth * (index + 0.5),
        y: height - 14,
        "text-anchor": "middle",
        class: "chart-month-label",
      }, month.label));
    });
    chart.append(createSvgElement("text", {
      x: width / 2,
      y: padding.top + plotHeight / 2,
      "text-anchor": "middle",
      class: "chart-empty-state",
    }, "No trend records yet"));
    return;
  }

  const maximum = maximumValue * 1.12;

  for (let tick = 0; tick <= 4; tick += 1) {
    const value = maximum * (1 - tick / 4);
    const y = padding.top + plotHeight * (tick / 4);
    chart.append(
      createSvgElement("line", {
        x1: padding.left,
        x2: width - padding.right,
        y1: y,
        y2: y,
        class: "chart-grid-line",
      }),
      createSvgElement("text", {
        x: padding.left - 8,
        y: y + 4,
        "text-anchor": "end",
        class: "chart-axis-label",
      }, formatCompactAmount(value)),
    );
  }

  const groupWidth = plotWidth / months.length;
  const barWidth = Math.min(34, groupWidth * 0.26);
  months.forEach((month, index) => {
    const center = padding.left + groupWidth * (index + 0.5);
    [
      { value: month.expenses, className: "chart-expense-bar", offset: -barWidth - 3 },
      { value: month.savings, className: "chart-savings-bar", offset: 3 },
    ].forEach((bar) => {
      const barHeight = (bar.value / maximum) * plotHeight;
      chart.append(createSvgElement("rect", {
        x: center + bar.offset,
        y: padding.top + plotHeight - barHeight,
        width: barWidth,
        height: barHeight,
        rx: 3,
        class: bar.className,
      }));
    });
    chart.append(createSvgElement("text", {
      x: center,
      y: height - 14,
      "text-anchor": "middle",
      class: "chart-month-label",
    }, month.label));
  });
}

function renderCategoryList(data) {
  const list = document.querySelector("#categoryList");
  const empty = document.querySelector("#categoryEmpty");
  const displayedCategories = data.category === "all" ? reportCategories : [data.category];
  const total = displayedCategories.reduce(
    (sum, category) => sum + data.categoryTotals[category],
    0,
  );

  list.replaceChildren();
  empty.hidden = total > 0;
  if (total <= 0) {
    return;
  }

  displayedCategories
    .filter((category) => data.categoryTotals[category] > 0)
    .sort((left, right) => data.categoryTotals[right] - data.categoryTotals[left])
    .forEach((category) => {
      const amount = data.categoryTotals[category];
      const row = document.createElement("div");
      row.className = "report-category-row";
      const heading = document.createElement("div");
      heading.className = "report-category-heading";
      const name = document.createElement("span");
      name.textContent = category;
      const value = document.createElement("strong");
      value.textContent = `${((amount / total) * 100).toFixed(1)}%`;
      heading.append(name, value);

      const track = document.createElement("div");
      track.className = "report-category-track";
      const fill = document.createElement("div");
      fill.className = "report-category-fill";
      fill.style.width = `${(amount / total) * 100}%`;
      fill.style.backgroundColor = reportCategoryColors[category];
      track.append(fill);
      row.append(heading, track);
      list.append(row);
    });
}

function renderNearLimitTable(students) {
  const rows = document.querySelector("#nearLimitRows");
  const empty = document.querySelector("#nearLimitEmpty");
  rows.replaceChildren();
  empty.hidden = students.length > 0;

  students.forEach((student) => {
    const row = document.createElement("tr");
    const nameCell = document.createElement("td");
    nameCell.textContent = student.name;

    const usedCell = document.createElement("td");
    const used = document.createElement("div");
    used.className = "budget-used-cell";
    const track = document.createElement("div");
    track.className = "budget-used-track";
    const fill = document.createElement("div");
    fill.className = `budget-used-fill${student.percent >= 100 ? " is-over-limit" : ""}`;
    fill.style.width = `${Math.min(student.percent, 100)}%`;
    track.append(fill);
    const percent = document.createElement("span");
    percent.className = "budget-used-percent";
    percent.textContent = `${Math.round(student.percent)}%`;
    used.append(track, percent);
    usedCell.append(used);

    const statusCell = document.createElement("td");
    const status = document.createElement("span");
    status.className = `report-status-pill ${student.status === "Over Budget" ? "is-over-limit" : "is-near-limit"}`;
    status.textContent = student.status;
    statusCell.append(status);
    row.append(nameCell, usedCell, statusCell);
    rows.append(row);
  });
}

function renderReports() {
  try {
    const data = buildReportData();
    currentReportData = data;
    document.querySelector("#totalExpenses").textContent = currencyFormatter.format(data.totalExpenses);
    document.querySelector("#totalSavings").textContent = currencyFormatter.format(data.totalSavings);
    document.querySelector("#averageExpenses").textContent = currencyFormatter.format(data.averageExpenses);
    document.querySelector("#averageSavings").textContent = currencyFormatter.format(data.averageSavings);
    document.querySelector("#categoryPeriodLabel").textContent = periodLabels[data.period];
    document.querySelector("#reportFootnote").textContent =
      `Averages are based on ${data.accounts.length} registered student${data.accounts.length === 1 ? "" : "s"}. Budget-limit status uses each student's current allowance period.`;
    renderCategoryList(data);
    renderTrendChart(data.monthlyTrend);
    renderNearLimitTable(data.nearLimitStudents);
    reportError.hidden = true;
    exportPdfButton.disabled = false;
    exportCsvButton.disabled = false;
  } catch (error) {
    console.error("Could not load reports.", error);
    currentReportData = null;
    reportError.textContent = `Reports could not be loaded: ${error.message}`;
    reportError.hidden = false;
    exportPdfButton.disabled = true;
    exportCsvButton.disabled = true;
  }
}

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function exportCsv() {
  // Ang BOM ug pag-quote sa cells motabang nga tarong mabasa ang CSV sa spreadsheet apps.
  if (!currentReportData) {
    return;
  }
  const data = currentReportData;
  const rows = [
    ["TipidTracker Admin Reports"],
    ["Period", periodLabels[data.period]],
    ["Category filter", data.category === "all" ? "All Categories" : data.category],
    [],
    ["Summary", "Amount (PHP)"],
    ["Total Expenses", data.totalExpenses.toFixed(2)],
    ["Total Savings", data.totalSavings.toFixed(2)],
    ["Average Spend per Student", data.averageExpenses.toFixed(2)],
    ["Average Savings per Student", data.averageSavings.toFixed(2)],
    [],
    ["Spending by Category", "Expense (PHP)"],
    ...reportCategories.map((category) => [category, data.categoryTotals[category].toFixed(2)]),
    [],
    ["Monthly Trend", "Expenses (PHP)", "Savings (PHP)"],
    ...data.monthlyTrend.map((month) => [
      month.label,
      month.expenses.toFixed(2),
      month.savings.toFixed(2),
    ]),
    [],
    ["Students Near or Over Budget Limit", "Email", "Budget Used (%)", "Status"],
    ...data.nearLimitStudents.map((student) => [
      student.name,
      student.email,
      student.percent.toFixed(1),
      student.status,
    ]),
  ];
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
  const file = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const fileUrl = URL.createObjectURL(file);
  const downloadLink = document.createElement("a");
  downloadLink.href = fileUrl;
  downloadLink.download = `tipidtracker-reports-${getLocalDateValue(new Date())}.csv`;
  document.body.append(downloadLink);
  downloadLink.click();
  downloadLink.remove();
  window.setTimeout(() => URL.revokeObjectURL(fileUrl), 0);
}

reportPeriod.addEventListener("change", renderReports);
reportCategory.addEventListener("change", renderReports);
exportPdfButton.addEventListener("click", () => window.print());
exportCsvButton.addEventListener("click", exportCsv);

document.querySelector("#reportDate").textContent =
  new Date().toLocaleDateString("en-US", { month: "numeric", day: "numeric", year: "2-digit" });
renderReports();
