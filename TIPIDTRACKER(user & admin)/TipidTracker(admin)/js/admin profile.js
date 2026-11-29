const photoUpload = document.getElementById("photoUpload");
const profileImage = document.getElementById("profileImage");
const removePhotoButton = document.getElementById("removePhoto");
const photoDialog = document.getElementById("photoDialog");
const photoCanvas = document.getElementById("photoCanvas");
const photoContext = photoCanvas.getContext("2d");
const photoZoom = document.getElementById("photoZoom");
const phoneNumber = document.getElementById("phoneNumber");
const passwordDialog = document.getElementById("passwordDialog");
const changePasswordForm = document.getElementById("changePasswordForm");
const currentPasswordInput = document.getElementById("currentPassword");
const newPasswordInput = document.getElementById("newPassword");
const confirmNewPasswordInput = document.getElementById("confirmNewPassword");
const passwordStatus = document.getElementById("passwordStatus");
const specialPasswordCharacters = '!@#$%^&*(),.?":{}|<>_-+=/[]~`';
const passwordRequirementChecks = [
  { element: document.getElementById("admin-req-length"), check: (value) => value.length >= 6 },
  { element: document.getElementById("admin-req-upper"), check: (value) => /[A-Z]/.test(value) },
  { element: document.getElementById("admin-req-number"), check: (value) => /[0-9]/.test(value) },
  { element: document.getElementById("admin-req-special"), check: (value) => [...value].some((character) => specialPasswordCharacters.includes(character)) },
];
const signedInEmail = sessionStorage.getItem("currentAdminEmail")?.trim().toLowerCase();
const admins = JSON.parse(localStorage.getItem("registeredAdmins") || "[]");
const currentAdmin = Array.isArray(admins)
  ? admins.find((admin) => admin.email?.toLowerCase() === signedInEmail)
  : null;
document.getElementById("adminEmail").textContent = signedInEmail || "Sign in to view account details";
document.getElementById("emailAddress").textContent = signedInEmail || "—";
document.getElementById("adminRole").textContent = sessionStorage.getItem("currentAdminRole") || "Administrator";
document.getElementById("fullName").textContent = currentAdmin?.fullName || "TipidTracker Admin";
document.getElementById("dateJoined").textContent = formatDate(currentAdmin?.dateJoined) || "August 15, 2026";
document.getElementById("lastSignIn").textContent = formatDateTime(currentAdmin?.lastLoginAt);
phoneNumber.value = currentAdmin?.phoneNumber || "";
if (currentAdmin?.profilePhoto) {
  profileImage.src = currentAdmin.profilePhoto;
  profileImage.classList.remove("avatar-icon");
  removePhotoButton.hidden = false;
}

removePhotoButton?.addEventListener("click", () => {
  if (!currentAdmin?.profilePhoto) return;

  const previousPhoto = currentAdmin.profilePhoto;
  delete currentAdmin.profilePhoto;

  try {
    localStorage.setItem("registeredAdmins", JSON.stringify(admins));
  } catch (error) {
    currentAdmin.profilePhoto = previousPhoto;
    alert("The photo could not be removed. Please try again.");
    return;
  }

  profileImage.src = profileImage.dataset.defaultSrc;
  profileImage.classList.add("avatar-icon");
  removePhotoButton.hidden = true;
});

function formatDate(value) {
  if (!value) return "";

  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric"
  }).format(date);
}

function formatDateTime(value) {
  if (!value) return "Not available";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";

  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "long",
    timeStyle: "short"
  }).format(date);
}

// Ibalik ang daan nga numero kung i-cancel ang wala pa ma-save nga kausaban.
document.getElementById("cancelChanges").addEventListener("click", () => {
  phoneNumber.value = currentAdmin?.phoneNumber || "";
});

document.getElementById("saveChanges").addEventListener("click", () => {
  if (!currentAdmin) {
    alert("Please sign in to save your profile changes.");
    return;
  }

  const previousPhoneNumber = currentAdmin.phoneNumber;
  currentAdmin.phoneNumber = phoneNumber.value.trim();

  try {
    localStorage.setItem("registeredAdmins", JSON.stringify(admins));
  } catch (error) {
    currentAdmin.phoneNumber = previousPhoneNumber;
    alert("Your change could not be saved. Please try again.");
  }
});

function showPasswordStatus(message, isError = false) {
  passwordStatus.textContent = message;
  passwordStatus.classList.toggle("is-error", isError);
}

document.getElementById("changePassword").addEventListener("click", () => {
  if (!currentAdmin) {
    alert("Please sign in to change your password.");
    return;
  }

  passwordDialog.showModal();
  currentPasswordInput.focus();
});

if (window.location.hash === "#password" && currentAdmin) {
  passwordDialog.showModal();
  currentPasswordInput.focus();
}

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
  updateAdminPasswordRequirements("");
  showPasswordStatus("");
  document.getElementById("changePassword").focus();
});

function updateAdminPasswordRequirements(value) {
  for (const requirement of passwordRequirementChecks) {
    const isValid = requirement.check(value);
    requirement.element.classList.toggle("valid", isValid);
    requirement.element.classList.toggle("invalid", !isValid);
  }
}

newPasswordInput.addEventListener("input", () => {
  updateAdminPasswordRequirements(newPasswordInput.value);
  showPasswordStatus("");
});

changePasswordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentAdmin) return;

  const currentPassword = currentPasswordInput.value;
  const newPassword = newPasswordInput.value;

  if (passwordRequirementChecks.some((requirement) => !requirement.check(newPassword))) {
    showPasswordStatus("Meet all password requirements before saving.", true);
    newPasswordInput.focus();
    return;
  }

  if (newPassword !== confirmNewPasswordInput.value) {
    showPasswordStatus("The new passwords do not match.", true);
    confirmNewPasswordInput.focus();
    return;
  }

  try {
    const response = await fetch("../api/admin-change-password.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const result = await response.json();
    if (!response.ok) {
      showPasswordStatus(result.message || "Could not change the password.", true);
      currentPasswordInput.focus();
      return;
    }
    passwordDialog.close();
    alert(result.message || "Your password was changed successfully.");
  } catch (error) {
    showPasswordStatus("Could not connect to the server. Please try again.", true);
  }
});

// I-crop ang litrato sulod sa kuwadradong preview aron parehas ang resulta sa avatar.
let cropImage = null;
let cropZoom = 1;
let cropOffsetX = 0;
let cropOffsetY = 0;
let dragStart = null;

function measurements() {
  if (!cropImage) return null;

  const scale = Math.max(
    photoCanvas.width / cropImage.naturalWidth,
    photoCanvas.height / cropImage.naturalHeight
  ) * cropZoom;

  return {
    width: cropImage.naturalWidth * scale,
    height: cropImage.naturalHeight * scale
  };
}

function constrainOffset() {
  const size = measurements();
  if (!size) return;

  cropOffsetX = Math.max(
    -(size.width - photoCanvas.width) / 2,
    Math.min((size.width - photoCanvas.width) / 2, cropOffsetX)
  );
  cropOffsetY = Math.max(
    -(size.height - photoCanvas.height) / 2,
    Math.min((size.height - photoCanvas.height) / 2, cropOffsetY)
  );
}

function drawPreview() {
  const size = measurements();
  if (!size) return;

  photoContext.clearRect(0, 0, photoCanvas.width, photoCanvas.height);
  photoContext.fillStyle = "#d9d9d9";
  photoContext.fillRect(0, 0, photoCanvas.width, photoCanvas.height);
  photoContext.drawImage(
    cropImage,
    (photoCanvas.width - size.width) / 2 + cropOffsetX,
    (photoCanvas.height - size.height) / 2 + cropOffsetY,
    size.width,
    size.height
  );
}

function resetCrop() {
  cropZoom = 1;
  cropOffsetX = 0;
  cropOffsetY = 0;
  photoZoom.value = "1";
  drawPreview();
}

function closeEditor() {
  if (photoDialog.open) photoDialog.close();
  photoUpload.value = "";
  cropImage = null;
  dragStart = null;
  photoCanvas.classList.remove("is-dragging");
}

photoUpload.addEventListener("change", () => {
  const file = photoUpload.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    alert("Please choose an image file.");
    photoUpload.value = "";
    return;
  }
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    if (typeof reader.result !== "string") return;

    cropImage = new Image();
    cropImage.addEventListener("load", () => {
      resetCrop();
      photoDialog.showModal();
    });
    cropImage.addEventListener("error", () => alert("This image could not be opened. Please choose another photo."));
    cropImage.src = reader.result;
  });
  reader.readAsDataURL(file);
});

photoZoom.addEventListener("input", () => {
  cropZoom = Number(photoZoom.value);
  constrainOffset();
  drawPreview();
});
document.getElementById("resetPhotoCrop").addEventListener("click", resetCrop);
document.getElementById("closePhotoDialog").addEventListener("click", closeEditor);
document.getElementById("cancelPhotoChange").addEventListener("click", closeEditor);
photoDialog.addEventListener("click", (event) => {
  if (event.target === photoDialog) closeEditor();
});

photoCanvas.addEventListener("pointerdown", (event) => {
  if (!cropImage) return;
  dragStart = {
    x: event.clientX,
    y: event.clientY,
    offsetX: cropOffsetX,
    offsetY: cropOffsetY
  };
  photoCanvas.setPointerCapture(event.pointerId);
  photoCanvas.classList.add("is-dragging");
});
photoCanvas.addEventListener("pointermove", (event) => {
  if (!dragStart) return;
  const scale = photoCanvas.width / photoCanvas.getBoundingClientRect().width;
  cropOffsetX = dragStart.offsetX + (event.clientX - dragStart.x) * scale;
  cropOffsetY = dragStart.offsetY + (event.clientY - dragStart.y) * scale;
  constrainOffset();
  drawPreview();
});

function stopDrag(event) {
  if (!dragStart) return;
  if (photoCanvas.hasPointerCapture(event.pointerId)) photoCanvas.releasePointerCapture(event.pointerId);
  dragStart = null;
  photoCanvas.classList.remove("is-dragging");
}
photoCanvas.addEventListener("pointerup", stopDrag);
photoCanvas.addEventListener("pointercancel", stopDrag);

// I-save ang na-crop nga hulagway sa account sa naka-sign in nga admin.
document.getElementById("applyPhotoChange").addEventListener("click", () => {
  if (!cropImage) return;
  const exportSize = 420;
  const output = document.createElement("canvas");
  output.width = exportSize;
  output.height = exportSize;
  const context = output.getContext("2d");
  const size = measurements();
  const ratio = exportSize / photoCanvas.width;
  context.fillStyle = "#d9d9d9";
  context.fillRect(0, 0, exportSize, exportSize);
  context.drawImage(
    cropImage,
    (photoCanvas.width / 2 - size.width / 2 + cropOffsetX) * ratio,
    (photoCanvas.height / 2 - size.height / 2 + cropOffsetY) * ratio,
    size.width * ratio,
    size.height * ratio
  );
  const photo = output.toDataURL("image/jpeg", 0.88);
  if (currentAdmin) {
    const previousPhoto = currentAdmin.profilePhoto;
    currentAdmin.profilePhoto = photo;
    try {
      localStorage.setItem("registeredAdmins", JSON.stringify(admins));
    } catch (error) {
      currentAdmin.profilePhoto = previousPhoto;
      alert("The photo could not be saved. Please choose a smaller image.");
      return;
    }
  }
  profileImage.src = photo;
  profileImage.classList.remove("avatar-icon");
  removePhotoButton.hidden = false;
  closeEditor();
});
