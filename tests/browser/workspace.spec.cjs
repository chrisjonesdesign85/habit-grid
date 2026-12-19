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
test('replacement workspace preserves previous encrypted records', async ({ page }) => {
    await create(page);

    const previous = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),
        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        )
    }));

    expect(previous.workspace).not.toBeNull();

    await page.reload();

    await page.locator('#startMode').selectOption('new');

    await page.locator('#startPass').fill(
        'replacement-test-password'
    );

    await page.locator('#startConfirm').fill(
        'replacement-test-password'
    );

    page.once('dialog', dialog => dialog.accept());

    await page.locator('#startSubmit').click();

    await ready(page);

    const result = await page.evaluate(() => {
        const prefix =
            'habit-grid-unified-v2-archive-';

        const archives = Object.keys(localStorage)
            .filter(key => key.startsWith(prefix))
            .map(key => JSON.parse(
                localStorage.getItem(key)
            ));

        return {
            archives,
            workspace: localStorage.getItem(
                'habit-grid-unified-v2'
            )
        };
    });

    expect(result.archives).toHaveLength(1);

    expect(result.archives[0].workspace)
        .toBe(previous.workspace);

    expect(result.archives[0].snapshots)
        .toBe(previous.snapshots);

    expect(result.workspace)
        .not.toBe(previous.workspace);
});
test('workspace replacement is blocked when archive storage fails', async ({ page }) => {
    await create(page);

    const previous = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),
        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        )
    }));

    expect(previous.workspace).not.toBeNull();

    // Simulate an archive-specific storage failure.
    await page.addInitScript(() => {
        const originalSetItem = Storage.prototype.setItem;

        Storage.prototype.setItem = function (key, value) {
            if (
                key.startsWith(
                    'habit-grid-unified-v2-archive-'
                )
            ) {
                throw new DOMException(
                    'Synthetic archive storage failure',
                    'QuotaExceededError'
                );
            }

            return originalSetItem.call(
                this,
                key,
                value
            );
        };
    });

    await page.reload();

    await page.locator('#startMode').selectOption('new');

    await page.locator('#startPass').fill(
        'replacement-test-password'
    );

    await page.locator('#startConfirm').fill(
        'replacement-test-password'
    );

    page.once('dialog', dialog => dialog.accept());

    await page.locator('#startSubmit').click();

    await expect(
        page.locator('#startError')
    ).toContainText(
        'Synthetic archive storage failure'
    );

    await expect(
        page.locator('main')
    ).toBeHidden();

    const result = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),
        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        ),
        archives: Object.keys(localStorage).filter(
            key => key.startsWith(
                'habit-grid-unified-v2-archive-'
            )
        )
    }));

    expect(result.workspace)
        .toBe(previous.workspace);

    expect(result.snapshots)
        .toBe(previous.snapshots);

    expect(result.archives).toHaveLength(0);

    await expect(
        page.locator('#startSubmit')
    ).toBeEnabled();
});
test('workspace replacement stops when initial encrypted save fails', async ({ page }) => {
    await create(page);

    const previous = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),
        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        )
    }));

    expect(previous.workspace).not.toBeNull();

    // Allow archive writes but reject primary workspace writes.
    await page.addInitScript(() => {
        const originalSetItem = Storage.prototype.setItem;

        Storage.prototype.setItem = function (key, value) {
            if (key === 'habit-grid-unified-v2') {
                throw new DOMException(
                    'Synthetic primary storage failure',
                    'QuotaExceededError'
                );
            }

            return originalSetItem.call(
                this,
                key,
                value
            );
        };
    });
    await page.reload();

    await page.locator('#startMode').selectOption('new');

    await page.locator('#startPass').fill(
        'replacement-test-password'
    );

    await page.locator('#startConfirm').fill(
        'replacement-test-password'
    );

    page.once('dialog', dialog => dialog.accept());

    await page.locator('#startSubmit').click();

    // Verify that the encrypted storage operation failed.
await expect(
    page.locator('#storageStatus')
).toContainText(
    'Encrypted local save failed',
    { timeout: 15000 }
);

await expect(
    page.locator('#storageStatus')
).toContainText(
    'Synthetic primary storage failure'
);

    // The application must not become accessible.
    await expect(
        page.locator('main')
    ).toBeHidden();

    const result = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),

        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        ),

        archives: Object.keys(localStorage)
            .filter(key => key.startsWith(
                'habit-grid-unified-v2-archive-'
            ))
            .map(key => JSON.parse(
                localStorage.getItem(key)
            ))
    }));

    // Original active records must remain unchanged.
    expect(result.workspace)
        .toBe(previous.workspace);

    expect(result.snapshots)
        .toBe(previous.snapshots);

    // The preservation archive must remain available.
    expect(result.archives).toHaveLength(1);

    expect(result.archives[0].workspace)
        .toBe(previous.workspace);

    expect(result.archives[0].snapshots)
        .toBe(previous.snapshots);
});
test('cancelled workspace replacement preserves original workspace', async ({ page }) => {
    await create(page);

    const previous = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),
        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        )
    }));

    expect(previous.workspace).not.toBeNull();

    await page.reload();

    await page.locator('#startMode').selectOption('new');

    await page.locator('#startPass').fill(
        'replacement-test-password'
    );

    await page.locator('#startConfirm').fill(
        'replacement-test-password'
    );

    // Cancel the workspace replacement confirmation.
    page.once('dialog', dialog => dialog.dismiss());

    await page.locator('#startSubmit').click();

    await expect(
        page.locator('#startError')
    ).toContainText('Cancelled');

    await expect(
        page.locator('main')
    ).toBeHidden();

    await expect(
        page.locator('#startSubmit')
    ).toBeEnabled();

    const result = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),
        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        ),
        archives: Object.keys(localStorage).filter(
            key => key.startsWith(
                'habit-grid-unified-v2-archive-'
            )
        )
    }));

    expect(result.workspace)
        .toBe(previous.workspace);

    expect(result.snapshots)
        .toBe(previous.snapshots);

    expect(result.archives).toHaveLength(0);

    // Confirm that the user can return to local unlock.
    await page.locator('#startMode').selectOption('local');

    await expect(
        page.locator('#startSubmit')
    ).toHaveText('Unlock workspace');
});
test('successful replacement archives and clears previous active snapshots', async ({ page }) => {
    await create(page);

    // Create a snapshot using the application interface.
    await page.locator('#makeSnapshot').evaluate(
        element => element.click()
    );

    await expect(
        page.locator('#backupStatus')
    ).toContainText('Snapshot saved');

    const previous = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),
        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        )
    }));

    expect(previous.workspace).not.toBeNull();
    expect(previous.snapshots).not.toBeNull();

    await page.reload();

    await page.locator('#startMode').selectOption('new');

    await page.locator('#startPass').fill(
        'replacement-test-password'
    );

    await page.locator('#startConfirm').fill(
        'replacement-test-password'
    );

    page.once('dialog', dialog => dialog.accept());

    await page.locator('#startSubmit').click();

    await ready(page);

    const result = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),

        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        ),

        archives: Object.keys(localStorage)
            .filter(key => key.startsWith(
                'habit-grid-unified-v2-archive-'
            ))
            .map(key => JSON.parse(
                localStorage.getItem(key)
            ))
    }));

    // The replacement workspace must be persisted.
    expect(result.workspace).not.toBeNull();

    expect(result.workspace)
        .not.toBe(previous.workspace);

    // The previous encrypted records must be archived.
    expect(result.archives).toHaveLength(1);

    expect(result.archives[0].workspace)
        .toBe(previous.workspace);

    expect(result.archives[0].snapshots)
        .toBe(previous.snapshots);

    // The previous snapshot record must no longer be active.
    expect(result.snapshots)
        .not.toBe(previous.snapshots);
});
test('snapshot decryption failure preserves existing encrypted records', async ({ page }) => {
    await create(page);

    // Create a real encrypted snapshot.
    await page.locator('#makeSnapshot').evaluate(
        element => element.click()
    );

    await expect(
        page.locator('#backupStatus')
    ).toContainText('Snapshot saved');

    const previous = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),
        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        )
    }));

    expect(previous.workspace).not.toBeNull();
    expect(previous.snapshots).not.toBeNull();

    // Deliberately corrupt the snapshot ciphertext.
    const corrupted = await page.evaluate(() => {
        const key = 'habit-grid-unified-v2-snapshots';

        const record = JSON.parse(
            localStorage.getItem(key)
        );

        const ciphertext = record.ciphertext;

        record.ciphertext =
            (ciphertext[0] === 'A' ? 'B' : 'A') +
            ciphertext.slice(1);

        const damaged = JSON.stringify(record);

        localStorage.setItem(key, damaged);

        return damaged;
    });

    expect(corrupted).not.toBe(previous.snapshots);

    await page.reload();

    await page.locator('#startMode').selectOption('local');

    // Use the same test passphrase as create(page).
    await page.locator('#startPass').fill(PASS);

    await page.locator('#startSubmit').click();

    await expect(
        page.locator('#startError')
    ).toContainText(
        'Unable to load encrypted snapshots',
        { timeout: 15000 }
    );

    await expect(
        page.locator('main')
    ).toBeHidden();

    await expect(
        page.locator('#startSubmit')
    ).toBeEnabled();

    const result = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),

        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        )
    }));

    // Neither record should have been overwritten.
    expect(result.workspace)
        .toBe(previous.workspace);

    expect(result.snapshots)
        .toBe(corrupted);
});
test('normal workspace unlock preserves existing encrypted snapshots', async ({ page }) => {
    await create(page);

    // Create an encrypted snapshot.
    await page.locator('#makeSnapshot').evaluate(
        element => element.click()
    );

    await expect(
        page.locator('#backupStatus')
    ).toContainText('Snapshot saved');

    const previous = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),

        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        )
    }));

    expect(previous.workspace).not.toBeNull();
    expect(previous.snapshots).not.toBeNull();

    // Reload and unlock the existing workspace.
    await page.reload();

    await page.locator('#startMode').selectOption('local');

    await page.locator('#startPass').fill(PASS);

    await page.locator('#startSubmit').click();

    await ready(page);

    const result = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),

        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        ),

        archives: Object.keys(localStorage).filter(
            key => key.startsWith(
                'habit-grid-unified-v2-archive-'
            )
        )
    }));

    // The active workspace must remain available.
    expect(result.workspace).not.toBeNull();

    // Existing encrypted snapshots must remain unchanged.
    expect(result.snapshots)
        .toBe(previous.snapshots);

    // Normal authentication must not create an archive.
    expect(result.archives).toHaveLength(0);

    await expect(
        page.locator('main')
    ).toBeVisible();
});
test('invalid imported workspace preserves original encrypted records', async ({ page }) => {
    await create(page);

    // Create an existing encrypted snapshot.
    await page.locator('#makeSnapshot').evaluate(
        element => element.click()
    );

    await expect(
        page.locator('#backupStatus')
    ).toContainText('Snapshot saved');

    const previous = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),

        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        )
    }));

    expect(previous.workspace).not.toBeNull();
    expect(previous.snapshots).not.toBeNull();

    // Generate a correctly encrypted but structurally
    // invalid workspace using synthetic test data.
    const invalidWorkspace = await page.evaluate(async pass => {
        const encoder = new TextEncoder();

        const b64 = bytes =>
            btoa(String.fromCharCode(...new Uint8Array(bytes)));

        const salt = crypto.getRandomValues(
            new Uint8Array(16)
        );

        const base = await crypto.subtle.importKey(
            'raw',
            encoder.encode(pass),
            'PBKDF2',
            false,
            ['deriveKey']
        );

        const wrapper = await crypto.subtle.deriveKey(
            {
                name: 'PBKDF2',
                salt,
                iterations: 600000,
                hash: 'SHA-256'
            },
            base,
            {
                name: 'AES-GCM',
                length: 256
            },
            false,
            ['encrypt', 'decrypt']
        );

        const key = await crypto.subtle.generateKey(
            {
                name: 'AES-GCM',
                length: 256
            },
            true,
            ['encrypt', 'decrypt']
        );

        const wrapIV = crypto.getRandomValues(
            new Uint8Array(12)
        );

        const rawKey = await crypto.subtle.exportKey(
            'raw',
            key
        );

        let wrapped;

        try {
            wrapped = await crypto.subtle.encrypt(
                {
                    name: 'AES-GCM',
                    iv: wrapIV,
                    additionalData: encoder.encode(
                        'HG-PASSWORD-v2'
                    )
                },
                wrapper,
                rawKey
            );
        } finally {
            new Uint8Array(rawKey).fill(0);
        }

        const iv = crypto.getRandomValues(
            new Uint8Array(12)
        );

        const ciphertext = await crypto.subtle.encrypt(
            {
                name: 'AES-GCM',
                iv,
                additionalData: encoder.encode(
                    'HABIT-GRID-LIVE-v2'
                )
            },
            key,
            encoder.encode(JSON.stringify({
                version: 999,
                invalid: true
            }))
        );

        return JSON.stringify({
            format: 'habit-grid-unified',
            version: 2,
            iterations: 600000,
            salt: b64(salt),

            password: {
                iv: b64(wrapIV),
                wrapped: b64(wrapped)
            },

            iv: b64(iv),
            ciphertext: b64(ciphertext)
        });

    }, PASS);

    await page.reload();

    await page.locator('#startMode').selectOption('file');

    await page.locator('#startData').setInputFiles({
        name: 'invalid-workspace.json',
        mimeType: 'application/json',
        buffer: Buffer.from(invalidWorkspace)
    });

    await page.locator('#startPass').fill(PASS);

    page.once('dialog', dialog => dialog.accept());

    await page.locator('#startSubmit').click();

    // Wait for preservation to occur before inspecting
    // the result of application initialization.
    await expect.poll(async () => {
        return page.evaluate(() =>
            Object.keys(localStorage).filter(
                key => key.startsWith(
                    'habit-grid-unified-v2-archive-'
                )
            ).length
        );
    }).toBe(1);

    await expect(
        page.locator('main')
    ).toBeHidden();

    const result = await page.evaluate(() => ({
        workspace: localStorage.getItem(
            'habit-grid-unified-v2'
        ),

        snapshots: localStorage.getItem(
            'habit-grid-unified-v2-snapshots'
        )
    }));

    expect(result.workspace)
        .toBe(previous.workspace);

    expect(result.snapshots)
        .toBe(previous.snapshots);
});
test('preserved workspace can be downloaded directly from the unlock screen', async ({page}) => {
  await create(page);
  const original = await saved(page);
  await page.reload();
  await page.locator('#startMode').selectOption('new');
  await page.locator('#startPass').fill(PASS);
  await page.locator('#startConfirm').fill(PASS);
  page.once('dialog', d => d.accept());
  await page.locator('#startSubmit').click();
  await ready(page);
  await page.reload();
  await page.getByText('Preserved encrypted workspaces', {exact:true}).click();
  const pending = page.waitForEvent('download');
  await page.locator('#startArchives').getByRole('button',{name:'Download workspace',exact:true}).first().click();
  const downloaded = await pending;
  expect(await fs.readFile(await downloaded.path(),'utf8')).toBe(original);
});

test('independent encrypted import requests its passphrase', async ({page, browser}) => {
  await create(page);
  const context = await browser.newContext({acceptDownloads:true, timezoneId:'UTC'});
  try {
    const source = await context.newPage();
    await create(source);
    await source.locator('#nav-settings').click();
    await source.locator('#theme').selectOption('purple');
    await expect(source.locator('html')).toHaveAttribute('data-theme','purple');
    await expect.poll(async()=>JSON.parse(await saved(source)).ciphertext).toBeTruthy();
    const raw = await saved(source);
    await page.locator('#nav-settings').click();
    page.once('dialog', d=>d.accept());
    await page.locator('#file').setInputFiles({name:'independent.json',mimeType:'application/json',buffer:Buffer.from(raw)});
    const prompt = page.getByRole('dialog').filter({hasText:'Unlock selected workspace'});
    await expect(prompt).toBeVisible();
    await prompt.locator('input').fill(PASS);
    await prompt.getByRole('button',{name:'Unlock file'}).click();
    await expect(prompt).toBeHidden();
    await expect.poll(async()=>JSON.parse(await saved(page)).salt).toBe(JSON.parse(raw).salt);
  } finally { await context.close(); }
});

test('interrupted cleanup after replacement recovers on next unlock', async ({page}) => {
  await create(page);
  await page.locator('#makeSnapshot').evaluate(e=>e.click());
  await expect(page.locator('#backupStatus')).toContainText('Snapshot saved');
  const previous = await page.evaluate(() => ({
    workspace:localStorage.getItem('habit-grid-unified-v2'),
    snapshots:localStorage.getItem('habit-grid-unified-v2-snapshots')
  }));
  expect(previous.snapshots).not.toBeNull();
  await page.addInitScript(() => {
    const remove=Storage.prototype.removeItem;
    Storage.prototype.removeItem=function(key){
      if(key==='habit-grid-unified-v2-snapshots'&&!sessionStorage.getItem('synthetic-cleanup-failed')){
        sessionStorage.setItem('synthetic-cleanup-failed','1');
        throw new DOMException('Synthetic cleanup interruption','QuotaExceededError');
      }
      return remove.call(this,key);
    };
  });
  await page.reload();
  await page.locator('#startMode').selectOption('new');
  const next='synthetic-replacement-passphrase';
  await page.locator('#startPass').fill(next);
  await page.locator('#startConfirm').fill(next);
  page.once('dialog',d=>d.accept());
  await page.locator('#startSubmit').click();
  await expect(page.locator('#storageStatus')).toContainText('cleanup pending');
  await expect(page.locator('main')).toBeHidden();
  const interrupted=await page.evaluate(()=>({
    workspace:localStorage.getItem('habit-grid-unified-v2'),
    snapshots:localStorage.getItem('habit-grid-unified-v2-snapshots'),
    marker:localStorage.getItem('habit-grid-unified-v2-transition-v1')
  }));
  expect(interrupted.workspace).not.toBe(previous.workspace);
  expect(interrupted.snapshots).toBe(previous.snapshots);
  expect(interrupted.marker).not.toBeNull();
  page.once('dialog',d=>d.accept());
  await page.reload();
  await unlock(page,next);
  const recovered=await page.evaluate(()=>({
    marker:localStorage.getItem('habit-grid-unified-v2-transition-v1'),
    snapshots:localStorage.getItem('habit-grid-unified-v2-snapshots'),
    archives:Object.keys(localStorage).filter(key=>key.startsWith('habit-grid-unified-v2-archive-')).map(key=>JSON.parse(localStorage.getItem(key)))
  }));
  expect(recovered.marker).toBeNull();
  expect(recovered.snapshots).not.toBe(previous.snapshots);
  expect(recovered.archives.some(a=>a.workspace===previous.workspace&&a.snapshots===previous.snapshots)).toBe(true);
});

test('failed primary write is rolled back on original workspace unlock', async ({page}) => {
  await create(page);
  await page.locator('#makeSnapshot').evaluate(e=>e.click());
  await expect(page.locator('#backupStatus')).toContainText('Snapshot saved');
  const previous = await page.evaluate(() => ({
    workspace:localStorage.getItem('habit-grid-unified-v2'),
    snapshots:localStorage.getItem('habit-grid-unified-v2-snapshots')
  }));
  await page.addInitScript(() => {
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==='habit-grid-unified-v2'&&!sessionStorage.getItem('synthetic-primary-failed')){
        sessionStorage.setItem('synthetic-primary-failed','1');
        throw new DOMException('Synthetic primary interruption','QuotaExceededError');
      }
      return set.call(this,key,value);
    };
  });
  await page.reload();
  await page.locator('#startMode').selectOption('new');
  await page.locator('#startPass').fill('synthetic-replacement-passphrase');
  await page.locator('#startConfirm').fill('synthetic-replacement-passphrase');
  page.once('dialog',d=>d.accept());
  await page.locator('#startSubmit').click();
  await expect(page.locator('#storageStatus')).toContainText('Synthetic primary interruption');
  expect(await saved(page)).toBe(previous.workspace);
  expect(await page.evaluate(()=>localStorage.getItem('habit-grid-unified-v2-transition-v1'))).not.toBeNull();
  page.once('dialog',d=>d.accept());
  await page.reload();
  await unlock(page);
  expect(await page.evaluate(()=>localStorage.getItem('habit-grid-unified-v2-transition-v1'))).toBeNull();
  expect(await page.evaluate(()=>localStorage.getItem('habit-grid-unified-v2-snapshots'))).toBe(previous.snapshots);
});
