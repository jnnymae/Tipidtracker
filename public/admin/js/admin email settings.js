const emailToggle = document.querySelector("#emailDeliveryEnabled");
const emailStatus = document.querySelector("#emailDeliveryStatus");

function showEmailStatus(message, state = "") {
  emailStatus.textContent = message;
  emailStatus.dataset.state = state;
}

async function updateEmailSetting(enabled) {
  const response = await fetch("../api/admin-email-settings.php", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Could not update email settings.");
  return data;
}

fetch("../api/admin-email-settings.php", { credentials: "same-origin" })
  .then(async (response) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Could not load email settings.");
    emailToggle.checked = data.enabled;
    emailToggle.disabled = !data.configured;
    showEmailStatus(data.configured
      ? (data.enabled ? "Password reset emails are enabled." : "Password reset emails are disabled.")
      : "Configure RESEND_API_KEY and RESEND_FROM_EMAIL on the server before enabling email delivery.");
  })
  .catch((error) => showEmailStatus(error.message, "error"));

emailToggle.addEventListener("change", async () => {
  const requestedValue = emailToggle.checked;
  emailToggle.disabled = true;
  showEmailStatus("Saving email setting…");
  try {
    const data = await updateEmailSetting(requestedValue);
    emailToggle.checked = data.enabled;
    showEmailStatus(data.enabled ? "Password reset emails are enabled." : "Password reset emails are disabled.");
  } catch (error) {
    emailToggle.checked = !requestedValue;
    showEmailStatus(error.message, "error");
  } finally {
    emailToggle.disabled = false;
  }
});
