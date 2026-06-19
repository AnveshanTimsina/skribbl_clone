import { test, expect, type Page } from '@playwright/test';

// Two browser contexts = two players: one creates a room, the other joins by
// code; they see each other, chat propagates, and the host starts a game.
// Exhaustive full-game coverage lives in the bot-client stress script.
async function createRoom(page: Page, name: string): Promise<string> {
  await page.goto('/');
  await page.getByPlaceholder('Your name').fill(name);
  await page.getByRole('button', { name: 'Create a new room' }).click();
  await page.waitForURL(/\/room\/[A-Z0-9]{6}/, { timeout: 30_000 });
  const code = page.url().match(/\/room\/([A-Z0-9]{6})/)![1]!;
  await expect(page.getByText(/Players \(1\)/)).toBeVisible();
  return code;
}

async function joinRoom(page: Page, name: string, code: string): Promise<void> {
  await page.goto(`/?room=${code}`);
  await page.getByPlaceholder('Your name').fill(name);
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await page.waitForURL(new RegExp(`/room/${code}`), { timeout: 30_000 });
}

test('two players join one room, chat, and start a game', async ({ browser }) => {
  const alice = await browser.newContext();
  const bob = await browser.newContext();
  const a = await alice.newPage();
  const b = await bob.newPage();

  const code = await createRoom(a, 'Alice');
  await joinRoom(b, 'Bob', code);

  await expect(a.getByText(/Players \(2\)/)).toBeVisible({ timeout: 15_000 });
  await expect(a.getByText('Bob')).toBeVisible();
  await expect(b.getByText('Alice')).toBeVisible();

  await b.getByPlaceholder('Type a message…').fill('hello from bob');
  await b.getByRole('button', { name: 'Send' }).click();
  await expect(a.getByText('hello from bob')).toBeVisible({ timeout: 10_000 });

  await a.getByRole('button', { name: 'Start game' }).click();
  await expect(a.getByText(/Round 1\//)).toBeVisible({ timeout: 15_000 });
  await expect(b.getByText(/Round 1\//)).toBeVisible({ timeout: 15_000 });

  await expect(a.getByText('Your turn — choose a word')).toBeVisible({ timeout: 15_000 });

  await alice.close();
  await bob.close();
});
