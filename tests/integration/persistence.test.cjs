const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');
const root = path.resolve(__dirname,'../..');
const source = p => fs.readFileSync(path.join(root,'src/js',p),'utf8');
function line(p,prefix){const a=source(p).split(/\r?\n/).filter(x=>x.startsWith(prefix));assert.equal(a.length,1,`Source boundary: ${prefix}`);return a[0]}
async function harness(){
 const nodes = new Map();
const storage = new Map();

let fail = false;
let failStorageKey = null;
let failStoragePrefix = null;
let confirmation = true;
 const $=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',hidden:false});return nodes.get(id)};
 const main={inert:false};
 const c=vm.createContext({crypto:webcrypto,TextEncoder,TextDecoder,btoa,atob,Uint8Array,Date,JSON,Map,Promise,console,$,localStorage: {
    setItem(k, v) {
        if (
    fail ||
    k === failStorageKey ||
    (
        failStoragePrefix !== null &&
        k.startsWith(failStoragePrefix)
    )
) {
    throw Error('quota');
}

        storage.set(k, v);
    },

    getItem: k => storage.get(k) ?? null,

    removeItem: k => storage.delete(k)
},document:{getElementById:$,querySelector:()=>main},window: {
    addEventListener() {},
    showOpenFilePicker: true,
    showSaveFilePicker: true
},

showOpenFilePicker: async () => {
    if (!c.mockPickerHandle) {
        throw Error('No simulated file selected');
    }

    return [c.mockPickerHandle];
},

showSaveFilePicker: async () => {
    if (!c.mockPickerHandle) {
        throw Error('No simulated file selected');
    }

    return c.mockPickerHandle;
},setInterval(){},setTimeout(){return 1},clearTimeout(){},location:{reload(){c.reloaded++}},reloaded:0,messages:[],toast:s=>c.messages.push(s),confirm: () => confirmation});
 const run=s=>vm.runInContext(s,c);
 run(source('security/workspace-crypto.js'));
 run("const livePass = 'synthetic-test-passphrase'; requestWorkspacePassphrase = async () => livePass;");
 run(`let data={extras:{unifiedJournal:{}},marker:'initial'}, vaultKey=true,vaultEntries={},journalEditDate='2026-12-13',journalDirty=false,vaultWorking=false; let checkpoints=[],renders=0; const ensureExtras=()=>data.extras; const clearLegacy=()=>{}; const updateWords=()=>{};const renderArchive=()=>{};const valid=x=>!!x&&typeof x.marker==='string';const checkpointBeforeReplace=()=>checkpoints.push(snapshot());const lockJournal=()=>{};const adoptCalendar=()=>{};const normalizeCalendar=()=>{};const localSave=()=>queueLive(JSON.stringify(data));const render=()=>renders++;const save=()=>{localSave();changed()};`);
 // Execute real transaction helpers against a minimal synthetic calendar.
 const state = source('core/state-and-habit-metrics.js');
 const first = state.indexOf('function prepareWorkspaceReplacement(');
 const last = state.indexOf('function validUnsafe(', first);
 assert.ok(first >= 0 && last > first);
 run(`const keys=['2026-12'],months=[new Date(2026,11,1)]; let current=0,selectedDate='2026-12-13',reviewDate='2026-12-13'; const calendarKeys=()=>keys.slice();`);
 const calendar = source('ui/calendar-and-commands.js');
 run(calendar.slice(calendar.indexOf('function prepareCalendarSelection('),calendar.indexOf('function normalizeCalendar(')));
 run(state.slice(first,last));
 run(source('storage/sync.js'));
 for(const prefix of ['function nonempty(','function editorEntry(','async function persistJournal(','let journalTimer,','async function flushJournal(','function scheduleJournal('])run(line('modules/journal.js',prefix));
 const controlsSource = source('security/workspace-controls.js');
const start = controlsSource.indexOf('let workspaceLocking =');
const end = controlsSource.indexOf('const livePanel=');

assert.ok(start >= 0, 'Missing workspace locking declaration');
assert.ok(end > start, 'Missing workspace controls boundary');

run('let snapshotQueue = Promise.resolve();');
run(controlsSource.slice(start, end));
 await run(`
    (async () => {

        liveCryptoKey = await crypto.subtle.generateKey(
            {
                name: 'AES-GCM',
                length: 256
            },
            true,
            ['encrypt', 'decrypt']
        );

        liveMeta = await passwordMeta(
            liveCryptoKey,
            livePass
        );

        await localSave();
    })()
`);
 return {
    run,
    $,
    storage,
    main,
    c,

    setFail: v => fail = v,

    setFailStorageKey: v => {
        failStorageKey = v;
    },

    setFailStoragePrefix: v => {
    failStoragePrefix = v;
    },

    setConfirmation: v => {
        confirmation = v;
    },async independentDisk(marker) {
    c.incomingMarker = marker;

    return run(`
        (async () => {
            const incomingKey =
                await crypto.subtle.generateKey(
                    {
                        name: 'AES-GCM',
                        length: 256
                    },
                    true,
                    ['encrypt', 'decrypt']
                );

            const incomingMeta = await passwordMeta(
                incomingKey,
                livePass
            );

            return sealLive(
                JSON.stringify({
                    extras: {
                        unifiedJournal: {}
                    },
                    marker: incomingMarker
                }),
                incomingKey,
                incomingMeta
            );
        })()
    `);
},selectFile(raw) {
    c.mockPickerHandle = {
        name: 'incoming-workspace.json',

        requestPermission: async () => 'granted',

        queryPermission: async () => 'granted',

        getFile: async () => ({
            text: async () => raw,
            size: raw.length
        })
    };
},async plain(){return JSON.parse(await run(`decryptLive(parseLive(localStorage.getItem(liveKeyName)),liveCryptoKey)`))},async disk(marker){return run(`sealLive(JSON.stringify({extras:{unifiedJournal:{}},marker:${JSON.stringify(marker)}}))`)},async link(marker){let raw=await this.disk(marker);let writes=0;let h={queryPermission:async()=> 'granted',getFile:async()=>({text:async()=>raw}),createWritable:async()=>({write:async v=>{raw=v;writes++},close:async()=>{}})};c.mockHandle=h;run(`handle=mockHandle;baseline=snapshot()`);return {get raw(){return raw},set raw(v){raw=v},get writes(){return writes}}}};
}
function draft(h,text){h.$('dailyJournal').value=text;h.$('journalCategory').value='Personal';h.run('journalDirty=true')}
const WORKSPACE_KEY = 'habit-grid-unified-v2';

const SNAPSHOT_KEY = WORKSPACE_KEY + '-snapshots';

const ARCHIVE_PREFIX = WORKSPACE_KEY + '-archive-';

function archives(h) {
    return Array.from(h.storage.entries())
        .filter(([key]) =>
            key.startsWith(ARCHIVE_PREFIX)
        )
        .map(([key, raw]) => ({
            key,
            ...JSON.parse(raw)
        }));
}

function assertLinkReleased(h) {
    assert.equal(h.run('busy'), false);
    assert.equal(h.run('workspaceLinking'), false);
    assert.equal(h.run('linkMeta'), null);
    assert.equal(h.main.inert, false);
}
function captureWorkspaceState(h) {
    return {
        key: h.run('liveCryptoKey'),
        metadata: h.run('JSON.stringify(liveMeta)'),
        data: h.run('snapshot()'),
        workspace: h.storage.get(WORKSPACE_KEY),
        snapshots: h.storage.get(SNAPSHOT_KEY),
        activeSnapshots: h.run('JSON.stringify(liveSnaps)'),
        handle: h.run('handle'),
        baseline: h.run('baseline'),
        epoch: h.run('epoch'),
        blocked: h.run('blocked')
    };
}

function deferred() {
    let resolve;
    let reject;

    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });

    return {
        promise,
        resolve,
        reject
    };
}

function assertWorkspaceUnchanged(h, previous) {
    assert.equal(
        h.run('liveCryptoKey'),
        previous.key
    );

    assert.equal(
        h.run('JSON.stringify(liveMeta)'),
        previous.metadata
    );

    assert.equal(
        h.run('snapshot()'),
        previous.data
    );

    assert.equal(
        h.storage.get(WORKSPACE_KEY),
        previous.workspace
    );

    assert.equal(
        h.storage.get(SNAPSHOT_KEY),
        previous.snapshots
    );

    assert.equal(
        h.run('JSON.stringify(liveSnaps)'),
        previous.activeSnapshots
    );

    assert.equal(
        h.run('handle'),
        previous.handle
    );

    assert.equal(
        h.run('baseline'),
        previous.baseline
    );

    assert.equal(
        h.run('epoch'),
        previous.epoch
    );

    assert.equal(
        h.run('blocked'),
        previous.blocked
    );
}
async function seedSnapshots(h) {
    const saved = await h.run(`
        (async () => {
            const snapshots = [{
                date: new Date().toISOString(),
                reason: 'Existing snapshot',
                raw: snapshot()
            }];

            const saved = await queueLive(
                JSON.stringify(snapshots),
                liveKeyName + '-snapshots'
            );

            if (saved) {
                liveSnaps = snapshots;
            }

            return saved;
        })()
    `);

    assert.equal(saved, true);

    return h.storage.get(SNAPSHOT_KEY);
}
test('journal flush persists encrypted draft',async()=>{let h=await harness();draft(h,'synthetic private note');assert.equal(await h.run('flushJournal()'),true);await h.run('liveQueue');assert.equal((await h.plain()).extras.unifiedJournal['2026-12-13'].journal,'synthetic private note');assert.equal(h.storage.get('habit-grid-unified-v2').includes('synthetic private note'),false)});
test('failed journal save retains draft and previous ciphertext',async()=>{let h=await harness();let old=h.storage.get('habit-grid-unified-v2');draft(h,'retry me');h.setFail(true);assert.equal(await h.run('flushJournal()'),false);assert.equal(h.run('journalDirty'),true);assert.equal(h.storage.get('habit-grid-unified-v2'),old);h.setFail(false);assert.equal(await h.run('flushJournal()'),true);assert.equal((await h.plain()).extras.unifiedJournal['2026-12-13'].journal,'retry me')});
test('workspace lock flushes before reload',async()=>{let h=await harness();draft(h,'save before lock');await h.run('lockWorkspace()');assert.equal(h.c.reloaded,1);assert.equal((await h.plain()).extras.unifiedJournal['2026-12-13'].journal,'save before lock')});
test('workspace lock delayed on storage failure',async()=>{let h=await harness();draft(h,'keep draft');h.setFail(true);await h.run('lockWorkspace()');assert.equal(h.c.reloaded,0);assert.equal(h.main.inert,false);assert.equal(h.run('journalDirty'),true)});
test('local-only change writes encrypted linked file',async()=>{let h=await harness();let d=await h.link('initial');h.run("data.marker='local'");await h.run('sync()');assert.equal(d.writes,1);h.c.raw=d.raw;assert.equal(JSON.parse(await h.run('decryptLive(parseLive(raw),liveCryptoKey)')).marker,'local')});
test('remote-only change refreshes local data and checkpoints',async()=>{let h=await harness();let d=await h.link('initial');d.raw=await h.disk('remote');await h.run('sync()');await h.run('liveQueue');assert.equal(h.run('data.marker'),'remote');assert.equal(h.run('checkpoints.length'),1);assert.equal(d.writes,0)});
test('divergent edits block sync without overwrite',async()=>{let h=await harness();let d=await h.link('initial');d.raw=await h.disk('remote');let old=d.raw;h.run("data.marker='local'");await h.run('sync()');assert.equal(h.run('blocked'),true);assert.equal(h.run('data.marker'),'local');assert.equal(d.raw,old);assert.equal(d.writes,0)});
test('remote refresh deferred while journal draft pending',async()=>{let h=await harness();let d=await h.link('initial');d.raw=await h.disk('remote');draft(h,'pending');await h.run('sync()');assert.equal(h.run('data.marker'),'initial');assert.equal(h.run('journalDirty'),true);assert.equal(d.writes,0)});
test('damaged linked file does not overwrite local or disk',async()=>{let h=await harness();let d=await h.link('initial');d.raw='not JSON';h.run("data.marker='local'");await h.run('sync()');assert.equal(h.run('data.marker'),'local');assert.equal(d.writes,0);assert.match(h.$('syncStatus').textContent,/Sync unavailable/)});
test('link activates independently encrypted workspace', async () => {
    const h = await harness();

    const oldKey = h.run('liveCryptoKey');

    const incoming = await h.independentDisk('incoming');

    h.selectFile(incoming);

    await h.run('link(false)');
    await h.run('liveQueue');

    assert.equal(h.run('data.marker'), 'incoming');

    assert.notEqual(
        h.run('liveCryptoKey'),
        oldKey
    );

    assert.equal(
        (await h.plain()).marker,
        'incoming'
    );

    assert.equal(
        h.run('handle.name'),
        'incoming-workspace.json'
    );

    assert.match(
        h.$('syncStatus').textContent,
        /Linked:/
    );

    assertLinkReleased(h);
});
test('archive storage failure prevents workspace key transition', async () => {
    const h = await harness();

    await seedSnapshots(h);
    await h.link('initial');

    const previous = captureWorkspaceState(h);

    const incoming = await h.independentDisk('incoming');

    h.selectFile(incoming);

    h.setFailStoragePrefix(ARCHIVE_PREFIX);

    await h.run('link(false)');
    await h.run('liveQueue');

    assertWorkspaceUnchanged(h, previous);

    assert.equal(archives(h).length, 0);

    assert.equal(
        (await h.plain()).marker,
        'initial'
    );

    assert.match(
        h.$('syncStatus').textContent,
        /Could not link:.*quota/
    );

    assertLinkReleased(h);
});
test('overlapping workspace linking operations are rejected', async () => {
    const h = await harness();

    const incoming = await h.independentDisk('incoming');

    h.selectFile(incoming);

    const gate = deferred();
    const entered = deferred();

    let permissionRequests = 0;

    h.c.mockPickerHandle.requestPermission = async () => {
        permissionRequests++;
        entered.resolve();

        await gate.promise;

        return 'granted';
    };

    const firstLink = h.run('link(false)');

    await entered.promise;

    try {
        assert.equal(h.run('busy'), true);
        assert.equal(h.run('workspaceLinking'), true);
        assert.equal(h.main.inert, true);

        // Attempt another link while the first is pending.
        await h.run('link(false)');

        assert.equal(permissionRequests, 1);
        assert.equal(archives(h).length, 0);

    } finally {
        gate.resolve();
        await firstLink;
    }

    await h.run('liveQueue');

    assert.equal(h.run('data.marker'), 'incoming');
    assert.equal(archives(h).length, 1);

    assertLinkReleased(h);
});

test('independent workspace link avoids redundant encrypted save', async () => {
    const h = await harness();

    const incoming = await h.independentDisk('incoming');

    h.selectFile(incoming);

    const originalSetItem = h.c.localStorage.setItem;

    let workspaceWrites = 0;

    h.c.localStorage.setItem = function (key, value) {
        if (key === WORKSPACE_KEY) {
            workspaceWrites++;
        }

        return originalSetItem.call(this, key, value);
    };

    await h.run('link(false)');
    await h.run('liveQueue');

    assert.equal(workspaceWrites, 1);

    assert.equal(
        (await h.plain()).marker,
        'incoming'
    );

    assert.equal(
        h.run('data.marker'),
        'incoming'
    );

    assert.equal(archives(h).length, 1);

    assert.match(
        h.$('syncStatus').textContent,
        /Linked:/
    );

    assertLinkReleased(h);
});

test('same-key workspace link persists incoming data', async () => {
    const h = await harness();

    const oldKey = h.run('liveCryptoKey');

    const incoming = await h.disk('incoming');

    h.selectFile(incoming);

    const originalSetItem = h.c.localStorage.setItem;

    let workspaceWrites = 0;

    h.c.localStorage.setItem = function (key, value) {
        if (key === WORKSPACE_KEY) {
            workspaceWrites++;
        }

        return originalSetItem.call(this, key, value);
    };

    await h.run('link(false)');
    await h.run('liveQueue');

    assert.equal(workspaceWrites, 1);

    assert.equal(
        h.run('liveCryptoKey'),
        oldKey
    );

    assert.equal(
        (await h.plain()).marker,
        'incoming'
    );

    assert.equal(
        h.run('data.marker'),
        'incoming'
    );

    assert.equal(archives(h).length, 0);

    assert.match(
        h.$('syncStatus').textContent,
        /Linked:/
    );

    assertLinkReleased(h);
});
test('remote refresh save failure retains original workspace', async () => {
    const h = await harness();

    const d = await h.link('initial');

    d.raw = await h.disk('remote');

    const previous = captureWorkspaceState(h);

    h.setFailStorageKey(WORKSPACE_KEY);

    await h.run('sync()');
    await h.run('liveQueue');

    assertWorkspaceUnchanged(h, previous);

    assert.equal(
        (await h.plain()).marker,
        'initial'
    );

    assert.equal(d.writes, 0);

    assert.equal(h.run('busy'), false);

    assert.match(
        h.$('syncStatus').textContent,
        /Remote workspace save failed/
    );
});
test('same-key link failure leaves original active and encrypted workspace', async () => {
    const h = await harness();
    await h.link('initial');
    h.selectFile(await h.disk('incoming'));
    const previous = captureWorkspaceState(h);
    h.setFailStorageKey(WORKSPACE_KEY);
    await h.run('link(false)');
    assertWorkspaceUnchanged(h, previous);
    assertLinkReleased(h);
});
test('different-key link failure preserves original credentials and files', async () => {
    const h = await harness();
    await seedSnapshots(h);
    await h.link('initial');
    h.selectFile(await h.independentDisk('incoming'));
    const previous = captureWorkspaceState(h);
    h.setFailStorageKey(WORKSPACE_KEY);
    await h.run('link(false)');
    assertWorkspaceUnchanged(h, previous);
    assert.equal(archives(h).length, 1);
    assertLinkReleased(h);
});
test('restore persistence failure retains original workspace and releases transition', async () => {
    const h = await harness();
    const previous = captureWorkspaceState(h);
    h.setFailStorageKey(WORKSPACE_KEY);
    await assert.rejects(h.run(`restoreWorkspace(JSON.stringify({marker:'restored',extras:{unifiedJournal:{}}}))`), /persistence failed/);
    assertWorkspaceUnchanged(h, previous);
    assertLinkReleased(h);
});
test('restore commits only after encrypted persistence', async () => {
    const h = await harness();
    await h.run(`restoreWorkspace(JSON.stringify({marker:'restored',extras:{unifiedJournal:{}}}))`);
    assert.equal(h.run('data.marker'),'restored');
    assert.equal((await h.plain()).marker,'restored');
    assert.equal(h.run('checkpoints.length'),1);
    assertLinkReleased(h);
});
test('restore rejects while a file is linked', async () => {
    const h = await harness();
    await h.link('initial');
    const previous = captureWorkspaceState(h);
    await assert.rejects(h.run(`restoreWorkspace(JSON.stringify({marker:'restored'}))`), /Disconnect/);
    assertWorkspaceUnchanged(h,previous);
});
test('remote file changes during checkpoint are not adopted', async () => {
    const h = await harness();
    const d = await h.link('initial');
    d.raw = await h.disk('remote');
    const next = await h.disk('newer');
    let calls = 0;
    h.c.mockHandle.getFile = async () => ({text: async () => ++calls === 1 ? d.raw : next});
    await h.run('sync()');
    assert.equal(h.run('data.marker'),'initial');
    assert.equal((await h.plain()).marker,'initial');
    assert.equal(d.writes,0);
    assertLinkReleased(h);
});

test('concurrent edit during replacement encryption cancels stale persistence', async () => {
    const h=await harness();
    const disk=await h.link('initial');
    disk.raw=await h.disk('remote');
    const entered=deferred(), gate=deferred();
    h.c.entered=entered.resolve;
    h.c.gate=gate.promise;
    h.run(`const originalSeal=sealLive;sealLive=async function(raw,...args){
        if(JSON.parse(raw).marker==='remote'){entered();await gate;}
        return originalSeal(raw,...args)
    }`);
    const pending=h.run('sync()');
    await entered.promise;
    try {
        h.run("data.marker='concurrent';save()");
    } finally {
        gate.resolve();
        await pending;
    }
    await h.run('liveQueue');
    assert.equal(h.run('data.marker'),'concurrent');
    assert.equal((await h.plain()).marker,'concurrent');
    assert.equal(disk.writes,0);
    assertLinkReleased(h);
});
test('remote refresh preserves an already inert main during workspace lock', async () => {
    const h=await harness();
    const disk=await h.link('initial');
    disk.raw=await h.disk('remote');
    h.main.inert=true;
    h.run('workspaceLocking=true');
    await h.run('sync()');
    assert.equal(h.main.inert,true);
    assert.equal(h.run('data.marker'),'remote');
    assert.equal(h.run('workspaceLinking'),false);
});

test('external change during writer acquisition aborts without overwriting', async () => {
    const h=await harness();
    const d=await h.link('initial');
    const changed=await h.disk('changed externally');
    let writes=0,aborts=0,closes=0;
    h.c.mockHandle.createWritable=async () => {
        d.raw=changed;
        return {write:async()=>writes++,close:async()=>closes++,abort:async()=>aborts++};
    };
    h.run("data.marker='local'");
    await h.run('sync()');
    assert.equal(writes,0);
    assert.equal(closes,0);
    assert.equal(aborts,1);
    assert.equal(d.raw,changed);
    assert.equal(h.run('blocked'),true);
});
test('failed local encrypted save prevents writing to the linked file', async () => {
    const h=await harness();
    const d=await h.link('initial');
    const original=d.raw;
    h.setFailStorageKey(WORKSPACE_KEY);
    h.run("data.marker='local'");
    await h.run('save()');
    await h.run('liveQueue');
    await h.run('sync()');
    assert.equal(d.writes,0);
    assert.equal(d.raw,original);
    assert.match(h.$('syncStatus').textContent,/Local encrypted save failed/);
});
