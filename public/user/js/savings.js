(() => {
  const baseSavingsStorageKey = "tipidTrackerSavingGoals";
  const signedInEmail = sessionStorage.getItem("currentUserEmail")?.trim().toLowerCase();
  // Bulaga ang saving goals sa matag account gamit ang email sa naka-sign in.
  const savingsStorageKey = signedInEmail
    ? `${baseSavingsStorageKey}:${signedInEmail}`
    : baseSavingsStorageKey;
  const imageDataPattern = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/;
  const maxAmount = 999999999999.99;
  const currencyFormatter = new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
  });
  const goalsPerPage = 5;
  let currentGoalPage = 1;
  const dateFormatter = new Intl.DateTimeFormat("en-PH", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const goalList = document.querySelector("#saving-goals-list");
  const goalPagination = document.querySelector("#saving-goals-pagination");
  const goalPaginationSummary = document.querySelector("#saving-pagination-summary");
  const goalPaginationControls = document.querySelector("#saving-pagination-controls");
  const savingsStatus = document.querySelector("#savings-status");
  const goalDialog = document.querySelector("#goal-dialog");
  const openGoalDialogButton = document.querySelector("#open-goal-dialog");
  const contributionDialog = document.querySelector("#contribution-dialog");
  const contributionForm = document.querySelector("#contribution-form");
  const contributionAmount = document.querySelector("#contribution-amount");
  const contributionStatus = document.querySelector("#contribution-status");
  const goalForm = document.querySelector("#saving-goal-form");
  const goalFormStatus = document.querySelector("#goal-form-status");
  const goalImageInput = document.querySelector("#goal-image");
  const goalImagePrompt = document.querySelector("#goal-image-prompt");
  const goalImagePreview = document.querySelector("#goal-image-preview");
  const goalImagePreviewImg = document.querySelector("#goal-image-preview-img");
  const goalImagePreviewName = document.querySelector("#goal-image-preview-name");
  let activeGoalId = "";
  let selectedImageData = null;
  let existingGoalImage = null;
  let imageReadPending = false;

  function getLocalDateValue(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function isValidDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }

    const [year, month, day] = value.split("-").map(Number);
    const parsedDate = new Date(year, month - 1, day, 12);
    return parsedDate.getFullYear() === year
      && parsedDate.getMonth() === month - 1
      && parsedDate.getDate() === day;
  }

  function isValidAmount(value, allowZero = false) {
    const amount = Number(value);
    return Number.isFinite(amount)
      && amount <= maxAmount
      && (allowZero ? amount >= 0 : amount > 0);
  }

  function createTransactionId(goals) {
    // Likayi ang parehas nga ID aron sakto ang edit ug pag-track sa matag hulog.
    const existingIds = new Set(
      goals.flatMap((goal) => (goal.contributions ?? []).map((contribution) => contribution.id)),
    );
    let id = "";
    do {
      id = globalThis.crypto?.randomUUID?.()
        ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    } while (existingIds.has(id));
    return id;
  }

  function readGoals() {
    // Susiha ang daan nga data sa storage una gamiton aron malikayan ang guba nga records.
    const savedGoalsText = localStorage.getItem(savingsStorageKey);
    const goals = savedGoalsText ? JSON.parse(savedGoalsText) : [];
    if (!Array.isArray(goals)) {
      throw new Error("Saved saving goals must be a list.");
    }

    goals.forEach((goal) => {
      if (
        !goal
        || typeof goal.id !== "string"
        || typeof goal.name !== "string"
        || !goal.name.trim()
        || !isValidAmount(goal.target)
        || !isValidAmount(goal.savedAmount, true)
        || (goal.date && !isValidDate(goal.date))
        || typeof goal.description !== "string"
        || (goal.image !== null && (typeof goal.image !== "string" || !imageDataPattern.test(goal.image)))
        || (goal.contributions !== undefined && !Array.isArray(goal.contributions))
      ) {
        throw new Error("Saved saving goal contains invalid details.");
      }

      const contributionIds = new Set();
      (goal.contributions ?? []).forEach((contribution) => {
        if (
          !contribution
          || typeof contribution.id !== "string"
          || !contribution.id
          || contributionIds.has(contribution.id)
          || !isValidAmount(contribution.amount)
          || !isValidDate(contribution.date)
        ) {
          throw new Error("Saved saving goal contains invalid contribution details.");
        }
        contributionIds.add(contribution.id);
      });
    });

    return goals;
  }

  function setStatus(element, message) {
    if (element) {
      element.textContent = message;
    }
  }

  function createActionButton(label, className, action) {
    const button = document.createElement("button");
    button.className = `goal-action-btn ${className}`.trim();
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", action);
    return button;
  }

  function renderGoalPagination(goalCount) {
    // I-clamp ang current page kon na-delete ang goal ug mikunhod ang pages.
    if (!goalPagination || !goalPaginationSummary || !goalPaginationControls) {
      return;
    }

    const pageCount = Math.max(1, Math.ceil(goalCount / goalsPerPage));
    currentGoalPage = Math.min(currentGoalPage, pageCount);
    goalPagination.hidden = false;
    goalPaginationControls.replaceChildren();

    if (goalCount === 0) {
      goalPaginationSummary.textContent = "Showing 0 saving goals";
    } else {
      const firstGoal = (currentGoalPage - 1) * goalsPerPage + 1;
      const lastGoal = Math.min(currentGoalPage * goalsPerPage, goalCount);
      goalPaginationSummary.textContent = `Showing ${firstGoal}–${lastGoal} of ${goalCount} saving goals`;
    }

    const addPageButton = (label, page, options = {}) => {
      const button = document.createElement("button");
      button.className = "saving-pagination-btn";
      button.type = "button";
      button.textContent = label;
      button.disabled = Boolean(options.disabled);
      if (options.current) {
        button.setAttribute("aria-current", "page");
        button.setAttribute("aria-label", `Page ${page}, current page`);
      } else {
        button.setAttribute("aria-label", options.label ?? `Page ${page}`);
      }
      button.addEventListener("click", () => {
        currentGoalPage = page;
        renderGoals();
      });
      goalPaginationControls.append(button);
    };

    addPageButton("‹ Previous", Math.max(1, currentGoalPage - 1), {
      disabled: currentGoalPage === 1,
      label: "Previous page",
    });
    for (let page = 1; page <= pageCount; page += 1) {
      addPageButton(String(page), page, { current: page === currentGoalPage });
    }
    addPageButton("Next ›", Math.min(pageCount, currentGoalPage + 1), {
      disabled: currentGoalPage === pageCount,
      label: "Next page",
    });
  }

  function renderGoals() {
    // I-render pag-usab ang listahan ug progress gikan sa latest saved goals.
    if (!goalList) {
      return;
    }

    try {
      const goals = readGoals();
      goalList.replaceChildren();
      setStatus(savingsStatus, "");
      renderGoalPagination(goals.length);

      if (goals.length === 0) {
        const emptyState = document.createElement("div");
        emptyState.className = "saving-goals-empty";
        const heading = document.createElement("h2");
        heading.textContent = "No saving goals yet";
        const message = document.createElement("p");
        message.textContent = "Create a goal to start tracking your savings.";
        emptyState.append(heading, message);
        goalList.append(emptyState);
        return;
      }

      const pageGoals = goals.slice(
        (currentGoalPage - 1) * goalsPerPage,
        currentGoalPage * goalsPerPage,
      );
      pageGoals.forEach((goal) => {
        const target = Number(goal.target);
        const savedAmount = Number(goal.savedAmount);
        const progress = Math.min(100, (savedAmount / target) * 100);
        const card = document.createElement("article");
        card.className = "saving-goal-card";

        const image = document.createElement("img");
        image.className = "saving-goal-image";
        image.src = goal.image ?? "images/Budget img/savings.png";
        image.alt = goal.image ? `${goal.name} goal` : "";

        const details = document.createElement("div");
        details.className = "saving-goal-details";
        const heading = document.createElement("div");
        heading.className = "saving-goal-heading";
        const name = document.createElement("h2");
        name.textContent = goal.name;
        const amount = document.createElement("p");
        amount.className = "saving-goal-amount";
        amount.append(
          document.createTextNode(`${currencyFormatter.format(savedAmount)} `),
        );
        const targetLabel = document.createElement("span");
        targetLabel.textContent = `/ ${currencyFormatter.format(target)}`;
        amount.append(targetLabel);
        heading.append(name, amount);

        const description = document.createElement("p");
        description.className = "saving-goal-description";
        const descriptionLabel = document.createElement("strong");
        descriptionLabel.textContent = "Description: ";
        const descriptionText = document.createElement("span");
        descriptionText.textContent = goal.description.trim() || "-";
        description.append(descriptionLabel, descriptionText);

        const meta = document.createElement("div");
        meta.className = "saving-goal-meta";
        const savedLabel = document.createElement("span");
        savedLabel.textContent = `Target Amount: ${currencyFormatter.format(target)}`;
        meta.append(savedLabel);
        if (goal.date) {
          const dateLabel = document.createElement("span");
          dateLabel.textContent = `Target Date: ${dateFormatter.format(new Date(`${goal.date}T12:00:00`))}`;
          meta.append(dateLabel);
        }

        const progressBar = document.createElement("div");
        progressBar.className = "saving-progress";
        progressBar.setAttribute("role", "progressbar");
        progressBar.setAttribute("aria-label", `${goal.name} savings progress`);
        progressBar.setAttribute("aria-valuemin", "0");
        progressBar.setAttribute("aria-valuemax", "100");
        progressBar.setAttribute("aria-valuenow", String(Math.round(progress)));
        const progressFill = document.createElement("span");
        progressFill.style.width = `${progress}%`;
        progressBar.append(progressFill);

        const progressLabel = document.createElement("div");
        progressLabel.className = "saving-progress-label";
        const remaining = Math.max(0, target - savedAmount);
        const remainingLabel = document.createElement("span");
        remainingLabel.textContent = remaining > 0
          ? `${currencyFormatter.format(remaining)} to go`
          : "Goal reached";
        const percentageLabel = document.createElement("span");
        percentageLabel.textContent = `${Math.round(progress)}%`;
        progressLabel.append(remainingLabel, percentageLabel);

        details.append(heading);
        details.append(description);
        details.append(meta, progressBar, progressLabel);

        const actions = document.createElement("div");
        actions.className = "saving-goal-actions";
        actions.append(
          createActionButton("Add Savings", "goal-action-btn--primary", () => openContribution(goal)),
          createActionButton("Edit Goal", "", () => openGoalDialog(goal.id)),
          createActionButton("Delete", "goal-action-btn--delete", () => deleteGoal(goal)),
        );
        card.append(image, details, actions);
        goalList.append(card);
      });
    } catch (error) {
      console.error("Could not load saving goals.", error);
      goalList.replaceChildren();
      setStatus(savingsStatus, "Could not load your saving goals. Check your saved data and try again.");
    }
  }

  function openContribution(goal) {
    if (!contributionDialog || !contributionForm || !contributionAmount) {
      return;
    }

    activeGoalId = goal.id;
    contributionForm.reset();
    setStatus(contributionStatus, "");
    document.querySelector("#contribution-goal-name").textContent = `Add Savings to ${goal.name}`;
    document.querySelector("#contribution-current-total").textContent =
      currencyFormatter.format(Number(goal.savedAmount));
    document.querySelector("#contribution-new-total").textContent =
      currencyFormatter.format(Number(goal.savedAmount));
    contributionAmount.max = String(maxAmount);
    contributionDialog.showModal();
    contributionAmount.focus();
  }

  function deleteGoal(goal) {
    if (!window.confirm(`Delete the saving goal "${goal.name}"? This cannot be undone.`)) {
      return;
    }

    try {
      const remainingGoals = readGoals().filter((savedGoal) => savedGoal.id !== goal.id);
      localStorage.setItem(savingsStorageKey, JSON.stringify(remainingGoals));
      window.dispatchEvent(new Event("tipidtracker-savings-updated"));
      currentGoalPage = Math.min(
        currentGoalPage,
        Math.max(1, Math.ceil(remainingGoals.length / goalsPerPage)),
      );
      renderGoals();
    } catch (error) {
      console.error("Could not delete the saving goal.", error);
      setStatus(savingsStatus, "Could not delete the goal. Please try again.");
    }
  }

  function showImagePreview(imageData, name) {
    if (!goalImagePreview || !goalImagePreviewImg || !goalImagePreviewName) {
      return;
    }

    goalImagePreviewImg.src = imageData;
    goalImagePreviewName.textContent = name;
    goalImagePreview.hidden = false;
    goalImagePrompt.hidden = true;
  }

  function restoreImagePreview() {
    if (existingGoalImage) {
      showImagePreview(existingGoalImage, "Current goal image");
    } else if (goalImagePreview && goalImagePrompt) {
      goalImagePreview.hidden = true;
      goalImagePrompt.hidden = false;
    }
  }

  function initializeGoalForm(editId = "") {
    const title = document.querySelector("#goal-form-title");
    const saveButton = document.querySelector("#save-goal-button");
    const initialSavingsField = document.querySelector("#initial-savings-field");
    const dateInput = document.querySelector("#goal-date");
    const targetInput = document.querySelector("#goal-target");
    const today = getLocalDateValue();
    goalForm.reset();
    initialSavingsField.hidden = Boolean(editId);
    delete goalForm.dataset.goalId;
    selectedImageData = null;
    existingGoalImage = null;
    imageReadPending = false;
    goalImageInput.value = "";
    goalImagePreview.hidden = true;
    goalImagePrompt.hidden = false;
    setStatus(goalFormStatus, "");
    dateInput.min = today;
    targetInput.max = String(maxAmount);
    title.textContent = "Add New Saving";
    saveButton.textContent = "Save Goal";
    saveButton.disabled = false;

    if (!editId) {
      return;
    }

    try {
      const goal = readGoals().find((savedGoal) => savedGoal.id === editId);
      if (!goal) {
        throw new Error("The saving goal could not be found.");
      }

      goalForm.dataset.goalId = goal.id;
      document.querySelector("#goal-name").value = goal.name;
      targetInput.value = String(goal.target);
      dateInput.value = goal.date ?? "";
      dateInput.min = goal.date && goal.date < today ? goal.date : today;
      document.querySelector("#goal-description").value = goal.description;
      existingGoalImage = goal.image;
      if (goal.image) {
        showImagePreview(goal.image, "Current goal image");
      }
      title.textContent = "Edit Saving Goal";
      saveButton.textContent = "Update Goal";
    } catch (error) {
      console.error("Could not open the saving goal for editing.", error);
      setStatus(goalFormStatus, "This goal could not be loaded. Return to Saving Goals and try again.");
      saveButton.disabled = true;
    }
  }

  function openGoalDialog(editId = "") {
    if (!goalDialog || !goalForm) {
      return;
    }

    initializeGoalForm(editId);
    goalDialog.showModal();
    if (!document.querySelector("#save-goal-button").disabled) {
      document.querySelector("#goal-name").focus();
    }
  }

  goalImageInput?.addEventListener("change", () => {
    const file = goalImageInput.files?.[0];
    if (!file) {
      selectedImageData = null;
      imageReadPending = false;
      restoreImagePreview();
      return;
    }

    if (!/^image\/(?:png|jpeg|webp|gif)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
      goalImageInput.value = "";
      selectedImageData = null;
      imageReadPending = false;
      restoreImagePreview();
      setStatus(goalFormStatus, "Choose a PNG, JPG, WEBP, or GIF image smaller than 5 MB.");
      return;
    }

    // Ang pagbasa sa image asynchronous, busa markahi nga pending hangtod mahuman.
    const reader = new FileReader();
    imageReadPending = true;
    reader.addEventListener("load", () => {
      imageReadPending = false;
      if (typeof reader.result !== "string" || !imageDataPattern.test(reader.result)) {
        selectedImageData = null;
        restoreImagePreview();
        setStatus(goalFormStatus, "The selected image could not be read. Please choose another image.");
        return;
      }

      selectedImageData = reader.result;
      setStatus(goalFormStatus, "");
      showImagePreview(reader.result, file.name);
    });
    reader.addEventListener("error", () => {
      imageReadPending = false;
      selectedImageData = null;
      restoreImagePreview();
      setStatus(goalFormStatus, "The selected image could not be read. Please choose another image.");
    });
    reader.readAsDataURL(file);
  });

  goalForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!goalForm.reportValidity()) {
      return;
    }
    if (imageReadPending) {
      setStatus(goalFormStatus, "Please wait for the selected image to finish loading.");
      return;
    }

    const name = document.querySelector("#goal-name").value.trim();
    const targetText = document.querySelector("#goal-target").value.trim();
    const target = Number(targetText);
    const initialSavingsText = document.querySelector("#goal-initial-savings").value.trim();
    const initialSavings = initialSavingsText ? Number(initialSavingsText) : 0;
    const date = document.querySelector("#goal-date").value;
    const description = document.querySelector("#goal-description").value.trim();
    try {
      const goals = readGoals();
      const goalId = goalForm.dataset.goalId;
      const existingIndex = goalId ? goals.findIndex((goal) => goal.id === goalId) : -1;
      if (goalId && existingIndex === -1) {
        setStatus(goalFormStatus, "This goal could not be found. Return to Saving Goals and try again.");
        return;
      }

      const previousGoal = existingIndex >= 0 ? goals[existingIndex] : null;
      if (
        !name
        || !isValidAmount(target)
        || (initialSavingsText && !isValidAmount(initialSavings))
        || (date && !isValidDate(date))
        || (date && date < getLocalDateValue() && date !== previousGoal?.date)
      ) {
        setStatus(goalFormStatus, "Enter a goal name and valid target amount, initial savings, and target date.");
        return;
      }

      const contributions = previousGoal?.contributions ?? [];
      if (!previousGoal && initialSavings > 0) {
        contributions.push({
          id: createTransactionId(goals),
          amount: initialSavings.toFixed(2),
          date: getLocalDateValue(),
          createdAt: new Date().toISOString(),
        });
      }
      const goal = {
        id: previousGoal?.id ?? globalThis.crypto?.randomUUID?.()
          ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        name,
        target: target.toFixed(2),
        savedAmount: previousGoal?.savedAmount ?? initialSavings.toFixed(2),
        date,
        description,
        image: selectedImageData ?? existingGoalImage ?? null,
        contributions,
        createdAt: previousGoal?.createdAt ?? new Date().toISOString(),
      };

      if (existingIndex >= 0) {
        goals[existingIndex] = goal;
      } else {
        goals.push(goal);
        currentGoalPage = Math.ceil(goals.length / goalsPerPage);
      }

      localStorage.setItem(savingsStorageKey, JSON.stringify(goals));
      window.dispatchEvent(new Event("tipidtracker-savings-updated"));
      goalDialog.close();
      renderGoals();
    } catch (error) {
      console.error("Could not save the saving goal.", error);
      setStatus(goalFormStatus, "Could not save your goal. Your browser may be out of storage space.");
    }
  });

  contributionAmount?.addEventListener("input", () => {
    try {
      const goals = readGoals();
      const goal = goals.find((savedGoal) => savedGoal.id === activeGoalId);
      if (!goal) {
        setStatus(contributionStatus, "This goal could not be found. Close the form and try again.");
        return;
      }

      const amount = Number(contributionAmount.value);
      const newTotal = isValidAmount(amount)
        ? (Math.round(Number(goal.savedAmount) * 100) + Math.round(amount * 100)) / 100
        : Number(goal.savedAmount);
      document.querySelector("#contribution-new-total").textContent =
        currencyFormatter.format(newTotal);
      setStatus(contributionStatus, "");
    } catch (error) {
      console.error("Could not calculate the contribution total.", error);
      setStatus(contributionStatus, "Could not read the current savings total.");
    }
  });

  contributionForm?.addEventListener("submit", (event) => {
    // Irekord ang contribution ug i-update ang goal total sa maong save operation.
    event.preventDefault();
    if (!contributionForm.reportValidity()) {
      return;
    }

    const amount = Number(contributionAmount.value);
    if (!isValidAmount(amount)) {
      setStatus(contributionStatus, "Enter a valid savings amount.");
      return;
    }

    try {
      const goals = readGoals();
      const goalIndex = goals.findIndex((goal) => goal.id === activeGoalId);
      if (goalIndex === -1) {
        setStatus(contributionStatus, "This goal could not be found. Close the form and try again.");
        return;
      }

      const currentCents = Math.round(Number(goals[goalIndex].savedAmount) * 100);
      const amountCents = Math.round(amount * 100);
      const newSavedCents = currentCents + amountCents;
      if (newSavedCents > maxAmount * 100) {
        setStatus(contributionStatus, "That amount is too large to save.");
        return;
      }

      const contribution = {
        id: createTransactionId(goals),
        amount: (amountCents / 100).toFixed(2),
        date: getLocalDateValue(),
        createdAt: new Date().toISOString(),
      };
      goals[goalIndex].contributions = [
        ...(goals[goalIndex].contributions ?? []),
        contribution,
      ];
      goals[goalIndex].savedAmount = (newSavedCents / 100).toFixed(2);
      localStorage.setItem(savingsStorageKey, JSON.stringify(goals));
      window.dispatchEvent(new Event("tipidtracker-savings-updated"));
      contributionDialog.close();
      renderGoals();
    } catch (error) {
      console.error("Could not save the contribution.", error);
      setStatus(
        contributionStatus,
        "Could not save this contribution. Please try again.",
      );
    }
  });

  document.querySelector("#close-contribution-dialog")?.addEventListener("click", () => {
    contributionDialog?.close();
  });
  document.querySelector("#cancel-contribution")?.addEventListener("click", () => {
    contributionDialog?.close();
  });
  openGoalDialogButton?.addEventListener("click", () => openGoalDialog());
  document.querySelector("#close-goal-dialog")?.addEventListener("click", () => {
    goalDialog?.close();
  });
  document.querySelector("#cancel-goal-dialog")?.addEventListener("click", () => {
    goalDialog?.close();
  });

  window.addEventListener("storage", (event) => {
    if (event.key === savingsStorageKey || event.key === null) {
      renderGoals();
    }
  });

  window.addEventListener("tipidtracker-db-sync-error", (event) => {
    setStatus(savingsStatus, event.detail?.message || "Could not save changes to the database.");
  });
  window.addEventListener("tipidtracker-db-sync-saved", (event) => {
    if (event.detail?.type === "goals") setStatus(savingsStatus, "Savings data saved to the database.");
  });

  renderGoals();
})();
