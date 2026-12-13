const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const URL = 'http://127.0.0.1:8765/habit-grid.html';
const PASS = 'synthetic-test-passphrase-42';
const KEY = 'habit-grid-unified-v2';
const saved = page => page.evaluate(key => localStorage.getItem(key), KEY);
async function waitSave(page, previous = null) {
  await expect.poll(async () => { const value = await saved(page); return !!value && value !== previous; }).toBe(true);
}
async function ready(page) {
  await expect(page.locator('#nav-overview')).toBeVisible();
  if (await page.locator('#welcomeDialog').evaluate(e => e.open)) await page.locator('#welcomeClose').click();
  await expect(page.locator('#storageStatus')).toContainText('Workspace saved locally');
}
async function create(page) {
  await page.clock.setFixedTime(new Date("2026-12-15T12:00:00Z"));
  await page.goto(URL);
  await expect(page.locator('#startMode')).toHaveValue('new');
  await page.locator('#startPass').fill(PASS);
  await page.locator('#startConfirm').fill(PASS);
  await page.locator('#startSubmit').click();
  await ready(page);
}
async function unlock(page, pass = PASS) {
  await expect(page.locator('#startMode')).toHaveValue('local');
  await page.locator('#startPass').fill(pass);
  await page.locator('#startSubmit').click();
  await ready(page);
}
test('create workspace, reject wrong password, unlock after reload', async ({page}) => {
  await create(page);
  const envelope = JSON.parse(await saved(page));
  expect(envelope.format).toBe('habit-grid-unified');
  expect(envelope.ciphertext.length).toBeGreaterThan(0);
  await page.reload();
  await expect(page.locator('main')).toBeHidden();
  await page.locator('#startPass').fill('incorrect-test-password');
  await page.locator('#startSubmit').click();
  await expect(page.locator('#startError')).toContainText('Unable to open:');
  await expect(page.locator('main')).toBeHidden();
  await unlock(page);
});
test('navigate every workspace and persist theme', async ({page}) => {
  await create(page);
  for (const id of ['habits','focus','journal','analytics','missions','chronos','life','knowledge','settings']) {
    await page.locator('#nav-'+id).click();
    await expect(page.locator('#view-'+id)).toBeVisible();
    await expect(page.locator('#nav-'+id)).toHaveAttribute('aria-current','page');
  }
  const before = await saved(page);
  await page.locator('#theme').selectOption('purple');
  await expect(page.locator('html')).toHaveAttribute('data-theme','purple');
  await waitSave(page,before);
  await page.reload(); await unlock(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme','purple');
});
test('habit creation survives reload', async ({page}) => {
  await create(page);
  await page.locator('#nav-habits').click();
  const month = await page.locator('#monthJump').inputValue();
  const before = await saved(page);
  await page.locator('#add').click();
  await page.locator('#habitName').fill('Synthetic habit QA');
  await page.locator('#habitForm').getByRole('button',{name:'Save habit'}).click();
  await expect(page.locator('#editor')).toBeHidden();
  await expect(
  page.getByText('Synthetic habit QA', { exact: true })
    .filter({ visible: true })
    .first()
).toBeVisible();
  await waitSave(page,before);
  await page.reload(); await unlock(page);
  await page.locator('#nav-habits').click();
  await page.locator('#monthJump').fill(month);
  await expect(
  page.getByText('Synthetic habit QA', { exact: true })
    .filter({ visible: true })
    .first()
).toBeVisible();
});
test('journal autosave survives workspace lock', async ({page}) => {
  await create(page);
  await page.locator('#nav-journal').click();
  const date = await page.locator('#journalPicker').inputValue();
  const before = await saved(page);
  const note = 'Synthetic journal QA: no personal data.';
  await page.locator('#dailyJournal').fill(note);
  await waitSave(page,before);
  expect(await saved(page)).not.toContain(note);
  await page.locator('#nav-settings').click();
  await page.getByRole('button',{name:'Lock workspace',exact:true}).click();
  await expect(page.locator('#startPass')).toBeVisible();
  await unlock(page);
  await page.locator('#nav-journal').click();
  await page.locator('#journalPicker').fill(date);
  await expect(page.locator('#dailyJournal')).toHaveValue(note);
});
test('download and activate recovery key, reset passphrase', async ({page}) => {
  await create(page);
  await page.locator('#nav-settings').click();
  await page.getByRole('button',{name:'Generate recovery key',exact:true}).click();
  const secret = await page.locator('#recoveryOutput').inputValue();
  expect(secret.replace(/-/g,'')).toMatch(/^[A-F0-9]{64}$/);
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#recoveryDownload').click();
  const download = await downloadPromise;
  expect((await fs.readFile(await download.path(),'utf8')).trim()).toBe(secret);
  await page.locator('#recoveryAcknowledged').check();
  await page.locator('#recoveryCommit').click();
  await expect(page.locator('#recoveryDialog')).toBeHidden();
  expect(JSON.parse(await saved(page)).recovery).toBeTruthy();
  await page.reload();
  await page.locator('#startMode').selectOption('recover');
  await page.locator('#startText').fill(secret);
  const next = 'synthetic-reset-passphrase-42';
  await page.locator('#startPass').fill(next);
  await page.locator('#startConfirm').fill(next);
  await page.locator('#startSubmit').click(); await ready(page);
  await page.reload(); await unlock(page,next);
});
