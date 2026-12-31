const { createHash, timingSafeEqual } = require("node:crypto");
const hash = (v) => createHash("sha256").update(v).digest();
let start = 0,
  attempts = 0;
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const fail = (status, error) => res.status(status).json({ error });
  if (
    req.method !== "POST" ||
    !/^application\/json(?:;|$)/i.test(req.headers["content-type"] || "") ||
    req.headers["sec-fetch-site"] === "cross-site"
  )
    return fail(403, "Use the workspace.");
  const {
    RESEND_API_KEY: key,
    RESEND_TEST_EMAIL: to,
    SWIFTSHIP_SYNC_PASSWORD: secret,
  } = process.env;
  if (
    !key?.startsWith("re_") ||
    !to ||
    !/^[^\s,;<>@]+@[^\s,;<>@]+\.[^\s,;<>@]+$/.test(to) ||
    !secret ||
    secret.length < 24
  )
    return fail(503, "Check Resend and sync settings on Vercel.");
  if (Date.now() - start > 60000) {
    start = Date.now();
    attempts = 0;
  }
  if (++attempts > 12)
    return fail(429, "Please wait a minute before retrying.");
  const { password, draft } = req.body || {};
  if (
    typeof password !== "string" ||
    password.length > 512 ||
    !timingSafeEqual(hash(password), hash(secret))
  )
    return fail(401, "Check the sync password.");
  if (
    Object.keys(req.body).length !== 2 ||
    typeof draft !== "string" ||
    draft.length > 3000 ||
    draft.includes("\r") ||
    !draft.endsWith("\n\nSwiftShip Operations")
  )
    return fail(400, "Invalid draft.");
  const split = draft.indexOf("\n\n");
  const subject = draft.slice(0, split);
  if (
    split < 0 ||
    !/^Subject: (?:Review requested for [A-Za-z0-9-]{1,48} \/ |Delivery update for )[A-Za-z0-9-]{1,48}$/.test(
      subject,
    )
  )
    return fail(400, "Invalid subject.");
  const body = JSON.stringify({
    from: "SwiftShip <onboarding@resend.dev>",
    to: [to],
    subject: "[SwiftShip test] " + subject.slice(9),
    text:
      "Synthetic exercise. This copy is for review only.\n\n" +
      draft.slice(split + 2),
  });
  try {
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + key,
        "Idempotency-Key": "swiftship-" + hash(body).toString("hex"),
      },
      body,
    });
    if (!result.ok)
      return fail(
        502,
        result.status === 403
          ? "Check the Resend account email and sender permissions."
          : "Resend rejected this request. Check the provider logs.",
      );
    const { id } = await result.json();
    if (typeof id === "string" && /^[a-zA-Z0-9-]{1,100}$/.test(id))
      return res.status(200).json({ id });
  } catch {}
  return fail(504, "Acceptance unknown. Check Resend before retrying.");
};
