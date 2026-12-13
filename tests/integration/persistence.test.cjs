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
 const nodes=new Map(), storage=new Map(); let fail=false;
 const $=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',hidden:false});return nodes.get(id)};
 const main={inert:false};
 const c=vm.createContext({crypto:webcrypto,TextEncoder,TextDecoder,btoa,atob,Uint8Array,Date,JSON,Map,Promise,console,$,localStorage:{setItem(k,v){if(fail)throw Error('quota');storage.set(k,v)},getItem:k=>storage.get(k)??null},document:{getElementById:$,querySelector:()=>main},window:{addEventListener(){}},setInterval(){},setTimeout(){return 1},clearTimeout(){},location:{reload(){c.reloaded++}},reloaded:0,messages:[],toast:s=>c.messages.push(s),confirm:()=>true});
 const run=s=>vm.runInContext(s,c);
 run(source('security/workspace-crypto.js'));
 run(`let data={extras:{unifiedJournal:{}},marker:'initial'}, vaultKey=true,vaultEntries={},journalEditDate='2026-12-13',journalDirty=false,vaultWorking=false; let checkpoints=[],renders=0; const ensureExtras=()=>data.extras; const clearLegacy=()=>{}; const updateWords=()=>{};const renderArchive=()=>{};const valid=x=>!!x&&typeof x.marker==='string';const checkpointBeforeReplace=()=>checkpoints.push(snapshot());const lockJournal=()=>{};const adoptCalendar=()=>{};const normalizeCalendar=()=>{};const localSave=()=>queueLive(JSON.stringify(data));const render=()=>renders++;const save=()=>{localSave();changed()};`);
 run(source('storage/sync.js'));
 for(const prefix of ['function nonempty(','function editorEntry(','async function persistJournal(','let journalTimer,','async function flushJournal(','function scheduleJournal('])run(line('modules/journal.js',prefix));
 run(line('security/workspace-controls.js','let workspaceLocking='));
 await run(`(async()=>{liveCryptoKey=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);liveMeta={salt:b64live(random(16)),password:{}};await localSave()})()`);
 return {run,$,storage,main,c,setFail:v=>fail=v,async plain(){return JSON.parse(await run(`decryptLive(parseLive(localStorage.getItem(liveKeyName)),liveCryptoKey)`))},async disk(marker){return run(`sealLive(JSON.stringify({extras:{unifiedJournal:{}},marker:${JSON.stringify(marker)}}))`)},async link(marker){let raw=await this.disk(marker);let writes=0;let h={queryPermission:async()=> 'granted',getFile:async()=>({text:async()=>raw}),createWritable:async()=>({write:async v=>{raw=v;writes++},close:async()=>{}})};c.mockHandle=h;run(`handle=mockHandle;baseline=snapshot()`);return {get raw(){return raw},set raw(v){raw=v},get writes(){return writes}}}};
}
function draft(h,text){h.$('dailyJournal').value=text;h.$('journalCategory').value='Personal';h.run('journalDirty=true')}
test('journal flush persists encrypted draft',async()=>{let h=await harness();draft(h,'synthetic private note');assert.equal(await h.run('flushJournal()'),true);await h.run('liveQueue');assert.equal((await h.plain()).extras.unifiedJournal['2026-12-13'].journal,'synthetic private note');assert.equal(h.storage.get('habit-grid-unified-v2').includes('synthetic private note'),false)});
test('failed journal save retains draft and previous ciphertext',async()=>{let h=await harness();let old=h.storage.get('habit-grid-unified-v2');draft(h,'retry me');h.setFail(true);assert.equal(await h.run('flushJournal()'),false);assert.equal(h.run('journalDirty'),true);assert.equal(h.storage.get('habit-grid-unified-v2'),old);h.setFail(false);assert.equal(await h.run('flushJournal()'),true);assert.equal((await h.plain()).extras.unifiedJournal['2026-12-13'].journal,'retry me')});
test('workspace lock flushes before reload',async()=>{let h=await harness();draft(h,'save before lock');await h.run('lockWorkspace()');assert.equal(h.c.reloaded,1);assert.equal((await h.plain()).extras.unifiedJournal['2026-12-13'].journal,'save before lock')});
test('workspace lock delayed on storage failure',async()=>{let h=await harness();draft(h,'keep draft');h.setFail(true);await h.run('lockWorkspace()');assert.equal(h.c.reloaded,0);assert.equal(h.main.inert,false);assert.equal(h.run('journalDirty'),true)});
test('local-only change writes encrypted linked file',async()=>{let h=await harness();let d=await h.link('initial');h.run("data.marker='local'");await h.run('sync()');assert.equal(d.writes,1);h.c.raw=d.raw;assert.equal(JSON.parse(await h.run('decryptLive(parseLive(raw),liveCryptoKey)')).marker,'local')});
test('remote-only change refreshes local data and checkpoints',async()=>{let h=await harness();let d=await h.link('initial');d.raw=await h.disk('remote');await h.run('sync()');await h.run('liveQueue');assert.equal(h.run('data.marker'),'remote');assert.equal(h.run('checkpoints.length'),1);assert.equal(d.writes,0)});
test('divergent edits block sync without overwrite',async()=>{let h=await harness();let d=await h.link('initial');d.raw=await h.disk('remote');let old=d.raw;h.run("data.marker='local'");await h.run('sync()');assert.equal(h.run('blocked'),true);assert.equal(h.run('data.marker'),'local');assert.equal(d.raw,old);assert.equal(d.writes,0)});
test('remote refresh deferred while journal draft pending',async()=>{let h=await harness();let d=await h.link('initial');d.raw=await h.disk('remote');draft(h,'pending');await h.run('sync()');assert.equal(h.run('data.marker'),'initial');assert.equal(h.run('journalDirty'),true);assert.equal(d.writes,0)});
test('damaged linked file does not overwrite local or disk',async()=>{let h=await harness();let d=await h.link('initial');d.raw='not JSON';h.run("data.marker='local'");await h.run('sync()');assert.equal(h.run('data.marker'),'local');assert.equal(d.writes,0);assert.match(h.$('syncStatus').textContent,/Sync unavailable/)});
