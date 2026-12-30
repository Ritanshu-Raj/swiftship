const { checksByIssue, validPlan } = require("../baseline.js");
// Avoid repeated upstream calls for identical evidence on a warm instance.
const cache = new Map();
let windowStart = 0,
  used = 0;
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const fail = (status) =>
    res.status(status).json({ error: "Use the local diagnosis." });
  if (req.method !== "POST") return fail(405);
  if (
    !/^application\/json(?:;|$)/i.test(req.headers["content-type"] || "") ||
    req.headers["sec-fetch-site"] === "cross-site"
  )
    return fail(403);
  const body = req.body;
  if (
    !body ||
    Object.keys(body).length !== 4 ||
    typeof body.issue !== "string" ||
    !Object.hasOwn(checksByIssue, body.issue) ||
    !["scans", "invoice", "delivered"].every(
      (k) => typeof body[k] === "boolean",
    ) ||
    (body.delivered && !body.scans)
  )
    return fail(400);
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return fail(503);
  const { issue, scans, invoice, delivered } = body;
  const evidence = JSON.stringify({ issue, scans, invoice, delivered });
  const hit = cache.get(evidence);
  if (hit && hit.until > Date.now()) return res.status(200).json(hit.result);
  if (Date.now() - windowStart >= 60000) {
    windowStart = Date.now();
    used = 0;
  }
  if (++used > 12) return fail(429);
  try {
    const model = "gemini-3.1-flash-lite";
    const upstream = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" +
        model +
        ":generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text:
                    "Triage this logistics exception. Booleans show evidence present, not proof of a cause. Prioritize the two most useful distinct checks to resolve uncertainty. Return only their zero-based indexes as a JSON array, highest priority first. Evidence: " +
                    evidence +
                    " Checks: " +
                    JSON.stringify(checksByIssue[issue]),
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: {
              type: "ARRAY",
              items: { type: "INTEGER" },
              minItems: 2,
              maxItems: 2,
            },
          },
        }),
      },
    );
    if (!upstream.ok) return fail(502);
    const candidate = (await upstream.json()).candidates?.[0];
    if (candidate?.finishReason !== "STOP") return fail(502);
    const plan = JSON.parse(
      candidate.content.parts
        .filter((p) => !p.thought)
        .map((p) => p.text)
        .join(""),
    );
    if (!validPlan(issue, plan)) return fail(502);
    const result = { issue, plan };
    cache.set(evidence, { until: Date.now() + 3600000, result });
    return res.status(200).json(result);
  } catch {
    return fail(502);
  }
};
