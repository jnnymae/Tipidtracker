const pageSize = 8;
const searchInput = document.querySelector("#userSearch");
const statusFilter = document.querySelector("#statusFilter");
const tableBody = document.querySelector("#usersTableBody");
const emptyMessage = document.querySelector("#usersEmpty");
const totalUsers = document.querySelector("#totalUsers");
const pageIndicator = document.querySelector("#pageIndicator");
const previousPageButton = document.querySelector("#previousPage");
const nextPageButton = document.querySelector("#nextPage");
let currentPage = 1;
let users = readUsers();

function readUsers() {
  const storedUsers = JSON.parse(localStorage.getItem("registeredUsers") || "[]");
  if (!Array.isArray(storedUsers)) {
    throw new TypeError("The registered users data must be an array.");
  }
  return storedUsers;
}

function saveUsers() {
  localStorage.setItem("registeredUsers", JSON.stringify(users));
}

function getStatus(user) {
  return user.status === "Suspended" ? "Suspended" : "Active";
}

function getDuplicateKey(user) {
  // I-normalize ang ngalan ug email aron makit-an ang duplicate bisan lahi ang case/spaces.
  const fullName = String(user?.fullName || "").trim().toLowerCase();
  const email = String(user?.email || "").trim().toLowerCase();
  return fullName && email ? JSON.stringify([fullName, email]) : null;
}

function isDuplicateUser(user, index) {
  // Ang delete action limitado sa duplicate aron dili matangtang ang regular nga account.
  const duplicateKey = getDuplicateKey(user);
  return duplicateKey !== null && users.some(
    (candidate, candidateIndex) =>
      candidateIndex !== index && getDuplicateKey(candidate) === duplicateKey,
  );
}

function formatDate(value) {
  if (!value) return "Date unavailable";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

function createCell(text, className) {
  const cell = document.createElement("td");
  if (className) cell.className = className;
  cell.textContent = text;
  return cell;
}

function createActionButton(label, action, className, index) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `user-action ${className}`;
  button.dataset.action = action;
  button.dataset.index = String(index);
  button.textContent = label;
  return button;
}

function createUserRow(user, index) {
  const row = document.createElement("tr");
  row.append(
    createCell(user.fullName || "Name unavailable"),
    createCell(user.email || "Email unavailable"),
    createCell(formatDate(user.dateJoined))
  );

  const statusCell = document.createElement("td");
  const status = getStatus(user);
  const statusPill = document.createElement("span");
  statusPill.className = `user-status ${status === "Active" ? "is-active" : "is-suspended"}`;
  statusPill.textContent = status;
  statusCell.append(statusPill);
  row.append(statusCell);

  const actionCell = document.createElement("td");
  const actions = document.createElement("div");
  actions.className = "user-actions";
  actions.append(createActionButton("View", "view", "user-action-view", index));
  actions.append(status === "Active"
    ? createActionButton("Suspend", "suspend", "user-action-suspend", index)
    : createActionButton("Activate", "activate", "user-action-activate", index));
  const deleteButton = createActionButton("Delete", "delete", "user-action-delete", index);
  deleteButton.disabled = !isDuplicateUser(user, index);
  if (deleteButton.disabled) {
    deleteButton.title = "Delete is only available for duplicate accounts.";
  }
  actions.append(deleteButton);
  actionCell.append(actions);
  row.append(actionCell);
  return row;
}

function getFilteredUsers() {
  // I-preserve ang original index kay ang actions mogamit niini sa pag-update sa source list.
  const query = searchInput.value.trim().toLocaleLowerCase();
  const status = statusFilter.value;

  return users
    .map((user, index) => ({ user, index }))
    .filter(({ user }) => {
      const matchesSearch = !query
        || String(user.fullName || "").toLocaleLowerCase().includes(query)
        || String(user.email || "").toLocaleLowerCase().includes(query);
      const matchesStatus = status === "all" || getStatus(user).toLocaleLowerCase() === status;
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => String(b.user.dateJoined || "").localeCompare(String(a.user.dateJoined || "")));
}

function renderUsers() {
  // I-adjust ang page kon ang filter/search nakapakunhod sa resulta.
  const filteredUsers = getFilteredUsers();
  const pageCount = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  currentPage = Math.min(currentPage, pageCount);
  const pageUsers = filteredUsers.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  tableBody.replaceChildren(...pageUsers.map(({ user, index }) => createUserRow(user, index)));
  totalUsers.textContent = String(users.length);
  pageIndicator.textContent = `Page ${currentPage} of ${pageCount}`;
  previousPageButton.disabled = currentPage === 1;
  nextPageButton.disabled = currentPage === pageCount;
  emptyMessage.hidden = filteredUsers.length > 0;
  emptyMessage.textContent = users.length === 0
    ? "No registered users yet."
    : "No users match your search or status filter.";
}

searchInput.addEventListener("input", () => {
  currentPage = 1;
  renderUsers();
});

statusFilter.addEventListener("change", () => {
  currentPage = 1;
  renderUsers();
});

previousPageButton.addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage -= 1;
    renderUsers();
  }
});

nextPageButton.addEventListener("click", () => {
  const pageCount = Math.max(1, Math.ceil(getFilteredUsers().length / pageSize));
  if (currentPage < pageCount) {
    currentPage += 1;
    renderUsers();
  }
});

tableBody.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const index = Number(button.dataset.index);
  const user = users[index];
  if (!user) return;

  if (button.dataset.action === "view") {
    const detailsUrl = new URL("student details.html", window.location.href);
    detailsUrl.searchParams.set("email", user.email);
    detailsUrl.searchParams.set("index", String(index));
    window.location.href = detailsUrl.href;
    return;
  }

  if (button.dataset.action === "delete") {
    if (!isDuplicateUser(user, index)) {
      renderUsers();
      return;
    }
    const name = user.fullName || user.email || "this user";
    if (!window.confirm(`Delete this duplicate account for ${name}? This cannot be undone.`)) return;
    users.splice(index, 1);
  } else {
    user.status = button.dataset.action === "suspend" ? "Suspended" : "Active";
  }

  saveUsers();
  renderUsers();
});

renderUsers();
