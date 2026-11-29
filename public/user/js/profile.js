const photoUpload = document.getElementById("photoUpload");
let profileImage = document.getElementById("profileImage");
const removePhotoButton = document.getElementById("removePhoto");
const fullName = document.getElementById("fullName");
const emailAddress = document.getElementById("emailAddress");
const dateJoined = document.getElementById("dateJoined");
const phoneNumber = document.getElementById("phoneNumber");
const department = document.getElementById("department");
const changePasswordButton = document.getElementById("changePassword");
const passwordDialog = document.getElementById("passwordDialog");
const changePasswordForm = document.getElementById("changePasswordForm");
const currentPasswordInput = document.getElementById("currentPassword");
const newPasswordInput = document.getElementById("newPassword");
const confirmNewPasswordInput = document.getElementById("confirmNewPassword");
const passwordStatus = document.getElementById("passwordStatus");
const specialCharacterPattern = /[!@#$%^&*(),.?":{}|<>_\-+=/[\]~`]/;
const passwordRequirements = [
  { element: document.getElementById("req-length"), check: (password) => password.length >= 6 },
  { element: document.getElementById("req-upper"), check: (password) => /[A-Z]/.test(password) },
  { element: document.getElementById("req-number"), check: (password) => /[0-9]/.test(password) },
  { element: document.getElementById("req-special"), check: (password) => specialCharacterPattern.test(password) }
];

const registeredUsers = JSON.parse(localStorage.getItem("registeredUsers") || "[]");
if (!Array.isArray(registeredUsers)) {
  throw new TypeError("Registered user data must be an array.");
}

const signedInEmail = sessionStorage.getItem("currentUserEmail")?.trim().toLowerCase();
let currentUser = registeredUsers.find(
  (user) => typeof user.email === "string" && user.email.trim().toLowerCase() === signedInEmail,
);

// Database-backed logins may not have a profile record in this browser yet.
// Seed the local profile from the active login session so profile/photo features work.
if (!currentUser && signedInEmail) {
  currentUser = {
    fullName: sessionStorage.getItem("currentUserName") || signedInEmail,
    email: signedInEmail,
    jobTitle: "Student",
    phoneNumber: "",
    department: "",
    dateJoined: new Date().toISOString().slice(0, 10),
  };
  registeredUsers.push(currentUser);
  localStorage.setItem("registeredUsers", JSON.stringify(registeredUsers));
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric"
  }).format(date);
}

async function syncProfileToDatabase() {
  const response = await fetch("../api/profile.php", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      phoneNumber: currentUser?.phoneNumber || "",
      department: currentUser?.department || "",
      profilePhoto: currentUser?.profilePhoto || null,
    }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "Could not save profile to the database.");
}

if (currentUser) {
  document.getElementById("displayName").textContent = currentUser.fullName;
  document.getElementById("displayEmail").textContent = currentUser.email;
  fullName.textContent = currentUser.fullName;
  emailAddress.textContent = currentUser.email;
  dateJoined.textContent = formatDate(currentUser.dateJoined);
  phoneNumber.value = currentUser.phoneNumber || "";
  department.value = currentUser.department || "";
  if (currentUser.profilePhoto) {
    profileImage.src = currentUser.profilePhoto;
    profileImage.classList.remove("avatar-icon");
    removePhotoButton.hidden = false;
  }

  for (const [input, property] of [
    [phoneNumber, "phoneNumber"],
    [department, "department"]
  ]) {
    input.addEventListener("change", async () => {
      currentUser[property] = input.value.trim();
      try {
        localStorage.setItem("registeredUsers", JSON.stringify(registeredUsers));
        await syncProfileToDatabase();
      } catch (error) {
        console.error("Could not save the profile field.", error);
        alert(error.message || "Your change could not be saved. Please try again.");
      }
    });
  }
} else {
  document.getElementById("displayName").textContent = "Profile unavailable";
  document.getElementById("displayEmail").textContent = "Sign in to view account details";
  phoneNumber.disabled = true;
  department.disabled = true;
  changePasswordButton.disabled = true;
}

removePhotoButton?.addEventListener("click", async () => {
  if (!currentUser?.profilePhoto) return;

  const previousPhoto = currentUser.profilePhoto;
  delete currentUser.profilePhoto;

  try {
    localStorage.setItem("registeredUsers", JSON.stringify(registeredUsers));
    await syncProfileToDatabase();
  } catch (error) {
    currentUser.profilePhoto = previousPhoto;
    alert("The photo could not be removed. Please try again.");
    return;
  }

  profileImage.src = profileImage.dataset.defaultSrc;
  profileImage.classList.add("avatar-icon");
  removePhotoButton.hidden = true;
});

function updatePasswordRequirements(password) {
  for (const requirement of passwordRequirements) {
    const isValid = requirement.check(password);
    requirement.element.classList.toggle("valid", isValid);
    requirement.element.classList.toggle("invalid", !isValid);
  }
}

function showPasswordStatus(message, isError = false) {
  passwordStatus.textContent = message;
  passwordStatus.classList.toggle("is-error", isError);
}

newPasswordInput.addEventListener("input", () => {
  updatePasswordRequirements(newPasswordInput.value);
  showPasswordStatus("");
});

changePasswordButton.addEventListener("click", () => {
  if (!currentUser) return;
  if (typeof passwordDialog.showModal !== "function") {
    alert("Your browser does not support the change-password panel.");
    return;
  }

  passwordDialog.showModal();
  currentPasswordInput.focus();
});

document.getElementById("closePasswordDialog").addEventListener("click", () => {
  passwordDialog.close();
});

document.getElementById("cancelPasswordChange").addEventListener("click", () => {
  passwordDialog.close();
});

passwordDialog.addEventListener("click", (event) => {
  if (event.target === passwordDialog) passwordDialog.close();
});

passwordDialog.addEventListener("close", () => {
  changePasswordForm.reset();
  updatePasswordRequirements("");
  showPasswordStatus("");
  changePasswordButton.focus();
});

changePasswordForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!currentUser) return;

  const currentPassword = currentPasswordInput.value;
  const newPassword = newPasswordInput.value;

  if (currentUser.password !== currentPassword) {
    showPasswordStatus("Current password is incorrect.", true);
    currentPasswordInput.focus();
    return;
  }

  if (passwordRequirements.some((requirement) => !requirement.check(newPassword))) {
    showPasswordStatus("Meet all password requirements before saving.", true);
    newPasswordInput.focus();
    return;
  }

  if (newPassword === currentPassword) {
    showPasswordStatus("Choose a password different from your current one.", true);
    newPasswordInput.focus();
    return;
  }

  if (newPassword !== confirmNewPasswordInput.value) {
    showPasswordStatus("The new passwords do not match.", true);
    confirmNewPasswordInput.focus();
    return;
  }

  const previousPassword = currentUser.password;
  currentUser.password = newPassword;
  try {
    localStorage.setItem("registeredUsers", JSON.stringify(registeredUsers));
    changePasswordForm.reset();
    updatePasswordRequirements("");
    showPasswordStatus("Password changed successfully.");
  } catch (error) {
    currentUser.password = previousPassword;
    console.error("Could not save the new password.", error);
    showPasswordStatus("Could not save your password. Please try again.", true);
  }
});

photoUpload?.addEventListener("change", () => {
  const file = photoUpload.files?.[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Please choose an image file.");
    photoUpload.value = "";
    return;
  }

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    if (typeof reader.result === "string") openPhotoEditor(reader.result);
  });
  reader.readAsDataURL(file);
});

const photoDialog = document.getElementById("photoDialog");
const photoCanvas = document.getElementById("photoCanvas");
const photoZoom = document.getElementById("photoZoom");
const photoContext = photoCanvas.getContext("2d");
let cropImage = null;
let cropZoom = 1;
let cropOffsetX = 0;
let cropOffsetY = 0;
let dragStart = null;

function getCropMeasurements(previewSize = 300) {
  // I-scale ang litrato aron mapuno ang crop window bisan portrait o landscape siya.
  if (!cropImage) return null;

  const baseScale = Math.max(previewSize / cropImage.naturalWidth, previewSize / cropImage.naturalHeight);
  const width = cropImage.naturalWidth * baseScale * cropZoom;
  const height = cropImage.naturalHeight * baseScale * cropZoom;
  return { width, height };
}

function constrainCropOffset() {
  // Pugngi ang pag-drag nga makapakita ug bakanteng bahin sa crop preview.
  const measurements = getCropMeasurements();
  if (!measurements) return;

  cropOffsetX = Math.max(
    -(measurements.width - photoCanvas.width) / 2,
    Math.min((measurements.width - photoCanvas.width) / 2, cropOffsetX)
  );
  cropOffsetY = Math.max(
    -(measurements.height - photoCanvas.height) / 2,
    Math.min((measurements.height - photoCanvas.height) / 2, cropOffsetY)
  );
}

function drawCropPreview() {
  // I-drawing pag-usab ang preview matag lihok, zoom, o reset sa crop.
  if (!cropImage) return;

  const previewSize = photoCanvas.width;
  const measurements = getCropMeasurements(previewSize);
  if (!measurements) return;

  photoContext.clearRect(0, 0, previewSize, previewSize);
  photoContext.fillStyle = "#d9d9d9";
  photoContext.fillRect(0, 0, previewSize, previewSize);
  photoContext.drawImage(
    cropImage,
    previewSize / 2 - measurements.width / 2 + cropOffsetX,
    previewSize / 2 - measurements.height / 2 + cropOffsetY,
    measurements.width,
    measurements.height
  );
}

function resetPhotoCrop() {
  cropZoom = 1;
  cropOffsetX = 0;
  cropOffsetY = 0;
  photoZoom.value = "1";
  drawCropPreview();
}

function closePhotoEditor() {
  if (photoDialog?.open) photoDialog.close();
  photoUpload.value = "";
  cropImage = null;
  dragStart = null;
}

function openPhotoEditor(source) {
  if (!photoDialog || typeof photoDialog.showModal !== "function") {
    profileImage.src = source;
    profileImage.classList.remove("avatar-icon");
    return;
  }

  cropImage = new Image();
  cropImage.addEventListener("load", () => {
    resetPhotoCrop();
    photoDialog.showModal();
  });
  cropImage.addEventListener("error", () => {
    alert("This image could not be opened. Please choose another photo.");
  });
  cropImage.src = source;
}

photoZoom.addEventListener("input", () => {
  cropZoom = Number(photoZoom.value);
  constrainCropOffset();
  drawCropPreview();
});

document.getElementById("resetPhotoCrop").addEventListener("click", resetPhotoCrop);
document.getElementById("closePhotoDialog").addEventListener("click", closePhotoEditor);
document.getElementById("cancelPhotoChange").addEventListener("click", closePhotoEditor);

photoCanvas.addEventListener("pointerdown", (event) => {
  if (!cropImage) return;
  dragStart = {
    clientX: event.clientX,
    clientY: event.clientY,
    offsetX: cropOffsetX,
    offsetY: cropOffsetY
  };
  photoCanvas.setPointerCapture(event.pointerId);
  photoCanvas.classList.add("is-dragging");
});

photoCanvas.addEventListener("pointermove", (event) => {
  if (!dragStart) return;
  const scale = photoCanvas.width / photoCanvas.getBoundingClientRect().width;
  cropOffsetX = dragStart.offsetX + (event.clientX - dragStart.clientX) * scale;
  cropOffsetY = dragStart.offsetY + (event.clientY - dragStart.clientY) * scale;
  constrainCropOffset();
  drawCropPreview();
});

function stopPhotoDrag(event) {
  if (!dragStart) return;
  if (photoCanvas.hasPointerCapture(event.pointerId)) {
    photoCanvas.releasePointerCapture(event.pointerId);
  }
  dragStart = null;
  photoCanvas.classList.remove("is-dragging");
}

photoCanvas.addEventListener("pointerup", stopPhotoDrag);
photoCanvas.addEventListener("pointercancel", stopPhotoDrag);

document.getElementById("applyPhotoChange").addEventListener("click", async () => {
  if (!cropImage) return;

  const exportSize = 420;
  const outputCanvas = document.createElement("canvas");
  outputCanvas.width = exportSize;
  outputCanvas.height = exportSize;
  const outputContext = outputCanvas.getContext("2d");
  const ratio = exportSize / photoCanvas.width;
  const measurements = getCropMeasurements(photoCanvas.width);

  outputContext.fillStyle = "#d9d9d9";
  outputContext.fillRect(0, 0, exportSize, exportSize);
  outputContext.drawImage(
    cropImage,
    (photoCanvas.width / 2 - measurements.width / 2 + cropOffsetX) * ratio,
    (photoCanvas.height / 2 - measurements.height / 2 + cropOffsetY) * ratio,
    measurements.width * ratio,
    measurements.height * ratio
  );

  const croppedPhoto = outputCanvas.toDataURL("image/jpeg", 0.88);
  profileImage.src = croppedPhoto;
  profileImage.classList.remove("avatar-icon");

  if (currentUser) {
    const previousPhoto = currentUser.profilePhoto;
    currentUser.profilePhoto = croppedPhoto;
    try {
      localStorage.setItem("registeredUsers", JSON.stringify(registeredUsers));
      await syncProfileToDatabase();
    } catch (error) {
      currentUser.profilePhoto = previousPhoto;
      profileImage.src = previousPhoto || profileImage.dataset.defaultSrc;
      if (!previousPhoto) profileImage.classList.add("avatar-icon");
      console.error("Could not save the profile photo.", error);
      alert(error.message || "The photo could not be saved. Please choose a smaller image.");
      return;
    }
  }

  removePhotoButton.hidden = false;

  closePhotoEditor();
});
