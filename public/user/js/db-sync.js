(() => {
  const email = sessionStorage.getItem('currentUserEmail')?.trim().toLowerCase();
  if (!email) return;

  const syncTypes = new Map([
    [`tipidTrackerBudget:${email}`, 'budget'],
    [`tipidTrackerExpenses:${email}`, 'expenses'],
    [`tipidTrackerSavingGoals:${email}`, 'goals']
  ]);
  const pendingWrites = new Map();
  const nativeSetItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    nativeSetItem.call(this, key, value);
    if (this !== localStorage || !syncTypes.has(String(key))) return;

    let data;
    try { data = JSON.parse(value); }
    catch { return; }

    const storageKey = String(key);
    const previousWrite = pendingWrites.get(storageKey) || Promise.resolve();
    const write = previousWrite.catch(() => {}).then(() => fetch('../api/data.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: syncTypes.get(storageKey), data })
    })).then(async (response) => {
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        window.dispatchEvent(new CustomEvent('tipidtracker-db-sync-error', {
          detail: { message: result.message || 'Could not save changes to the database.' }
        }));
      } else {
        window.dispatchEvent(new CustomEvent('tipidtracker-db-sync-saved', {
          detail: { type: syncTypes.get(storageKey) }
        }));
      }
    }).catch(() => {
      window.dispatchEvent(new CustomEvent('tipidtracker-db-sync-error', {
        detail: { message: 'Could not connect to the database. Your change is only saved in this browser.' }
      }));
    });
    pendingWrites.set(storageKey, write);
  };
})();
