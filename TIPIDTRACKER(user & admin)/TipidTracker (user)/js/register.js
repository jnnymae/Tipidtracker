// Toggle Password Visibility for Password Field
const togglePassword = document.getElementById('togglePassword');
const passwordInput = document.getElementById('password');
const eyeIcon = document.getElementById('eyeIcon');

if (togglePassword) {
  togglePassword.addEventListener('click', function () {
    const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
    passwordInput.setAttribute('type', type);

    if (type === 'text') {
      eyeIcon.innerHTML = `
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
        <line x1="1" y1="1" x2="23" y2="23"></line>
      `;
    } else {
      eyeIcon.innerHTML = `
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
        <circle cx="12" cy="12" r="3"></circle>
      `;
    }
  });
}

// Toggle Password Visibility for Confirm Password Field
const toggleConfirmPassword = document.getElementById('toggleConfirmPassword');
const confirmPasswordInput = document.getElementById('confirmPassword');
const confirmEyeIcon = document.getElementById('confirmEyeIcon');

if (toggleConfirmPassword) {
  toggleConfirmPassword.addEventListener('click', function () {
    const type = confirmPasswordInput.getAttribute('type') === 'password' ? 'text' : 'password';
    confirmPasswordInput.setAttribute('type', type);

    if (type === 'text') {
      confirmEyeIcon.innerHTML = `
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
        <line x1="1" y1="1" x2="23" y2="23"></line>
      `;
    } else {
      confirmEyeIcon.innerHTML = `
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
        <circle cx="12" cy="12" r="3"></circle>
      `;
    }
  });
}

// Real-time Password Strength Indicator Listener
const reqLength = document.getElementById('req-length');
const reqUpper = document.getElementById('req-upper');
const reqNumber = document.getElementById('req-number');
const reqSpecial = document.getElementById('req-special');

passwordInput.addEventListener('input', function() {
  const pwd = passwordInput.value;

  // 1. Length check (minimum 6)
  if (pwd.length >= 6) {
    reqLength.classList.add('valid');
    reqLength.classList.remove('invalid');
  } else {
    reqLength.classList.remove('valid');
    reqLength.classList.add('invalid');
  }

  // 2. Uppercase check
  if (/[A-Z]/.test(pwd)) {
    reqUpper.classList.add('valid');
    reqUpper.classList.remove('invalid');
  } else {
    reqUpper.classList.remove('valid');
    reqUpper.classList.add('invalid');
  }

  // 3. Number check
  if (/[0-9]/.test(pwd)) {
    reqNumber.classList.add('valid');
    reqNumber.classList.remove('invalid');
  } else {
    reqNumber.classList.remove('valid');
    reqNumber.classList.add('invalid');
  }

  // 4. Special character check
  if (/[!@#$%^&*(),.?":{}|<>_\-+=/[\]~`]/.test(pwd)) {
    reqSpecial.classList.add('valid');
    reqSpecial.classList.remove('invalid');
  } else {
    reqSpecial.classList.remove('valid');
    reqSpecial.classList.add('invalid');
  }
});

document.getElementById('registerForm').addEventListener('submit', async function(event) {
  event.preventDefault();

  const fullNameInput = document.getElementById('fullName');
  const emailInput = document.getElementById('email');
  const termsCheck = document.getElementById('termsCheck').checked;

  const fullName = fullNameInput.value.trim();
  const email = emailInput.value.trim().toLowerCase();
  const password = passwordInput.value;
  const confirmPassword = confirmPasswordInput.value;

  if (!fullName || !email || !password || !confirmPassword) {
    alert('Please fill out all fields.');
    return;
  }

// 1. Full Name Validation: Supports names with spaces, initials, hyphens, and apostrophes.
  const nameRegex = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u;
  if (!nameRegex.test(fullName)) {
    alert('Full Name should only contain letters and spaces.');
    fullNameInput.focus();
    return;
  }

  // 2. School Email Validation: Kinahanglan school email (ending sa .edu o .edu.ph)
  const schoolEmailRegex = /^[a-zA-Z0-9._%+-]+@(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/;
  const emailDomain = email.split('@')[1] || '';
  // Dili igo nga valid ang email format; kinahanglan school domain nga .edu o .edu.ph.
  if (!schoolEmailRegex.test(email) || !/(?:^|\.)edu(?:\.ph)?$/i.test(emailDomain)) {
    alert('Please enter a valid school email address (e.g., ending with .edu or .edu.ph).');
    emailInput.focus();
    return;
  }

  // 3. Password Minimum Length Validation (Minimum of 6 characters)
  if (password.length < 6) {
    alert('Password must be at least 6 characters long.');
    passwordInput.focus();
    return;
  }

  const upperCaseRegex = /[A-Z]/;
  const numberRegex = /[0-9]/;
  const specialCharRegex = /[!@#$%^&*(),.?":{}|<>_\-+=/[\]~`]/;

  if (!upperCaseRegex.test(password)) {
    alert('Password must contain at least 1 uppercase letter.');
    passwordInput.focus();
    return;
  }

  if (!numberRegex.test(password)) {
    alert('Password must contain at least 1 number.');
    passwordInput.focus();
    return;
  }

  if (!specialCharRegex.test(password)) {
    alert('Password must contain at least 1 special character.');
    passwordInput.focus();
    return;
  }

  // 4. Confirm Password Match Check
  if (password !== confirmPassword) {
    alert('Passwords do not match! Please try again.');
    confirmPasswordInput.focus();
    return;
  }

  // 5. Terms and Conditions Check
  if (!termsCheck) {
    alert('You must agree to the Terms & Conditions and Privacy Policy.');
    return;
  }

  try {
    const response = await fetch('../api/register.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName, email, password })
    });
    const result = await response.json();
    if (!response.ok) {
      alert(result.message || 'Registration failed. Please try again.');
      return;
    }
    alert(`Registration successful!\nWelcome, ${fullName}!\nYou can now log in.`);
    window.location.href = 'log in.html';
  } catch (error) {
    alert('Could not connect to the server. Make sure you opened this page through localhost and Apache is running.');
  }
});
