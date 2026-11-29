const legalPolicies = {
  terms: {
    title: "Terms & Conditions",
    updated: "Last updated 29 November 2026",
    introduction: "By creating an account or using TipidTracker, you agree to these terms. If you do not agree, do not register or continue using the app. TipidTracker is operated by [name of the person or school operating TipidTracker], which is responsible for the accounts and records kept in it.",
    sections: [
      {
        heading: "Who may use TipidTracker",
        paragraphs: [
          "TipidTracker is intended for students who want to manage a personal budget. Register with accurate information and use only your own account. Do not impersonate another person or share your password.",
          "You need a school email address ending in .edu or .edu.ph to register. Keep your password private. Anyone who can sign in to your account can see and change your records.",
        ],
      },
      {
        heading: "What you may record",
        paragraphs: [
          "You may use the available features to record an allowance, expenses, savings goals, and related budgeting information. Keep entries honest and accurate, and only enter information you have the right to use.",
          "Do not enter other people's personal information, bank passwords, payment-card details, or other sensitive credentials that the app does not need.",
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
          "Copy or misuse records that belong to another user, including any data you can see through an administrator account.",
        ],
      },
      {
        heading: "Your account, device, and records",
        paragraphs: [
          "The information you enter is saved in the app's database, which is hosted for TipidTracker, and a copy is also kept in the browser you use. Because the records are kept in the database, signing in on another device can load them again. This is not a backup service: you are responsible for keeping your own copy of anything you cannot afford to lose.",
          "If you use a shared or public device, sign out when you finish, and clear the site's browser data if you do not want the next person to see the records cached on that device. Signing out ends your server session but does not erase the copies already saved in that browser.",
          "You can ask for your account and records to be deleted at any time. See the Privacy Policy for how deletion works, what is removed, and what you can do yourself.",
        ],
      },
      {
        heading: "Administration",
        paragraphs: [
          "Administrators sign in to a separate admin area and can view every registered user's account details, profile details, budgets, expenses, and savings records, and can suspend an account. Passwords cannot be viewed by administrators.",
          "Administrators may suspend or restrict an account when needed to protect the service or address misuse. Suspending an account stops the person from signing in but does not by itself delete their records.",
        ],
      },
      {
        heading: "Ending your use",
        paragraphs: [
          "You may stop using TipidTracker at any time. To have your account and records deleted, contact admin, as described in the Privacy Policy. Deletion is not automatic and there is currently no delete button in the app.",
          "TipidTracker may also remove accounts that are inactive, or that break these terms, when there is a reason to do so.",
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
    introduction: "This Privacy Policy explains what TipidTracker collects, where that information is stored, who can see it, and how you can ask for it to be corrected or deleted. TipidTracker is operated by [name of the person or school operating TipidTracker]. It is written for users in the Philippines and refers to your rights under the Data Privacy Act of 2012 (Republic Act No. 10173).",
    sections: [
      {
        heading: "What information is collected",
        paragraphs: ["TipidTracker collects only the information needed for its account and budgeting features:"],
        bullets: [
          "Account details: your full name, school email address, and password. Your password is stored only as a one-way hash, not as readable text. The date the account was created and whether it is active or suspended are also kept.",
          "Profile details you choose to add: mobile number, department or course, and a profile photo. You can leave these blank.",
          "Budget records: your allowance amounts, the budget period you selected (daily, weekly, or monthly), and the date range of each period.",
          "Expense records: description, amount, category, date, and note.",
          "Savings records: goal name, target amount, amount saved, target date, description, an optional goal image, and each contribution with its amount and date.",
          "Sign-in information: a session identifier kept in a cookie, and the name and email of the account that is currently signed in.",
          "Password reset: if you use “Forgot password”, a one-time reset token is created. Only a hash of the token is stored, and it expires after 30 minutes.",
        ],
      },
      {
        heading: "Where your information is stored",
        paragraphs: [
          "In the app's database. The app runs on Cloudflare Workers, and accounts, budgets, expenses, savings records, profile photos, goal images, and sign-in sessions are stored in a Cloudflare D1 database provided by Cloudflare, Inc. Each record is linked to the account it belongs to.",
          "In your browser. A copy of the signed-in account's budget, expenses, and savings goals is kept in browser storage on your device so the pages can work, along with the name and email of the account that is signed in. If the “remember me” option is used, that email address is also saved in the browser. If you sign in to the administrator area, the browser saves a copy of the user list and the records it loaded, which includes other users' data.",
          "In a cookie. One cookie named tipid_session identifies your signed-in session. It cannot be read by page scripts, expires after 7 days, and is removed when you sign out.",
          "The app is being prepared for public hosting. Before it is published, the final web address will be added here so you can confirm which site you are using.",
        ],
      },
      {
        heading: "Who can see your information",
        paragraphs: [
          "You can see your own records after signing in. Administrators, using the separate admin sign-in, can see every registered user's name, email, mobile number, department, profile photo, account status, budgets, expenses, and savings records, and can suspend an account. Administrators cannot see passwords.",
          "Cloudflare processes the data as part of hosting the app and running the database. It is not used for advertising, sold, or shared with any other company, and TipidTracker does not connect to banks, payment services, or social media accounts.",
          "Because the app uses browser storage as well, anyone who can use the device or browser profile you signed in on may be able to see the records cached there until that browser data is cleared.",
        ],
      },
      {
        heading: "Cookies, tracking, and other services",
        paragraphs: [
          "TipidTracker uses one essential cookie to keep you signed in. It does not use advertising cookies, analytics, profiling, or third-party tracking, and the pages do not load fonts, scripts, or images from other companies.",
          "TipidTracker does not send email. When you request a password reset, the confirmation link is shown on the screen instead of being emailed. This means a reset link for an email address can be created by anyone who knows that address, so choose a password you do not use for your email, bank, or other accounts. Resetting an administrator password by email is not available; it requires another administrator or direct database access.",
        ],
      },
      {
        heading: "How long information is kept",
        paragraphs: [
          "Account, budget, expense, savings, and profile records are kept for as long as the account exists. Sign-in sessions expire after 7 days, and signing out removes the session record straight away. Password reset tokens expire after 30 minutes and are cleared when used.",
          "Copies in your browser stay on your device until you clear the site's browser data. Removing them does not remove the records stored in the database.",
        ],
      },
      {
        heading: "Asking for your data or for deletion",
        paragraphs: [
          "You can view and correct your profile details, expenses, budgets, and savings goals yourself after signing in. If you want a copy of the records kept about you, or you want your account and records deleted, contact admin using your registered school email address. The administrator will confirm when the request is done.",
          "There is currently no delete button in the app, so deletion is handled as a request to the administrator. The database is set up so that removing an account also removes its budget, expense, savings, and session records. Deleting an account is different from suspending it: a suspended account still keeps its records.",
          "You can remove the copy on your own device at any time by signing out and clearing the site data for TipidTracker in your browser settings.",
          "The hosting provider may keep short-term backups of the database for recovery, so deleted records may remain in those backups for a limited time before they are overwritten.",
        ],
      },
      {
        heading: "Your rights under the Data Privacy Act",
        paragraphs: [
          "Under Republic Act No. 10173 you have the right to be informed about how your information is used, to object to processing, to access your information, to have inaccurate information corrected, to have information erased or blocked, to claim damages if you are harmed, and to file a complaint with the National Privacy Commission (privacy.gov.ph).",
          "Please contact the administrator first so the issue can be fixed. If you are not satisfied with the response, you may raise it with the National Privacy Commission.",
        ],
      },
      {
        heading: "How access is protected, and its limits",
        paragraphs: [
          "Passwords are stored as one-way hashes (PBKDF2-SHA256) and cannot be read back from the database. The session cookie cannot be read by page scripts, and records are only returned to a signed-in account or to an administrator. When the app is published it is served over HTTPS by the hosting provider, so traffic between your browser and the app is encrypted in transit.",
          "No service can promise perfect security. Keep your password private, use a password you do not use elsewhere, and do not enter bank passwords or payment-card details, which the app does not need.",
        ],
      },
      {
        heading: "Changes and contact",
        paragraphs: [
          "This policy may be updated when the app changes. The date at the top shows the current version, and important changes will be reflected here before they take effect.",
          "For questions or requests about your information, contact admin.",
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
