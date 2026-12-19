let startupReplacingWorkspace = false;
let startupArchiveKey = null;

function startup() {
    return new Promise(resolve => {
        const d = document.createElement('dialog');

        d.innerHTML = `
            <form class="startup-form">
                <div class="label">
                    IDENTITY / LOCAL WORKSPACE
                </div>

                <h2>HABIT // GRID</h2>

                <p>
                    One passphrase protects your entire workspace.
                </p>

                <label>
                    Access mode

                    <select id="startMode">
                        <option value="local">
                            Unlock local workspace
                        </option>

                        <option value="file">
                            Open encrypted JSON file
                        </option>

                        <option value="new">
                            Create new workspace
                        </option>

                        <option value="recover">
                            Recover with key
                        </option>
                    </select>
                </label>

                <label id="startFileRow">
                    Encrypted workspace file

                    <input
                        id="startData"
                        type="file"
                        accept=".json"
                    >
                </label>

                <label>
                    <span id="startPassLabel">
                        Passphrase
                    </span>

                    <input
                        id="startPass"
                        type="password"
                        autocomplete="off"
                        required
                    >
                </label>

                <label id="startConfirmRow">
                    Confirm new passphrase

                    <input
                        id="startConfirm"
                        type="password"
                        autocomplete="off"
                    >
                </label>

                <label class="recovery-toggle">
                    <input
                        id="startReveal"
                        type="checkbox"
                    >

                    <span>Show passphrase</span>
                </label>

                <input
                    id="startRecover"
                    type="checkbox"
                    hidden
                >

                <div id="startRecoveryFields">
                    <p class="small">
                        Select your encrypted JSON file or
                        use the local workspace, then enter
                        your recovery key and a new passphrase.
                    </p>

                    <label>
                        Recovery key file

                        <input
                            id="startKey"
                            type="file"
                            accept=".txt,text/plain"
                        >
                    </label>

                    <label>
                        Or paste recovery key

                        <input
                            id="startText"
                            type="password"
                            autocomplete="off"
                        >
                    </label>
                </div>

                <p id="startError" role="alert"></p>

                <button
                    class="primary"
                    id="startSubmit"
                >
                    Open workspace
                </button>
                <details>
                    <summary>Preserved encrypted workspaces</summary>
                    <p class="small">Download an archived workspace and open it using its original credentials. Snapshot collections are encrypted separately.</p>
                    <div id="startArchives"></div>
                    <p class="small">If unlock or recovery cannot complete, save the current encrypted records before attempting recovery in a separate browser profile.</p>
                    <div class="actions" id="startActiveDownloads"></div>
                </details>
            </form>
        `;

        document.body.append(d);

        d.addEventListener('cancel', e => {
            e.preventDefault();
        });

        const q = id => d.querySelector('#' + id);

        const localExists = !!localStorage.getItem(
            liveKeyName
        );

        q('startMode').value =
            localExists ? 'local' : 'new';

        q('startMode')
            .querySelector('[value=local]')
            .disabled = !localExists;

        // ----------------------------------------
        // Access mode configuration
        // ----------------------------------------

        function updateMode() {
            const m = q('startMode').value;
            const r = m === 'recover';
            const fresh = m === 'new';

            q('startRecover').checked = r;

            q('startFileRow').hidden =
                !(m === 'file' || r);

            q('startData').required =
                m === 'file' || (r && !localExists);

            if (m === 'local' || fresh) {
                q('startData').value = '';
            }

            q('startConfirmRow').hidden =
                !(fresh || r);

            q('startConfirm').required =
                fresh || r;

            q('startRecoveryFields').hidden = !r;

            q('startPassLabel').textContent =
                fresh || r
                    ? 'New passphrase'
                    : 'Passphrase';

            q('startPass').minLength =
                fresh || r ? 12 : 1;

            q('startConfirm').minLength =
                fresh || r ? 12 : 0;

            q('startSubmit').textContent = ({
                local: 'Unlock workspace',
                file: 'Open encrypted file',
                new: 'Create workspace',
                recover: 'Recover workspace'
            })[m];

            q('startError').textContent = '';
        }

        q('startMode').onchange = updateMode;

        q('startReveal').onchange = () => {
            for (const id of [
                'startPass',
                'startConfirm'
            ]) {
                q(id).type =
                    q('startReveal').checked
                        ? 'text'
                        : 'password';
            }
        };

        updateMode();
        renderPreservedArchives(q('startArchives'));
        renderActiveRecoveryDownloads(q('startActiveDownloads'));

        // ----------------------------------------
        // Workspace authentication
        // ----------------------------------------

        d.querySelector('form').onsubmit = async e => {
            e.preventDefault();

            const button = d.querySelector('button');

            button.disabled = true;

            q('startError').textContent =
                'Processing encrypted workspace…';

            try {
                await reconcileWorkspaceTransition();
                const chosen = q('startMode').value;
                const originalStored = localStorage.getItem(liveKeyName);

                if (
                    chosen === 'new' &&
                    localExists &&
                    !confirm(
                        'Create a new workspace and replace ' +
                        'the local browser copy? Existing ' +
                        'files are not modified.'
                    )
                ) {
                    throw Error('Cancelled');
                }

                const file = q('startData').files[0];

                const stored =
                    chosen === 'new'
                        ? null
                        : file
                            ? await readEncryptedFile(file)
                            : originalStored;

                const pass = q('startPass').value;

                const recover =
                    q('startRecover').checked;

                if (chosen !== 'new' && !stored) throw Error('Encrypted workspace file is empty or missing');
                if ((chosen === 'new' || recover) && pass.length < 12) throw Error('Use at least 12 characters for your new passphrase');

                let key;
                let meta;
                let plain = null;

                // --------------------------------
                // Existing encrypted workspace
                // --------------------------------

                if (stored) {
                    const o = parseLive(stored);

                    if (recover) {
                        if (!o.recovery) {
                            throw Error(
                                'No recovery key configured for this file'
                            );
                        }

                        if (
                            pass !==
                            q('startConfirm').value
                        ) {
                            throw Error(
                                'New passphrases do not match'
                            );
                        }

                        if (q('startKey').files[0]?.size > 4096) throw Error('Recovery key file too large');
                        const secret = recoveryBytes(
                            q('startKey').files[0]
                                ? await q('startKey')
                                    .files[0].text()
                                : q('startText').value
                        );

                        try {
                            key = await unwrapLive(
                                o.recovery,
                                await recoveryWrapper(secret),
                                'HG-RECOVERY-v2'
                            );
                        } finally {
                            secret.fill(0);
                        }

                        plain = await decryptLive(o, key);

                        meta = {
                            ...await passwordMeta(key, pass),
                            recovery: o.recovery
                        };

                    } else {
                        key = await unwrapLive(
                            o.password,
                            await deriveLive(
                                pass,
                                un64live(o.salt)
                            ),
                            'HG-PASSWORD-v2'
                        );

                        plain = await decryptLive(o, key);

                        meta = metadata(o);
                    }

                } else {

                    // ----------------------------
                    // New workspace
                    // ----------------------------

                    if (recover) {
                        throw Error(
                            'Select an encrypted file to recover'
                        );
                    }

                    if (
                        pass !== q('startConfirm').value
                    ) {
                        throw Error(
                            'Passphrases do not match'
                        );
                    }

                    key = await crypto.subtle.generateKey(
                        {
                            name: 'AES-GCM',
                            length: 256
                        },
                        true,
                        ['encrypt', 'decrypt']
                    );

                    meta = await passwordMeta(
                        key,
                        pass
                    );
                }

                // --------------------------------
                // Initialize workspace state
                // --------------------------------

                let pendingSnapshots = [];

                const ss = localStorage.getItem(
                 liveKeyName + '-snapshots'
);

if (
    ss !== null &&
    !file &&
    chosen !== 'new'
) {
    try {
        pendingSnapshots = decodeSnapshotCollection(
            await decryptLive(parseLive(ss), key)
        );

    } catch (err) {
        throw Error(
            'Unable to load encrypted snapshots. ' +
            'Existing records have been preserved. ' +
            err.message
        );
    }
}

                // --------------------------------
                // Workspace replacement
                // --------------------------------

                if (
                    file &&
                    localStorage.getItem(liveKeyName) &&
                    !confirm(
                        'Replace browser workspace with ' +
                        'selected file? Existing linked ' +
                        'files are not modified.'
                    )
                ) {
                    throw Error('Cancelled');
                }

                if (localStorage.getItem(liveKeyName) !== originalStored) throw Error('Workspace changed in another tab. Retry unlock.');
                if (file || chosen === 'new') {
                    startupArchiveKey = archiveWorkspaceBeforeReplace();
                    startupReplacingWorkspace = true;
                }

                // Finalize authenticated startup state.

                liveStorageRevision = originalStored;
                liveCryptoKey = key;
                liveMeta = meta;
                liveInitial = plain;
                liveSnaps = pendingSnapshots;

                // --------------------------------
                // Complete startup
                // --------------------------------

                d.close();
                d.remove();

                resolve();

            } catch (err) {
                q('startError').textContent =
                    'Unable to open: ' + err.message;

                button.disabled = false;
            }
        };

        d.showModal();
    });
}

// ----------------------------------------
// Application startup gate
// ----------------------------------------

document.querySelector('main').style.display = 'none';

await startup();