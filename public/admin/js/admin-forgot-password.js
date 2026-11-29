const resetForm = document.querySelector("#adminResetForm");
const emailInput = document.querySelector("#adminResetEmail");
const newPasswordInput = document.querySelector("#adminNewPassword");
const confirmPasswordInput = document.querySelector("#adminConfirmPassword");
const resetStatus = document.querySelector("#resetStatus");
const sendConfirmationButton = document.querySelector("#sendAdminConfirmation");
const newPasswordSection = document.querySelector("#adminNewPasswordSection");
const specialCharacters = '!@#$%^&*(),.?":{}|<>_-+=/[]~`';
const confirmationToken = new URLSearchParams(window.location.search).get("token");
let confirmedEmail = "";

const requirements = [
  { element: document.querySelector("#req-length"), valid: (password) => password.length >= 6 },
  { element: document.querySelector("#req-upper"), valid: (password) => /[A-Z]/.test(password) },
  { element: document.querySelector("#req-number"), valid: (password) => /[0-9]/.test(password) },
  { element: document.querySelector("#req-special"), valid: (password) => [...password].some((character) => specialCharacters.includes(character)) },
];

function setStatus(message) {
  resetStatus.textContent = message;
}

async function sendResetRequest(action, values) {
  const response = await fetch("../api/admin-password-reset.php", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...values }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "Password reset request failed.");
  return result;
}

function setPasswordVisible(button, input) {
  const isVisible = input.type === "text";
  input.type = isVisible ? "password" : "text";
  button.setAttribute("aria-pressed", String(!isVisible));
  button.setAttribute("aria-label", `${isVisible ? "Show" : "Hide"} ${input.id === "adminNewPassword" ? "new" : "confirm"} password`);
}

document.querySelectorAll("[data-password-toggle]").forEach((button) => {
  const input = document.getElementById(button.dataset.passwordToggle);
  button.addEventListener("click", () => setPasswordVisible(button, input));
});

newPasswordInput.addEventListener("input", () => {
  requirements.forEach(({ element, valid }) => {
    const isValid = valid(newPasswordInput.value);
    element.classList.toggle("valid", isValid);
    element.classList.toggle("invalid", !isValid);
  });
});

sendConfirmationButton.addEventListener("click", async () => {
  if (!emailInput.reportValidity()) return;
  sendConfirmationButton.disabled = true;
  setStatus("Creating a password reset link...");
  try {
    const result = await sendResetRequest("request", { email: emailInput.value.trim().toLowerCase() });
    const confirmationUrl = new URL(window.location.href);
    confirmationUrl.search = "";
    confirmationUrl.searchParams.set("token", result.token);
    const link = document.createElement("a");
    link.href = confirmationUrl.href;
    link.textContent = "Open confirmation link";
    resetStatus.replaceChildren(document.createTextNode(`${result.message} `), link);
  } catch (error) {
    setStatus(error.message || "The password reset link could not be created. Please try again.");
  } finally {
    sendConfirmationButton.disabled = false;
  }
});

if (confirmationToken) {
  sendConfirmationButton.hidden = true;
  setStatus("Checking confirmation link...");
  sendResetRequest("validate", { token: confirmationToken }).then((result) => {
    confirmedEmail = result.email;
    emailInput.value = confirmedEmail;
    emailInput.readOnly = true;
    newPasswordSection.hidden = false;
    setStatus("Email confirmed. Enter and confirm your new password below.");
    newPasswordInput.focus();
  }).catch((error) => {
    setStatus(error.message || "This confirmation link is invalid or has expired. Request a new link.");
  });
}

resetForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!confirmedEmail || !confirmationToken) {
    setStatus("Please open a valid confirmation link before creating a new password.");
    emailInput.focus();
    return;
  }

  const newPassword = newPasswordInput.value;
  if (requirements.some(({ valid }) => !valid(newPassword))) {
    setStatus("Password does not meet all requirements.");
    newPasswordInput.focus();
    return;
  }
  if (newPassword !== confirmPasswordInput.value) {
    setStatus("Passwords do not match.");
    confirmPasswordInput.focus();
    return;
  }

  try {
    const result = await sendResetRequest("reset", { token: confirmationToken, newPassword });
    setStatus(result.message);
    window.setTimeout(() => { window.location.href = "admin-login.html"; }, 900);
  } catch (error) {
    setStatus(error.message || "The password could not be reset. Please try again.");
  }
});
