# Release checks

This is a full project. Deploy the directory containing index.html and api/. Preserve the vendor and assets directories. The handover and walkthrough are unchanged.

## Automated checks

Run the commands in README.md. The browser fixtures serve checkout files in isolated profiles. They do not emulate Vercel routing, deployment credentials or real provider availability.

| Suite | Coverage |
|---|---|
| verify.cjs | Two loads, finance, evidence, approval withdrawal, renewed review and credits |
| import-test.cjs | Parsing, rollback and credit imports |
| diagnosis-test.cjs | Evidence, grounding and fallback |
| cloud-test.cjs | Real workspace handler with simulated Supabase |
| gemini-test.cjs | Real diagnosis handler with simulated provider |
| browser-test.cjs | Overview, imports, replay, workflow, recovery, mobile navigation and storage failures |
| frontend-test.cjs | Landing page assets, six viewport sizes, workspace navigation and refresh |
| integration-test.cjs | Two profiles, version conflicts, invalid restore, SQL dependency retry, delayed ERP, replay and simulated Gemini responses |

## Live checks after deployment

1. Open the public link in a private window. Check Enter workspace, refresh /workspace and verify 48 flags, $13,058.30, 27.5%, 20 billing flags and 3 held records. No credentials should be needed.
2. Check Cloud backup above the KPIs and Batch checks in Quarantine. If missing, confirm the deployed commit and reload.
3. In Briefing & emails request Gemini checks on the first case. Check that two suggestions appear and the amounts stay unchanged. A fallback message means live provider success is unconfirmed.
4. For a private sync test use an isolated Supabase project with the schema and environment variables in README.md. Never overwrite an operational snapshot for testing. Save a synthetic change, restore in a second clean profile and compare the audit log and totals after refresh. Save a newer version in the first profile. A stale second save must fail without altering local data.
5. Verify the approval example in README.md. Reset only the disposable test profile. Browser storage and manual backup do not provide a shared transaction ledger.

The captioned walkthrough predates the delayed ERP controls and approval changes. Recheck the current UI before recording a replacement.
