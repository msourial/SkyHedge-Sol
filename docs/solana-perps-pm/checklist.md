# Submission checklist (Dec 1–5)

Owners are named so work does not stall. **Miro** approves anything irreversible (merges, production, domain DNS, phone recording, the official form submit, public posts). **Grok Bot** drafts and prepares. **Codex on the Mac** is the implementation owner for SkyHedge code, if Miro asks for a code change. Feature freeze: **Tuesday, Dec 1, 2026**. Official portal: [hackathons.solana.com/hackathons/perps-and-prediction-markets](https://hackathons.solana.com/hackathons/perps-and-prediction-markets). Working submit deadline: **Saturday, Dec 5, 2026, 4:00 PM Eastern / 3:00 PM Central**. Confirm the cutoff on the official form when it opens. Late submissions are not accepted.

Do not merge PRs, touch `skyhedge.app` / production, or install anything on the Seeker unless Miro says so. Devnet only. No secrets in the form, videos, or repo docs.

## Already done (as of this pack)

- [x] Web product on `pm-amm-web`, draft PR #31 (burner wallet, Yes/No trading, NOAA and Environment Canada resolver, stats, leaderboard, five of six Canadian markets).
- [x] Seeker path on `seeker-pm-amm`, draft PR #33 (not merged).
- [x] This submission pack drafted in `docs/solana-perps-pm/` (branch `solana-submission-pack`, draft PR into `pm-amm-web` only).
- [ ] Official form submitted — not open as of Nov 29.

## Before feature freeze (now → Tuesday, Dec 1, morning)

| Step | Owner | Notes |
| --- | --- | --- |
| Confirm Miro is registered on hackathons.solana.com | Miro | 867 people were already registered as of Nov 27; we did not verify his account. |
| Decide: web-only entry, or web + Seeker footage | Miro | This pack assumes #31 is the code entry and #33 is mentioned as the mobile path. |
| Decide: leave PRs as drafts (recommended) vs merge | Miro | Do not merge into `web-app-and-landing` or production without a separate explicit yes. |
| Decide public demo URL | Miro | Needs a custom domain or other path that is not SSO-gated. Previously discussed names were not registered on the Vercel team as of Nov 27. Do not submit `skyhedge.app`. Do not create a Vercel bypass link unless Miro asks. |
| Optional: rebase PR #32 (hedge helper) or leave it out | Miro | It is stale versus current `pm-amm-web`. Default: leave out. |
| Optional: create Montreal 25 mm (400 mUSDC seed) | Miro approves; Codex or Grok Bot runs the operator script | Only if the official faucet can fund it. Do not shrink the seed. |
| Redeploy the `pm-amm-web` **preview** at branch tip `1b7b6a6` | Miro approves; then Grok Bot / Vercel preview only | Current preview is one commit behind and still has the reverted how-it-works clip. No production deploy. |
| Freeze the web build | Miro | After the preview matches the frozen commit, stop feature work. |
| Approve the pitch and technical scripts in this folder | Miro | Record only after approval. |

## Tuesday, Dec 1 — portal opens, freeze holds

| Step | Owner | Notes |
| --- | --- | --- |
| Re-read official form fields, video rules, and the exact deadline | Grok Bot, then Miro | The generic “14 days from launch” copy conflicts with “one week to build.” Trust the live form. |
| Attach or go live with the public demo URL | Miro | Point it at the frozen preview, not production. |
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
| Fill `form-fields.md` into the official form as a draft (if the portal allows saving) | Grok Bot prepares text; Miro pastes / submits | Demo URL and video links replace the TBD placeholders. |
| Watch public stats; if visitors traded, commit a fresh `stats.devnet.json` snapshot | Grok Bot or Codex, after Miro says go | If still zero, keep the November 10 figures and say so. |
| Confirm the live demo still funds a burner and completes a buy | Grok Bot (read-only check) | Report breakage; do not hotfix past freeze unless Miro approves. |

## Saturday, Dec 5 — submit early, not at the cutoff

| Step | Owner | Notes |
| --- | --- | --- |
| Final pass of description, links, PREDICT answers, and honest traction | Miro | Use `predict-bounty.md`. Do not invent user counts. |
| Select the PREDICT sponsor track | Miro | |
| Submit the project on the official portal | **Miro only** | Working cutoff 4:00 PM Eastern / 3:00 PM Central, unless the official form says otherwise. Keep a screenshot of the confirmation. |
| Do not rely on a last-hour deploy, merge, or domain change | Everyone | |

## Out of scope unless Miro re-opens it

- Merging #31, #32, or #33.
- Any change to `web-app-and-landing` or the production `skyhedge` deployment.
- Installing or driving the Seeker without a new request.
- Mainnet.
- Pasting `SOLANA_RPC_URL`, private keys, or faucet secrets into the form or these docs.
