let workspaceLocking = false;

async function lockWorkspace() {
    if (workspaceLocking) return;

    if (busy) {
        toast(
            'Lock delayed · synchronization in progress'
        );

        return;
    }

    workspaceLocking = true;

    const main = document.querySelector('main');
    main.inert = true;

    try {
        if (!await flushJournal()) return;

        await snapshotQueue;
        await liveQueue;

        if (liveFailed) {
            toast('Lock delayed · local save failed');
            return;
        }

        if (handle) {
            await sync();

            if (snapshot() !== baseline) {
                toast('Local copy saved; Drive changes pending.');
            }
        }

        await snapshotQueue;
        await liveQueue;

        if (liveFailed || journalDirty || vaultWorking) {
            toast('Lock delayed · save pending');
            return;
        }

        location.reload();

    } finally {
        workspaceLocking = false;
        main.inert = false;
    }
}
const livePanel=el('section','panel');livePanel.append(el('div','label','Security / unified workspace'),el('h2','','Workspace security'),el('p','small','One passphrase and one recovery key protect all data, including journal entries. Locking the workspace locks everything. Encrypted backups use the same credentials.'));let recoveryStatus=el('p','small');const refreshRecovery=()=>recoveryStatus.textContent=liveMeta.recovery?'Recovery key active':'No recovery key activated · generate one now';refreshRecovery();livePanel.append(recoveryStatus);
let secretPending=null,recoveryCommitting=false;function closeUnifiedRecovery(){secretPending?.fill(0);secretPending=null;$('recoveryOutput').value='';$('recoveryDialog').close()}
livePanel.append(btn('Generate recovery key',()=>{if(liveMeta.recovery&&!confirm('Replace recovery key? Older backups retain their original key.'))return;secretPending?.fill(0);secretPending=random(32);$('recoveryOutput').value=Array.from(secretPending,b=>b.toString(16).padStart(2,'0')).join('').match(/.{8}/g).join('-').toUpperCase();$('recoveryAcknowledged').checked=false;$('recoveryCommit').disabled=true;$('recoveryDialog').showModal()}));
$('recoveryDownload').onclick=()=>{if(secretPending)downloadRaw($('recoveryOutput').value+'\n','habit-grid-workspace-recovery.txt')};$('recoveryCancel').onclick=()=>{if(!recoveryCommitting)closeUnifiedRecovery()};$('recoveryDialog').addEventListener('cancel',e=>{e.preventDefault();if(!recoveryCommitting)closeUnifiedRecovery()});
$('recoveryCommit').onclick=async()=>{
    if(!secretPending||!$('recoveryAcknowledged').checked||busy||workspaceLocking)return;
    const button=$('recoveryCommit');
    button.disabled=true;
    recoveryCommitting=true;
    $('recoveryCancel').disabled=true;
    const secret=secretPending.slice();
    busy=true;
    const release=holdWorkspaceTransition();
    try{
        if(!await flushJournal())throw Error('Save journal first');
        await snapshotQueue;
        await liveQueue;
        const next={...liveMeta,recovery:await wrapLive(liveCryptoKey,await recoveryWrapper(secret),'HG-RECOVERY-v2')};
        const original=snapshot();
        const saved=await queueLive(original,liveKeyName,liveCryptoKey,next,()=>{
            if(snapshot()!==original||journalDirty||vaultWorking||livePending>1)throw Error('Workspace changed during recovery activation');
        });
        if(saved!==true)throw Error('Unable to save recovery metadata');
        liveMeta=next;
        if(handle){
            status('Recovery updated locally. Create a new linked encrypted file to distribute the updated credentials.');
            handle=null;baseline=null;blocked=false;epoch++;showLink();
        }
        closeUnifiedRecovery();
        refreshRecovery();
        toast('Recovery key activated · export a new encrypted backup');
    }catch(e){alert(e.message);button.disabled=false}
    finally{secret.fill(0);recoveryCommitting=false;$('recoveryCancel').disabled=false;release();busy=false}
};

livePanel.append(btn('Lock workspace',lockWorkspace));$('view-settings').prepend(livePanel);secureBackup.hidden=true;
const archivePanel=el('section','panel');
archivePanel.append(el('h2','','Preserved workspaces'),el('p','small','Encrypted archives are retained when you replace a workspace. Keep their original passphrases or recovery keys. Download an archive before clearing browser data.'));
const preservedArchiveList=el('div');
archivePanel.append(preservedArchiveList);
const archiveSnapshotInput=el('input');
archiveSnapshotInput.type='file';
archiveSnapshotInput.accept='.json,application/json';
archiveSnapshotInput.hidden=true;
const archiveSnapshotResults=el('div');
archivePanel.append(
    btn('Open archived snapshot collection',()=>archiveSnapshotInput.click()),
    archiveSnapshotInput,
    archiveSnapshotResults
);
archiveSnapshotInput.onchange=async()=>{
    const file=archiveSnapshotInput.files[0];
    archiveSnapshotInput.value='';
    if(!file||busy||workspaceLocking)return;
    const originalKey=liveCryptoKey;
    try{
        const plain=await decryptLive(parseLive(await readEncryptedFile(file)),originalKey);
        const entries=decodeSnapshotCollection(plain);
        if(originalKey!==liveCryptoKey||workspaceLinking||workspaceLocking)throw Error('Workspace changed; retry');
        if(!entries.every(x=>valid(JSON.parse(x.raw))))throw Error('Invalid snapshot workspace');
        archiveSnapshotResults.replaceChildren();
        for(const x of entries){
            const row=el('div','backup-row');
            row.append(el('span','small',new Date(x.date).toLocaleString()+' · '+x.reason),
                btn('Download workspace',()=>downloadSnapshot(x)));
            archiveSnapshotResults.append(row);
        }
        if(!entries.length)archiveSnapshotResults.textContent='Collection is empty.';
    }catch(e){
        archiveSnapshotResults.textContent='Unable to open collection. Unlock its original workspace first. '+e.message;
    }
};
$('view-settings').append(archivePanel);
function refreshPreservedArchives(){
    renderPreservedArchives(preservedArchiveList);
    archiveSnapshotResults.replaceChildren();
}
refreshPreservedArchives();

$('storageStatus').textContent =
    'Initializing encrypted workspace…';

const initialSaveSucceeded = startupReplacingWorkspace
    ? await queueLive(JSON.stringify(data), liveKeyName, liveCryptoKey, liveMeta, null, startupArchiveKey)
    : await localSave();

if (initialSaveSucceeded !== true) {
    throw Error(
        'Initial encrypted workspace save failed. ' +
        'Reload the application before continuing.'
    );
}

if (startupReplacingWorkspace) {
    if (liveFailed) throw Error(
        'Workspace committed; recovery cleanup pending. Reload to retry.'
    );
    liveSnaps = [];
    startupArchiveKey = null;
    startupReplacingWorkspace = false;
}

liveInitial = null;
refreshJournal();

document.querySelector('main').style.display = '';

