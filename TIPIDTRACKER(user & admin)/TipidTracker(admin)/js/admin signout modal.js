(() => {
  const backLinks = document.querySelectorAll(".back-to-tipidtracker-link");
  backLinks.forEach((backLink) => {
    backLink.addEventListener("click", async (event) => {
      event.preventDefault();
      sessionStorage.removeItem("currentAdminEmail");
      sessionStorage.removeItem("currentAdminRole");
      try { await fetch("../api/logout.php", { method: "POST" }); } catch {}
      window.location.assign(backLink.href);
    });
  });

  const signoutLinks = document.querySelectorAll(".signout-link");

  if (signoutLinks.length === 0) return;

  const signoutDialog = document.createElement("dialog");
  signoutDialog.className = "signout-dialog";
  signoutDialog.setAttribute("aria-labelledby", "signout-dialog-title");
  signoutDialog.setAttribute("aria-describedby", "signout-dialog-description");
  signoutDialog.innerHTML = `
    <span class="signout-dialog__icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10M14 16l4-4-4-4m4 4H9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </span>
    <h2 id="signout-dialog-title">Sign out?</h2>
    <p id="signout-dialog-description">Are you sure you want to sign out of the admin panel?</p>
    <div class="signout-dialog__actions">
      <button type="button" class="signout-dialog__cancel">Cancel</button>
      <button type="button" class="signout-dialog__confirm">Sign out</button>
    </div>
  `;

  document.body.append(signoutDialog);

  const cancelButton = signoutDialog.querySelector(".signout-dialog__cancel");
  const confirmButton = signoutDialog.querySelector(".signout-dialog__confirm");

  let activeSignoutLink = null;

  signoutLinks.forEach((signoutLink) => {
    signoutLink.addEventListener("click", (event) => {
      event.preventDefault();
      activeSignoutLink = signoutLink;
      signoutDialog.showModal();
    });
  });

  cancelButton.addEventListener("click", () => {
    signoutDialog.close();
    activeSignoutLink?.focus();
  });

  confirmButton.addEventListener("click", async () => {
    if (!activeSignoutLink) return;

    sessionStorage.removeItem("currentAdminEmail");
    sessionStorage.removeItem("currentAdminRole");
    try { await fetch("../api/logout.php", { method: "POST" }); } catch {}
    window.location.assign(activeSignoutLink.href);
  });

  signoutDialog.addEventListener("click", (event) => {
    if (event.target === signoutDialog) {
      signoutDialog.close();
      activeSignoutLink?.focus();
    }
  });

  signoutDialog.addEventListener("close", () => {
    activeSignoutLink?.focus();
  });
})();
