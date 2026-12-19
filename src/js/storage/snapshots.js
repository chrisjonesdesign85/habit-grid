const SNAPKEY='habit-grid-snapshots-v1';

let snapshotQueue = Promise.resolve();

function enqueueSnapshot(operation) {
    const result = snapshotQueue.then(operation);

    snapshotQueue = result.catch(() => {});

    return result;
}

function getSnapshots(){if(liveMode)return liveSnaps.slice();try{let a=JSON.parse(localStorage.getItem(SNAPKEY)||'[]');return Array.isArray(a)?a.filter(x=>x&&typeof x.raw==='string'&&typeof x.date==='string'):[]}catch{return []}}

function takeSnapshot(reason) {
    if (workspaceLocking || workspaceLinking) {
    return Promise.resolve(false);
}

    return enqueueSnapshot(
        () => performSnapshot(reason)
    );
}

async function performSnapshot(reason) {
    try {
        const raw = snapshot();

        if (!valid(JSON.parse(raw))) {
            throw Error('Invalid tracker data');
        }

        const snapshots = getSnapshots();

        snapshots.unshift({
            date: new Date().toISOString(),
            reason,
            raw
        });

        const next = snapshots.slice(0, 7);

        if (liveMode) {
            const saved = await queueLive(
                JSON.stringify(next),
                liveKeyName + '-snapshots'
            );

            if (saved !== true) {
                throw Error('Encrypted snapshot write failed');
            }

            liveSnaps = next;
        } else {
            localStorage.setItem(
                SNAPKEY,
                JSON.stringify(next)
            );
        }

        $('backupStatus').textContent =
            'Snapshot saved in this browser.';

        renderSnapshots();

        return true;

    } catch (e) {
        $('backupStatus').textContent =
            'Snapshot failed: ' + e.message +
            ' · Export a manual backup.';

        return false;
    }
}

async function checkpointBeforeReplace() {
    const saved = await enqueueSnapshot(
        () => performSnapshot('Before replacement')
    );

    if (!saved) {
        throw Error(
            'Replacement cancelled: local snapshot failed'
        );
    }
}

let autoSnapshotPending = false;

function autoSnapshot() {
    if (
    workspaceLocking ||
    workspaceLinking ||
    autoSnapshotPending
) {
    return;
}

    autoSnapshotPending = true;

    return enqueueSnapshot(async () => {
        const snapshots = getSnapshots();

        const due = !snapshots.length ||
            Date.now() - Date.parse(snapshots[0].date)
                >= 86400000;

        if (due) {
            return await performSnapshot('Automatic daily');
        }

        return true;
    }).finally(() => {
        autoSnapshotPending = false;
    });
}
async function downloadSnapshot(x){if(liveMode){downloadRaw(await sealLive(x.raw),'habit-grid-private-snapshot.json');return}let u=URL.createObjectURL(new Blob([x.raw],{type:'application/json'}));let a=el('a');a.href=u;a.download='habit-grid-snapshot-'+x.date.replace(/[:.]/g,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function renderSnapshots(){let a=getSnapshots();$('backupList').replaceChildren(...a.map(x=>{let row=el('div','backup-row');row.append(el('span','small',new Date(x.date).toLocaleString()+' · '+x.reason),btn('Download',()=>downloadSnapshot(x)));return row}));if(!a.length)$('backupList').append(el('p','small','No snapshots yet.'))}
$('makeSnapshot').onclick=()=>takeSnapshot('Manual');$('checkIntegrity').onclick=()=>{$('backupStatus').textContent=valid(data)?'Data structure valid. Encrypted contents require a successful journal unlock to verify.':'Data structure invalid. Export a backup before making changes.'};

async function performClearSnapshots() {
    try {
        if (liveMode) {
            const saved = await queueLive(
                '[]',
                liveKeyName + '-snapshots'
            );

            if (saved !== true) {
                throw Error('Encrypted snapshot deletion failed');
            }

            liveSnaps = [];
        } else {
            localStorage.removeItem(SNAPKEY);
        }

        renderSnapshots();

        $('backupStatus').textContent =
            'Local snapshots deleted.';

        return true;

    } catch (e) {
        $('backupStatus').textContent =
            'Snapshot deletion failed: ' + e.message;

        return false;
    }
}

$('clearSnapshots').onclick = async () => {
    if (workspaceLocking || workspaceLinking) return;
    if (!confirm(
        'Delete all browser-local snapshots? ' +
        'This does not delete Drive data or downloaded files.'
    )) {
        return;
    }

    await enqueueSnapshot(performClearSnapshots);
};
