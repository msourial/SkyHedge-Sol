# Seeker build 14 — Codex runbook

Build 14 is the hackathon demo on branch `seeker-pm-amm` (draft PR #33). It trades the shared PREDICT Devnet catalog through Mobile Wallet Adapter. Do not merge. Do not deploy. Do not send a transaction from this machine unless Miro asks, and never with a key that is copied into the repo.

Keys stay in `~/.config/skyhedge-pmamm/` on Miro's Mac. Do not print them, log them, or commit them. The release APK is signed with the Android **debug** keystore already referenced by `mobile/android/app/build.gradle` (`storePassword` `android`, alias `androiddebugkey`). That is the public debug key, not a SkyHedge signing key. Do not point Gradle at a real upload keystore.

## Build and install

From the repo root, on the Mac that has Android Studio, a Seeker in USB debugging, and Node 22:

Miro's Mac already has uncommitted build files that the APK needs: a modified `Dockerfile`, and untracked `patches/` and `mobile/patches/`. Do not stash them away, do not `git checkout -- .`, and do not `git clean`. Pull only the branch:

```sh
git fetch origin seeker-pm-amm
git checkout seeker-pm-amm
git pull origin seeker-pm-amm
```

If Git stops because `Dockerfile` is modified, leave that file as it is (`git stash push -- Dockerfile`, pull, then `git stash pop`). Leave `patches/` and `mobile/patches/` on disk.

```sh
npm ci
cd mobile
npm ci
```

Confirm the phone is visible, then build and install. `EXPO_PUBLIC_API_BASE_URL` is only for the legacy API client; the pm-AMM screens read Solana Devnet directly.

```sh
adb devices
export ANDROID_HOME="$HOME/Library/Android/sdk"
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
EXPO_PUBLIC_API_BASE_URL=https://skyhedge.app ./android/gradlew -p android :app:assembleRelease
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

Run those last three commands from `mobile/`. The APK is `mobile/android/app/build/outputs/apk/release/app-release.apk`. Wallet should show **Build 14**. If Gradle asks for a signing password, stop. The debug keystore password is the standard Android debug password already in the Gradle file; do not substitute a key from `~/.config/skyhedge-pmamm/`.

## On-phone checklist

Devnet only. Test mUSDC has no real-world value. Say weather hedging.

1. First launch shows **Rain on your plans? Get paid.** **Get started** opens Protect. About returns to that screen. Wallet shows **Build 14**.
2. Markets keeps the build 13 city pill, peril tiles, hero and rows. Cities lead with **New York**, then Toronto, Chicago, Montreal. Dallas and Dubai are not listed. Seattle and Miami stay hidden.
3. Rain, wind, snow, heat and cold are the same tiles. Only rain has markets. The other four say **Not available yet** in amber, with no prices.
4. A live market's status is green and says **Live**, with **Settles in …** from the catalog end time. Settled or expired markets are grey. The Devnet pill stays the build 13 pill.
5. Protect keeps the same hero, payoff chart and sticky pay bar. The expiry row lists only real catalog windows. The table is every trigger in that window: Trigger, Chance (whole percent), Price / 100 (2 decimal mUSDC), Multiple. The bar reads **Protect 10 mm** (the selected trigger) with that quote’s cost and 100.00 mUSDC payout until an amount is entered. Wind, snow, heat and cold show the peril icon, a short explanation, **See live rain market**, and **Notify me** (saved on the phone only; this build does not send alerts).
6. Enter an amount, review, and approve in the Seeker wallet. The review lists pay, shares, minimum, fee, station, window and source. Cancelling the wallet does not leave a stuck pending send. A second tap while one send is unresolved is blocked until **Check transaction**.
7. Share opens the Android sheet. The link is `https://skyhedge.app/app?market=…&side=yes|no&budget=…` and does not contain the wallet address.
8. Wallet shows the shortened address, mUSDC balance, positions, and **Collect** only after a market is settled and the winning shares are there. **Get Devnet mUSDC** returns or explains a faucet refusal. It must not spin forever.
9. Pull to refresh on a dead network shows an error and Retry, not an endless spinner.
