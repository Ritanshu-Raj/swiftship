# SwiftShip frontend refinement — local review package

This is a **patch-only ZIP**. Apply its contents to the root of the existing Ritanshu-Raj/swiftship checkout. It does not replace the complete repository. Keep every existing file not present in this ZIP, including the original engine, scripts, data files, SQL vendor, screenshots, walkthrough, and customer handover.

## Changed files

- `index.html`: single-screen editorial welcome with the supplied truck/loading-dock reference image and exact requested copy.
- `welcome.css`: responsive welcome composition, exact palette, restrained transitions, reduced-motion preference.
- `workspace.html`: unchanged original dashboard markup and scripts, with stylesheet/theme metadata and wordmark colors.
- `style.css`: presentation-only CSS overrides on the existing dashboard.
- `vercel.json`: Vercel clean URLs, so /workspace.html resolves to the canonical /workspace. Same-origin navigation retains the existing storage key.
- `assets/`: supplied hero image, self-hosted Instrument Serif (regular/italic), Manrope (regular/bold), IBM Plex Mono and font licenses. No external font or image requests. The selected truck image was supplied by the user; its original licensing/provenance was not independently established.
- `browser-test.cjs`: original regression suite with one route-only change, targeting workspace.html.
- `frontend-test.cjs`: additional optional local browser tests, including viewport sizes, canonical route, asset loading, financial baseline, refresh and persistence.
- `FRONTEND_REVIEW.md`: these instructions.

The hero annotation uses real synthetic baseline order SS-1070 and its verified $900.00 SLA-breach exposure; it is explicitly labeled a synthetic sample, not a live record.

## Preview locally

1. Back up or commit your current work locally.
2. Extract the ZIP into the existing repository root, replacing only the included files.
3. In the repository root, run `python -m http.server 8000`.
4. Open http://localhost:8000/ and click Enter workspace.
   The plain Python static server uses /workspace.html; on Vercel, cleanUrls redirects to /workspace.
5. Use `git diff` and `git status --short` to review the patch, without pushing.

## Verification performed

| Check | Result |
| --- | --- |
| Existing verify.cjs | PASS |
| Existing import-test.cjs | PASS |
| Existing diagnosis-test.cjs | PASS |
| Baseline derived from unchanged SQL/engine | 72 orders, 266 scans, 77 invoices, 3 quarantined records, 48 exceptions, $13,058.30 at risk |
| Original business logic, data, SQL vendor and customer handover compared byte-for-byte | PASS |
| Local HTML asset references and Vercel JSON checked | PASS |
| Modified and new browser test syntax | PASS |
| Browser regression and responsive visual QA | NOT RUN: Chromium executable missing; cloud browser rejected local-file URL |
| Vercel live route and rendering | NOT VERIFIED: no deployment authorized |

Regression scripts were executed in a disposable copy so any generated data files could not modify the source tree. To run browser checks on your own machine, install Playwright and its browser if needed:

```sh
npm install --no-save playwright
npx playwright install chromium
node frontend-test.cjs
CHANNEL=chromium node browser-test.cjs
```

On Windows PowerShell use `$env:CHANNEL = 'chromium'` before the final command. The new browser test uses a temporary local HTTP server that emulates the clean URL behavior and saves screenshots in frontend-qa/. The existing browser suite remains independent.

Final browser verification is required before production deployment, especially at 1440×900, 1280×720, 1024×768, 768×1024, 390×844, and 360×640. The previous screenshot and walkthrough assets remain untouched and will show the earlier design until separately refreshed.

No commit, push, or deployment was made.
