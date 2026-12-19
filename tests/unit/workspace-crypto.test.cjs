const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { webcrypto } = require('node:crypto');
const vm = require('node:vm');
const storage = new Map();
const status = {textContent: ''};
let failWrite = false;
const context = vm.createContext({crypto:webcrypto, TextEncoder, TextDecoder, Uint8Array, btoa, atob,
  localStorage:{setItem(k,v){if(failWrite) throw Error('Simulated storage failure');storage.set(k,v)},getItem(k){return storage.get(k)??null}},
  document:{getElementById(){return status}}});
const source = readFileSync(resolve(__dirname,'../../src/js/security/workspace-crypto.js'),'utf8');
const api = vm.runInContext(source + `\n({random,deriveLive,wrapLive,unwrapLive,passwordMeta,recoveryWrapper,recoveryBytes,parseLive,metadata,decryptLive,sealLive,openLive,queueLive,b64live,un64live,
  configure(key,meta){liveCryptoKey=key;liveMeta=meta}, state(){return {pending:livePending,failed:liveFailed,linkMeta}}, setRevision(value){liveStorageRevision=value}})`,context);
let key, meta, envelope, recovery, secret;
const pass='synthetic test passphrase only';
const plain=JSON.stringify({journal:'SYNTHETIC_PRIVATE_MARKER', habits:[1,2,3], unicode:'日本語 🌱'});
before(async()=>{
 key=await webcrypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
 secret=api.random(32);
 recovery=await api.wrapLive(key,await api.recoveryWrapper(secret),'HG-RECOVERY-v2');
 meta={...await api.passwordMeta(key,pass),recovery};
 api.configure(key,meta);
 envelope=api.parseLive(await api.sealLive(plain));
});
test('workspace round trip preserves exact Unicode text',async()=>assert.equal(await api.decryptLive(envelope,key),plain));
test('serialized workspace excludes synthetic plaintext',()=>assert.ok(!JSON.stringify(envelope).includes('SYNTHETIC_PRIVATE_MARKER')));
test('independent encryptions use distinct nonces and ciphertext',async()=>{const b=api.parseLive(await api.sealLive(plain));assert.notEqual(b.iv,envelope.iv);assert.notEqual(b.ciphertext,envelope.ciphertext)});
test('password unwrap restores access',async()=>{const k=await api.unwrapLive(envelope.password,await api.deriveLive(pass,api.un64live(envelope.salt)),'HG-PASSWORD-v2');assert.equal(await api.decryptLive(envelope,k),plain)});
test('wrong password is rejected',async()=>assert.rejects(async()=>api.unwrapLive(envelope.password,await api.deriveLive('wrong password',api.un64live(envelope.salt)),'HG-PASSWORD-v2')));
test('recovery key unwrap restores access',async()=>{const k=await api.unwrapLive(recovery,await api.recoveryWrapper(secret),'HG-RECOVERY-v2');assert.equal(await api.decryptLive(envelope,k),plain)});
test('wrong recovery key is rejected',async()=>assert.rejects(async()=>api.unwrapLive(recovery,await api.recoveryWrapper(api.random(32)),'HG-RECOVERY-v2')));
test('recovery key file formatting round trip',()=>{const text=Buffer.from(secret).toString('hex').match(/.{8}/g).join('-').toUpperCase()+'\n';assert.equal(Buffer.from(api.recoveryBytes(text)).toString('hex'),Buffer.from(secret).toString('hex'))});
test('invalid recovery key is rejected',()=>assert.throws(()=>api.recoveryBytes('not a key'),/Invalid recovery key/));
test('password reset preserves data and rejects old password on new envelope',async()=>{const k=await api.unwrapLive(recovery,await api.recoveryWrapper(secret),'HG-RECOVERY-v2');const next={...await api.passwordMeta(k,'new synthetic passphrase'),recovery};const o=api.parseLive(await api.sealLive(plain,k,next));const restored=await api.unwrapLive(o.password,await api.deriveLive('new synthetic passphrase',api.un64live(o.salt)),'HG-PASSWORD-v2');assert.equal(await api.decryptLive(o,restored),plain);await assert.rejects(async()=>api.unwrapLive(o.password,await api.deriveLive(pass,api.un64live(o.salt)),'HG-PASSWORD-v2'))});
test('damaged ciphertext fails authenticated decryption',async()=>{const bytes=api.un64live(envelope.ciphertext);bytes[0]^=1;await assert.rejects(()=>api.decryptLive({...envelope,ciphertext:api.b64live(bytes)},key))});
test('wrong wrapping context is rejected',async()=>assert.rejects(async()=>api.unwrapLive(recovery,await api.recoveryWrapper(secret),'HG-PASSWORD-v2')));
test('unsupported envelope version is rejected',()=>assert.throws(()=>api.parseLive(JSON.stringify({...envelope,version:999})),/Not a supported/));
test('invalid nonce size is rejected',()=>assert.throws(()=>api.parseLive(JSON.stringify({...envelope,iv:api.b64live(api.random(8))})),/Not a supported/));
test('queued storage writes encrypt content and preserve latest write',async()=>{const a=api.queueLive(plain),b=api.queueLive(plain+' latest');await Promise.all([a,b]);const raw=storage.get('habit-grid-unified-v2');assert.ok(!raw.includes('SYNTHETIC_PRIVATE_MARKER'));assert.equal(await api.decryptLive(api.parseLive(raw),key),plain+' latest');assert.equal(api.state().pending,0);assert.equal(api.state().failed,false)});
test('storage failure is flagged and subsequent successful save clears it',async()=>{const old=storage.get('habit-grid-unified-v2');failWrite=true;try{await api.queueLive(plain);assert.equal(api.state().failed,true);assert.equal(api.state().pending,0);assert.equal(storage.get('habit-grid-unified-v2'),old)}finally{failWrite=false}await api.queueLive(plain);assert.equal(api.state().failed,false)});

test('save queue returns true after successful storage', async () => {
    const result = await api.queueLive(plain);

    assert.equal(result, true);
});

test('save queue returns false after storage failure', async () => {
    failWrite = true;

    try {
        const result = await api.queueLive(plain);

        assert.equal(result, false);
    } finally {
        failWrite = false;
    }

    await api.queueLive(plain);
});
test('missing or malformed password wrapper is rejected before derivation', () => {
    for (const password of [null, {}, {iv:envelope.iv, wrapped:'x'}, {iv:envelope.iv, wrapped:'!'.repeat(64)}]) {
        assert.throws(() => api.parseLive(JSON.stringify({...envelope,password})), /Not a supported/);
    }
});
test('invalid recovery wrapper rejects rather than silently dropping recovery', () => {
    assert.throws(() => api.parseLive(JSON.stringify({...envelope,recovery:null})), /Not a supported/);
});
test('malformed or undersized ciphertext is rejected', () => {
    for (const ciphertext of ['', 'AAAA', '!'.repeat(24), 'A'.repeat(25)]) {
        assert.throws(() => api.parseLive(JSON.stringify({...envelope,ciphertext})), /Not a supported/);
    }
});
test('cross-workspace open requires explicit permission and correct supplied passphrase', async () => {
    const independentKey=await webcrypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
    const independentMeta=await api.passwordMeta(independentKey,pass);
    const raw=await api.sealLive(plain,independentKey,independentMeta);
    await assert.rejects(api.openLive(raw,pass,false), /security settings differ/);
    await assert.rejects(api.openLive(raw,'incorrect password',true));
    assert.equal(await api.openLive(raw,pass,true),plain);
    assert.equal(await api.decryptLive(envelope,key),plain);
});

test('stale browser revision refuses to overwrite another tab', async () => {
    const record = storage.get('habit-grid-unified-v2');
    const other = await api.sealLive('other tab content');
    storage.set('habit-grid-unified-v2', other);
    try {
        assert.equal(await api.queueLive(plain), false);
        assert.equal(storage.get('habit-grid-unified-v2'), other);
    } finally {
        storage.set('habit-grid-unified-v2',record);
        api.setRevision(record);
        await api.queueLive(plain);
    }
});
