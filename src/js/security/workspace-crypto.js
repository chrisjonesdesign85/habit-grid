const liveKeyName='habit-grid-unified-v2';
let liveMode=true,livePass=null,liveCryptoKey=null,liveQueue=Promise.resolve(),livePending=0,liveFailed=false,liveInitial=null,liveSnaps=[],liveMeta=null,linkMeta=null;
const enc=new TextEncoder(),dec=new TextDecoder(),liveAAD=enc.encode('HABIT-GRID-LIVE-v2');
const b64live=a=>{let u=new Uint8Array(a),s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s)},un64live=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const random=n=>crypto.getRandomValues(new Uint8Array(n));
async function deriveLive(pass,salt){let base=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function wrapLive(key,wrapper,label){let iv=random(12),raw=await crypto.subtle.exportKey('raw',key);try{return {iv:b64live(iv),wrapped:b64live(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(label)},wrapper,raw))}}finally{new Uint8Array(raw).fill(0)}}
async function unwrapLive(record,wrapper,label){let raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:un64live(record.iv),additionalData:enc.encode(label)},wrapper,un64live(record.wrapped));try{return await crypto.subtle.importKey('raw',raw,'AES-GCM',true,['encrypt','decrypt'])}finally{new Uint8Array(raw).fill(0)}}
async function passwordMeta(key,pass){let salt=random(16);return {salt:b64live(salt),password:await wrapLive(key,await deriveLive(pass,salt),'HG-PASSWORD-v2')}}
async function recoveryWrapper(secret){return crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt','decrypt'])}
function recoveryBytes(t){let c=t.trim().replace(/[\s-]/g,'');if(!/^[a-f0-9]{64}$/i.test(c))throw Error('Invalid recovery key');return Uint8Array.from(c.match(/../g),x=>parseInt(x,16))}
function parseLive(raw){let o=JSON.parse(raw);if(o?.format!=='habit-grid-unified'||o.version!==2||o.iterations!==600000||typeof o.ciphertext!=='string'||o.ciphertext.length>80000000||un64live(o.salt).length!==16||un64live(o.iv).length!==12)throw Error('Not a supported unified workspace file');return o}
function metadata(o){return {salt:o.salt,password:o.password,...(o.recovery?{recovery:o.recovery}:{})}}
async function decryptLive(o,key){return dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64live(o.iv),additionalData:liveAAD},key,un64live(o.ciphertext)))}
async function sealLive(raw,key=liveCryptoKey,meta=liveMeta){let iv=random(12);let ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:liveAAD},key,enc.encode(raw));return JSON.stringify({format:'habit-grid-unified',version:2,iterations:600000,...meta,iv:b64live(iv),ciphertext:b64live(ct)})}
async function openLive(raw,pass,forLink=false){let o=parseLive(raw);if(JSON.stringify(metadata(o))===JSON.stringify(liveMeta))return decryptLive(o,liveCryptoKey);if(!forLink)throw Error('Workspace security settings differ; reconnect using the current credentials');let key=await unwrapLive(o.password,await deriveLive(pass,un64live(o.salt)),'HG-PASSWORD-v2'),plain=await decryptLive(o,key);linkMeta={key,meta:metadata(o)};return plain}
function queueLive(raw, key = liveKeyName) {
    const cryptoKey = liveCryptoKey;
    const meta = liveMeta;

    livePending++;

    liveQueue = liveQueue.catch(() => {}).then(async () => {
        try {
            localStorage.setItem(
                key,
                await sealLive(raw, cryptoKey, meta)
            );

            if (key === liveKeyName) {
                liveFailed = false;

                document.getElementById(
                    'storageStatus'
                ).textContent =
                    'Workspace saved locally · encrypted';
            }

            return true;

        } catch (e) {
            liveFailed = true;

            document.getElementById(
                'storageStatus'
            ).textContent =
                'Encrypted local save failed · ' + e.message;

            return false;

        } finally {
            livePending--;
        }
    });

    return liveQueue;
}