const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.resolve(__dirname, '../../src/js/storage/snapshots.js'), 'utf8');

function harness() {
    const nodes = new Map();

    const $ = id => {
        if (!nodes.has(id)) {
            nodes.set(id, {
                textContent: '',
                append() {},
                replaceChildren() {}
            });
        }

        return nodes.get(id);
    };

    const writes = [];
    const storage = new Map();

    let write = async () => true;
    let raw = JSON.stringify({synthetic: true});

    const context = vm.createContext({
        $,
        el: () => ({append() {}}),
        btn: () => ({}),

        liveMode: true,
        liveSnaps: [],
        liveKeyName: 'test-workspace',
        workspaceLocking: false,
        workspaceLinking: false,

        snapshot: () => raw,
        valid: x => x?.synthetic === true,

        confirm: () => true,

        localStorage: {
            getItem: k => storage.get(k) ?? null,
            setItem: (k, v) => storage.set(k, v),
            removeItem: k => storage.delete(k)
        },

        queueLive: async (value, key) => {
            writes.push({value, key});

            const ok = await write(value, key);

            if (ok) storage.set(key, value);

            return ok;
        }
    });

    vm.runInContext(source, context, {
        filename: 'snapshots.js'
    });

    return {
        context,
        writes,
        storage,
        $,

        setWrite: fn => {write = fn;},
        setRaw: v => {raw = v;},

        take: reason => context.takeSnapshot(reason),
        clear: () => $('clearSnapshots').onclick(),
        checkpoint: () => context.checkpointBeforeReplace(),

        reasons: () => Array.from(
            context.getSnapshots(),
            x => x.reason
        )
    };
}
function deferred() { let resolve; const promise=new Promise(r=>{resolve=r;}); return {promise,resolve}; }
const tick = () => new Promise(resolve=>setImmediate(resolve));
const key = 'test-workspace-snapshots';

test('snapshot reports success only after storage completes', async()=>{
    const h=harness(), gate=deferred(); h.setWrite(()=>gate.promise);
    const pending=h.take('A'); await tick();
    assert.equal(h.writes.length,1); assert.deepEqual(h.reasons(),[]);
    assert.doesNotMatch(h.$('backupStatus').textContent,/Snapshot saved/);
    gate.resolve(true); assert.equal(await pending,true);
    assert.deepEqual(h.reasons(),['A']); assert.match(h.$('backupStatus').textContent,/Snapshot saved/);
});
test('failed snapshot preserves previous list and stored record', async()=>{
    const h=harness(); await h.take('A'); const prior=h.storage.get(key);
    h.setWrite(async()=>false); assert.equal(await h.take('B'),false);
    assert.deepEqual(h.reasons(),['A']); assert.equal(h.storage.get(key),prior);
    assert.match(h.$('backupStatus').textContent,/Snapshot failed/);
});
test('checkpoint rejects if snapshot storage fails', async()=>{
    const h=harness(); h.setWrite(async()=>false);
    await assert.rejects(h.checkpoint(),/Replacement cancelled/);
});
test('overlapping creations retain both entries in order', async()=>{
    const h=harness(), gate=deferred(); h.setWrite(()=>gate.promise);
    const a=h.take('A'), b=h.take('B'); await tick(); assert.equal(h.writes.length,1);
    gate.resolve(true); assert.deepEqual(await Promise.all([a,b]),[true,true]);
    assert.deepEqual(h.reasons(),['B','A']);
    assert.deepEqual(JSON.parse(h.storage.get(key)).map(x=>x.reason),['B','A']);
});
test('deletion waits behind creation', async()=>{
    const h=harness(), gate=deferred(); h.setWrite(()=>gate.promise);
    const a=h.take('A'), b=h.clear(); await tick(); assert.equal(h.writes.length,1);
    gate.resolve(true); await Promise.all([a,b]); assert.deepEqual(h.reasons(),[]);
    assert.equal(h.storage.get(key),'[]');
});
test('failed deletion preserves snapshots', async()=>{
    const h=harness(); await h.take('A'); const prior=h.storage.get(key);
    h.setWrite(async()=>false); await h.clear();
    assert.deepEqual(h.reasons(),['A']); assert.equal(h.storage.get(key),prior);
    assert.match(h.$('backupStatus').textContent,/Snapshot deletion failed/);
});
test('retention keeps seven newest snapshots', async()=>{
    const h=harness(); for(let i=0;i<9;i++) assert.equal(await h.take(String(i)),true);
    assert.deepEqual(h.reasons(),['8','7','6','5','4','3','2']);
});
test('queue recovers after rejected storage operation', async()=>{
    const h=harness(); h.setWrite(async()=>{throw Error('synthetic failure');});
    assert.equal(await h.take('A'),false); h.setWrite(async()=>true);
    assert.equal(await h.take('B'),true); assert.deepEqual(h.reasons(),['B']);
});
test('invalid snapshot data is rejected without storage write', async()=>{
    const h=harness(); h.setRaw('{}'); assert.equal(await h.take('invalid'),false);
    assert.equal(h.writes.length,0);
});

test('automatic snapshot requests are coalesced', async () => {
    const h = harness();
    const gate = deferred();

    h.setWrite(() => gate.promise);

    const first = h.context.autoSnapshot();

    await tick();

    h.context.autoSnapshot();
    h.context.autoSnapshot();

    assert.equal(h.writes.length, 1);

    gate.resolve(true);
    await first;

    assert.deepEqual(
        h.reasons(),
        ['Automatic daily']
    );

    assert.equal(h.writes.length, 1);
});

test('automatic snapshot skips recent snapshots', async () => {
    const h = harness();

    await h.take('Manual');

    await h.context.autoSnapshot();

    assert.equal(h.writes.length, 1);
    assert.deepEqual(h.reasons(), ['Manual']);
});

test('manual snapshot rejected during workspace locking', async () => {
    const h = harness();

    h.context.workspaceLocking = true;

    assert.equal(await h.take('Manual'), false);
    assert.equal(h.writes.length, 0);
    assert.deepEqual(h.reasons(), []);
});

test('automatic snapshot skipped during workspace locking', async () => {
    const h = harness();

    h.context.workspaceLocking = true;

    await h.context.autoSnapshot();

    assert.equal(h.writes.length, 0);
    assert.deepEqual(h.reasons(), []);
});

test('snapshot deletion blocked during workspace locking', async () => {
    const h = harness();

    await h.take('Existing snapshot');

    const prior = h.storage.get(key);

    h.context.workspaceLocking = true;

    await h.clear();

    assert.equal(h.writes.length, 1);
    assert.equal(h.storage.get(key), prior);
    assert.deepEqual(h.reasons(), ['Existing snapshot']);
});

test('internal checkpoint allowed during workspace locking', async () => {
    const h = harness();

    h.context.workspaceLocking = true;

    await h.checkpoint();

    assert.equal(h.writes.length, 1);
    assert.deepEqual(h.reasons(), ['Before replacement']);
});

// Allow pending operations to finish
test('pending snapshots complete during workspace locking', async () => {
    const h = harness();
    const gate = deferred();

    h.setWrite(() => gate.promise);

    const first = h.take('Pending snapshot');
    const second = h.take('Queued snapshot');

    await tick();

    h.context.workspaceLocking = true;

    assert.equal(await h.take('Rejected snapshot'), false);

    gate.resolve(true);

    assert.deepEqual(
        await Promise.all([first, second]),
        [true, true]
    );

    assert.equal(h.writes.length, 2);
    assert.deepEqual(h.reasons(), [
        'Queued snapshot',
        'Pending snapshot'
    ]);
});

// Resume snapshot operations after cancelled locking
test('snapshot operations resume after cancelled lock', async () => {
    const h = harness();

    h.context.workspaceLocking = true;

    assert.equal(await h.take('Blocked'), false);
    assert.equal(h.writes.length, 0);

    h.context.workspaceLocking = false;

    assert.equal(await h.take('Allowed'), true);
    assert.equal(h.writes.length, 1);
    assert.deepEqual(h.reasons(), ['Allowed']);
});
test('manual snapshot rejected during workspace linking', async () => {
    const h = harness();

    h.context.workspaceLinking = true;

    assert.equal(await h.take('Manual'), false);
    assert.equal(h.writes.length, 0);
    assert.deepEqual(h.reasons(), []);
});

test('automatic snapshot skipped during workspace linking', async () => {
    const h = harness();

    h.context.workspaceLinking = true;

    await h.context.autoSnapshot();

    assert.equal(h.writes.length, 0);
    assert.deepEqual(h.reasons(), []);
});

test('snapshot deletion blocked during workspace linking', async () => {
    const h = harness();

    await h.take('Existing snapshot');

    const prior = h.storage.get(key);

    h.context.workspaceLinking = true;

    await h.clear();

    assert.equal(h.writes.length, 1);
    assert.equal(h.storage.get(key), prior);
    assert.deepEqual(h.reasons(), ['Existing snapshot']);
});

test('internal checkpoint allowed during workspace linking', async () => {
    const h = harness();

    h.context.workspaceLinking = true;

    await h.checkpoint();

    assert.equal(h.writes.length, 1);
    assert.deepEqual(h.reasons(), ['Before replacement']);
});

test('snapshot operations resume after workspace linking', async () => {
    const h = harness();

    h.context.workspaceLinking = true;

    assert.equal(await h.take('Blocked'), false);

    h.context.workspaceLinking = false;

    assert.equal(await h.take('Allowed'), true);
    assert.equal(h.writes.length, 1);
    assert.deepEqual(h.reasons(), ['Allowed']);
});