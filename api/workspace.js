const { timingSafeEqual, createHash } = require("node:crypto");
const digest = (s) => createHash("sha256").update(s).digest();
const name = "swiftship-nov-v4";
const failures = new Map();
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const fail = (status, error) => res.status(status).json({ error });
  if (
    req.method !== "POST" ||
    !/^application\/json\b/i.test(req.headers["content-type"] || "") ||
    req.headers["sec-fetch-site"] === "cross-site"
  )
    return fail(403, "Use the dashboard.");
  const {
    SUPABASE_SECRET_KEY: secret,
    SUPABASE_URL: url,
    SWIFTSHIP_SYNC_PASSWORD: password,
  } = process.env;
  if (
    !secret?.startsWith("sb_secret_") ||
    !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) ||
    !password ||
    password.length < 24
  )
    return fail(
      503,
      "Check the three Production variables and redeploy. Use a password of at least 24 characters.",
    );
  const { action, password: input, version, snapshot } = req.body || {};
  const client = req.headers["x-real-ip"] || "unknown";
  const attempt = failures.get(client);
  if (attempt?.until > Date.now() && attempt.count >= 6)
    return fail(429, "Wait one minute before retrying.");
  if (
    typeof input !== "string" ||
    input.length > 512 ||
    !timingSafeEqual(digest(input), digest(password))
  ) {
    if (failures.size >= 1000) failures.clear();
    failures.set(
      client,
      attempt?.until > Date.now()
        ? { ...attempt, count: attempt.count + 1 }
        : { count: 1, until: Date.now() + 60000 },
    );
    return fail(401, "Check the sync password.");
  }
  failures.delete(client);
  if (!["save", "restore"].includes(action))
    return fail(400, "Invalid action.");
  const save = action === "save";
  if (
    save &&
    (!Number.isSafeInteger(version) ||
      version < 0 ||
      typeof snapshot !== "string" ||
      snapshot.length > 3000000 ||
      !snapshot.startsWith("U1FMaXRlIGZvcm1hdCAzA") ||
      Buffer.from(snapshot, "base64").toString("base64") !== snapshot)
  )
    return fail(400, "Invalid or oversized snapshot.");
  const create = save && version === 0;
  const query = new URL("/rest/v1/swiftship_workspaces", url);
  query.searchParams.set(
    "select",
    save ? "version,updated_at" : "version,updated_at,snapshot",
  );
  if (!create) query.searchParams.set("workspace_name", "eq." + name);
  if (save && !create) query.searchParams.set("version", "eq." + version);
  const conflict = () =>
    fail(
      409,
      "Cloud version changed. Restore the latest copy before saving. Local changes remain here.",
    );
  try {
    const r = await fetch(query, {
      method: save ? (create ? "POST" : "PATCH") : "GET",
      headers: {
        apikey: secret,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: save
        ? JSON.stringify({
            ...(create ? { workspace_name: name } : {}),
            snapshot,
            version: version + 1,
            updated_at: new Date().toISOString(),
          })
        : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(9000),
    });
    if (r.status === 409) return conflict();
    if (!r.ok) throw Error();
    const [row] = await r.json();
    if (!row)
      return save
        ? conflict()
        : fail(
            404,
            "No snapshot yet. Save the first copy from the original browser.",
          );
    if (
      !Number.isSafeInteger(row.version) ||
      (save && row.version !== version + 1)
    )
      throw Error();
    return res
      .status(200)
      .json({
        version: row.version,
        updated_at: row.updated_at,
        ...(save ? {} : { snapshot: row.snapshot }),
      });
  } catch {
    return fail(
      502,
      "Cloud operation unconfirmed. Check the connection and Supabase configuration.",
    );
  }
};
