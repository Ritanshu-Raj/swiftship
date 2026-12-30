// Manual snapshot transfer. No credentials in browser storage or URLs.
function openCloud() {
  const panel = $("#detail");
  panel.innerHTML = `<h2>Cloud backup</h2><p>One shared November snapshot for trusted operators. Use synthetic data only. Saving replaces the previous cloud copy. Restoring replaces this browser’s data, including audit history. Changes are never merged.</p>
 <label>Sync password <input type="password" autocomplete="off" id="syncPassword"></label>
 <div class="row"><button id="pushCloud">Save to cloud</button><button id="pullCloud">Restore from cloud</button></div><p role="status" id="cloudResult"></p>`;
  const result = $("#cloudResult"),
    input = $("#syncPassword"),
    push = $("#pushCloud"),
    pull = $("#pullCloud");
  const revision = key + "-cloud";
  const available = location.protocol === "https:" && !blocked && !!db;
  push.disabled = pull.disabled = !available;
  result.textContent = available
    ? "Use Restore first on a second device."
    : "Open the deployed HTTPS site with a working local database.";
  modal.addEventListener(
    "close",
    () => {
      input.value = "";
    },
    { once: true },
  );
  async function transfer(action) {
    const saving = action === "save";
    if (!input.value) {
      result.textContent = "Enter the sync password.";
      return;
    }
    if (
      !confirm(
        saving
          ? "Save this browser’s data as the shared cloud copy?"
          : "Replace this browser’s data and audit history with the shared copy?",
      )
    )
      return;
    push.disabled = pull.disabled = true;
    const original = persisted;
    result.textContent = "Contacting cloud storage…";
    try {
      check(
        localStorage.getItem(key) === original,
        "Another tab changed this workspace. Reload first.",
      );
      const version = Number(localStorage.getItem(revision) || 0);
      const payload = { action, password: input.value };
      input.value = "";
      if (saving) {
        payload.version = version;
        payload.snapshot = snapshotText();
        check(
          payload.snapshot.length <= 3000000,
          "Snapshot too large. Cloud limit is 3 million base64 characters.",
        );
      }
      const r = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(12000),
      });
      const data = await r.json();
      check(r.ok, data.error || "Cloud service unavailable.");
      check(
        Number.isSafeInteger(data.version) && data.version > 0,
        "Invalid cloud version.",
      );
      check(
        panel.contains(result) &&
          modal.open &&
          original === persisted &&
          localStorage.getItem(key) === original,
        "Local data changed. Reopen Cloud backup.",
      );
      if (!saving) {
        const old = db;
        let candidate;
        try {
          check(
            typeof data.snapshot === "string" &&
              data.snapshot.length <= 3000000,
            "Invalid cloud snapshot.",
          );
          candidate = new SQL.Database(
            Uint8Array.from(atob(data.snapshot), (c) => c.charCodeAt(0)),
          );
          db = candidate;
          check(
            single("pragma quick_check").quick_check === "ok" &&
              [1, 2].includes(single("pragma user_version").user_version),
            "Incompatible database.",
          );
          upgradeViews();
          for (const table of [
            "approvals",
            "orders",
            "events",
            "bills",
            "quarantine",
            "workflow",
            "audit",
            "receipts",
            "recovery",
            "refunds",
            "repaired",
            "assignments",
          ])
            rows("select * from " + table + " limit 1");
          data.snapshot = snapshotText();
          localStorage.setItem(key, data.snapshot);
          persisted = data.snapshot;
        } catch {
          db = old;
          candidate?.close();
          throw Error(
            "Restore failed. Check the snapshot and browser storage. Local data unchanged.",
          );
        }
        old.close();
        clearFilters();
      }
      localStorage.setItem(revision, String(data.version));
      result.textContent =
        (saving ? "Saved" : "Restored") +
        " cloud version " +
        data.version +
        " · " +
        readable(data.updated_at);
    } catch (e) {
      result.textContent =
        e instanceof ValidationError || e.message.startsWith("Restore failed")
          ? e.message
          : "Could not confirm the operation. Check connectivity and browser storage.";
    } finally {
      push.disabled = pull.disabled = false;
    }
  }
  push.onclick = () => transfer("save");
  pull.onclick = () => transfer("restore");
  modal.showModal();
}
