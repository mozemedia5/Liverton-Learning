# Mentory wizard end-to-end tests

The Playwright suite uses the real `ProfileDialog` component in a lightweight Vite fixture. The fixture simulates the final save succeeding or rejecting a duplicate username; it does not query or write Firebase. In production, the username is claimed only when the profile is saved, and the Firestore transaction rejects an existing claim.

Run the suite with:

```sh
pnpm test:e2e
```

Playwright uses `/usr/bin/chromium` when available (override with `CHROMIUM_PATH`). Otherwise, install the managed Chromium browser once:

```sh
pnpm exec playwright install chromium
```

Current coverage includes the reference-matched header and subtitle color, blocked incomplete steps, moving through all four pages, saved-draft restoration after reload, backward step navigation, no Firestore reads during username entry, duplicate username rejection at final save, social URL validation, and successful profile submission.
