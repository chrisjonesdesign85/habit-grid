const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const source = fs.readFileSync(
    path.resolve(
        __dirname,
        '../../src/js/security/workspace-crypto.js'
    ),
    'utf8'
);

const workspaceKey = 'habit-grid-unified-v2';
const snapshotKey = workspaceKey + '-snapshots';
const archivePrefix = workspaceKey + '-archive-';

function harness() {
    const storage = new Map();

    let failWrite = false;
    let corruptArchive = false;

    const context = vm.createContext({
        crypto: webcrypto,
        TextEncoder,
        TextDecoder,
        Uint8Array,
        btoa,
        atob,

        localStorage: {
            getItem(key) {
                return storage.get(key) ?? null;
            },

            setItem(key, value) {
                if (failWrite) {
                    throw Error('Synthetic storage failure');
                }

                if (
                    corruptArchive &&
                    key.startsWith(archivePrefix)
                ) {
                    storage.set(key, 'corrupted');
                    return;
                }

                storage.set(key, String(value));
            },

            removeItem(key) {
                storage.delete(key);
            }
        }
    });

    vm.runInContext(source, context, {
        filename: 'workspace-crypto.js'
    });

    return {
        storage,

        preserve: () =>
            context.preserveWorkspaceBeforeReplace(),

        setFailWrite: value => {
            failWrite = value;
        },

        setCorruptArchive: value => {
            corruptArchive = value;
        },

        archives: () =>
            Array.from(storage.entries())
                .filter(([key]) =>
                    key.startsWith(archivePrefix)
                )
    };
}

test('preservation retains original encrypted workspace', () => {
    const h = harness();

    h.storage.set(workspaceKey, 'encrypted-workspace');

    assert.equal(h.preserve(), true);

    const archives = h.archives();

    assert.equal(archives.length, 1);

    const archive = JSON.parse(archives[0][1]);

    assert.equal(archive.version, 1);
    assert.equal(archive.workspace, 'encrypted-workspace');
    assert.equal(archive.snapshots, null);
    assert.ok(Number.isFinite(Date.parse(archive.created)));
});

test('preservation retains encrypted snapshots', () => {
    const h = harness();

    h.storage.set(workspaceKey, 'encrypted-workspace');
    h.storage.set(snapshotKey, 'encrypted-snapshots');

    assert.equal(h.preserve(), true);

    const archive = JSON.parse(h.archives()[0][1]);

    assert.equal(
        archive.snapshots,
        'encrypted-snapshots'
    );
});

test('preservation rejects failed archive writes', () => {
    const h = harness();

    h.storage.set(workspaceKey, 'encrypted-workspace');
    h.storage.set(snapshotKey, 'encrypted-snapshots');

    h.setFailWrite(true);

    assert.throws(
        () => h.preserve(),
        /Synthetic storage failure/
    );

    assert.equal(
        h.storage.get(workspaceKey),
        'encrypted-workspace'
    );

    assert.equal(
        h.storage.get(snapshotKey),
        'encrypted-snapshots'
    );

    assert.equal(h.archives().length, 0);
});

test('preservation detects corrupted archive writes', () => {
    const h = harness();

    h.storage.set(workspaceKey, 'encrypted-workspace');
    h.storage.set(snapshotKey, 'encrypted-snapshots');

    h.setCorruptArchive(true);

    assert.throws(
        () => h.preserve(),
        /Workspace archive verification failed/
    );

    assert.equal(
        h.storage.get(workspaceKey),
        'encrypted-workspace'
    );

    assert.equal(
        h.storage.get(snapshotKey),
        'encrypted-snapshots'
    );

    assert.equal(h.archives().length, 0);
});

test('preservation skips empty browser storage', () => {
    const h = harness();

    assert.equal(h.preserve(), true);
    assert.equal(h.archives().length, 0);
    assert.equal(h.storage.size, 0);
});

test('preservation generates unique archive identifiers', () => {
    const h = harness();

    h.storage.set(workspaceKey, 'encrypted-workspace');

    assert.equal(h.preserve(), true);
    assert.equal(h.preserve(), true);

    const archives = h.archives();

    assert.equal(archives.length, 2);
    assert.notEqual(archives[0][0], archives[1][0]);
});

test('preservation does not modify original records', () => {
    const h = harness();

    h.storage.set(workspaceKey, 'encrypted-workspace');
    h.storage.set(snapshotKey, 'encrypted-snapshots');
    h.storage.set('unrelated-setting', 'original-value');

    assert.equal(h.preserve(), true);

    assert.equal(
        h.storage.get(workspaceKey),
        'encrypted-workspace'
    );

    assert.equal(
        h.storage.get(snapshotKey),
        'encrypted-snapshots'
    );

    assert.equal(
        h.storage.get('unrelated-setting'),
        'original-value'
    );

    assert.equal(h.storage.size, 4);
});

test('preservation retains orphaned encrypted snapshots', () => {
    const h = harness();

    h.storage.set(snapshotKey, 'encrypted-snapshots');

    assert.equal(h.preserve(), true);

    const archives = h.archives();

    assert.equal(archives.length, 1);

    const archive = JSON.parse(archives[0][1]);

    assert.equal(archive.workspace, null);

    assert.equal(
        archive.snapshots,
        'encrypted-snapshots'
    );

    assert.equal(
        h.storage.get(snapshotKey),
        'encrypted-snapshots'
    );
});
