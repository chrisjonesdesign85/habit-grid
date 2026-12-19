const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const source=fs.readFileSync(path.resolve(__dirname,'../../src/js/security/workspace-crypto.js'),'utf8');
const KEY='habit-grid-unified-v2', SNAP=KEY+'-snapshots', MARK=KEY+'-transition-v1';
const PASS='synthetic interruption passphrase';
async function harness() {
    const storage=new Map(), status={textContent:''};
    let failSet=null,failRemove=null;
    const context=vm.createContext({crypto:webcrypto,TextEncoder,TextDecoder,Uint8Array,btoa,atob,
        document:{getElementById:()=>status},
        localStorage:{
            getItem:key=>storage.get(key)??null,
            setItem(key,value){if(key===failSet)throw Error('Synthetic write failure');storage.set(key,value)},
            removeItem(key){if(key===failRemove)throw Error('Synthetic cleanup failure');storage.delete(key)}
        }
    });
    const run=code=>vm.runInContext(code,context);
    run(source);
    await run(`(async()=>{
        liveCryptoKey=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
        liveMeta=await passwordMeta(liveCryptoKey,'${PASS}');
        await queueLive(JSON.stringify({marker:'original'}));
        await queueLive(JSON.stringify([{date:'2026-12-19',reason:'original',raw:'{}'}]),liveKeyName+'-snapshots');
        const nextKey=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
        const nextMeta=await passwordMeta(nextKey,'${PASS}');
        globalThis.nextKey=nextKey;globalThis.nextMeta=nextMeta;
    })()`);
    const oldWorkspace=storage.get(KEY),oldSnapshots=storage.get(SNAP);
    const archiveKey=run('archiveWorkspaceBeforeReplace()');
    context.archiveKey=archiveKey;
    const write=()=>run("queueLive(JSON.stringify({marker:'replacement'}),liveKeyName,nextKey,nextMeta,null,archiveKey)");
    const recover=()=>run('reconcileWorkspaceTransition()');
    return {storage, status, run, write, recover, archiveKey, oldWorkspace, oldSnapshots,
        setFailSet:value=>failSet=value,setFailRemove:value=>failRemove=value,
        assertArchive(){assert.deepEqual(JSON.parse(storage.get(archiveKey)).workspace,oldWorkspace);
            assert.equal(JSON.parse(storage.get(archiveKey)).snapshots,oldSnapshots)}
    };
}
test('normal replacement commits primary and removes only archived snapshots and marker',async()=>{
    const h=await harness();
    assert.equal(await h.write(),true);
    assert.notEqual(h.storage.get(KEY),h.oldWorkspace);
    assert.equal(h.storage.has(SNAP),false);
    assert.equal(h.storage.has(MARK),false);
    h.assertArchive();
});
test('intent marker write failure retains original active records',async()=>{
    const h=await harness();h.setFailSet(MARK);
    assert.equal(await h.write(),false);
    assert.equal(h.storage.get(KEY),h.oldWorkspace);
    assert.equal(h.storage.get(SNAP),h.oldSnapshots);
    assert.equal(h.storage.has(MARK),false);
    h.assertArchive();
});
test('primary failure leaves recoverable intent; restart retains original records',async()=>{
    const h=await harness();h.setFailSet(KEY);
    assert.equal(await h.write(),false);
    assert.equal(h.storage.get(KEY),h.oldWorkspace);
    assert.equal(h.storage.get(SNAP),h.oldSnapshots);
    assert.ok(h.storage.has(MARK));
    h.setFailSet(null);
    assert.equal(await h.recover(),'aborted');
    assert.equal(h.storage.get(KEY),h.oldWorkspace);
    assert.equal(h.storage.get(SNAP),h.oldSnapshots);
    assert.equal(h.storage.has(MARK),false);
    h.assertArchive();
});
test('interruption after primary commit resumes cleanup without discarding the new workspace',async()=>{
    const h=await harness();h.setFailRemove(SNAP);
    assert.equal(await h.write(),true);
    const newWorkspace=h.storage.get(KEY);
    assert.notEqual(newWorkspace,h.oldWorkspace);
    assert.equal(h.storage.get(SNAP),h.oldSnapshots);
    assert.ok(h.storage.has(MARK));
    assert.match(h.status.textContent,/cleanup pending/);
    h.setFailRemove(null);
    assert.equal(await h.recover(),'committed');
    assert.equal(h.storage.get(KEY),newWorkspace);
    assert.equal(h.storage.has(SNAP),false);
    assert.equal(h.storage.has(MARK),false);
    assert.equal(await h.recover(),'none');
    h.assertArchive();
});
test('interruption after snapshot cleanup is idempotent',async()=>{
    const h=await harness();h.setFailRemove(MARK);
    assert.equal(await h.write(),true);
    const newWorkspace=h.storage.get(KEY);
    assert.equal(h.storage.has(SNAP),false);
    assert.ok(h.storage.has(MARK));
    h.setFailRemove(null);
    assert.equal(await h.recover(),'committed');
    assert.equal(h.storage.get(KEY),newWorkspace);
    assert.equal(h.storage.has(MARK),false);
    h.assertArchive();
});
test('unexpected later workspace stops recovery without deleting snapshots',async()=>{
    const h=await harness();h.setFailRemove(SNAP);
    assert.equal(await h.write(),true);
    h.setFailRemove(null);
    h.storage.set(KEY,'unexpected revision');
    await assert.rejects(h.recover(),/Unrecognized workspace/);
    assert.equal(h.storage.get(SNAP),h.oldSnapshots);
    assert.equal(h.storage.get(KEY),'unexpected revision');
    assert.ok(h.storage.has(MARK));
});
test('unexpected new snapshots are never deleted by recovery',async()=>{
    const h=await harness();h.setFailRemove(SNAP);
    assert.equal(await h.write(),true);
    h.setFailRemove(null);
    h.storage.set(SNAP,'newer snapshot collection');
    await assert.rejects(h.recover(),/Unexpected snapshots/);
    assert.equal(h.storage.get(SNAP),'newer snapshot collection');
    assert.ok(h.storage.has(MARK));
    h.assertArchive();
});
test('missing archive stops recovery without deleting active records',async()=>{
    const h=await harness();h.setFailRemove(SNAP);
    assert.equal(await h.write(),true);
    h.setFailRemove(null);
    h.storage.delete(h.archiveKey);
    const current=h.storage.get(KEY);
    await assert.rejects(h.recover(),/archive missing/);
    assert.equal(h.storage.get(KEY),current);
    assert.equal(h.storage.get(SNAP),h.oldSnapshots);
    assert.ok(h.storage.has(MARK));
});
test('stale archive cannot authorize a replacement',async()=>{
    const h=await harness();h.storage.set(SNAP,'changed before commit');
    assert.equal(await h.write(),false);
    assert.equal(h.storage.get(KEY),h.oldWorkspace);
    assert.equal(h.storage.get(SNAP),'changed before commit');
    assert.equal(h.storage.has(MARK),false);
});
test('normal save refuses to bypass ambiguous intent',async()=>{
    const h=await harness();h.setFailRemove(SNAP);
    assert.equal(await h.write(),true);
    h.setFailRemove(null);
    h.storage.set(SNAP,'newer snapshot collection');
    const current=h.storage.get(KEY);
    assert.equal(await h.run("queueLive('{}',liveKeyName,nextKey,nextMeta)"),false);
    assert.equal(h.storage.get(KEY),current);
    assert.equal(h.storage.get(SNAP),'newer snapshot collection');
    assert.ok(h.storage.has(MARK));
});
