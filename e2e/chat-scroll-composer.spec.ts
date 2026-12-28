import { expect, test, type Page } from '@playwright/test';

/**
 * E2E coverage for the native chat layout behaviour:
 *  - the page shell is exactly one viewport tall (100dvh) and never scrolls;
 *  - only the message list scrolls, and it auto-scrolls to the latest
 *    message on open, on your own send, and on a new incoming message
 *    while you are near the bottom;
 *  - scrolling up to read history is respected (no yank to the bottom);
 *  - the composer grows with typed lines up to a 120px cap (~5 lines),
 *    then scrolls internally, and stays pinned to the bottom;
 *  - the mic button swaps to a send button once text is entered, and
 *    sending clears the composer and shrinks it back to one line.
 *
 * The fixture mounts the production `useChatScrollAndComposer` hook, so
 * these tests exercise the same code the real chat page runs. No Firebase
 * is contacted (asserted in the first test).
 */

const fixtureUrl = '/e2e/chat-scroll-composer.html';
const COMPOSER_MAX_HEIGHT = 120;

interface ScrollMetrics {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  distanceToBottom: number;
  pageScrollY: number;
  shellHeight: number;
  viewportHeight: number;
}

function messagesScroll(page: Page) {
  return page.getByTestId('messages-scroll');
}

function composer(page: Page) {
  return page.getByTestId('composer-input');
}

async function metrics(page: Page): Promise<ScrollMetrics> {
  return page.evaluate(() => {
    const list = document.querySelector<HTMLElement>('[data-testid="messages-scroll"]');
    const shell = document.querySelector<HTMLElement>('[data-testid="chat-shell"]');
    if (!list || !shell) throw new Error('chat fixture elements not found');
    return {
      scrollTop: list.scrollTop,
      scrollHeight: list.scrollHeight,
      clientHeight: list.clientHeight,
      distanceToBottom: list.scrollHeight - list.scrollTop - list.clientHeight,
      pageScrollY: window.scrollY,
      shellHeight: shell.getBoundingClientRect().height,
      viewportHeight: window.innerHeight,
    };
  });
}

async function expectNearBottom(page: Page, label: string) {
  await expect
    .poll(async () => (await metrics(page)).distanceToBottom, { message: label })
    .toBeLessThanOrEqual(2);
}

async function openFixture(page: Page) {
  await page.goto(fixtureUrl);
  await expect(messagesScroll(page)).toBeVisible();
  await expect(composer(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await openFixture(page);
});

test('keeps a 100dvh shell with only the message list scrolling and never touches Firestore', async ({ page }) => {
  const firestoreRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('firestore.googleapis.com')) firestoreRequests.push(request.url());
  });

  const initial = await metrics(page);
  expect(initial.scrollHeight).toBeGreaterThan(initial.clientHeight);
  expect(Math.abs(initial.shellHeight - initial.viewportHeight)).toBeLessThanOrEqual(1);

  // Opening a conversation lands on the latest message.
  await expectNearBottom(page, 'list should start pinned to the latest message');
  expect((await metrics(page)).pageScrollY).toBe(0);
  expect(firestoreRequests).toHaveLength(0);
});

test('auto-scrolls smoothly to a new incoming message while near the bottom', async ({ page }) => {
  await expectNearBottom(page, 'precondition: pinned to bottom');
  const before = await metrics(page);

  await page.getByTestId('fixture-receive').click();
  await expect(page.getByText('Incoming fixture message', { exact: true })).toBeVisible();

  await expectNearBottom(page, 'new incoming message should scroll the list to the bottom');
  const after = await metrics(page);
  expect(after.scrollHeight).toBeGreaterThan(before.scrollHeight);
  expect(after.pageScrollY).toBe(0);
});

test('does not yank the reader to the bottom when scrolled up reading history', async ({ page }) => {
  await expectNearBottom(page, 'precondition: pinned to bottom');

  await messagesScroll(page).evaluate((el) => {
    el.scrollTop = 0;
  });
  await expect
    .poll(async () => (await metrics(page)).distanceToBottom)
    .toBeGreaterThan(120);

  await page.getByTestId('fixture-receive').click();
  await expect(page.getByText('Incoming fixture message', { exact: true })).toBeAttached();

  // Give any (incorrect) smooth scroll a chance to run, then assert the
  // reader is still where they left themselves.
  await page.waitForTimeout(600);
  const after = await metrics(page);
  expect(after.distanceToBottom).toBeGreaterThan(120);
  expect(after.scrollTop).toBe(0);
  expect(after.pageScrollY).toBe(0);
});

test('jumps straight to the latest message when switching conversations', async ({ page }) => {
  await expectNearBottom(page, 'precondition: pinned to bottom');

  // Scroll up first so "jump to bottom" is observable, not a no-op.
  await messagesScroll(page).evaluate((el) => {
    el.scrollTop = 0;
  });
  await page.getByTestId('fixture-switch').click();

  await expect(page.getByTestId('active-chat')).toHaveText('chat-b');
  await expect(page.getByText('Second chat message 25', { exact: true })).toBeVisible();
  await expectNearBottom(page, 'switched conversation should open at its latest message');
});

test('composer grows line by line, caps at 120px, and the page stays put', async ({ page }) => {
  const input = composer(page);
  await input.click();

  const oneLine = await input.evaluate((el) => el.getBoundingClientRect().height);
  // 20px line-height + 16px vertical padding = 36px for a single line.
  expect(oneLine).toBeGreaterThanOrEqual(34);
  expect(oneLine).toBeLessThanOrEqual(40);

  // Two explicit lines (typed, since fill() does not insert newlines).
  await input.pressSequentially('First line', { delay: 5 });
  await input.press('Shift+Enter');
  await input.pressSequentially('Second line', { delay: 5 });
  await expect
    .poll(() => input.evaluate((el) => el.getBoundingClientRect().height))
    .toBeGreaterThan(oneLine + 12);

  // Many lines: height is capped and the textarea scrolls internally.
  await input.fill('');
  for (let i = 1; i <= 12; i++) {
    await input.pressSequentially(`Line ${i}`, { delay: 2 });
    if (i < 12) await input.press('Shift+Enter');
  }
  await expect
    .poll(() => input.evaluate((el) => el.getBoundingClientRect().height))
    .toBeLessThanOrEqual(COMPOSER_MAX_HEIGHT + 1);
  await expect
    .poll(() =>
      input.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return { height: box.height, overflowY: getComputedStyle(el).overflowY, scrollHeight: el.scrollHeight };
      }),
    ).toMatchObject({ overflowY: 'auto' });

  const capped = await input.evaluate((el) => el.getBoundingClientRect().height);
  expect(capped).toBeGreaterThan(oneLine + 40);
  expect(capped).toBeLessThanOrEqual(COMPOSER_MAX_HEIGHT + 1);

  // The shell is still exactly one viewport tall and the page never scrolled.
  const after = await metrics(page);
  expect(Math.abs(after.shellHeight - after.viewportHeight)).toBeLessThanOrEqual(1);
  expect(after.pageScrollY).toBe(0);
});

test('swaps mic for send as text is typed, sends on click, and shrinks back to one line', async ({ page }) => {
  const input = composer(page);
  await expect(page.getByRole('button', { name: 'Voice input' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send message' })).toHaveCount(0);

  await input.fill('Hello from the composer test');
  await expect(page.getByRole('button', { name: 'Send message' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Voice input' })).toHaveCount(0);

  const grownHeight = await input.evaluate((el) => el.getBoundingClientRect().height);
  await page.getByRole('button', { name: 'Send message' }).click();

  await expect(page.getByText('Hello from the composer test', { exact: true })).toBeVisible();
  await expect(input).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Voice input' })).toBeVisible();

  await expect
    .poll(() => input.evaluate((el) => el.getBoundingClientRect().height))
    .toBeLessThanOrEqual(grownHeight);
  await expectNearBottom(page, 'sending your own message should keep the list at the bottom');
});

test('sends with Enter, keeps Shift+Enter as a newline, and stays pinned while typing', async ({ page }) => {
  const input = composer(page);
  await input.click();
  await input.pressSequentially('First part', { delay: 10 });
  await input.press('Shift+Enter');
  await input.pressSequentially('second part', { delay: 10 });

  // Shift+Enter added a line instead of sending.
  await expect(input).toHaveValue('First part\nsecond part');
  await expect(page.getByText('First part', { exact: true })).toHaveCount(0);

  const footerBottomBefore = await page
    .locator('footer')
    .first()
    .evaluate((el) => el.getBoundingClientRect().bottom);

  await input.press('Enter');
  await expect.poll(() => input.inputValue()).toBe('');
  const sentBubble = page.getByTestId('message-sent').filter({ hasText: 'First part' }).last();
  await expect(sentBubble).toBeVisible();
  await expect(sentBubble).toContainText('second part');

  // Composer footer remains flush with the bottom of the viewport.
  const footerBottomAfter = await page
    .locator('footer')
    .first()
    .evaluate((el) => el.getBoundingClientRect().bottom);
  expect(Math.abs(footerBottomAfter - (await metrics(page)).viewportHeight)).toBeLessThanOrEqual(1);
  expect(footerBottomBefore).toBeGreaterThan(0);
  await expectNearBottom(page, 'list should remain pinned after an Enter send');
});
