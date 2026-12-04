# Submission checklist (Dec 1–5)

Owners are named so work does not stall. **Miro** approves anything irreversible (merges, production, domain DNS, phone recording, the official form submit, public posts). **Grok Bot** drafts and prepares. **Codex on the Mac** is the implementation owner for SkyHedge code, if Miro asks for a code change. Feature freeze: **Tuesday, Dec 1, 2026**. Official portal: [hackathons.solana.com/hackathons/perps-and-prediction-markets](https://hackathons.solana.com/hackathons/perps-and-prediction-markets). Rechecked Monday, Nov 30, 2026, 9:27 PM Eastern: form not open yet; launches Dec 1. Working submit deadline: **Tuesday, Dec 8, 2026, 4:00 PM Eastern / 3:00 PM Central** (21:00 UTC). This replaces the earlier Saturday Dec 5 working cutoff. Confirm the cutoff on the official form if it differs. Late submissions are not accepted.

Do not merge PRs, change production, or install anything on the Seeker unless Miro says so. Devnet only. No secrets in the form, videos, or repo docs.

## Already done (as of this pack)

- [x] Web product on `pm-amm-web`, draft PR #31 (burner wallet, Yes/No trading, NOAA and Environment Canada resolver, stats, leaderboard, five of six Canadian markets).
- [x] Deterministic hedge helper merged from PR #32 into `pm-amm-web` (`af13148`).
- [x] Gemini-backed multi-turn hedge chat in draft PR #37, live on the demo, with deterministic “Basic mode” fallback.
- [x] Public demo: https://skyhedge.app/app (primary; pm-AMM app with the Gemini chat helper). Backup: https://skyhedge-demo.pages.dev/app.
- [x] Seeker path on `seeker-pm-amm`, draft PR #33 (not merged).
- [x] This submission pack drafted in `docs/solana-perps-pm/` (branch `solana-submission-pack`, draft PR #34 into `pm-amm-web` only).
- [ ] Official form submitted — not open as of Monday, Nov 30, 2026, 9:27 PM Eastern.

## Before feature freeze (now → Tuesday, Dec 1, morning)

| Step | Owner | Notes |
| --- | --- | --- |
| Confirm Miro is registered on hackathons.solana.com | Miro | 867 people were already registered as of Nov 27; we did not verify his account. |
| Decide: web-only entry, or web + Seeker footage | Miro | This pack assumes #31 is the code entry and #33 is mentioned as the mobile path. |
| Decide: leave PRs as drafts (recommended) vs merge | Miro | Do not merge into `web-app-and-landing` or production without a separate explicit yes. |
| Public demo URL | Done | Primary: https://skyhedge.app/app. Backup: https://skyhedge-demo.pages.dev/app. |
| Hedge helper (PR #32 + PR #37) | Done (PR #37 still a draft) | Deterministic parser is on `pm-amm-web`. Gemini chat is live via draft PR #37. |
| Optional: create Montreal 25 mm (400 mUSDC seed) | Miro approves; Codex or Grok Bot runs the operator script | Only if the official faucet can fund it. Do not shrink the seed. |
| Confirm the live demo matches the frozen build | Miro / Grok Bot | Judges should use https://skyhedge.app/app; keep https://skyhedge-demo.pages.dev/app as backup. Further production or proxy changes still need Miro’s yes. |
| Freeze the web build | Miro | After the preview matches the frozen commit, stop feature work. |
| Approve the pitch and technical scripts in this folder | Miro | Approved. The 3-minute pitch and the 5-minute tech script are approved. A pitch v2 revision is still pending. |

## Tuesday, Dec 1 — portal opens, freeze holds

| Step | Owner | Notes |
| --- | --- | --- |
| Re-read official form fields, video rules, and the exact deadline | Grok Bot, then Miro | The generic “14 days from launch” copy conflicts with “one week to build.” Trust the live form. |
| Confirm the public demo URL | Miro | Submit https://skyhedge.app/app. Backup if needed: https://skyhedge-demo.pages.dev/app. |
| Record the 30-second how-it-works clip from the mobile app (or approved phone-sized `/app` pass) | Miro films; Grok Bot edits only if asked | Replaces the reverted landing clip. |
| Start the 3-minute pitch from `pitch-script-3min.md` | Miro | Latest approved build. No captions over UI. |
| Start the 5-minute technical walkthrough from `tech-walkthrough-5min.md` | Miro or Grok Bot screen-capture, per Miro | Public files only. |
| Share the public demo (X, PREDICT Telegram, hackathon channels) and ask for real Devnet trades | Miro | This is the traction plan in `predict-bounty.md`, not a claim of users. |
| Optional: claim OrbitFlare’s free RPC if useful | Miro | Do not select that track unless it was used. |

## Wednesday, Dec 2 – Friday, Dec 4

| Step | Owner | Notes |
| --- | --- | --- |
| Finish and review both videos | Miro | Pitch ≤ 3:00; technical ≤ 5:00. |
| Host the videos at a stable public link | Miro, with Grok Bot help if asked | |
| Fill `FINAL-FORM.md` / `form-fields.md` into the official form as a draft (if the portal allows saving) | Grok Bot prepares text; Miro pastes / submits | Demo URL is filled; video links still TBD until the scripts are approved and recorded. |
| Watch public stats; if visitors traded, commit a fresh `stats.devnet.json` snapshot | Grok Bot or Codex, after Miro says go | If still zero, keep the November 10 figures and say so. |
| Confirm the live demo still funds a burner and completes a buy | Grok Bot (read-only check) | Report breakage; do not hotfix past freeze unless Miro approves. |

## Tuesday, Dec 8 — submit before 4:00 PM Eastern

| Step | Owner | Notes |
| --- | --- | --- |
| Final pass of description, links, PREDICT answers, and honest traction | Miro | Use `predict-bounty.md`. Do not invent user counts. |
| Select the PREDICT sponsor track | Miro | |
| Submit the project on the official portal | **Miro only** | Working cutoff Tuesday, Dec 8, 2026, 4:00 PM Eastern / 3:00 PM Central, unless the official form says otherwise. Keep a screenshot of the confirmation. |
| Do not rely on a last-hour deploy, merge, or domain change | Everyone | |

## Out of scope unless Miro re-opens it

- Merging draft PRs (#31, #33, #34, #36, #37) or merging #31 / #33 into `web-app-and-landing`. (#32 and #35 are already on `pm-amm-web`.)
- Further changes to `web-app-and-landing` or production beyond the live `/app` proxy Miro already approved.
- Installing or driving the Seeker without a new request.
- Mainnet.
- Pasting `SOLANA_RPC_URL`, private keys, or faucet secrets into the form or these docs.
