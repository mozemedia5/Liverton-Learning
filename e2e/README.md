# Mentory wizard end-to-end tests

The Playwright suite uses the real `ProfileDialog` component in a lightweight Vite fixture. Only the username-availability check is stubbed, so navigation, validation, animation states, and profile submission run through the production UI without Firebase credentials or writes.

Run the suite with:

```sh
pnpm test:e2e
```

Playwright uses `/usr/bin/chromium` when available (override with `CHROMIUM_PATH`). Otherwise, install the managed Chromium browser once:

```sh
pnpm exec playwright install chromium
```

Current coverage includes blocked incomplete steps and visible validation, moving through all four pages, restoring the saved draft and current step after a reload, retaining selections when navigating backward, invalid social URL blocking, and successful profile submission after correction.
