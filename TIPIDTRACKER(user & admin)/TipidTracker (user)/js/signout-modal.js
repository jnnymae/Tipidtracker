(function () {
  const signoutLink = document.querySelector(".signout-link");

  if (!signoutLink) {
    return;
  }

  const signoutDialog = document.createElement("dialog");
  signoutDialog.className = "signout-dialog";
  signoutDialog.setAttribute("aria-labelledby", "signout-dialog-title");
  signoutDialog.setAttribute("aria-describedby", "signout-dialog-description");
  signoutDialog.innerHTML = `
    <span class="signout-dialog__icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10M14 16l4-4-4-4m4 4H9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </span>
    <h2 id="signout-dialog-title">Sign out?</h2>
    <p id="signout-dialog-description">Are you sure you want to sign out of your account?</p>
    <div class="signout-dialog__actions">
      <button type="button" class="signout-dialog__cancel">Cancel</button>
      <button type="button" class="signout-dialog__confirm">Sign out</button>
    </div>
  `;
  document.body.append(signoutDialog);

  const cancelButton = signoutDialog.querySelector(".signout-dialog__cancel");
  const confirmButton = signoutDialog.querySelector(".signout-dialog__confirm");

  signoutLink.addEventListener("click", (event) => {
    event.preventDefault();
    signoutDialog.showModal();
  });

  cancelButton.addEventListener("click", () => {
    signoutDialog.close();
    signoutLink.focus();
  });

  confirmButton.addEventListener("click", async () => {
    const destination = signoutLink.href;
    sessionStorage.removeItem("currentUserName");
    sessionStorage.removeItem("currentUserEmail");
    try {
      await fetch("../api/logout.php", { method: "POST" });
    } catch (error) {
      console.warn("Could not close the server session.", error);
    }
    window.location.assign(destination);
  });

  signoutDialog.addEventListener("click", (event) => {
    if (event.target === signoutDialog) {
      signoutDialog.close();
      signoutLink.focus();
    }
  });

  signoutDialog.addEventListener("close", () => {
    signoutLink.focus();
  });
})();
