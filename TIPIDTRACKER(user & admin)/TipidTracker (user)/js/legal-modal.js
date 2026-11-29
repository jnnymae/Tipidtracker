const legalPolicies = {
  terms: {
    title: "Terms & Conditions",
    updated: "Last updated 29 November 2026",
    introduction: "By creating an account or using TipidTracker, you agree to these terms. If you do not agree, do not register or continue using the app.",
    sections: [
      {
        heading: "Who may use TipidTracker",
        paragraphs: [
          "TipidTracker is intended for students who want to manage a personal budget. Register with accurate information and use only your own account. Do not impersonate another person or share your password.",
        ],
      },
      {
        heading: "What you may record",
        paragraphs: [
          "You may use the available features to record an allowance, expenses, savings goals, and related budgeting information. Keep entries honest and accurate, and only enter information you have the right to use.",
          "You are responsible for reviewing your records. Missing, late, or incorrect entries can make totals, remaining balances, and reports incomplete or inaccurate.",
        ],
      },
      {
        heading: "Using budgets and summaries",
        paragraphs: [
          "Budgets and summaries are estimates calculated from the information saved in the app and the budget period selected. They are tools to help you track your own spending, not a guarantee that you will stay within a budget.",
          "TipidTracker does not connect to your bank, move money, hold payments, or complete transactions for you. It does not provide financial, tax, or legal advice. You are responsible for your own financial decisions.",
        ],
      },
      {
        heading: "Acceptable use",
        paragraphs: ["Use TipidTracker only for lawful personal budgeting. You must not:"],
        bullets: [
          "Access, view, change, or delete another person's account or records without permission.",
          "Interfere with the app, attempt to bypass its access controls, or use it to deceive or harm others.",
          "Enter bank passwords, payment-card details, or other sensitive credentials that the app does not need.",
        ],
      },
      {
        heading: "Your records and device",
        paragraphs: [
          "In this version, account and budgeting information is saved in the browser you use. People with access to that browser profile or device may be able to see it. Clearing browser data, changing devices, or browser problems may remove records; automatic cloud backup and syncing are not provided.",
          "Keep your device and account details secure, and keep separate copies of any information you cannot afford to lose. See the Privacy Policy for more information about data handling.",
        ],
      },
      {
        heading: "Administration",
        paragraphs: [
          "Administrators may access information available in the app to manage accounts and provide its features. They may suspend or restrict an account when needed to protect the service or address misuse.",
        ],
      },
      {
        heading: "Changes and availability",
        paragraphs: [
          "Features and these terms may change as TipidTracker is updated. The date at the top shows when these terms were last revised. Continuing to use the app after an update means you accept the revised terms.",
          "The app is provided as a budgeting aid and may be unavailable or may contain errors. Do not rely on it as the only copy of important financial records.",
        ],
      },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    updated: "Last updated 29 November 2026",
    introduction: "This Privacy Policy explains what TipidTracker stores, who may access it, and how information is handled in the current version of the app.",
    sections: [
      {
        heading: "What information is stored",
        paragraphs: ["The app stores information needed to provide its account and budgeting features, including:"],
        bullets: [
          "Account details: your full name, email address, password, and registration date.",
          "Profile details: a profile photo and other profile information you choose to add.",
          "Budget records: your allowance, budget period, expenses (including amount, category, description, and date), savings goals, and savings contributions.",
          "Browser preferences: your email may be saved if you choose the remember-email option; sign-in details are also kept for the active browser session.",
        ],
      },
      {
        heading: "Who can see your information",
        paragraphs: [
          "Your account and budgeting records are available in the browser where you use TipidTracker. The app’s admin pages can access registered accounts, profile details, budgets, expenses, and savings records stored in that same browser.",
          "Anyone who can use your device or browser profile may be able to access saved information. A person with access to browser storage can also read account passwords in this version.",
        ],
      },
      {
        heading: "How information is stored",
        paragraphs: [
          "The current version saves information in browser storage (localStorage and sessionStorage). It does not send account or budgeting records to a cloud database or online service, and it does not sync them between devices.",
          "Passwords are currently stored in readable form in browser storage; they are not protected by a one-way password hash. Use a unique password that you do not use for email, banking, or other services. Do not enter bank passwords, payment-card details, or other sensitive credentials.",
        ],
      },
      {
        heading: "Cookies and third-party tracking",
        paragraphs: [
          "The current app version does not use cookies, advertising trackers, analytics services, or third-party tracking tools. The remember-email choice uses browser storage rather than a cookie.",
        ],
      },
      {
        heading: "Keeping or removing your information",
        paragraphs: [
          "Information remains in browser storage until it is changed or cleared. Clearing browser or site data may permanently remove accounts, budgets, expenses, profile photos, and savings records. There is no automatic cloud backup or recovery in this version.",
          "Admin account actions do not necessarily erase associated budgeting records from browser storage. Contact the TipidTracker administrator if you have a question or request about your information.",
        ],
      },
      {
        heading: "Changes and questions",
        paragraphs: [
          "This policy may be updated when the app changes. The date at the top shows the current version. Contact the TipidTracker administrator if anything here is unclear.",
        ],
      },
    ],
  },
};

const legalDialog = document.querySelector("#legalDialog");
const legalDialogTitle = document.querySelector("#legalDialogTitle");
const legalDialogContent = document.querySelector("#legalDialogContent");
const termsCheck = document.querySelector("#termsCheck");
const policyReadStatus = document.querySelector("#policyReadStatus");
const readPolicies = { terms: false, privacy: false };
let activePolicy = null;

function updateConsentAvailability() {
  // I-enable lang ang pag-uyon human ma-scroll ug mabasa ang policy hangtod sa ubos.
  const unreadPolicies = Object.keys(legalPolicies).filter((policy) => !readPolicies[policy]);
  termsCheck.disabled = unreadPolicies.length > 0;
  if (unreadPolicies.length === 0) {
    policyReadStatus.textContent = "Both policies have been read to the end. You can now agree.";
    return;
  }

  const names = unreadPolicies.map((policy) => legalPolicies[policy].title);
  policyReadStatus.textContent = `Open and scroll to the end of ${names.join(" and ")} to enable agreement.`;
}

function markActivePolicyAsRead() {
  // Hinumdumi kung unsang policy ang nabasa aron puwede na mopadayon sa consent.
  if (
    !activePolicy
    || legalDialogContent.scrollTop + legalDialogContent.clientHeight < legalDialogContent.scrollHeight - 1
  ) {
    return;
  }

  readPolicies[activePolicy] = true;
  updateConsentAvailability();
}

document.querySelectorAll("[data-policy]").forEach((button) => {
  button.addEventListener("click", () => {
    const policy = legalPolicies[button.dataset.policy];
    if (!policy) return;

    activePolicy = button.dataset.policy;
    legalDialogTitle.textContent = policy.title;
    const content = [];
    if (policy.updated) {
      const paragraph = document.createElement("p");
      paragraph.className = "legal-policy-updated";
      paragraph.textContent = policy.updated;
      content.push(paragraph);
    }
    if (policy.introduction) {
      const paragraph = document.createElement("p");
      paragraph.textContent = policy.introduction;
      content.push(paragraph);
    }
    (policy.sections || []).forEach((section) => {
      const heading = document.createElement("h3");
      heading.textContent = section.heading;
      content.push(heading);
      section.paragraphs.forEach((text) => {
        const paragraph = document.createElement("p");
        paragraph.textContent = text;
        content.push(paragraph);
      });
      if (section.bullets) {
        const list = document.createElement("ul");
        section.bullets.forEach((text) => {
          const item = document.createElement("li");
          item.textContent = text;
          list.append(item);
        });
        content.push(list);
      }
    });
    (policy.paragraphs || []).forEach((text) => {
      const paragraph = document.createElement("p");
      paragraph.textContent = text;
      content.push(paragraph);
    });
    legalDialogContent.replaceChildren(...content);
    legalDialogContent.scrollTop = 0;
    legalDialog.showModal();
    legalDialogContent.focus();
  });
});

legalDialogContent.addEventListener("scroll", markActivePolicyAsRead);
legalDialog.addEventListener("close", () => {
  markActivePolicyAsRead();
  activePolicy = null;
});

document.querySelector("#closeLegalDialog").addEventListener("click", () => legalDialog.close());
legalDialog.addEventListener("click", (event) => {
  if (event.target === legalDialog) legalDialog.close();
});
