const liveKeyName='habit-grid-unified-v2';
let liveMode=true,liveCryptoKey=null,liveQueue=Promise.resolve(),livePending=0,liveFailed=false,liveInitial=null,liveSnaps=[],liveMeta=null,linkMeta=null;
// Each unlocked page remembers the exact encrypted browser revision it opened.
// Cooperating tabs serialize storage writes with Web Locks when supported.
let liveStorageRevision;
function assertCurrentStorageRevision() {
    if (liveStorageRevision !== undefined &&
        localStorage.getItem(liveKeyName) !== liveStorageRevision) {
        throw Error('Another tab changed this workspace. Export your in-memory backup and reload.');
    }
}
async function withWorkspaceStorageLock(operation) {
    let entered = false;
    try {
        if (typeof navigator !== 'undefined' && navigator.locks?.request) {
            return await navigator.locks.request(liveKeyName, {mode:'exclusive'}, () => {
                entered = true;
                return operation();
            });
        }
    } catch (error) {
        // Some file:// contexts expose the API but disallow acquiring locks.
        // Never retry a callback that may already have changed storage.
        if (entered || !['SecurityError','NotSupportedError'].includes(error.name)) throw error;
    }
    return operation();
}
// A small write-ahead marker makes key replacement recoverable after interruption.
// The archive contains the original encrypted records, never plaintext.
const transitionKey = liveKeyName + '-transition-v1';
const snapshotStorageKey = liveKeyName + '-snapshots';
async function encryptedRevisionDigest(value) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}
function readTransitionArchive(key) {
    if (typeof key !== 'string' || !key.startsWith(liveKeyName + '-archive-') ||
        !/^[0-9a-f-]{36}$/i.test(key.slice((liveKeyName + '-archive-').length))) {
        throw Error('Invalid workspace transition archive reference');
    }
    const raw = localStorage.getItem(key);
    if (!raw) throw Error('Workspace transition archive missing. Original records were not removed.');
    const record = JSON.parse(raw);
    if (record?.version !== 1 ||
        !(record.workspace === null || typeof record.workspace === 'string') ||
        !(record.snapshots === null || typeof record.snapshots === 'string')) {
        throw Error('Invalid workspace transition archive');
    }
    return {raw, record};
}
function finishTransitionCleanup(markerRaw, archiveRaw, archiveKey, record, current) {
    if (localStorage.getItem(transitionKey) !== markerRaw ||
        localStorage.getItem(archiveKey) !== archiveRaw ||
        localStorage.getItem(liveKeyName) !== current) {
        throw Error('Workspace transition changed concurrently. Reload before retrying.');
    }
    const snapshots = localStorage.getItem(snapshotStorageKey);
    // Never delete a snapshot collection that was not preserved in this archive.
    if (snapshots !== null && snapshots !== record.snapshots) {
        throw Error('Unexpected snapshots during recovery. Existing records retained.');
    }
    if (snapshots !== null) localStorage.removeItem(snapshotStorageKey);
    localStorage.removeItem(transitionKey);
}
async function reconcileWorkspaceTransitionLocked() {
    const markerRaw = localStorage.getItem(transitionKey);
    if (markerRaw === null) return 'none';
    const marker = JSON.parse(markerRaw);
    if (marker?.version !== 1 || !/^[0-9a-f]{64}$/.test(marker.newDigest)) {
        throw Error('Invalid workspace transition marker. Existing records retained.');
    }
    const {raw: archiveRaw, record} = readTransitionArchive(marker.archiveKey);
    const current = localStorage.getItem(liveKeyName);
    if (current === record.workspace) {
        // Primary write never happened. Leave the original records untouched.
        if (localStorage.getItem(snapshotStorageKey) !== record.snapshots) {
            throw Error('Unexpected snapshots after interrupted replacement. Existing records retained.');
        }
        if (localStorage.getItem(transitionKey) !== markerRaw ||
            localStorage.getItem(marker.archiveKey) !== archiveRaw ||
            localStorage.getItem(liveKeyName) !== current) {
            throw Error('Workspace transition changed concurrently. Retry recovery.');
        }
        localStorage.removeItem(transitionKey);
        return 'aborted';
    }
    if (current === null || await encryptedRevisionDigest(current) !== marker.newDigest) {
        throw Error('Unrecognized workspace after interrupted replacement. Existing records retained.');
    }
    finishTransitionCleanup(markerRaw, archiveRaw, marker.archiveKey, record, current);
    return 'committed';
}
async function reconcileWorkspaceTransition() {
    return withWorkspaceStorageLock(reconcileWorkspaceTransitionLocked);
}
const enc=new TextEncoder(),dec=new TextDecoder(),liveAAD=enc.encode('HABIT-GRID-LIVE-v2');
const b64live=a=>{let u=new Uint8Array(a),s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s)},un64live=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const random=n=>crypto.getRandomValues(new Uint8Array(n));
async function deriveLive(pass,salt){let base=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function wrapLive(key,wrapper,label){let iv=random(12),raw=await crypto.subtle.exportKey('raw',key);try{return {iv:b64live(iv),wrapped:b64live(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(label)},wrapper,raw))}}finally{new Uint8Array(raw).fill(0)}}
async function unwrapLive(record,wrapper,label){let raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:un64live(record.iv),additionalData:enc.encode(label)},wrapper,un64live(record.wrapped));try{return await crypto.subtle.importKey('raw',raw,'AES-GCM',true,['encrypt','decrypt'])}finally{new Uint8Array(raw).fill(0)}}
async function passwordMeta(key,pass){let salt=random(16);return {salt:b64live(salt),password:await wrapLive(key,await deriveLive(pass,salt),'HG-PASSWORD-v2')}}
async function recoveryWrapper(secret){return crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt','decrypt'])}
function recoveryBytes(t){let c=t.trim().replace(/[\s-]/g,'');if(!/^[a-f0-9]{64}$/i.test(c))throw Error('Invalid recovery key');return Uint8Array.from(c.match(/../g),x=>parseInt(x,16))}
// Reject oversized or malformed envelopes before allocating decoded buffers.
const LIVE_MAX_CIPHERTEXT = 80000000;
const LIVE_MAX_FILE = LIVE_MAX_CIPHERTEXT + 4096;
function canonicalBase64(value, length) {
    return typeof value === 'string' &&
        value.length === length &&
        /^[A-Za-z0-9+/]+={0,2}$/.test(value) &&
        b64live(un64live(value)) === value;
}
function validLiveWrapper(value) {
    return value && typeof value === 'object' && !Array.isArray(value) &&
        canonicalBase64(value.iv, 16) && canonicalBase64(value.wrapped, 64);
}
function parseLive(raw) {
    if (typeof raw !== 'string' || raw.length > LIVE_MAX_FILE) {
        throw Error('Not a supported unified workspace file: size limit exceeded');
    }
    const o = JSON.parse(raw);
    if (o?.format !== 'habit-grid-unified' || o.version !== 2 ||
        o.iterations !== 600000 || !canonicalBase64(o.salt, 24) ||
        !/^[A-Za-z0-9+/]{22}==$/.test(o.salt) ||
        !canonicalBase64(o.iv, 16) || !validLiveWrapper(o.password) ||
        (Object.hasOwn(o, 'recovery') && !validLiveWrapper(o.recovery)) ||
        typeof o.ciphertext !== 'string' || o.ciphertext.length < 24 ||
        o.ciphertext.length > LIVE_MAX_CIPHERTEXT ||
        o.ciphertext.length % 4 !== 0 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(o.ciphertext)) {
        throw Error('Not a supported unified workspace file');
    }
    return o;
}
async function readEncryptedFile(file) {
    if (file.size > LIVE_MAX_FILE) throw Error('Encrypted workspace file too large');
    return file.text();
}
function metadata(o){return {salt:o.salt,password:o.password,...(o.recovery?{recovery:o.recovery}:{})}}
async function decryptLive(o,key){return dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64live(o.iv),additionalData:liveAAD},key,un64live(o.ciphertext)))}
async function sealLive(raw,key=liveCryptoKey,meta=liveMeta){let iv=random(12);let ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:liveAAD},key,enc.encode(raw));return JSON.stringify({format:'habit-grid-unified',version:2,iterations:600000,...meta,iv:b64live(iv),ciphertext:b64live(ct)})}
// Ask only when opening a workspace with different encryption metadata.
// Never retain the startup passphrase in a global variable.
function requestWorkspacePassphrase() {
    return new Promise((resolve, reject) => {
        const dialog = document.createElement('dialog');
        dialog.innerHTML = '<form><h2>Unlock selected workspace</h2><p class="small">This file uses different security settings. Enter its passphrase to continue.</p><label>Passphrase <input type="password" autocomplete="off" required></label><div class="actions"><button type="submit">Unlock file</button><button type="button">Cancel</button></div></form>';
        const input = dialog.querySelector('input');
        const finish = (value, error) => {
            input.value = '';
            dialog.close();
            dialog.remove();
            if (error) reject(error); else resolve(value);
        };
        const cancel = () => finish(null, new DOMException('Cancelled', 'AbortError'));
        dialog.querySelector('form').onsubmit = event => {
            event.preventDefault();
            finish(input.value);
        };
        dialog.querySelector('[type=button]').onclick = cancel;
        dialog.addEventListener('cancel', event => { event.preventDefault(); cancel(); });
        document.body.append(dialog);
        dialog.showModal();
    });
}
async function openLive(raw, pass, forLink = false) {
    const o = parseLive(raw);
    if (JSON.stringify(metadata(o)) === JSON.stringify(liveMeta)) return decryptLive(o, liveCryptoKey);
    if (!forLink) throw Error('Workspace security settings differ; reconnect using the current credentials');
    const supplied = pass ?? await requestWorkspacePassphrase();
    const key = await unwrapLive(o.password, await deriveLive(supplied, un64live(o.salt)), 'HG-PASSWORD-v2');
    const plain = await decryptLive(o, key);
    linkMeta = {key, meta:metadata(o)};
    return plain;
}
function queueLive(
    raw,
    key = liveKeyName,
    cryptoKey = liveCryptoKey,
    meta = liveMeta,
    beforeWrite = null,
    archiveKey = null
) {

    livePending++;

    liveQueue = liveQueue.catch(() => {}).then(async () => {
        try {
            const encrypted = await sealLive(raw, cryptoKey, meta);
            const newDigest = archiveKey ? await encryptedRevisionDigest(encrypted) : null;
            let cleanupError = null;
            await withWorkspaceStorageLock(async () => {
                assertCurrentStorageRevision();
                if (localStorage.getItem(transitionKey) !== null) await reconcileWorkspaceTransitionLocked();
                assertCurrentStorageRevision();
                if (beforeWrite) beforeWrite();
                let transition = null;
                if (archiveKey) {
                    if (key !== liveKeyName) throw Error('Invalid archived replacement target');
                    const {raw: archiveRaw, record} = readTransitionArchive(archiveKey);
                    if (localStorage.getItem(liveKeyName) !== record.workspace ||
                        localStorage.getItem(snapshotStorageKey) !== record.snapshots) {
                        throw Error('Workspace changed after preservation. Retry replacement.');
                    }
                    const markerRaw = JSON.stringify({version:1, archiveKey, newDigest});
                    localStorage.setItem(transitionKey, markerRaw);
                    if (localStorage.getItem(transitionKey) !== markerRaw) {
                        throw Error('Workspace transition marker verification failed');
                    }
                    transition = {markerRaw, archiveRaw, record};
                }
                // Primary commit follows durable preservation and intent.
                localStorage.setItem(key, encrypted);
                if (key === liveKeyName) liveStorageRevision = encrypted;
                if (transition) {
                    try {
                        finishTransitionCleanup(transition.markerRaw, transition.archiveRaw, archiveKey, transition.record, encrypted);
                    } catch (error) {
                        // The primary write already succeeded. Return success to commit
                        // the new key in memory; the marker prevents a destructive retry.
                        cleanupError = error;
                    }
                }
            });

            if (key === liveKeyName) {
                liveFailed = !!cleanupError;
                const node = document.getElementById('storageStatus');
                if (node) node.textContent = cleanupError
                    ? 'Workspace saved locally · encrypted · recovery cleanup pending. Reload to retry.'
                    : 'Workspace saved locally · encrypted';
            }

            return true;

        } catch (e) {
            liveFailed = true;

            const node = document.getElementById('storageStatus');
            if (node) node.textContent = 'Encrypted local save failed · ' + e.message;

            return false;

        } finally {
            livePending--;
        }
    });

    return liveQueue;
}

function archiveWorkspaceBeforeReplace() {
    const workspace = localStorage.getItem(liveKeyName);

    const snapshots = localStorage.getItem(
        liveKeyName + '-snapshots'
    );

    if (workspace === null && snapshots === null) {
        return null;
    }

    const archiveKey =
        liveKeyName + '-archive-' + crypto.randomUUID();

    const archive = JSON.stringify({
        version: 1,
        created: new Date().toISOString(),
        workspace,
        snapshots
    });

    localStorage.setItem(archiveKey, archive);

    if (localStorage.getItem(archiveKey) !== archive) {
    localStorage.removeItem(archiveKey);

    throw Error('Workspace archive verification failed');
}

    return archiveKey;
}
function preserveWorkspaceBeforeReplace() {
    archiveWorkspaceBeforeReplace();
    return true;
}

function downloadEncryptedEnvelope(raw, filename) {
    // Do not export unvalidated plaintext from encrypted-storage slots.
    parseLive(raw);
    const url = URL.createObjectURL(new Blob([raw],{type:'application/json'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
}
function renderActiveRecoveryDownloads(container) {
    container.replaceChildren();
    for (const [key,label,suffix] of [
        [liveKeyName,'Download current encrypted workspace','workspace'],
        [snapshotStorageKey,'Download current encrypted snapshots','snapshots']
    ]) {
        if (localStorage.getItem(key) === null) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.onclick = () => {
            try { downloadEncryptedEnvelope(localStorage.getItem(key), 'habit-grid-recovery-'+suffix+'.json'); }
            catch (error) { alert('Encrypted record cannot be exported: '+error.message); }
        };
        container.append(button);
    }
}

function renderPreservedArchives(container) {
    container.replaceChildren();
    const archives = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(liveKeyName + '-archive-')) continue;
        try {
            const record = JSON.parse(localStorage.getItem(key));
            if (record?.version === 1) archives.push({key, record});
        } catch {}
    }
    if (!archives.length) {
        container.textContent = 'No preserved encrypted workspaces.';
        return;
    }
    archives.sort((a,b) => String(b.record.created).localeCompare(String(a.record.created)));
    for (const {key,record} of archives) {
        const row = document.createElement('div');
        row.className = 'backup-row';
        const label = document.createElement('span');
        label.textContent = new Date(record.created).toLocaleString();
        row.append(label);
        for (const [field,title] of [['workspace','Download workspace'],['snapshots','Download snapshot collection']]) {
            if (!record[field]) continue;
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = title;
            button.onclick = () => {
                try {
                    downloadEncryptedEnvelope(record[field], 'habit-grid-archive-' + key.slice(-36) + '-' + field + '.json');
                } catch (error) { alert('Archive cannot be exported: ' + error.message); }
            };
            row.append(button);
        }
        container.append(row);
    }
}


function decodeSnapshotCollection(plain) {
    const records = JSON.parse(plain);
    if (!Array.isArray(records) || records.length > 7 || !records.every(x =>
        x && typeof x.raw === 'string' && typeof x.reason === 'string' &&
        typeof x.date === 'string' && Number.isFinite(Date.parse(x.date)))) {
        throw Error('Invalid snapshot collection');
    }
    return records;
}
