---
name: phone-testing
description: Test the web app or landing page in Chrome on the Android phone plugged in over USB - load timings on a real phone CPU, layout and tap targets at phone size, console errors, screenshots of the real screen. Use when the user asks to check something on their phone, on mobile, or on a real device, or wants phone load times.
---

# Testing on the phone over USB

`scripts/phone.ts` drives the phone's own Chrome. adb (Android's debugging bridge) tunnels the phone's `localhost` ports to this machine and Chrome's DevTools to port 9222. Playwright attaches there. Its header lists the commands and what they measure.

It complements the vitest browser specs. It doesn't replace them: what must keep working gets a spec. The phone answers what a spec can't, such as real load times, real touch sizes and how a page looks on the real screen.

## Once per phone

1. adb: `winget install Google.PlatformTools`. The script finds it on the PATH, under Android Studio's SDK or winget's folder, or through `ADB`.
2. On the phone, turn on Developer options: Settings → About phone → tap **Build number** 7 times.
3. Settings → System → Developer options → **USB debugging** on.
4. Replug the cable. The phone asks "Allow USB debugging?": tick "Always allow" and tap **Allow**. USB mode can stay on "No data transfer".

## Each session

```sh
npm run dev:phone                                   # the dev server on 127.0.0.1:5317 (the tunnel can't reach [::1])
node scripts/phone.ts connect 5317                  # tunnels the port, wakes Chrome
node scripts/phone.ts probe http://localhost:5317/app
node scripts/phone.ts load http://localhost:5317/app 5 --cold
```

- `connect` again after replugging the cable or restarting adb. The tunnels don't survive either.
- Screenshots land in `screenshots/phone/`. Read them to see the result.
- On localhost, `probe` and `load` dismiss the app's notice about a missing license key, so pictures don't show it. For a page opened another way, set localStorage `arbitrary-ui:license-notice` to `no-key` before it loads.
- In Git Bash, prefix commands with `MSYS_NO_PATHCONV=1` when an argument starts with `/`. Otherwise Git Bash turns `/app` into a Windows path.

## Numbers that mean something

- **The dev server is slow on purpose**: it serves every module as its own file. Never quote a dev-server load time as the app's.
- For the app's real load time, build and serve the build over the same tunnel:
  ```sh
  npm run build
  npx vite preview --host 127.0.0.1 --port 4173 --strictPort   # from apps/web
  node scripts/phone.ts connect 5317 4173
  ```
- The live site (https://ui.arbitrary.one/) runs what [docs/development.md](../../../docs/development.md), "Deploying", says. Before comparing live against a local build, check that both are the same commit: Cloudflare names it in the Pages project's Deployments list, beside "Production".
- Warm loads are repeat visits (HTTP cache and service worker). `--cold` fetches everything over the wire. Report which one a number is.
- The phone is upper mid-range. Its numbers are better than a typical reader's phone, so treat them as a best case.

## Pitfalls

- `load`'s warm numbers come from one tab used again, where Chrome keeps the compiled code. A new tab, as a reader opens the app, takes about twice as long. Don't quote a warm `load` as what a visit takes.
- Playwright's `page.screenshot` resizes the page, which can close an open menu. To screenshot one, send `Page.captureScreenshot` through a DevTools session (`page.context().newCDPSession(page)`).
- Android Chrome doesn't paint background tabs, and Playwright's `bringToFront` doesn't switch tabs there. A screenshot of a background tab hangs or comes out blank. The script opens every URL through an Android intent, which brings the tab to the front. Don't drive tabs by other means.
- Vite's dev server reloads the page the first time a route pulls in a dependency it hasn't optimized yet. `load` runs once uncounted for that reason, and retries a run that a reload interrupted.
- The script attaches to the phone's everyday Chrome, with its other tabs and sign-ins. It navigates only tabs it opened or that already showed the URL it was given. Close them on the phone when done.
