// Release 3.2: explicit conflict resolution and project planning.
const conflictDialog=el('dialog'); conflictDialog.id='conflictDialog';
conflictDialog.innerHTML=`<h2>Resolve synchronization conflict</h2><p class="small">Both copies changed. Neither has been overwritten. Download both versions before choosing which to keep. Automatic merging is not supported.</p><div class="actions"><button id="conflictLocalBackup">Download local</button><button id="conflictDiskBackup">Download linked file</button></div><p id="conflictInfo" class="small"></p><div class="actions"><button id="conflictUseDisk">Use linked version</button><button id="conflictUseLocal">Use local version</button><button id="conflictCancel">Cancel</button></div>`;
document.body.append(conflictDialog);
let conflictDisk=null;
function downloadRaw(raw,filename){let u=URL.createObjectURL(new Blob([raw],{type:'application/json'}));let a=el('a');a.href=u;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
async function openConflict(){if(!handle||busy)return;try{if(!await flushJournal())throw Error('Journal save failed');conflictDisk=await readFile(handle);$('conflictInfo').textContent='Linked file: '+handle.name+' · choose one complete version.';conflictDialog.showModal()}catch(e){status('Conflict review failed: '+e.message)}}
$('conflictLocalBackup').onclick=async()=>downloadRaw(liveMode?await sealLive(snapshot()):snapshot(),'habit-grid-conflict-local.json');$('conflictDiskBackup').onclick=async()=>downloadRaw(liveMode?await sealLive(conflictDisk):conflictDisk,'habit-grid-conflict-linked.json');$('conflictCancel').onclick=()=>conflictDialog.close();
async function resolveConflict(useLocal) {
    if (busy || workspaceLocking || !handle) return;
    busy = true;
    const release = holdWorkspaceTransition();
    const h = handle, reviewed = conflictDisk;
    try {
        if (!await flushJournal()) throw Error('Journal save failed');
        if (await readFile(h) !== reviewed) throw Error('Linked file changed again. Close and reopen conflict review.');
        if (!confirm('Replace the '+(useLocal?'linked':'local')+' version? Download both copies first.')) return;
        const verify = async () => {
            if (await readFile(h) !== reviewed) throw Error('Linked file changed during confirmation. Reopen conflict review.');
        };
        if (useLocal) {
            await checkpointBeforeReplace();
            const raw = snapshot();
            const encrypted = liveMode ? await sealLive(raw) : raw;
            await verify();
            if (liveMode) assertCurrentStorageRevision();
            await writeLinkedFile(h, encrypted, async () => {
                await verify();
                if (liveMode) assertCurrentStorageRevision();
            });
            baseline=raw;
        } else {
            await replaceActiveWorkspace(reviewed, null, verify);
            baseline=reviewed;
            render();
        }
        blocked=false;
        dirty=snapshot()!==baseline;
        await remember();
        conflictDialog.close();
        status('Conflict resolved · selected version retained');
    } catch(e) {
        $('conflictInfo').textContent=e.message;
    } finally {
        release();
        busy=false;
    }
}
$('conflictUseDisk').onclick=()=>resolveConflict(false);$('conflictUseLocal').onclick=()=>resolveConflict(true);
const originalSyncClick=$('syncNow').onclick;$('syncNow').onclick=()=>blocked?openConflict():originalSyncClick();
const resolveButton=btn('Resolve conflict',openConflict);$('syncNow').after(resolveButton);resolveButton.hidden=true;setInterval(()=>{resolveButton.hidden=!blocked},500);
const missionTools=el('div','toolbar'),missionQuery=el('input'),missionFilter=el('select');missionQuery.placeholder='Search missions…';missionQuery.setAttribute('aria-label','Search missions');for(let v of ['All','Active','Overdue','Complete','Archived']){let o=el('option','',v);o.value=v;missionFilter.append(o)}missionFilter.setAttribute('aria-label','Filter missions');missionTools.append(missionQuery,missionFilter);$('missionList').before(missionTools);
function missionState(m){return m.archived?'Archived':missionPct(m)===100?'Complete':m.due&&m.due<todayISO()?'Overdue':'Active'}
const originalRenderMissions=renderMissions;renderMissions=function(){originalRenderMissions();let cards=[...$('missionList').querySelectorAll('article')];missions().forEach((m,i)=>{let card=cards[i];if(!card)return;card.hidden=!(missionFilter.value==='All'||missionFilter.value===missionState(m))||![m.title,m.notes,...m.steps.map(x=>x.text)].join(' ').toLowerCase().includes(missionQuery.value.toLowerCase());let meta=el('div','mission-meta');let priority=el('select');for(let v of ['Normal','High','Low']){let o=el('option','',v);o.value=v;priority.append(o)}priority.value=m.priority||'Normal';priority.setAttribute('aria-label','Mission priority');priority.onchange=()=>{m.priority=priority.value;save()};let label=el('label','small','Priority ');label.append(priority);meta.append(label);card.insertBefore(meta,card.children[2]);});};missionQuery.oninput=renderMissions;missionFilter.onchange=renderMissions;
const style32=el('style');style32.textContent='[hidden]{display:none!important} #conflictDialog{max-width:520px} #conflictDialog .actions{flex-wrap:wrap;margin:12px 0}';document.head.append(style32);

