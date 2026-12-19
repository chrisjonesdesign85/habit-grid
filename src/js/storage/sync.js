// Drive for desktop bridge. No OAuth credentials or external scripts.
let handle=null, baseline=null, dirty=false, busy=false, blocked=false, syncTimer, epoch=0;
const mode={mode:'readwrite'}, pickerTypes=[{description:'Habit Grid JSON',accept:{'application/json':['.json']}}];
const status=t=>$('syncStatus').textContent=t;
const snapshot=()=>JSON.stringify(data);
let workspaceLinking = false;
function changed(){dirty=true;if(handle&&!blocked){status('Changes pending · saving to linked file…');clearTimeout(syncTimer);syncTimer=setTimeout(sync,450)}}
function dbOp(write,value){return new Promise((resolve,reject)=>{let q=indexedDB.open('habit-grid-sync',1);q.onupgradeneeded=()=>q.result.createObjectStore('settings');q.onerror=()=>reject(q.error);q.onsuccess=()=>{let db=q.result,tx=db.transaction('settings',write?'readwrite':'readonly'),store=tx.objectStore('settings'),r=write?(value?store.put(value,'link'):store.delete('link')):store.get('link');tx.oncomplete=()=>{db.close();resolve(r.result)};tx.onerror=()=>{db.close();reject(tx.error)}}})}
async function remember(){if(liveMode)return;try{await dbOp(true,handle?{handle,baseline}:null)}catch(e){status('Linked for this session; browser could not remember the file. Re-link next time.')}}
async function decodeLinkedFile(raw,forLink=false){if(liveMode)raw=await openLive(raw,null,forLink);let x=JSON.parse(raw);if(!valid(x))throw Error('Invalid Habit Grid data file');return JSON.stringify(x)}
async function readFile(h,forLink=false){return decodeLinkedFile(await readEncryptedFile(await h.getFile()),forLink)}
function showLink(){ $('disconnect').hidden=!handle; }
// Shared same-page transition gate. The caller owns busy while awaiting I/O.
function holdWorkspaceTransition() {
    const main = document.querySelector('main');
    const previousInert = main.inert;
    const previousLinking = workspaceLinking;
    workspaceLinking = true;
    main.inert = true;
    return () => {
        workspaceLinking = previousLinking;
        main.inert = previousInert;
    };
}

// All runtime replacements use this persistence-before-activation path.
// Caller must flush the journal (or defer if a draft exists), hold the gate,
// and confirm any destructive operation before calling.
async function replaceActiveWorkspace(raw, credentials = null, verify = null) {
    const original = snapshot();
    const prepared = prepareWorkspaceReplacement(raw);
    await snapshotQueue;
    await liveQueue;
    if (liveFailed) throw Error('Local encrypted save failed before replacement');
    if (snapshot() !== original || journalDirty || vaultWorking) {
        throw Error('Workspace changed before checkpoint. Retry replacement.');
    }
    await checkpointBeforeReplace();
    if (verify) await verify();
    if (snapshot() !== original || journalDirty || vaultWorking) {
        throw Error('Workspace changed during checkpoint. Retry replacement.');
    }

    // Preserve the old encrypted workspace and its snapshots before changing keys.
    const archiveKey = credentials ? archiveWorkspaceBeforeReplace() : null;
    await persistWorkspaceReplacement(
        prepared,
        credentials ? credentials.key : liveCryptoKey,
        credentials ? credentials.meta : liveMeta,
        () => {
            if (snapshot() !== original || journalDirty || vaultWorking || livePending > 1) {
                throw Error('Workspace changed during encrypted persistence. Retry replacement.');
            }
        },
        archiveKey
    );

    // No asynchronous gap between persistence and commitment.
    if (credentials) {
        liveCryptoKey = credentials.key;
        liveMeta = credentials.meta;
    }
    lockJournal(true);
    commitWorkspaceReplacement(prepared);
    if (credentials) {
        // The transition already preserved the old snapshots. If cleanup failed,
        // the intent marker permits deterministic recovery on reload.
        liveSnaps = [];
        if (liveFailed) toast('Workspace replaced; reload to finish snapshot cleanup. Archived copy retained.');
    }
    try {
        if (typeof renderSnapshots === 'function') renderSnapshots();
        if (typeof refreshRecovery === 'function') refreshRecovery();
        if (typeof refreshPreservedArchives === 'function') refreshPreservedArchives();
    } catch (error) {
        toast('Workspace saved; reload if the settings display is incomplete.');
    }
    return prepared;
}

async function sync() {
    if (!handle || busy || blocked) return;
    busy = true;
    const h = handle, e = epoch;
    try {
        if (await h.queryPermission(mode) !== 'granted') {
            status('Permission needed · click Sync now to reconnect.');
            return;
        }
        const disk = await readFile(h);
        if (e !== epoch) return;
        const local = snapshot();
        if (disk !== baseline) {
            if (local !== baseline && local !== disk) {
                blocked = true;
                status('CONFLICT · local and Drive file both changed. Click Resolve conflict to review both versions. No overwrite performed.');
                return;
            }
            if (local === baseline) {
                if (journalDirty || vaultWorking) {
                    status('Journal save pending · external refresh deferred');
                    return;
                }
                const release = holdWorkspaceTransition();
                try {
                    await replaceActiveWorkspace(disk, null, async () => {
                        if (e !== epoch || await readFile(h) !== disk) {
                            throw Error('Linked file changed during checkpoint. Retry sync.');
                        }
                    });
                    baseline = disk;
                    render();
                } catch (error) {
                    throw Error('Remote workspace save failed: ' + error.message);
                } finally {
                    release();
                }
            }
            baseline = disk;
            dirty = snapshot() !== baseline;
            await remember();
        }
        if (snapshot() !== baseline) {
            await liveQueue;
            if (liveFailed) throw Error('Local encrypted save failed. Retry saving before writing the linked file.');
            if (liveMode) assertCurrentStorageRevision();
            const next = snapshot();
            const raw = liveMode ? await sealLive(next) : next;
            if (await readFile(h) !== baseline) {
                blocked = true;
                status('CONFLICT · linked file changed before write. Review both versions.');
                return;
            }
            if (e !== epoch) return;
            if (liveMode) assertCurrentStorageRevision();
            await writeLinkedFile(h, raw, async () => {
                if (e !== epoch || await readFile(h) !== baseline) {
                    blocked = true;
                    throw Error('CONFLICT · linked file changed while opening the writer. No overwrite performed.');
                }
                if (liveMode) assertCurrentStorageRevision();
            });
            baseline = next;
            await remember();
        }
        dirty = snapshot() !== baseline;
        status(dirty ? 'Changes pending…' : 'Saved to linked file · ' + new Date().toLocaleTimeString() + ' · Drive upload managed by desktop app');
    } catch (error) {
        status('Sync unavailable · ' + error.message + ' · local data retained. Click Sync now to retry.');
    } finally {
        busy = false;
    }
}

async function writeLinkedFile(h, raw, verify = null) {
    // Request exclusive writers where supported; older implementations may ignore mode.
    const writer = await h.createWritable({mode:'exclusive'});
    try {
        if (verify) await verify();
        await writer.write(raw);
        await writer.close();
    } catch (error) {
        try { await writer.abort?.(); } catch {}
        throw error;
    }
}

async function link(create) {
    if (busy || workspaceLocking) return;
    if (!window.showOpenFilePicker || !window.showSaveFilePicker) {
        status('File linking requires a supported desktop Chrome or Edge browser.');
        return;
    }
    busy = true;
    const release = holdWorkspaceTransition();
    try {
        let h;
        if (create) {
            h = await showSaveFilePicker({
                suggestedName: liveMode ? 'habit-grid-private.json' : 'habit-grid-data.json',
                types: pickerTypes
            });
            if (!await flushJournal()) throw Error('Save journal before creating sync file');
            await liveQueue;
            if (liveFailed) throw Error('Local encrypted save failed');
            const next = snapshot();
            const raw = liveMode ? await sealLive(next) : next;
            if ((await h.getFile()).size) {
                status('Existing file not overwritten. Use Link Drive file instead.');
                return;
            }
            if (liveMode) assertCurrentStorageRevision();
            await writeLinkedFile(h, raw, async () => {
                if ((await h.getFile()).size) throw Error('Selected file is no longer empty. Re-link it instead.');
                if (liveMode) assertCurrentStorageRevision();
            });
            baseline = next;
        } else {
            [h] = await showOpenFilePicker({multiple:false, types:pickerTypes});
            if (await h.requestPermission(mode) !== 'granted') throw Error('Write permission denied');
            linkMeta = null;
            const originalFile = await readEncryptedFile(await h.getFile());
            const disk = await decodeLinkedFile(originalFile, true);
            const credentials = linkMeta;
            if (!await flushJournal()) throw Error('Save journal before linking');
            if ((credentials || disk !== snapshot()) && !confirm('Load this shared file and replace the local tracker? Export your local backup first if needed.')) return;
            await replaceActiveWorkspace(disk, credentials, async () => {
                if (await readEncryptedFile(await h.getFile()) !== originalFile) {
                    throw Error('Selected file changed during checkpoint. Re-link it.');
                }
            });
            baseline = disk;
        }
        handle = h;
        epoch++;
        blocked = false;
        dirty = snapshot() !== baseline;
        showLink();
        status('Linked: ' + h.name + ' · automatic file saving enabled.');
        await remember();
        if (!create) {
            if (typeof resetFocus === 'function') resetFocus();
            render();
        }
    } catch (error) {
        if (error.name !== 'AbortError') status('Could not link: ' + error.message);
    } finally {
        linkMeta = null;
        release();
        busy = false;
    }
}

// Restore is deliberately disconnected from any linked file.
async function restoreWorkspace(raw, credentials = null) {
    if (busy || workspaceLocking) throw Error('Workspace operation in progress. Retry restore.');
    if (handle) throw Error('Disconnect the linked Drive file before restoring.');
    busy = true;
    const release = holdWorkspaceTransition();
    try {
        if (!await flushJournal()) throw Error('Save journal before restoring');
        // File decoding and confirmation also run inside the transition gate.
        if (typeof raw === 'function') {
            const incoming = await raw();
            if (!incoming) return false;
            raw = incoming.raw;
            credentials = incoming.credentials;
        }
        await replaceActiveWorkspace(raw, credentials);
        if (typeof resetFocus === 'function') resetFocus();
        render();
        return true;
    } finally {
        linkMeta = null;
        release();
        busy = false;
    }
}
$('connect').onclick=()=>link(false);$('newSync').onclick=()=>link(true);$('syncNow').onclick=async()=>{if(!handle){status('Create or link a Drive data file first.');return}if(blocked){status('Conflict unresolved. Export a backup and re-link the shared file.');return}try{if(await handle.requestPermission(mode)!=='granted')throw Error('Permission denied');await sync()}catch(e){status(e.message)}};
$('disconnect').onclick=async()=>{if(busy)return;handle=null;baseline=null;blocked=false;epoch++;showLink();await remember();status('Disconnected. Local browser saving remains active.')};
setInterval(()=>{if(handle&&!document.hidden)sync()},5000);window.addEventListener('focus',()=>sync());window.addEventListener('beforeunload',e=>{if(busy||workspaceLinking||livePending||liveFailed||journalDirty||vaultWorking||(handle&&snapshot()!==baseline)){e.preventDefault();e.returnValue=''}});

