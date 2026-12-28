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

## Chat scroll & composer tests

`chat-scroll-composer.spec.ts` drives `chat-scroll-composer.tsx`, a fixture that mounts the production `useChatScrollAndComposer` hook (the same hook the real chat page uses) in a shell mirroring the chat layout: 100dvh flex column, fixed header, only the message list scrolling, pinned composer. No Firebase is contacted.

Coverage: the shell stays exactly one viewport tall and the page never scrolls; opening a conversation and switching conversations land on the latest message; a new incoming message auto-scrolls only while the reader is near the bottom (scrolling up to read history is respected); sending your own message keeps the list pinned; the composer grows line by line to a 120px cap (~5 lines) then scrolls internally; the mic swaps to a send button as text is typed and back after sending; Enter sends while Shift+Enter inserts a newline.
