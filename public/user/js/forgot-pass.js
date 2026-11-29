const passwordToggleButtons = document.querySelectorAll('[data-password-toggle]');
const newPasswordInput = document.getElementById('newPassword');
const confirmPasswordInput = document.getElementById('confirmPassword');
const resetForm = document.getElementById('resetForm');
const emailInput = document.getElementById('email');
const sendConfirmationButton = document.getElementById('sendConfirmation');
const resetStatus = document.getElementById('resetStatus');
const newPasswordSection = document.getElementById('newPasswordSection');
const specialCharacters = '!@#$%^&*(),.?":{}|<>_-+=/[]~`';
const confirmationToken = new URLSearchParams(window.location.search).get('token');
let confirmedEmail = '';

const passwordRequirements = [
  { element: document.getElementById('req-length'), check: (password) => password.length >= 6 },
  { element: document.getElementById('req-upper'), check: (password) => /[A-Z]/.test(password) },
  { element: document.getElementById('req-number'), check: (password) => /[0-9]/.test(password) },
  { element: document.getElementById('req-special'), check: (password) => [...password].some((character) => specialCharacters.includes(character)) },
];

function setStatus(message) {
  resetStatus.textContent = message;
}

async function sendResetRequest(action, values) {
  const response = await fetch('../api/user-password-reset.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...values }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || 'Password reset request failed.');
  return result;
}

passwordToggleButtons.forEach((button) => {
  const input = document.getElementById(button.dataset.passwordToggle);
  button.addEventListener('click', () => {
    const visible = input.type === 'text';
    input.type = visible ? 'password' : 'text';
    button.setAttribute('aria-pressed', String(!visible));
    button.setAttribute('aria-label', `${visible ? 'Show' : 'Hide'} ${input.id === 'newPassword' ? 'new' : 'confirm'} password`);
  });
});

newPasswordInput.addEventListener('input', () => {
  passwordRequirements.forEach(({ element, check }) => {
    const valid = check(newPasswordInput.value);
    element.classList.toggle('valid', valid);
    element.classList.toggle('invalid', !valid);
  });
});

sendConfirmationButton.addEventListener('click', async () => {
  if (!emailInput.reportValidity()) return;
  sendConfirmationButton.disabled = true;
  setStatus('Creating a password reset link...');
  try {
    const result = await sendResetRequest('request', { email: emailInput.value.trim().toLowerCase() });
    const confirmationUrl = new URL(window.location.href);
    confirmationUrl.search = '';
    confirmationUrl.searchParams.set('token', result.token);
    const link = document.createElement('a');
    link.href = confirmationUrl.href;
    link.textContent = 'Open confirmation link';
    resetStatus.replaceChildren(document.createTextNode(`${result.message} `), link);
  } catch (error) {
    setStatus(error.message || 'The password reset link could not be created. Please try again.');
  } finally {
    sendConfirmationButton.disabled = false;
  }
});

if (confirmationToken) {
  setStatus('Checking confirmation link...');
  sendResetRequest('validate', { token: confirmationToken }).then((result) => {
    confirmedEmail = result.email;
    emailInput.value = confirmedEmail;
    emailInput.readOnly = true;
    sendConfirmationButton.hidden = true;
    newPasswordSection.hidden = false;
    setStatus('Email confirmed. Enter and confirm your new password below.');
    newPasswordInput.focus();
  }).catch((error) => {
    setStatus(error.message || 'This confirmation link is invalid or has expired. Request a new link.');
  });
}

resetForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!confirmedEmail || !confirmationToken) {
    setStatus('Please open a valid confirmation link before creating a new password.');
    emailInput.focus();
    return;
  }
  if (passwordRequirements.some(({ check }) => !check(newPasswordInput.value))) {
    setStatus('Password does not meet all requirements.');
    newPasswordInput.focus();
    return;
  }
  if (newPasswordInput.value !== confirmPasswordInput.value) {
    setStatus('Passwords do not match.');
    confirmPasswordInput.focus();
    return;
  }

  try {
    const result = await sendResetRequest('reset', {
      token: confirmationToken,
      newPassword: newPasswordInput.value,
    });
    setStatus(result.message);
    window.setTimeout(() => { window.location.href = 'log-in.html'; }, 900);
  } catch (error) {
    setStatus(error.message || 'The password could not be reset. Please try again.');
  }
});
