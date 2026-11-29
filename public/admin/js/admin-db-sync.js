(() => {
  if (!sessionStorage.getItem('currentAdminEmail')) return;
  const nativeSetItem = Storage.prototype.setItem;
  let pendingWrite = Promise.resolve();

  Storage.prototype.setItem = function (key, value) {
    nativeSetItem.call(this, key, value);
    if (this !== localStorage || String(key) !== 'registeredUsers') return;
    let users;
    try { users = JSON.parse(value); }
    catch { return; }
    if (!Array.isArray(users)) return;

    pendingWrite = pendingWrite.catch(() => {}).then(() => fetch('../api/admin-data.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'statuses', users }),
    })).then(async (response) => {
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        window.dispatchEvent(new CustomEvent('admin-db-sync-error', {
          detail: { message: result.message || 'Could not save account status to the database.' },
        }));
      }
    }).catch(() => window.dispatchEvent(new CustomEvent('admin-db-sync-error', {
      detail: { message: 'Could not connect to the database to save account status.' },
    })));
  };
})();
