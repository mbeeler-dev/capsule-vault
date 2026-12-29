// Capsule Vault: an S.H.Figuarts collection tracker (Dragon Ball first, plus other lines and 3rd party figures).
// Data flow: an action changes `state` -> persist() saves it -> render() redraws the screen.
import { RAW } from './catalog.js';
import { TP } from './thirdparty.js';
import { OTHER, CHL_OTHER } from './lines.js';
import { IMAGES } from './catalog-images.js';
import qrcode from './vendor/qrcode.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, AI_ENABLED } from './config.js';

// Supabase client (accounts, database, photo storage). null = local-only mode.
const sb = (SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase)
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;
let myUid = null;      // the signed-in user's id, or null
let dirty = false;     // true while a change hasn't reached the cloud yet


const SER={D:'Dragon Ball',Z:'Dragon Ball Z',S:'Dragon Ball Super',GT:'Dragon Ball GT',DA:'Dragon Ball Daima',H:'Dragon Ball Heroes',AF:'Dragon Ball AF (fan-made)',G:'Games',CSM:'Chainsaw Man',JJK:'Jujutsu Kaisen',MHA:'My Hero Academia',DS:'Demon Slayer'};
const SCOL={D:'#ff8a1c',Z:'#ff4d3d',S:'#38bdf8',GT:'#c084fc',DA:'#4ade80',H:'#facc15',AF:'#94a3b8',G:'#f472b6',CSM:'#facc15',JJK:'#818cf8',MHA:'#10b981',DS:'#f43f5e','':'#9aa0c0'};
const TYP={R:'Retail',W:'Web exclusive',E:'Event exclusive',S:'Store exclusive',C:'Custom','3P':'3rd party'};
const RAR={R:1,W:2,S:3,E:4,C:0,'3P':0};
const RARN=['Unknown','Common','Uncommon','Rare','Ultra rare'];
const NOW=new Date().toISOString().slice(0,7); // current month, e.g. 2026-11
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const CAT=RAW.trim().split('\n').map(l=>{const [id,n,d,t,s]=l.split('|');return{id:'b'+id,no:id,n,d,t,s}});
// Third-party figures: tp:true keeps them out of the official roster, timeline and character completion.
const TPC=TP.trim().split('\n').map(l=>{const [id,br,n,d,s,rt,ch]=l.split('|');return{id:'t'+id,no:id.startsWith('df')?id.slice(2):'',n,d,t:'3P',s,tp:true,br,rt:rt?+rt:null,ch:ch||''}});
// Other S.H.Figuarts lines live beside Dragon Ball; the line picker in Collection switches between them.
const CAT2=OTHER.trim().split('\n').map(l=>{const [id,n,d,t,s]=l.split('|');return{id,no:'',n,d,t,s}});
const LINES={db:{n:'Dragon Ball',s:['D','Z','S','GT','DA','G','H','AF'],c:'#ff8a1c',q:'Goku, Vegeta, Cell'},csm:{n:'Chainsaw Man',s:['CSM'],c:'#facc15',q:'Denji, Power, Makima'},jjk:{n:'Jujutsu Kaisen',s:['JJK'],c:'#818cf8',q:'Gojo, Itadori, Sukuna'},mha:{n:'My Hero Academia',s:['MHA'],c:'#10b981',q:'Deku, Bakugo, All Might'},ds:{n:'Demon Slayer',s:['DS'],c:'#f43f5e',q:'Tanjiro, Nezuko, Rengoku'},all:{n:'All lines',s:null,c:'#ffd23f',q:'any figure'}};
const lineOf=x=>{if(x.tp||x.t==='C')return 'db';for(const k in LINES)if(LINES[k].s&&LINES[k].s.includes(x.s))return k;return 'db'};
let line='db';try{const v=localStorage.getItem('capsule-vault-line');if(v&&LINES[v])line=v}catch(e){}
const inLine=x=>line==='all'||lineOf(x)===line;
const BRANDS=[...new Set(TPC.map(x=>x.br))].sort((a,b)=>a.localeCompare(b));
const KEY='capsule-vault-v1';
const $=i=>document.getElementById(i);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>(v<0?'-':'')+'$'+Math.abs(Math.round(v)).toLocaleString('en-US');
const money2=v=>'$'+Number(v).toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:2});
const pct=v=>(v>0?'+':'')+(v*100).toFixed(1)+'%';
const fd=d=>{if(!d)return'';const[y,m]=d.split('-');return (MON[+m-1]||'')+' '+y};
const num=v=>{const n=parseFloat(v);return isFinite(n)&&n>=0?n:null};
const stars=n=>n?'★'.repeat(n)+'☆'.repeat(4-n):'';
// A photo is stored as a path in the 'photos' bucket: "<user id>/<file>.jpg"
const okId=v=>typeof v==='string'&&/^[0-9a-f-]{36}\/[\w.-]{1,80}$/.test(v);
const photoUrl=p=>sb?sb.storage.from('photos').getPublicUrl(p).data.publicUrl:'';
const fresh=()=>({items:{},custom:[]});
const norm=o=>{const s=fresh();if(o&&typeof o==='object'){if(o.items&&typeof o.items==='object'){s.items=o.items;for(const i of Object.values(s.items)){if(!i||typeof i!=='object')continue;if(i.qty>1&&!Array.isArray(i.copies)){i.copies=Array.from({length:Math.min(i.qty,999)-1},()=>({}))}delete i.qty;if(i.copies&&!Array.isArray(i.copies))delete i.copies}}if(typeof o._t==='string')s._t=o._t.slice(0,40);if(o.photoPref==='catalog')s.photoPref='catalog';if(o.scanned)s.scanned=1;if(Array.isArray(o.kits))s.kits=o.kits.filter(k=>k&&typeof k.id==='string').slice(-500);if(typeof o.backedUp==='string')s.backedUp=o.backedUp.slice(0,10);if(Array.isArray(o.trades))s.trades=o.trades.filter(t=>t&&typeof t.id==='string').slice(-200);if(Array.isArray(o.shelves))s.shelves=o.shelves.filter(z=>z&&typeof z.id==='string'&&typeof z.n==='string').slice(0,50).map(z=>({id:z.id,n:z.n.slice(0,40),ids:Array.isArray(z.ids)?z.ids.filter(q=>typeof q==='string'):[]}));if(o.dash&&typeof o.dash==='object')s.dash={hide:Array.isArray(o.dash.hide)?o.dash.hide.filter(k=>typeof k==='string'):[],goal:num(o.dash.goal),budget:num(o.dash.budget)};if(Array.isArray(o.custom))s.custom=o.custom.filter(c=>c&&c.id&&c.n);if(Array.isArray(o.badges))s.badges=o.badges.filter(b=>typeof b==='string');if(o.sc&&typeof o.sc==='object')s.sc={on:!!o.sc.on,name:String(o.sc.name||'').slice(0,40),vals:!!o.sc.vals}}return s};
let state=fresh();
try{const r=localStorage.getItem(KEY);if(r)state=norm(JSON.parse(r))}catch(e){}
let wiping=false;
let view='all',year=null,cur=null,ref=null,assets=null,writing=false,again=false,saveT=null;
const all=()=>CAT.concat(CAT2,TPC,state.custom.map(c=>({id:c.id,no:'',n:c.n,d:c.d||'',t:'C',s:''})));
const it=id=>state.items[id]||{};
const today=()=>new Date().toISOString().slice(0,10);
// Ownership statuses. HAVE = in your hands (counts toward value); GONE = no longer yours.
const STAT={'':'Not owned',own:'Owned',want:'Wanted',pre:'Preordered',ship:'Awaiting shipment',sale:'For sale',trade:'For trade',sold:'Sold',traded:'Traded',arch:'Archived',cancel:'Canceled preorder'};
const HAVE=new Set(['own','ship','sale','trade']),GONE=new Set(['sold','traded','arch','cancel']);
const has=x=>HAVE.has(it(x.id).s);
const nCopies=i=>1+(Array.isArray(i.copies)?i.copies.length:0);
// What you spent: price + shipping + fees, plus any extra copies.
const cost=i=>(i.paid||0)+(i.shipc||0)+(i.fees||0)+(Array.isArray(i.copies)?i.copies.reduce((a,c)=>a+(+c.p||0),0):0);
const realized=i=>(i.s==='sold'||i.s==='traded')&&i.soldFor!=null?i.soldFor-cost(i):null;
const valOf=x=>{const i=it(x.id);const h=i.hist||[];return i.val!=null?i.val:(h.length?h[h.length-1][1]:null)};
const capSvg=(s,big)=>`<svg viewBox="0 0 16 16" style="color:${SCOL[s]||SCOL['']}" aria-hidden="true"><use href="#cap"/></svg>`;
// What an owned figure is worth in your records: latest logged value x copies, or what you paid if nothing is logged.
const worth=x=>{const i=it(x.id),v=valOf(x);return v!=null?v*nCopies(i):cost(i)};
const isDeal=x=>{const i=it(x.id);if(i.s!=='want'||i.target==null)return false;const v=valOf(x);return v!=null&&v<=i.target};
const retail=x=>{const m=it(x.id).msrp;return m!=null?m:(x.rt??null)};
const lineTag=x=>{const k=lineOf(x);return k==='db'||x.tp?'':`<span class="ltag" style="--lc:${LINES[k].c}">${esc(LINES[k].n)}</span>`};
const tpTag=x=>x.tp?`<span class="tp3" title="3rd party figure by ${esc(x.br)}">3P</span>`:'';
// Catalog photos (verified, with permission) live in js/catalog-images.js; personal photos stay in each user's storage.
const catImg=x=>{const c=IMAGES[x.id];return c&&c.f?c:null};
const mineFirst=()=>(state.photoPref||'mine')==='mine';
const userImg=i=>`<img src="${esc(photoUrl(i.photo))}" alt="" loading="lazy" decoding="async" class="uimg">`;
const catTag=c=>`<img src="${esc(c.t)}" alt="" loading="lazy" decoding="async" class="cimg"${c.w?` width="${c.w}" height="${c.h}"`:''}>`;
const thumb=(x,i)=>{const u=okId(i.photo),c=catImg(x);if(u&&(mineFirst()||!c))return userImg(i);if(c)return catTag(c);return capSvg(x.s)};
// Barcodes: catalog barcodes from the photo manifest, plus ones a user linked themselves.
const barIndex=()=>{const m=new Map();for(const [id,c] of Object.entries(IMAGES))if(c.jan)m.set(c.jan,id);for(const [id,i] of Object.entries(state.items))if(i&&i.bar)m.set(i.bar,id);return m};

function setSync(t){$('sync').textContent=t}
const DIRTY='capsule-vault-dirty';
function persist(){
  dirty=true;state._t=new Date().toISOString();try{localStorage.setItem(DIRTY,'1')}catch(e){}
  try{localStorage.setItem(KEY,JSON.stringify(state))}catch(e){}
  if(ref){clearTimeout(saveT);saveT=setTimeout(flush,700)}
}
async function flush(){
  if(!ref)return;
  if(wiping)return;
  if(writing){again=true;return}
  writing=true;
  try{
    // upsert = insert the row, or update it if this user already has one
    const {error}=await sb.from('vaults').upsert({user_id:myUid,data:state,updated_at:new Date().toISOString()});
    if(error)throw error;
    dirty=false;try{localStorage.removeItem(DIRTY)}catch(e){}setSync('Synced to your account. Open it on any device.');
  }
  catch(e){setSync('Saved on this device. Sync will retry on your next change.')}
  writing=false;
  if(again){again=false;flush();return}
  if(state.sc&&state.sc.on)pushShowcase();
}

/* ---------- Undo ---------- */
let undoSnap=null,undoTm=null,pendingDel=null;
function snap(msg){
  undoSnap=JSON.stringify(state);
  $('undoT').textContent=msg;$('undo').classList.add('show');
  clearTimeout(undoTm);undoTm=setTimeout(hideUndo,6000);
}
function hideUndo(){$('undo').classList.remove('show');undoSnap=null}
$('undoB').addEventListener('click',()=>{
  if(!undoSnap)return;
  if(pendingDel){clearTimeout(pendingDel.t);pendingDel=null}
  state=norm(JSON.parse(undoSnap));persist();hideUndo();
  if(cur){if(all().some(f=>f.id===cur))fill();else close()}
  render();
});

/* ---------- Showcase ---------- */
const SITE=location.origin+location.pathname;
let scWriting=false,scAgain=false;
const toHex=s=>[...new TextEncoder().encode(s)].map(b=>b.toString(16).padStart(2,'0')).join('');
const fromHex=h=>{try{return new TextDecoder().decode(new Uint8Array(h.match(/../g).map(x=>parseInt(x,16))))}catch(e){return null}};
const scLink=()=>myUid?SITE+'#sc-'+myUid:'';
function scDoc(){
  const L=all().filter(x=>has(x)).sort((a,b)=>(a.d||'9').localeCompare(b.d||'9'));
  const vals=!!(state.sc&&state.sc.vals);let total=0;
  const figs=L.map(x=>{const i=it(x.id),v=valOf(x);if(v!=null)total+=v;const f={id:x.id,n:x.n,d:x.d||'',s:x.s||''};if(vals&&v!=null)f.v=v;if(okId(i.photo))f.p=i.photo;return f});
  const d={name:(state.sc&&state.sc.name)||'',count:figs.length,figs,updated:new Date().toISOString().slice(0,10)};
  if(vals)d.total=Math.round(total);
  return d;
}
async function pushShowcase(){
  if(!sb||!myUid)return;
  if(scWriting){scAgain=true;return}
  scWriting=true;
  try{
    const {error}=await sb.from('showcases').upsert({user_id:myUid,data:scDoc(),updated_at:new Date().toISOString()});
    if(error)throw error;
    $('scMsg').textContent='Showcase is live and updates automatically when your shelf changes.';
  }
  catch(e){$('scMsg').textContent="Couldn't update your showcase. Try again in a moment."}
  scWriting=false;if(scAgain){scAgain=false;pushShowcase()}
}
function scPanel(){
  const on=!!(state.sc&&state.sc.on),ok=!!(sb&&myUid);
  $('scPub').textContent=on?'UPDATE NOW':'PUBLISH';
  $('scPub').disabled=!ok;
  for(const id of ['scCopy','scView','scDown'])$(id).classList.toggle('hide',!on||!ok);
  if(document.activeElement!==$('scName'))$('scName').value=(state.sc&&state.sc.name)||'';
  $('scVals').checked=!!(state.sc&&state.sc.vals);
  if(!ok)$('scMsg').textContent=sb?'Sign in to publish a showcase.':'Showcases need the cloud setup from the README.';
}
$('scPub').addEventListener('click',()=>{state.sc={on:true,name:$('scName').value.trim().slice(0,40),vals:$('scVals').checked};persist();pushShowcase();scPanel()});
$('scName').addEventListener('change',()=>{state.sc=Object.assign({on:false,vals:false},state.sc,{name:$('scName').value.trim().slice(0,40)});persist()});
$('scVals').addEventListener('change',()=>{state.sc=Object.assign({on:false,name:''},state.sc,{vals:$('scVals').checked});persist()});
$('scCopy').addEventListener('click',async()=>{const l=scLink();try{await navigator.clipboard.writeText(l);$('scMsg').textContent='Link copied. Anyone with it can view your shelf.'}catch(e){$('scMsg').textContent='Your link: '+l}});
$('scView').addEventListener('click',()=>{location.hash='sc-'+myUid});
$('scDown').addEventListener('click',async()=>{if(!sb||!myUid)return;try{const {error}=await sb.from('showcases').delete().eq('user_id',myUid);if(error)throw error;state.sc=Object.assign({},state.sc,{on:false});persist();scPanel();$('scMsg').textContent='Showcase taken down. The link no longer shows your shelf.'}catch(e){$('scMsg').textContent="Couldn't take it down. Try again."}});

async function route(){
  const m=/^#sc-([0-9a-f-]{36})$/.exec(location.hash);
  document.body.classList.toggle('scmode',!!m);$('scPage').classList.toggle('hide',!m);
  if(!m)return;
  window.scrollTo(0,0);
  const uid=m[1];
  $('spName').textContent='SHOWCASE';$('spSub').textContent='Loading...';$('spSum').textContent='';$('spShelf').innerHTML='';
  if(!sb){$('spSub').textContent='Showcases need the cloud setup from the README.';return}
  try{
    // Anyone can read showcases (the database rule allows it), signed in or not.
    const {data:row,error}=await sb.from('showcases').select('data').eq('user_id',uid).maybeSingle();
    if(error)throw error;
    if(!row){$('spSub').textContent="This showcase isn't public right now. It may have been taken down.";return}
    const d=row.data||{},figs=Array.isArray(d.figs)?d.figs:[];
    const nm=String(d.name||'').slice(0,40);
    $('spName').textContent=nm?nm.toUpperCase()+"'S VAULT":'A COLLECTOR’S VAULT';
    $('spSub').textContent=`${figs.length} Dragon Ball figure${figs.length===1?'':'s'} on display`+(typeof d.updated==='string'?' · updated '+d.updated:'');
    $('spSum').textContent=typeof d.total==='number'&&d.total>0?'Collection value about '+money(d.total):'';
    $('spShelf').innerHTML=figs.length?figs.map(f=>{const x={s:typeof f.s==='string'?f.s:''};return `<div class="sh"><span class="pic">${okId(f.p)?`<img src="${esc(photoUrl(f.p))}" alt="" loading="lazy">`:typeof f.id==='string'&&IMAGES[f.id]&&IMAGES[f.id].f?catTag(IMAGES[f.id]):capSvg(x.s)}</span><span class="cap">${esc(f.n)}</span><span class="pv">${typeof f.v==='number'?esc(money2(f.v)):'&nbsp;'}</span></div>`}).join(''):'<p class="empty" style="grid-column:1/-1">This shelf is empty for now.</p>';
  }catch(e){$('spSub').textContent="Couldn't load this showcase right now."}
}
window.addEventListener('hashchange',route);
$('spBack').addEventListener('click',()=>{location.hash='';route();render()});

function stats(){
  const L=all();let own=0,ownTp=0,paid=0,val=0,want=0,soon=0,deal=0,copies=0,real=0;
  for(const x of L){const i=it(x.id);if(x.d>NOW)soon++;if(i.s==='want')want++;if(isDeal(x))deal++;if(HAVE.has(i.s)){if(x.tp)ownTp++;else own++;paid+=cost(i);val+=worth(x);copies+=nCopies(i)}const rz=realized(i);if(rz!=null)real+=rz}
  // The headline counts every figure you own; third-party ones are called out separately.
  $('sOwn').textContent=String(own+ownTp);$('sOwnL').textContent='UNIQUE FIGURES';
  $('sCopies').textContent=String(copies);$('sReal').textContent=(real>0?'+':'')+money(real);$('sRealBox').className='st'+(real>0?' g':real<0?' r':'');
  $('sVal').textContent=money(val);$('sPaid').textContent=money(paid);
  const g=val-paid;$('sGain').textContent=(g>0?'+':'')+money(g);
  $('sGainBox').className='st'+(g>0?' g':g<0?' r':'');
  const LL=L.filter(inLine);
  $('cAll').textContent=LL.filter(x=>!x.tp).length;$('cTp').textContent=TPC.length;$('cOwn').textContent=LL.filter(x=>has(x)).length;$('cWant').textContent=want;$('cSoon').textContent=soon;
  let hist=0,pre=0,swap=0;for(const x of LL){const st=it(x.id).s;if(GONE.has(st))hist++}for(const x of L){const st=it(x.id).s;if(st==='pre'||st==='ship')pre++;if(st==='sale'||st==='trade')swap++}
  $('cHist').textContent=hist;$('cPre').textContent=pre;$('cSwap').textContent=swap;$('cCmp').textContent=cmpIds.length||'';$('cKit').textContent=(state.kits||[]).length||'';$('sWant').textContent=String(want);
  $('cDeal').textContent=deal;$('tDeal').classList.toggle('hot',deal>0);
  return L;
}
function timeline(L){
  const ys={};for(let y=2009;y<=2027;y++)ys[y]={n:0,o:0};
  const tv=view==='tp';L=L.filter(x=>!!x.tp===tv&&inLine(x));
  for(const x of L){const y=+String(x.d).slice(0,4);if(ys[y]){ys[y].n++;if(has(x))ys[y].o++}}
  const max=Math.max(...Object.values(ys).map(v=>v.n),1);
  const keys=Object.keys(ys);
  $('yrs').innerHTML=keys.map(y=>{const v=ys[y];return `<button class="yr${year===y?' on':''}" data-y="${y}" aria-label="${y}: ${v.n} releases, ${v.o} owned"><span class="n">${v.n}</span><span class="b" style="height:${v.n/max*100}%"><span class="o" style="height:${v.n?v.o/v.n*100:0}%"></span></span></button>`}).join('');
  $('lbl').innerHTML=keys.map((y,i)=>`<span>${i%3===0||i===keys.length-1?"'"+y.slice(2):''}</span>`).join('');
  $('tlT').textContent=year?`YEAR ${year} · TAP TO CLEAR`:tv?'3RD PARTY RELEASES BY YEAR':'RELEASES BY YEAR';
}
function list(L){
  const q=$('q').value.trim().toLowerCase(),fs=$('fs').value,ft=$('ft').value,fb=$('fb').value,so=$('so').value,tv=view==='tp';
  let r=L.filter(x=>{const i=it(x.id);
    if(scr==='col'&&!inLine(x))return false;
    if(view==='all'&&x.tp)return false;
    if(tv&&!x.tp)return false;
    if(tv&&fb&&x.br!==fb)return false;
    if(view==='own'&&!HAVE.has(i.s))return false;
    if(view==='pre'&&!(i.s==='pre'||i.s==='ship'))return false;
    if(view==='hist'&&!GONE.has(i.s))return false;
    if(view==='swap'&&!(i.s==='sale'||i.s==='trade'))return false;
    if((view==='all'||view==='tp')&&i.s==='arch'&&!q)return false;
    if(view==='want'&&i.s!=='want')return false;
    if(view==='soon'&&!(x.d>NOW))return false;
    if(view==='deal'&&!isDeal(x))return false;
    if(year&&!String(x.d).startsWith(year))return false;
    if(fs&&x.s!==fs)return false;if(ft&&!tv&&x.t!==ft)return false;
    if(q&&!(x.n.toLowerCase().includes(q)||(x.ch||'').toLowerCase().includes(q)||(i.notes||'').toLowerCase().includes(q)||(x.tp&&(x.br+' '+x.ch).toLowerCase().includes(q))))return false;
    return true});
  const g=x=>{const v=valOf(x),p=it(x.id).paid;return v!=null&&p!=null?v-p:-1e12};
  r.sort(so==='old'?(a,b)=>a.d.localeCompare(b.d):so==='az'?(a,b)=>a.n.localeCompare(b.n):so==='val'?(a,b)=>(valOf(b)??-1)-(valOf(a)??-1):so==='gain'?(a,b)=>g(b)-g(a):so==='rare'?(a,b)=>RAR[b.t]-RAR[a.t]||a.d.localeCompare(b.d):(a,b)=>b.d.localeCompare(a.d));
  if(!r.length){$('list').innerHTML=`<li class="empty">${view==='own'?'NO FIGURES YET. Tap OWN on any figure in the roster.':view==='want'?'WISHLIST EMPTY. Tap WANT on a figure to add it.':view==='soon'?'NOTHING COMING SOON in this line.':view==='deal'?'NO DEALS YET. Set a wishlist target price, then log values. When a value drops to your target, it shows up here.':'NO MATCH. Try another search or filter.'}</li>`;return}
  $('list').innerHTML=r.map(x=>{const i=it(x.id),v=valOf(x);let vh='';
    if(v!=null){const d=i.paid!=null?v-i.paid:null;vh=esc(money2(v))+(d!=null&&d!==0?`<small class="${d>0?'up':'dn'}">${d>0?'+':'-'}${esc(money(Math.abs(d)))}</small>`:'')}
    else if(i.s==='want'&&i.target!=null)vh=`<small>target ${esc(money2(i.target))}</small>`;
    const soon=(x.d>NOW?' · <span class="soon">COMING</span>':'')+(isDeal(x)?'<span class="deal">DEAL</span>':'')+(i.s&&i.s!=='own'&&i.s!=='want'?`<span class="stag">${esc(STAT[i.s].toUpperCase())}</span>`:'')+(i.fav?' <span class="star" title="Grail">★</span>':'');
    return `<li class="row${selMode&&sel.has(x.id)?' picked':''}" data-id="${esc(x.id)}">${selMode?`<input type="checkbox" class="pick" data-act="pick" aria-label="Select ${esc(x.n)}"${sel.has(x.id)?' checked':''}>`:''}<button class="open" data-act="open"><span class="th">${thumb(x,i)}</span><span class="nm">${tpTag(x)}${line!=='db'||scr!=='col'?lineTag(x):''}${esc(x.n)}</span><span class="meta">${esc(fd(x.d))} · ${x.tp?esc(x.br)+(x.ch?' · '+esc(x.ch):''):esc(SER[x.s]||'Your entry')+' · '+`<span class="stars" title="${RARN[RAR[x.t]]}">${stars(RAR[x.t])}</span>`}${soon}</span></button><span class="val">${vh}</span><span class="tg"><button class="own" data-act="own" aria-pressed="${HAVE.has(i.s)}">OWN</button><button class="want" data-act="want" aria-pressed="${i.s==='want'}">WANT</button></span></li>`}).join('');
}
const CHARS=[
  ['Son Goku',n=>/goku/i.test(n)&&!/goku black/i.test(n)],
  ['Vegeta',n=>/vegeta/i.test(n)],
  ['Son Gohan',n=>/gohan/i.test(n)],
  ['Piccolo',n=>/piccolo/i.test(n)&&!/king piccolo/i.test(n)],
  ['Frieza',n=>/frieza/i.test(n)],
  ['Trunks',n=>/trunks/i.test(n)],
  ['Krillin',n=>/krillin/i.test(n)],
  ['Broly',n=>/broly/i.test(n)],
  ['Cell',n=>/\bcell\b/i.test(n)],
  ['Androids',n=>/android/i.test(n)],
  ['Majin Buu',n=>/buu/i.test(n)],
  ['Vegito & Gogeta',n=>/vegito|gogeta/i.test(n)],
  ['Goku Black & Zamasu',n=>/goku black|zamasu/i.test(n)],
  ['Beerus & Whis',n=>/beerus|\bwhis\b/i.test(n)],
  ['Ginyu Force',n=>/ginyu|jeice|recoome|burter|guldo/i.test(n)],
  ['Cooler',n=>/cooler/i.test(n)]
];
const CHL=Object.assign({db:CHARS},CHL_OTHER);
const ALLCHARS=Object.values(CHL).flat();
const charsFor=()=>line==='all'?ALLCHARS:CHL[line];
function achievements(L){
  const owned=L.filter(x=>has(x));
  let val=0,doubled=0,dayOne=0;
  for(const x of owned){const i=it(x.id),v=valOf(x);val+=worth(x);if(v!=null&&i.paid&&v>=2*i.paid)doubled=1;if(i.date&&x.d&&i.date.slice(0,7)===x.d)dayOne=1}
  const logs=Object.values(state.items).reduce((a,i)=>a+((i.hist||[]).length),0);
  const photos=Object.values(state.items).filter(i=>okId(i.photo)).length;
  const series=new Set(owned.map(x=>x.s).filter(Boolean)).size;
  const maxChar=Math.max(0,...ALLCHARS.map(([,f])=>owned.filter(x=>!x.tp&&f(x.n)).length));
  const ys={};for(const x of L){if(!x.d||x.d>NOW||x.t==='C'||x.tp)continue;const y=x.d.slice(0,4);(ys[y]=ys[y]||[]).push(x)}
  const fullYear=Object.values(ys).some(a=>a.length>=2&&a.every(x=>has(x)))?1:0;
  const c=t=>owned.filter(x=>x.t===t).length;
  return [
    ['first','FIRST CAPSULE','Own your first figure',owned.length,1],
    ['squad','SQUAD UP','Own 10 figures',owned.length,10],
    ['elite','ELITE WARRIOR','Own 25 figures',owned.length,25],
    ['legend','LEGENDARY COLLECTOR','Own 50 figures',owned.length,50],
    ['god','GOD TIER','Own 100 figures',owned.length,100],
    ['9000',"IT'S OVER 9000","Collection worth over $9,000",Math.round(val),9001,1],
    ['event','EVENT HUNTER','Own 5 event exclusives',c('E'),5],
    ['web','WEB WARRIOR','Own 10 web exclusives',c('W'),10],
    ['lines','CROSSOVER','Own figures from 2 different S.H.Figuarts lines',new Set(owned.filter(x=>!x.tp&&x.t!=='C').map(lineOf)).size,2],
    ['multi','MULTIVERSE','Own figures from 5 different series',series,5],
    ['fan','SUPER FAN','Own 10 figures of one character',maxChar,10],
    ['old','OLD SCHOOL','Own a figure released 2009 to 2012',owned.filter(x=>x.d&&x.d<'2013').length,1],
    ['year','FULL YEAR','Own every release from one year',fullYear,1],
    ['day1','DAY ONE','Buy a figure in its release month',dayOne,1],
    ['power','POWER UP','Own a figure worth 2x what you paid',doubled,1],
    ['scout','PRICE SCOUT','Log 25 prices',logs,25],
    ['photo','PHOTOGRAPHER','Add 10 photos of your figures',photos,10],
    ['dream','DREAM LIST','Put 10 figures on your wishlist',L.filter(x=>it(x.id).s==='want').length,10],
    ['indie','INDIE SPIRIT','Own a 3rd party figure',owned.filter(x=>x.tp).length,1],
    ['brands','BRAND HOPPER','Own 3rd party figures from 3 different makers',new Set(owned.filter(x=>x.tp).map(x=>x.br)).size,3],
    ...moreBadges(L,owned),
    ['deal','DEAL SPOTTER','Catch a wishlist figure at your target',L.filter(isDeal).length,1]
  ].map(([id,name,desc,cur,goal,isMoney])=>({id,name,desc,cur:Math.min(cur,goal),goal,isMoney,got:cur>=goal}));
}
let toastQ=[],toasting=false;
function toast(title,msg){toastQ.push([title,msg]);if(!toasting)nextToast()}
function nextToast(){
  const t=toastQ.shift(),el=$('toast');if(!t){toasting=false;el.classList.remove('show');return}
  toasting=true;el.innerHTML=`<svg viewBox="0 0 16 16" aria-hidden="true"><use href="#medal"/></svg><div><b>${esc(t[0])}</b><span>${esc(t[1])}</span></div>`;
  el.classList.add('show');setTimeout(()=>{el.classList.remove('show');setTimeout(nextToast,400)},2800);
}
function checkBadges(A){
  const got=A.filter(a=>a.got).map(a=>a.id);
  if(!Array.isArray(state.badges)){state.badges=got;return}
  const fresh=A.filter(a=>a.got&&!state.badges.includes(a.id));
  if(!fresh.length)return;
  for(const a of fresh)toast('BADGE UNLOCKED',a.name);
  state.badges=[...new Set(state.badges.concat(got))];persist();
}
function badges(L,A){
  const n=A.filter(a=>a.got).length;
  $('bSum').textContent=`BADGES · ${n} OF ${A.length} UNLOCKED`;
  $('bgrid').innerHTML=A.map(a=>`<div class="bdg ${a.got?'got':'lock'}"><svg viewBox="0 0 16 16" aria-hidden="true"><use href="#medal"/></svg><div><b>${esc(a.name)}</b><span>${esc(a.desc)}</span><div class="prog" title="${a.cur} of ${a.goal}"><i style="width:${a.cur/a.goal*100}%"></i></div><span>${a.got?'Unlocked':esc(a.isMoney?money(a.cur)+' of '+money(a.goal):a.cur+' of '+a.goal)}</span></div></div>`).join('');
  const cat=L.filter(x=>x.t!=='C'&&!x.tp&&inLine(x));
  $('chars').innerHTML=charsFor().map(([name,f])=>{const all=cat.filter(x=>f(x.n)),o=all.filter(x=>has(x)).length;return `<button class="chr${o&&o===all.length?' done':''}" data-c="${esc(name)}"><span>${esc(name)}</span><span class="prog"><i style="width:${all.length?o/all.length*100:0}%"></i></span><em>${o}/${all.length}</em></button>`}).join('');
}
let shSel='';
function shelfView(L){
  const sh=state.shelves||[];if(shSel&&!sh.some(z=>z.id===shSel))shSel='';
  $('shChips').innerHTML=`<button class="lchip" data-sh="" aria-pressed="${!shSel}" style="--lc:var(--acc)"><i></i>All owned</button>`+sh.map(z=>`<button class="lchip" data-sh="${esc(z.id)}" aria-pressed="${shSel===z.id}" style="--lc:var(--acc)"><i></i>${esc(z.n)} <em>${z.ids.length}</em></button>`).join('');
  $('shRen').classList.toggle('hide',!shSel);$('shDel').classList.toggle('hide',!shSel);
  const cur_=sh.find(z=>z.id===shSel);
  const o=(cur_?cur_.ids.map(byId).filter(Boolean):L.filter(x=>has(x)&&inLine(x))).sort((a,b)=>(a.d||'9').localeCompare(b.d||'9'));
  let val=0;for(const x of o)val+=worth(x);
  $('shSum').textContent=o.length?`${o.length} figure${o.length===1?'':'s'} on display · worth ${money(val)} · oldest first`:'';
  if(cur_&&!o.length){$('shSum').textContent='';$('shelf').innerHTML=`<p class="empty" style="grid-column:1/-1">THIS SHELF IS EMPTY. Open a figure and tick this shelf under SHELVES, or use SELECT in the Roster.</p>`;return}
  $('shelf').innerHTML=o.length?o.map(x=>{const i=it(x.id),v=valOf(x);return `<button class="sh" data-id="${esc(x.id)}" aria-label="${esc(x.n)}"><span class="pic">${thumb(x,i)}</span><span class="cap">${esc(x.n)}</span><span class="pv">${v!=null?esc(money2(v)):'&nbsp;'}</span></button>`}).join(''):`<p class="empty" style="grid-column:1/-1">YOUR SHELF IS EMPTY. Tap OWN on figures in the roster to put them on display.</p>`;
}
/* ---------- Screens (bottom navigation) ---------- */
let scr='home';
const SCR={home:'scrHome',col:'scrBrowse',disc:'scrBrowse',scan:'scrScan',prof:'scrProf'};
const DEFV={col:'all',disc:'deal'};
function setScr(s,v){
  if(!SCR[s])s='home';
  if(s!==scr){scr=s;year=null}
  if(s==='col'||s==='disc'){const okv=[...$('tabs').querySelectorAll(`[data-scr="${s}"][data-v]`)].map(b=>b.dataset.v);view=v&&okv.includes(v)?v:okv.includes(view)?view:DEFV[s]}
  for(const b of $('bnav').querySelectorAll('[data-scr]'))b.toggleAttribute('aria-current',b.dataset.scr===s);
  for(const k of new Set(Object.values(SCR)))$(k).classList.toggle('hide',k!==SCR[s]);
  try{history.replaceState(null,'',s==='home'?location.pathname:'#'+s)}catch(e){}
  render();window.scrollTo(0,0);
}
function render(){
  const L=stats();const A=achievements(L);
  const br=scr==='col'||scr==='disc';
  if(br){
    for(const t of $('tabs').children)t.classList.toggle('hide',t.dataset.scr!==scr||(t.dataset.v==='tp'&&line!=='db'&&line!=='all'));
    for(const t of $('tabs').querySelectorAll('[data-v]'))t.setAttribute('aria-pressed',String(t.dataset.v===view));
    $('brT').textContent=scr==='col'?'VAULT':'DISCOVER';
    $('lines').classList.toggle('hide',scr!=='col');$('tlBox').classList.toggle('hide',scr!=='col');
    linesUI();if(scr==='col')timeline(L);
    $('catNote').textContent=scr==='col'?CATNOTE[line]||'':view==='pre'?preSummary(L):'';
  }
  if(scr==='home')home(L);
  if(scr==='prof'){badges(L,A);dashCfgUI();delUI()}
  const sv=view==='shelf',av=view==='ai',cv=view==='chars',mv=view==='cmp',tv2=view==='trade',yv=view==='money',tmv=view==='time',kv2=view==='kit',panel=sv||av||cv||mv||tv2||yv||tmv||kv2;$('vKit').classList.toggle('hide',!kv2);
  $('vTrade').classList.toggle('hide',!tv2);$('vMoney').classList.toggle('hide',!yv);$('vTime').classList.toggle('hide',!tmv);
  $('list').classList.toggle('hide',panel);$('vShelf').classList.toggle('hide',!sv);$('vAi').classList.toggle('hide',!av);$('vChars').classList.toggle('hide',!cv);$('vCmp').classList.toggle('hide',!mv);$('fbox').classList.toggle('hide',panel);
  $('bulk').classList.toggle('hide',!selMode||panel||!br);
  const tv=view==='tp';$('tpNote').classList.toggle('hide',!tv);$('fb').classList.toggle('hide',!tv);$('ft').classList.toggle('hide',tv);
  
  if(br){if(sv){shelfView(L);scPanel()}else if(av)aiAvail();else if(cv)badges(L,A);else if(mv)cmpView();else if(tv2)tradeView();else if(yv)moneyView(L);else if(tmv)timeView();else if(kv2)kitView();else list(L)}
  checkBadges(A);
}
function setView(v){view=v;render()}
const CATNOTE={db:'Catalog from the Kanzenshuu S.H.Figuarts list and Tamashii Web announcements, current to November 2026. Dates are Japanese release months. Rarity stars are an estimate from how each figure was sold.'};
for(const k of ['csm','jjk','mha','ds','all'])CATNOTE[k]='Dragon Ball from the Kanzenshuu S.H.Figuarts list; Chainsaw Man, Jujutsu Kaisen, My Hero Academia and Demon Slayer from Tamashii Web product pages, current to December 2026, without reissues. Dates are Japanese release months.';
function preSummary(L){const P=L.filter(x=>it(x.id).s==='pre'||it(x.id).s==='ship'),dep=P.reduce((a,x)=>a+(it(x.id).paid||0),0),bal=P.reduce((a,x)=>a+(it(x.id).bal||0),0),late=P.filter(x=>{const i=it(x.id);return i.eta&&i.eta<today()&&i.s!=='ship'}).length;
  return P.length?`${P.length} open preorder${P.length===1?'':'s'} · ${money(dep)} in deposits · ${money(bal)} still due${late?` · ${late} past expected delivery`:''}. Open one to set deadlines, track shipping, add it to your calendar or mark it received.`:''}
function linesUI(){
  $('lines').innerHTML=Object.entries(LINES).map(([k,l])=>`<button class="lchip" data-l="${k}" aria-pressed="${k===line}" style="--lc:${l.c}"><i></i>${esc(l.n)}</button>`).join('');
  $('q').placeholder='Search '+LINES[line].q+'...';
}
function setLine(l){
  if(!LINES[l])return;line=l;try{localStorage.setItem('capsule-vault-line',l)}catch(e){}
  if(view==='tp'&&l!=='db'&&l!=='all')view='all';
  $('fs').value='';year=null;fsOpts();render();
}
function fsOpts(){const ks=line==='all'?Object.keys(SER):LINES[line].s;$('fs').innerHTML='<option value="">All series</option>'+(ks.length>1?ks.map(k=>`<option value="${k}">${esc(SER[k])}</option>`).join(''):'');$('fs').classList.toggle('hide',ks.length<2)}

function wishPick(){
  const bud=num($('wBud').value);const out=$('wRes');
  try{if(bud!=null)localStorage.setItem('capsule-vault-budget',String(bud))}catch(e){}
  const mode=$('wMode').value,reason=new Map();
  const est=x=>{const v=valOf(x);return v!=null?v:(it(x.id).target??retail(x)??null)};
  const rel=all().filter(x=>x.t!=='C'&&!(x.d>NOW)),notMine=x=>!has(x)&&!GONE.has(it(x.id).s)&&it(x.id).s!=='pre';
  let W;
  if(mode==='wish'){W=all().filter(x=>it(x.id).s==='want');const pr=Math.min(...W.map(x=>it(x.id).pri||9));if(pr<9){W=W.filter(x=>(it(x.id).pri||9)===pr);W.forEach(x=>reason.set(x.id,'It\'s a priority '+pr+' on your wishlist.'))}}
  else if(mode==='deal'){W=all().filter(isDeal);W.forEach(x=>reason.set(x.id,'Its latest logged price is at or under your target.'))}
  else if(mode==='grail'){W=all().filter(x=>it(x.id).fav&&!has(x));W.forEach(x=>reason.set(x.id,'You marked it as a grail and don\'t own it yet.'))}
  else if(mode==='char'){const by=[];for(const [nm,f] of ALLCHARS){const a=rel.filter(x=>!x.tp&&f(x.n)),o=a.filter(has).length,miss=a.filter(notMine);if(o&&miss.length)by.push({nm,miss,o,n:a.length})}by.sort((a,b)=>a.miss.length-b.miss.length);W=by.length?by[0].miss:[];if(by.length)W.forEach(x=>reason.set(x.id,`You own ${by[0].o} of ${by[0].n} ${by[0].nm} figures. This gets you closer to all of them.`))}
  else if(mode==='series'){const g={};for(const x of rel.filter(q=>!q.tp)){(g[x.s]=g[x.s]||[]).push(x)}const by=Object.entries(g).map(([k,a])=>({k,a,o:a.filter(has).length,miss:a.filter(notMine)})).filter(q=>q.o&&q.miss.length).sort((a,b)=>a.miss.length-b.miss.length);W=by.length?by[0].miss:[];if(by.length)W.forEach(x=>reason.set(x.id,`You own ${by[0].o} of ${by[0].a.length} ${SER[by[0].k]} figures.`))}
  else if(mode==='trans'){const mine=all().filter(has);W=rel.filter(x=>notMine(x)&&!x.tp&&mine.some(m=>m.id!==x.id&&sameChar(m,x)));W.forEach(x=>reason.set(x.id,'You have this character, but not this version.'))}
  else{W=rel.filter(x=>notMine(x)&&est(x)!=null);W.forEach(x=>reason.set(x.id,valOf(x)!=null?'Based on a price you logged.':'Based on its launch price.'))}
  if(!W.length){out.innerHTML=`<p>${mode==='wish'?'Your wishlist is empty. Tap WANT on a few figures first, then come back and make a wish.':mode==='deal'?'No deals right now. Set a wishlist target and log prices to find them.':mode==='grail'?'No unowned grails. Open a figure and tap ★ GRAIL to set one.':mode==='budget'?'No priced figures to choose from yet.':'Nothing to suggest yet. Mark the figures you own first.'}</p>`;return}
  let pool=bud==null?W:W.filter(x=>est(x)!=null&&est(x)<=bud),note='';
  if(!pool.length){
    const unk=W.filter(x=>est(x)==null);
    if(unk.length){pool=unk;note="Nothing on your wishlist has a known price inside that budget, so here's one with no price logged yet. Check eBay sold to see if it fits."}
    else{const ch=W.slice().sort((a,b)=>est(a)-est(b))[0];out.innerHTML=`<p>Every wishlist figure is over ${esc(money(bud))}. The cheapest is <b>${esc(ch.n)}</b> at about ${esc(money2(est(ch)))}, so you'd need ${esc(money(est(ch)-bud))} more.</p>`;return}
  }
  const bag=[];for(const x of pool){bag.push(x);if(isDeal(x))bag.push(x,x)}
  const x=bag[Math.floor(Math.random()*bag.length)],i=it(x.id),e=est(x);
  const why=[reason.get(x.id)||'',isDeal(x)&&mode!=='deal'?'It is at or under your target price right now.':'',e!=null&&bud!=null?`It fits your budget with ${money(bud-e)} to spare.`:''].filter(Boolean).join(' ');
  out.innerHTML=`<div class="wport">${thumb(x,i)}</div><h3>YOUR WISH IS GRANTED</h3><p style="color:var(--ink);font-size:1.15em">${esc(x.n)}</p><p>${e!=null?'About '+esc(money2(e))+(valOf(x)==null?' (your target)':''):'No price logged yet'}${isDeal(x)?' <span class="deal">DEAL</span>':''}</p><p>${esc(why||note)}</p><div class="acts"><button class="pbtn" id="wAgain">WISH AGAIN</button><button class="pbtn gold" id="wOpen" data-id="${esc(x.id)}">OPEN FIGURE</button></div>`;
}

function upd(id,patch){
  if(HAVE.has(patch.s)&&!it(id).added)patch=Object.assign({added:today()},patch);
  const i=Object.assign({},it(id),patch);
  for(const k in i)if(i[k]===null||i[k]===''||(Array.isArray(i[k])&&!i[k].length))delete i[k];
  if(Object.keys(i).length)state.items[id]=i;else delete state.items[id];
  persist();
}

function months(a,b){const[ya,ma]=a.split('-').map(Number),[yb,mb]=b.split('-').map(Number);return (yb-ya)*12+(mb-ma)}
function age(d){if(!d)return'—';const m=months(d,NOW);if(m<0)return 'in '+(-m)+' mo';const y=Math.floor(m/12),r=m%12;return (y?y+' yr ':'')+(r||!y?r+' mo':'')}

function chart(){
  const s=$('eChart');if(!cur){s.innerHTML='';return}
  const h=it(cur).hist||[],W=s.clientWidth,H=s.clientHeight;if(!W)return;
  if(h.length<2){s.innerHTML=`<text class="ct-t" x="${W/2}" y="${H/2}" text-anchor="middle">${h.length?'Log one more value to see the trend':'No prices logged yet. Log a sale below.'}</text>`;return}
  const L=56,R=14,T=16,B=26,vs=h.map(p=>p[1]),paid=it(cur).paid;
  let mn=Math.min(...vs,paid??Infinity),mx=Math.max(...vs,paid??-Infinity);if(mx===mn){mx+=1;mn=Math.max(0,mn-1)}
  const X=k=>L+k/(h.length-1)*(W-L-R),Y=v=>T+(1-(v-mn)/(mx-mn))*(H-T-B);
  const up=vs[vs.length-1]>=vs[0],cs=getComputedStyle(document.documentElement),c=(cs.getPropertyValue(up?'--up':'--dn')||(up?'#4ade80':'#ff5a5a')).trim();
  let g='';for(const v of [mn,(mn+mx)/2,mx]){g+=`<line class="ct-g" x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ct-t" x="${L-6}" y="${Y(v)+5}" text-anchor="end">${esc(money(v))}</text>`}
  if(paid!=null)g+=`<line class="ct-p" x1="${L}" x2="${W-R}" y1="${Y(paid)}" y2="${Y(paid)}"/><text class="ct-pt" x="${W-R}" y="${Y(paid)-5}" text-anchor="end">paid</text>`;
  const step=h.map((p,k)=>(k?`H${X(k)}V${Y(p[1])}`:`M${X(0)},${Y(p[1])}`)).join('');
  const lbl=W<520?[0,h.length-1]:[0,Math.floor((h.length-1)/2),h.length-1];
  g+=[...new Set(lbl)].map(k=>`<text class="ct-t" x="${X(k)}" y="${H-6}" text-anchor="${k===0?'start':k===h.length-1?'end':'middle'}">${esc(h[k][0])}</text>`).join('');
  s.innerHTML=g+`<path d="${step}" fill="none" stroke="${esc(c)}" stroke-width="3" shape-rendering="crispEdges"/>`+h.map((p,k)=>`<rect class="ct-pt2" x="${X(k)-4}" y="${Y(p[1])-4}" width="8" height="8" fill="${esc(c)}"/>`).join('');
}
const ro=new ResizeObserver(chart);ro.observe($('eFig'));

const RATE=[['sculpt','Sculpt'],['art','Articulation'],['paint','Paint quality'],['acc','Accessories'],['vfm','Value for money'],['all','Overall']];
const DEF=[['paint','Paint defects'],['scratch','Scratches'],['loose','Loose joints'],['broken','Broken joints'],['missing','Missing parts'],['yellow','Yellowing / discoloration']];
const ACCST={inc:'Included',miss:'Missing',dmg:'Damaged',repl:'Replaced',cust:'Custom'};
const CONDS=['Sealed / MISB','Opened, complete','Loose','Missing parts'];
let cmpIds=[];try{const v=JSON.parse(localStorage.getItem('capsule-vault-cmp')||'[]');if(Array.isArray(v))cmpIds=v.filter(x=>typeof x==='string').slice(0,4)}catch(e){}
const saveCmp=()=>{try{localStorage.setItem('capsule-vault-cmp',JSON.stringify(cmpIds))}catch(e){}};
const median=a=>{const b=a.slice().sort((x,y)=>x-y),m=b.length>>1;return b.length%2?b[m]:(b[m-1]+b[m])/2};
const kv=rows=>rows.filter(r=>r).map(([k,val])=>`<div><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`).join('');
function fill(){
  const x=all().find(f=>f.id===cur);if(!x)return close();const i=it(cur);
  $('eName').textContent=x.n;
  $('eMeta').textContent=(x.tp?[x.br,x.no?'#'+x.no:'',fd(x.d),SER[x.s],x.ch,'3rd party']:[x.no?'#'+x.no:'',fd(x.d),SER[x.s]||'Your entry',TYP[x.t]]).filter(Boolean).join(' · ')+(x.d>NOW?' · COMING':'');
  const c=catImg(x),slides=[];
  if(okId(i.photo))slides.push({src:photoUrl(i.photo),full:photoUrl(i.photo),tag:'YOUR PHOTO',cr:'',cls:'uimg'});
  if(c){slides.push({src:c.f,full:c.f,tag:'CATALOG PHOTO',cr:c.c,cls:'cimg'});for(const g of c.g||[])slides.push({src:g.f,full:g.f,tag:g.k==='packaging'?'PACKAGING':'CATALOG PHOTO',cr:g.c,cls:'cimg'})}
  if(!mineFirst()&&slides.length>1&&slides[0].tag==='YOUR PHOTO')slides.push(slides.shift());
  $('ePort').innerHTML=slides.length?`<div class="gal" id="eGal">${slides.map((sl,k)=>`<figure class="slide"><img src="${esc(sl.src)}" alt="${esc(sl.tag.toLowerCase()+' of '+x.n)}" class="${sl.cls}" data-zoom="${esc(sl.full)}"${k?' loading="lazy"':''}><figcaption><span class="tag">${esc(sl.tag)}</span>${sl.cr?`<span class="cr">Photo: ${esc(sl.cr)}</span>`:''}</figcaption></figure>`).join('')}</div>${slides.length>1?`<div class="dots">${slides.map((_,k)=>`<i${k?'':' class="on"'}></i>`).join('')}</div>`:''}`:capSvg(x.s)+`<span class="tag">NO PHOTO YET</span>`;
  const gal=$('eGal');if(gal&&slides.length>1)gal.addEventListener('scroll',()=>{const k=Math.round(gal.scrollLeft/gal.clientWidth);[...$('ePort').querySelectorAll('.dots i')].forEach((d,j)=>d.classList.toggle('on',j===k))},{passive:true});
  const qn=encodeURIComponent(x.tp?x.br+' '+x.n+' Dragon Ball figure':'S.H.Figuarts '+x.n);
  $('eG').href='https://www.google.com/search?tbm=isch&q='+qn;
  $('eL').href='https://www.ebay.com/sch/i.html?_nkw='+qn;
  $('eB').href='https://www.ebay.com/sch/i.html?_nkw='+qn+'&LH_Sold=1&LH_Complete=1';
  $('eUp').classList.toggle('hide',!assets);$('eRm').classList.toggle('hide',!assets||!okId(i.photo));
  if(!assets)$('eUpMsg').textContent=sb?'Sign in to upload photos.':'Photo uploads need the cloud setup from the README.';else $('eUpMsg').textContent='';
  // Quick actions
  $('eStat').value=i.s||'';
  $('eFav').setAttribute('aria-pressed',String(!!i.fav));$('eCmp').setAttribute('aria-pressed',String(cmpIds.includes(cur)));
  const nc=nCopies(i);
  $('eOwnNote').textContent=HAVE.has(i.s)?`In your vault${nc>1?' · '+nc+' copies':''}${i.spot?' · stored in '+i.spot:''}`:i.s==='pre'?'You preordered this.':GONE.has(i.s)?STAT[i.s]+(i.soldOn?' on '+fdd(i.soldOn):''):i.s==='want'?'On your wishlist.':'';
  for(const el of document.querySelectorAll('#scrim .sold'))el.classList.toggle('hide',!(i.s==='sold'||i.s==='traded'));
  $('ePre').classList.toggle('hide',!(i.s==='pre'||i.s==='ship'));$('eHunt').classList.toggle('hide',!(i.s==='want'||(i.fav&&!HAVE.has(i.s))));
  $('eDep').value=i.s==='pre'||i.s==='ship'?(i.paid??''):'';
  const sr=Array.isArray(i.srch)?i.srch:[];$('eSrch').innerHTML=sr.map((q,k)=>`<li><a href="${esc(q.u)}" target="_blank" rel="noopener">${esc(q.n)}</a><span></span><button class="x" data-srm="${k}" aria-label="Remove ${esc(q.n)}">✕</button></li>`).join('')||'<li class="note">Save links to searches you check, like a Mandarake or eBay search.</li>';
  // Catalog info: only what the catalog actually has
  $('eCat').innerHTML=kv([
    ['Name',x.n],x.ch?['Character',x.ch]:null,['Line',x.tp?'Dragon Ball (3rd party)':LINES[lineOf(x)].n],x.s?['Series',SER[x.s]]:null,
    ['Maker',x.tp?x.br:x.t==='C'?'Your entry':'Bandai Spirits (S.H.Figuarts)'],x.no?['Catalog no.','#'+x.no]:null,
    ['Released',fd(x.d)||'—'],['Age',age(x.d)],x.tp?null:['Sold as',TYP[x.t]],['Rarity',x.t==='C'||x.tp?'—':stars(RAR[x.t])+' '+RARN[RAR[x.t]]],
    x.rt?['Launch price','$'+x.rt]:null,
    IMAGES[x.id]&&IMAGES[x.id].ed?['Edition',IMAGES[x.id].ed]:null,IMAGES[x.id]&&IMAGES[x.id].va?['Variant',IMAGES[x.id].va]:null,
    IMAGES[x.id]&&IMAGES[x.id].pid?['Product no.',IMAGES[x.id].pid]:null,
    IMAGES[x.id]&&IMAGES[x.id].jan?['Barcode (JAN)',IMAGES[x.id].jan]:i.bar?['Barcode (you linked)',i.bar]:null,
    (n=>n?['Same character',n+' other release'+(n===1?'':'s')]:null)(all().filter(f=>f.id!==x.id&&sameChar(f,x)).length)
  ]);
  // Valuation from the prices you logged
  const v=valOf(x),p=cost(i),h=(i.hist||[]).filter(q=>Array.isArray(q));
  const cut=new Date(Date.now()-180*864e5).toISOString().slice(0,10);
  const recent=h.filter(q=>q[0]>=cut).map(q=>q[1]);
  const srcs=[...new Set(h.map(q=>q[2]).filter(Boolean))];
  $('eValP').innerHTML=h.length?kv([
    ['Latest logged',money2(h[h.length-1][1])+' · '+fdd(h[h.length-1][0])],
    recent.length?['Median, last 6 months',money2(median(recent))]:null,
    recent.length>1?['Range, last 6 months',money2(Math.min(...recent))+' – '+money2(Math.max(...recent))]:null,
    ['Prices logged',h.length+' total · '+recent.length+' in last 6 months'],
    ['Confidence',recent.length>=6?'High':recent.length>=3?'Moderate':'Low (log more sales)'],
    srcs.length?['Sources',srcs.join(', ')]:null
  ])+`<p class="note">From prices you logged yourself, not live market data.</p>`:`<p class="note">No prices logged yet. Check SOLD LISTINGS and log a few recent sales below to build a valuation.</p>`;
  $('eLv').textContent=v!=null?money2(v*(HAVE.has(i.s)?nc:1)):'--';
  const hp=$('eHp'),pv=v!=null?v*(HAVE.has(i.s)?nc:1):null;
  if(pv!=null&&p){const r=pv/p;hp.classList.toggle('neg',r<1);hp.firstElementChild.style.width=Math.min(100,Math.max(4,r>=1?50+Math.min(50,(r-1)*50):r*50))+'%';$('eHpT').textContent=(pv-p>=0?'+':'-')+money(Math.abs(pv-p))+' ('+pct(pv/p-1)+') vs what you spent'}
  else{hp.classList.remove('neg');hp.firstElementChild.style.width='0%';$('eHpT').textContent=v==null?'Log a value to charge the power level.':'Add what you paid to see gain or loss.'}
  const held=i.date?Math.max(0,Math.round((Date.parse(today())-Date.parse(i.date))/864e5)):null;
  const ann=held&&held>=30&&p&&pv!=null?Math.pow(pv/p,365/held)-1:null;
  const vs=h.map(q=>q[1]);
  const owned=all().filter(f=>has(f)&&valOf(f)!=null).sort((a,b)=>valOf(b)-valOf(a));
  const rank=owned.findIndex(f=>f.id===cur);const rz=realized(i);
  $('eKv').innerHTML=kv([
    ['Original retail',retail(x)!=null?money2(retail(x))+(i.msrp==null&&x.rt?' (launch)':''):'—'],['Value vs retail',retail(x)&&v!=null?pct(v/retail(x)-1):'—'],
    ['Total spent',p?money2(p):'—'],['Copies',String(nc)],
    ['Days owned',held!=null?held.toLocaleString():'—'],['Yearly return',ann!=null?pct(ann):'—'],
    ['All-time high',vs.length?money2(Math.max(...vs)):'—'],['All-time low',vs.length?money2(Math.min(...vs)):'—'],
    ['Change since 1st log',vs.length>1?pct(vs[vs.length-1]/vs[0]-1):'—'],['Rank in your vault',rank>=0?'#'+(rank+1)+' of '+owned.length:'—'],
    ['Gap to target',i.target!=null&&v!=null?(v-i.target>0?money(v-i.target)+' over':money(i.target-v)+' under'):'—'],rz!=null?['Realized gain',(rz>=0?'+':'-')+money(Math.abs(rz))]:['Stored in',i.spot||'—']
  ]);
  const setv=(id,val)=>{const el=$(id);if(document.activeElement!==el)el.value=val??''};
  setv('ePaid',i.paid);setv('eShipc',i.shipc);setv('eFees',i.fees);setv('eVal',i.val);setv('eMsrp',i.msrp);$('eMsrp').placeholder=x.rt?String(x.rt):'';
  setv('eTarget',i.target);setv('eDate',i.date);setv('eShop',i.shop);setv('eSpot',i.spot);$('eCond').value=i.cond||'';$('ePack').value=i.pack||'';
  setv('eSoldFor',i.soldFor);setv('eSoldOn',i.soldOn);setv('ePreOn',i.preOn);setv('ePreDue',i.preDue);setv('eBal',i.bal);setv('eEta',i.eta);setv('eTrk',i.trk);setv('eDelay',i.delay);$('ePri').value=i.pri||'';setv('eMax',i.maxP);$('ePref').value=i.prefC||'';setv('eMods',i.mods);setv('eNotes',i.notes);setv('eRcpt',i.rcpt);setv('eReview',i.review);
  const rt=i.rate&&typeof i.rate==='object'?i.rate:{},rv=Object.values(rt).filter(n=>n>0);
  $('eRate').innerHTML=RATE.map(([k,l])=>`<div class="rrow"><span>${esc(l)}</span><span class="rst" role="group" aria-label="${esc(l)} rating">${[1,2,3,4,5].map(n=>`<button data-rt="${k}:${n}" aria-label="${n} of 5" aria-pressed="${(rt[k]||0)>=n}">★</button>`).join('')}</span></div>`).join('')+(rv.length?`<p class="note">Average ${(rv.reduce((a,b)=>a+b,0)/rv.length).toFixed(1)} of 5 · only you can see this.</p>`:'');
  $('eHist').innerHTML=h.map((q,k)=>`<li><span>${esc(q[0])}${q[2]?' · '+esc(q[2]):''}</span><span>${esc(money2(q[1]))} <button data-k="${k}" aria-label="Remove entry">✕</button></span></li>`).reverse().join('');
  const df=new Set(Array.isArray(i.def)?i.def:[]);
  $('eDef').innerHTML=DEF.map(([k,l])=>`<label class="chk"><input type="checkbox" data-def="${k}"${df.has(k)?' checked':''}> ${esc(l)}</label>`).join('');
  const acc=Array.isArray(i.acc)?i.acc:[];
  $('eAcc').innerHTML=acc.length?acc.map((a,k)=>`<li><span>${esc(a[0])}</span><select class="inp" data-acc="${k}" aria-label="Status of ${esc(a[0])}">${Object.entries(ACCST).map(([s2,l])=>`<option value="${s2}"${a[1]===s2?' selected':''}>${l}</option>`).join('')}</select><button class="x" data-accrm="${k}" aria-label="Remove ${esc(a[0])}">✕</button></li>`).join('')+`<li class="note">${acc.filter(a=>a[1]==='inc'||a[1]==='repl'||a[1]==='cust').length} of ${acc.length} accounted for</li>`:'';
  const cps=Array.isArray(i.copies)?i.copies:[];
  $('eCopN').textContent=cps.length?`(${cps.length})`:'';
  $('eCop').innerHTML=cps.map((c,k)=>`<li class="win"><b>Copy ${k+2}</b><div class="grid2"><label class="fl">Paid ($)<input class="inp" type="number" inputmode="decimal" min="0" step="0.01" data-cp="${k}" data-f="p" value="${esc(c.p??'')}"></label><label class="fl">Bought on<input class="inp" type="date" data-cp="${k}" data-f="d" value="${esc(c.d||'')}"></label><label class="fl">Condition<select class="inp" data-cp="${k}" data-f="c"><option value="">—</option>${CONDS.map(o=>`<option${c.c===o?' selected':''}>${o}</option>`).join('')}</select></label></div><label class="fl">Notes<input class="inp" maxlength="200" data-cp="${k}" data-f="n" value="${esc(c.n||'')}"></label><button class="pbtn" data-cprm="${k}">REMOVE COPY</button></li>`).join('');
  const sh=state.shelves||[];
  $('eShelves').innerHTML=sh.length?sh.map(z=>`<label class="chk"><input type="checkbox" data-shelf="${esc(z.id)}"${z.ids.includes(cur)?' checked':''}> ${esc(z.n)}</label>`).join(''):'<p class="note" style="margin:0">Make shelves in Vault → Shelves, then add figures to them here.</p>';
  $('eDel').classList.toggle('hide',x.t!=='C');
  chart();
}
// Same character, for comparing and "other releases": match the first word group of the name.
function charKey(x){if(x.ch)return x.ch.toLowerCase().replace(/\s*\(.*$/,'');const g=ALLCHARS.find(([,f])=>f(x.n));return g?g[0]:null}
function sameChar(a,b){const k=charKey(b);return !!k&&charKey(a)===k}
function open(id){viewed(id);cur=id;$('scrim').classList.add('show');fill();setTimeout(()=>{chart();$('eX').focus()},30)}
function close(){$('scrim').classList.remove('show');cur=null;render()}

$('list').addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const id=b.closest('.row').dataset.id;const a=b.dataset.act;
  if(a==='open')return selMode?togglePick(id):open(id);
  if(a==='pick')return togglePick(id);
  const x=all().find(f=>f.id===id),off=a==='own'?HAVE.has(it(id).s):it(id).s===a;
  snap((off?'Removed from ':'Added to ')+(a==='own'?'owned':'wishlist')+': '+(x?x.n:''));
  upd(id,{s:off?null:a});render();
});
$('yrs').addEventListener('click',e=>{const b=e.target.closest('.yr');if(!b)return;year=year===b.dataset.y?null:b.dataset.y;render()});
$('tabs').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;setView(b.dataset.v)});
$('shelf').addEventListener('click',e=>{const b=e.target.closest('.sh');if(b)open(b.dataset.id)});
$('chars').addEventListener('click',e=>{const b=e.target.closest('.chr');if(!b)return;const g=ALLCHARS.find(c=>c[0]===b.dataset.c);const n=b.dataset.c.split(' & ')[0].replace('Son ','');$('q').value=g&&g[2]?g[2]:n==='Androids'?'Android':n==='Ginyu Force'?'Ginyu':n;$('fs').value='';$('ft').value='';$('so').value='old';setScr('col','all')});
$('wBtn').addEventListener('click',()=>{try{const b=localStorage.getItem('capsule-vault-budget');if(b&&!$('wBud').value)$('wBud').value=b}catch(e){}$('wRes').innerHTML='';$('wish').classList.add('show');setTimeout(()=>$('wBud').focus(),30)});
const closeWish=()=>$('wish').classList.remove('show');
$('wX').addEventListener('click',closeWish);
$('wish').addEventListener('click',e=>{if(e.target===$('wish'))return closeWish();const b=e.target.closest('button');if(!b)return;if(b.id==='wAgain')wishPick();if(b.id==='wOpen'){const id=b.dataset.id;closeWish();open(id)}});
$('wGo').addEventListener('click',wishPick);
$('wBud').addEventListener('keydown',e=>{if(e.key==='Enter')wishPick()});
['q','fs','ft','fb','so'].forEach(k=>$(k).addEventListener('input',render));
fsOpts();
$('fb').innerHTML+=BRANDS.map(b=>`<option value="${esc(b)}">${esc(b)} (${TPC.filter(x=>x.br===b).length})</option>`).join('');
$('ft').innerHTML+=Object.entries(TYP).filter(([k])=>k!=='3P').map(([k,v])=>`<option value="${k}">${v}</option>`).join('');

$('eStat').innerHTML=Object.entries(STAT).map(([k,l])=>`<option value="${k}">${l}</option>`).join('');
$('eStat').addEventListener('change',()=>{const s2=$('eStat').value||null;snap('Status: '+STAT[s2||'']);const pt={s:s2};if((s2==='sold'||s2==='traded')&&!it(cur).soldOn)pt.soldOn=today();upd(cur,pt);fill()});
$('eFav').addEventListener('click',()=>{const f=!it(cur).fav;upd(cur,{fav:f||null});fill()});
$('eCmp').addEventListener('click',()=>{if(cmpIds.includes(cur))cmpIds=cmpIds.filter(x=>x!==cur);else{cmpIds.push(cur);if(cmpIds.length>4)cmpIds.shift()}saveCmp();fill();toast('COMPARE',cmpIds.length+' figure'+(cmpIds.length===1?'':'s')+' · see Discover → Compare')});
$('eShare').addEventListener('click',async()=>{const x=byId(cur);if(!x)return;const url=SITE+'#fig-'+encodeURIComponent(cur),t=x.n+' on Capsule Vault';
  try{if(navigator.share){await navigator.share({title:t,url});return}}catch(e){if(e&&e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(url);toast('LINK COPIED',x.n)}catch(e){toast('SHARE',url)}});
$('ePort').addEventListener('click',e=>{const im=e.target.closest('img[data-zoom]');if(!im)return;$('zoomI').src=im.dataset.zoom||im.src;$('zoomI').alt=im.alt;$('zoom').classList.add('show')});
const closeZoom=()=>$('zoom').classList.remove('show');
$('zoom').addEventListener('click',closeZoom);
$('eDef').addEventListener('change',e=>{const c=e.target.closest('[data-def]');if(!c)return;const d=new Set(it(cur).def||[]);c.checked?d.add(c.dataset.def):d.delete(c.dataset.def);upd(cur,{def:[...d]})});
const accAdd=()=>{const n=$('eAccIn').value.trim().slice(0,60);if(!n)return $('eAccIn').focus();const a=(it(cur).acc||[]).slice();if(a.length>=60)return;a.push([n,'inc']);upd(cur,{acc:a});$('eAccIn').value='';fill();$('eAccIn').focus()};
$('eAccAdd').addEventListener('click',accAdd);$('eAccIn').addEventListener('keydown',e=>{if(e.key==='Enter')accAdd()});
$('eAcc').addEventListener('change',e=>{const c=e.target.closest('[data-acc]');if(!c)return;const a=(it(cur).acc||[]).map(r=>r.slice());if(a[+c.dataset.acc]&&ACCST[c.value])a[+c.dataset.acc][1]=c.value;upd(cur,{acc:a});fill()});
$('eAcc').addEventListener('click',e=>{const b=e.target.closest('[data-accrm]');if(!b)return;const a=(it(cur).acc||[]).slice();a.splice(+b.dataset.accrm,1);upd(cur,{acc:a});fill()});
$('eCopAdd').addEventListener('click',()=>{const c=(it(cur).copies||[]).slice();if(c.length>=98)return;c.push({});snap('Copy added');const pt={copies:c};if(!HAVE.has(it(cur).s))pt.s='own';upd(cur,pt);fill()});
$('eCop').addEventListener('change',e=>{const el=e.target.closest('[data-cp]');if(!el)return;const c=(it(cur).copies||[]).map(o=>Object.assign({},o)),k=+el.dataset.cp,f=el.dataset.f;if(!c[k])return;
  const val=f==='p'?num(el.value):f==='n'?el.value.trim().slice(0,200):el.value;if(val==null||val==='')delete c[k][f];else c[k][f]=val;upd(cur,{copies:c});fill()});
$('eCop').addEventListener('click',e=>{const b=e.target.closest('[data-cprm]');if(!b)return;snap('Copy removed');const c=(it(cur).copies||[]).slice();c.splice(+b.dataset.cprm,1);upd(cur,{copies:c});fill()});
$('eShelves').addEventListener('change',e=>{const c=e.target.closest('[data-shelf]');if(!c)return;const z=(state.shelves||[]).find(q=>q.id===c.dataset.shelf);if(!z)return;z.ids=c.checked?[...new Set([...z.ids,cur])]:z.ids.filter(q=>q!==cur);persist()});
[['ePreOn','preOn',v=>v||null],['ePreDue','preDue',v=>v||null],['eDep','paid',num],['eBal','bal',num],['eEta','eta',v=>v||null],['eTrk','trk',v=>v.trim().slice(0,60)||null],['eDelay','delay',v=>v.trim().slice(0,200)||null],['ePri','pri',v=>+v||null],['eMax','maxP',num],['ePref','prefC',v=>v||null],['eRcpt','rcpt',v=>v.trim().slice(0,60)||null],['eReview','review',v=>v.trim().slice(0,2000)||null],['eShipc','shipc',num],['eFees','fees',num],['eSoldFor','soldFor',num],['eSoldOn','soldOn',v=>v||null],['ePack','pack',v=>v||null],['eMods','mods',v=>v.trim().slice(0,200)||null],['eShop','shop',v=>v.trim().slice(0,80)||null],['eSpot','spot',v=>v.trim().slice(0,80)||null],['ePaid','paid',num],['eVal','val',num],['eMsrp','msrp',num],['eTarget','target',num],['eCond','cond',v=>v||null],['eDate','date',v=>v||null],['eNotes','notes',v=>v.trim().slice(0,2000)||null]].forEach(([el,k,f])=>$(el).addEventListener('change',()=>{upd(cur,{[k]:f($(el).value)});if(k==='paid'&&it(cur).paid!=null&&!it(cur).s)upd(cur,{s:'own'});fill()}));
$('eLogB').addEventListener('click',()=>{const v=num($('eLog').value);if(v==null)return $('eLog').focus();snap('Logged '+money2(v));const h=(it(cur).hist||[]).slice(),src=$('eLogSrc').value.trim().slice(0,40);h.push(src?[today(),v,src]:[today(),v]);upd(cur,{hist:h.slice(-60),val:v});$('eLog').value='';fill()});
$('eHist').addEventListener('click',e=>{const b=e.target.closest('button[data-k]');if(!b)return;snap('Price entry deleted');const h=(it(cur).hist||[]).slice();h.splice(+b.dataset.k,1);upd(cur,{hist:h});fill()});
$('eDone').addEventListener('click',close);$('eX').addEventListener('click',close);
$('scrim').addEventListener('click',e=>{if(e.target===$('scrim'))close()});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if($('zoom').classList.contains('show'))return closeZoom();if($('wrap').classList.contains('show'))return $('wrap').classList.remove('show');if(cur)close();else{closeWish();$('auth').classList.remove('show')}});
$('eDel').addEventListener('click',()=>{snap('Entry deleted');state.custom=state.custom.filter(c=>c.id!==cur);delete state.items[cur];persist();close()});

// Photos go to Supabase Storage under the user's own folder (the storage rule only allows that folder).
async function uploadPhoto(blob){
  const type=blob.type==='image/png'||blob.type==='image/webp'?blob.type:'image/jpeg';
  const ext=type.split('/')[1].replace('jpeg','jpg');
  const path=`${myUid}/${Date.now().toString(36)}${Math.random().toString(36).slice(2,6)}.${ext}`;
  const {error}=await sb.storage.from('photos').upload(path,blob,{contentType:type,upsert:false});
  if(error)throw error;
  return {id:path};
}
async function deletePhoto(p){try{await sb.storage.from('photos').remove([p])}catch(e){}}
async function shrink(file){
  const bmp=await createImageBitmap(file);const k=Math.min(1,900/Math.max(bmp.width,bmp.height));
  const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);
  c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  return await new Promise(r=>c.toBlob(r,'image/jpeg',.85));
}
$('eUp').addEventListener('click',()=>$('eFile').click());
$('eFile').addEventListener('change',async()=>{
  const f=$('eFile').files[0];$('eFile').value='';if(!f||!assets||!cur)return;
  const id=cur;$('eUpMsg').textContent='Uploading...';
  try{let blob=f;try{blob=await shrink(f)||f}catch(e){}
    const a=await uploadPhoto(blob);upd(id,{photo:a.id});$('eUpMsg').textContent='Photo saved.';if(cur===id)fill();render()}
  catch(e){$('eUpMsg').textContent="That photo couldn't be uploaded. Try a smaller image."}
});
$('eRm').addEventListener('click',()=>{
  const p=it(cur).photo;snap('Photo removed');upd(cur,{photo:null});fill();render();
  if(pendingDel){clearTimeout(pendingDel.t);const old=pendingDel.p;pendingDel=null;if(assets&&okId(old))deletePhoto(old)}
  if(assets&&okId(p))pendingDel={p,t:setTimeout(()=>{pendingDel=null;deletePhoto(p)},7000)};
});

$('nAdd').addEventListener('click',()=>{const n=$('nName').value.trim().slice(0,140);if(!n)return $('nName').focus();const c={id:'c'+Date.now().toString(36),n,d:$('nDate').value||''};state.custom.push(c);$('nName').value='';$('nDate').value='';persist();render();open(c.id)});
$('bCopy').addEventListener('click',async()=>{const t=JSON.stringify({app:'capsule-vault',v:1,...state});try{await navigator.clipboard.writeText(t);$('bMsg').textContent='Copied.';state.backedUp=today();persist()}catch(e){$('rTxt').value=t;$('bMsg').textContent='Copy blocked here. The backup is in the Load box; select and copy it.'}});
$('rGo').addEventListener('click',()=>{try{const o=JSON.parse($('rTxt').value);if(!o||typeof o.items!=='object')throw 0;snap('Backup loaded');state=norm(o);persist();render();$('rMsg').textContent='Backup loaded.';$('rTxt').value=''}catch(e){$('rMsg').textContent="That doesn't look like a Capsule Vault backup."}});

/* ---------- AI Lab ----------
   The browser never sees the Anthropic API key. It sends requests to our own
   server function (supabase/functions/ai), which checks the user is signed in,
   adds the secret key and forwards the request to Claude. */
const aiOn=()=>!!(sb&&myUid);
const MAX_IMAGES=4;

// One request to Claude through our server function. Returns {content, stop_reason}.
async function callAI(body){
  if(!aiOn())throw {code:'signin'};
  const {data,error}=await sb.functions.invoke('ai',{body});
  if(error){
    let msg='',status=0;
    try{status=error.context.status;const j=await error.context.json();msg=j.error||''}catch(e){}
    throw {code:status===401?'signin':status===429?'rate_limited':'upstream',message:msg};
  }
  return data;
}
// Turn a photo into base64 text, shrunk first so uploads stay small and cheap.
async function toB64(file){
  let blob=file;try{blob=await shrink(file)||file}catch(e){}
  const type=['image/jpeg','image/png','image/webp','image/gif'].includes(blob.type)?blob.type:'image/jpeg';
  const data=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=rej;r.readAsDataURL(blob)});
  return {type:'image',source:{type:'base64',media_type:type,data}};
}
// Ask for JSON and parse it tolerantly: whole reply, a ```json fence, or the first {...} block.
function parseJSON(text){
  const t=String(text||'').trim();
  try{return JSON.parse(t)}catch(e){}
  const f=t.match(/```(?:json)?\s*([\s\S]*?)```/);if(f){try{return JSON.parse(f[1])}catch(e){}}
  const a=t.indexOf('{'),b=t.lastIndexOf('}');if(a>=0&&b>a){try{return JSON.parse(t.slice(a,b+1))}catch(e){}}
  throw {code:'invalid_json'};
}
const textOf=r=>(r&&Array.isArray(r.content)?r.content:[]).filter(b=>b.type==='text').map(b=>b.text).join('\n').trim();
async function aiJson(prompt,images=[]){
  const parts=[];for(const f of images.slice(0,MAX_IMAGES))parts.push(await toB64(f));
  parts.push({type:'text',text:prompt});
  const r=await callAI({tier:'smart',max_tokens:1200,messages:[{role:'user',content:parts}]});
  return parseJSON(textOf(r));
}
function aiErr(e){
  const c=e&&e.code;
  return {signin:'Sign in to use the AI Lab.',rate_limited:'Too many requests right now. Wait a minute and try again.',invalid_json:'The AI gave an unreadable answer. Try again.',cancelled:'Stopped.'}[c]
    ||(e&&e.message?'AI error: '+e.message:'Something went wrong reaching the AI. Try again.');
}
function aiAvail(){
  let msg='';
  if(!sb)msg='The AI Lab needs the cloud setup from the README.';
  else if(!myUid)msg='Sign in to use the AI Lab.';
  $('aiOff').textContent=msg;
  for(const id of ['idPick','btPick','btGo','askGo'])$(id).disabled=!aiOn();
}
$('aiSeg').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;for(const x of $('aiSeg').children){x.setAttribute('aria-pressed',String(x===b));$(x.dataset.t).classList.toggle('hide',x!==b)}});
$('catList').innerHTML=CAT.map(x=>`<option value="${esc(x.n)}">`).join('');

/* Snap to identify */
let idBlob=null,idUrl=null;
$('idPick').addEventListener('click',()=>$('idFile').click());
$('idFile').addEventListener('change',async()=>{
  const f=$('idFile').files[0];$('idFile').value='';if(!f||!aiOn())return;
  idBlob=f;if(idUrl)URL.revokeObjectURL(idUrl);idUrl=URL.createObjectURL(f);
  $('idPrev').innerHTML=`<img src="${idUrl}" alt="Your photo">`;
  const out=$('idOut');out.innerHTML='<p class="thinking">Scanning the roster for a match</p>';$('idPick').disabled=true;
  const cat=CAT.map(x=>`${x.id}|${x.n}|${fd(x.d)}|${SER[x.s]}|${TYP[x.t]}`).join('\n');
  const prompt=`You identify Bandai S.H.Figuarts Dragon Ball action figures from a photo. The photo shows one figure, loose or in its box. Match it to the catalog below using the character, form or transformation (hair colour, aura, eyes), outfit, accessories and any box text you can read. "Event Exclusive Color" and "Premium Color" editions are recolours of earlier releases, and reissues look like the originals, so lower your confidence when variants are hard to tell apart and list them as alternatives.
Catalog lines are id|name|release|series|sold as.

CATALOG:
${cat}

Reply with only JSON in this shape:
{"is_figure":true,"character":"who it shows","matches":[{"id":"b2","confidence":85,"why":"short reason"}],"tip":"one short tip for a better photo if unsure, else empty"}
Give up to 3 matches, best first, confidence 0-100, ids only from the catalog. If the photo is not a Dragon Ball figure, set is_figure to false and matches to [].`;
  try{
    const r=await aiJson(prompt,[f]);
    const ms=(Array.isArray(r&&r.matches)?r.matches:[]).map(m=>({x:CAT.find(c=>c.id===String(m&&m.id)),c:Math.max(0,Math.min(100,Math.round(Number(m&&m.confidence)||0))),why:String((m&&m.why)||'').slice(0,240)})).filter(m=>m.x).slice(0,3);
    if(!r||r.is_figure===false||!ms.length){out.innerHTML=`<p>${r&&r.is_figure===false?"That doesn't look like a Dragon Ball S.H.Figuarts figure.":"No confident match in the catalog."} ${esc(String((r&&r.tip)||'Try a clear, well-lit photo of the front of the figure.').slice(0,300))}</p><p class="note">If it's a newer release, add it with New Entry at the bottom of the page.</p>`;return}
    out.innerHTML=(r.character?`<p class="aih">LOOKS LIKE ${esc(String(r.character).slice(0,80).toUpperCase())}</p>`:'')+ms.map((m,k)=>{const i=it(m.x.id);return `<div class="match${k?'':' top'}"><span class="th">${thumb(m.x,i)}</span><div><span class="nm">${esc(m.x.n)}</span><span class="meta">${esc(fd(m.x.d))} · ${esc(SER[m.x.s])} · ${esc(TYP[m.x.t])}${HAVE.has(i.s)?' · <b>OWNED</b>':''}</span><div class="conf"><span class="prog"><i style="width:${m.c}%"></i></span><em>${m.c}% sure</em></div><p class="why">${esc(m.why)}</p><div class="pacts"><button class="pbtn gold" data-add="${esc(m.x.id)}">${HAVE.has(i.s)?'USE AS PHOTO':'ADD TO OWNED'}</button><button class="pbtn" data-open="${esc(m.x.id)}">OPEN</button></div></div></div>`}).join('')+(r.tip?`<p class="note">${esc(String(r.tip).slice(0,300))}</p>`:'')+'<p class="note">AI guesses can be wrong, especially between recolours and reissues. Check before you add.</p>';
  }catch(e){out.innerHTML=`<p class="msg err">${esc(aiErr(e))}</p>`}
  finally{aiAvail()}
});
$('idOut').addEventListener('click',async e=>{
  const o=e.target.closest('[data-open]');if(o)return open(o.dataset.open);
  const b=e.target.closest('[data-add]');if(!b)return;const id=b.dataset.add;const x=CAT.find(c=>c.id===id);if(!x)return;
  snap('Added to owned: '+x.n);if(it(id).s!=='own')upd(id,{s:'own'});render();
  b.disabled=true;b.textContent='ADDED';
  if(assets&&idBlob&&!okId(it(id).photo)){try{let blob=idBlob;try{blob=await shrink(idBlob)||idBlob}catch(_){}const a=await uploadPhoto(blob);upd(id,{photo:a.id});render();b.textContent='ADDED WITH PHOTO'}catch(_){b.textContent='ADDED (PHOTO FAILED)'}}
});

/* Bootleg red flags */
let btFiles=[];
$('btPick').addEventListener('click',()=>$('btFile').click());
$('btFile').addEventListener('change',()=>{
  btFiles=btFiles.concat([...$('btFile').files]).slice(0,MAX_IMAGES);$('btFile').value='';
  $('btThumbs').innerHTML='';for(const f of btFiles){const im=document.createElement('img');im.alt='Listing photo';im.src=URL.createObjectURL(f);$('btThumbs').append(im)}
  $('btClr').classList.toggle('hide',!btFiles.length);
});
$('btClr').addEventListener('click',()=>{btFiles=[];$('btThumbs').innerHTML='';$('btClr').classList.add('hide')});
$('btGo').addEventListener('click',async()=>{
  if(!aiOn())return;
  const txt=$('btTxt').value.trim().slice(0,5000),price=num($('btPrice').value),from=$('btFrom').value.trim().slice(0,120),seller=$('btSeller').value.trim().slice(0,200),fig=$('btFig').value.trim().slice(0,160);
  if(!txt&&!btFiles.length&&price==null){$('btOut').innerHTML='<p>Add the listing text, a price or some photos first.</p>';return}
  const x=CAT.find(c=>c.n.toLowerCase()===fig.toLowerCase());const i=x?it(x.id):{};const v=x?valOf(x):null;
  const ctx=x?`Catalog entry: ${x.n}, released ${fd(x.d)} in Japan, sold as ${TYP[x.t]}. ${v!=null?'The user last logged its market value at $'+v+'.':'No market value logged.'}${i.msrp!=null?' Original retail about $'+i.msrp+'.':''}`:(fig?`The buyer says it is: ${fig}.`:'Figure not specified.');
  const prompt=`You help collectors spot warning signs of bootleg (counterfeit) Bandai S.H.Figuarts Dragon Ball figures in second-hand listings. Review the listing and ${btFiles.length?'the attached listing photos':'note that no photos were provided'}.
Look for things like: price far below typical market value, especially for web or event exclusives; new sealed stock of old releases shipping from mainland China or Hong Kong; many units available; only official stock photos; words like "no box", "OEM", "KO", "replica", "custom" or "unbranded"; blurry or off-colour box printing; missing Bandai/Tamashii Nations logos, legal text or the authenticity sticker; sloppy or glossy paint, wrong proportions, loose joints or missing accessories; and seller history.
Be calibrated: you can't verify authenticity from a listing. Describe warning signs and good signs, never accuse the seller of fraud, and say clearly when there isn't enough information.

${ctx}
Asking price: ${price!=null?'$'+price:'not given'}
Ships from: ${from||'not given'}
Seller info: ${seller||'not given'}
Listing text:
${txt||'(none)'}

Reply with only JSON:
{"risk":"low|medium|high","score":0-100,"summary":"one or two sentences","flags":[{"severity":"high|medium|low","title":"short","detail":"one sentence"}],"good_signs":["short"],"next_steps":["short, e.g. ask the seller for a photo of the box bottom"]}`;
  $('btOut').innerHTML='<p class="thinking">Inspecting the listing</p>';$('btGo').disabled=true;
  try{
    const r=await aiJson(prompt,btFiles);
    const risk=['low','medium','high'].includes(r&&r.risk)?r.risk:'medium';const sc=Math.max(0,Math.min(100,Math.round(Number(r&&r.score)||50)));
    const arr=a=>Array.isArray(a)?a.slice(0,8):[];
    $('btOut').innerHTML=`<div class="risk ${risk}"><b>${risk.toUpperCase()} RISK</b><div><div class="rbar"><i style="left:${sc}%"></i></div><p style="margin:8px 0 0">${esc(String((r&&r.summary)||'').slice(0,400))}</p></div></div>`+
      (arr(r.flags).length?`<p class="aih">RED FLAGS</p><ul class="flags">${arr(r.flags).map(f=>`<li class="${['high','medium','low'].includes(f&&f.severity)?f.severity:'medium'}"><b>${esc(String((f&&f.title)||'').slice(0,100))}</b><span>${esc(String((f&&f.detail)||'').slice(0,300))}</span></li>`).join('')}</ul>`:'<p class="aih">NO RED FLAGS SPOTTED</p>')+
      (arr(r.good_signs).length?`<p class="aih">GOOD SIGNS</p><ul class="flags">${arr(r.good_signs).map(g=>`<li class="good"><span>${esc(String(g).slice(0,200))}</span></li>`).join('')}</ul>`:'')+
      (arr(r.next_steps).length?`<p class="aih">BEFORE YOU BUY</p><ul class="flags">${arr(r.next_steps).map(g=>`<li class="low"><span>${esc(String(g).slice(0,200))}</span></li>`).join('')}</ul>`:'')+
      '<p class="note">This is an AI check of warning signs, not proof either way. When in doubt, buy from a trusted shop or a seller with a long history.</p>';
  }catch(e){$('btOut').innerHTML=`<p class="msg err">${esc(aiErr(e))}</p>`}
  finally{aiAvail()}
});

/* Ask your vault: Claude calls page tools that read the real collection */
let turns=[],askCtl=null;
const RULES=()=>`You are the assistant inside Capsule Vault, a Dragon Ball S.H.Figuarts collection tracker. Today is ${today()}. Answer the user's questions about their collection and the catalog. Always look the data up with the tools before answering; never invent figures, prices or counts. "Value" means the latest value the user logged in the app, not a live market price; if a price isn't logged, say so. Keep answers short (under 120 words), in plain text with no markdown headings, tables or bold; a few lines starting with "- " are fine. Use US dollars.`;
const row=x=>{const i=it(x.id),v=valOf(x),o={id:x.id,name:x.n,released:x.d,series:SER[x.s]||'Custom',sold_as:TYP[x.t],status:i.s||'none'};if(i.paid!=null)o.paid=i.paid;if(v!=null)o.value=v;if(i.target!=null)o.target=i.target;if(isDeal(x))o.deal=true;if(i.cond)o.condition=i.cond;if(x.d>NOW)o.upcoming=true;return o};
const AITOOLS=[
  {name:'find_figures',description:'Search the catalog together with the user\'s collection. Returns matching figures with status (own, want or none), paid, logged value, wishlist target and deal flag. Use it for any question about specific figures, characters, series, release types or prices.',
   inputSchema:{type:'object',properties:{text:{type:'string',description:'Words that must all appear in the figure name, e.g. "vegeta" or "super saiyan 3". Optional.'},status:{type:'string',enum:['own','want','none','any']},series:{type:'string',enum:Object.values(SER)},sold_as:{type:'string',enum:Object.values(TYP)},year_from:{type:'integer'},year_to:{type:'integer'},max_value:{type:'number',description:'Only figures whose logged value or wishlist target is at most this many dollars'},sort:{type:'string',enum:['value_desc','value_asc','gain_desc','newest','oldest','name']},limit:{type:'integer',description:'Default 25, max 50'}}},
   execute(a){
     const words=String(a.text||'').toLowerCase().split(/\s+/).filter(Boolean);
     let r=all().filter(x=>{const i=it(x.id),y=+String(x.d).slice(0,4);
       if(words.length&&!words.every(w=>x.n.toLowerCase().includes(w)))return false;
       const st=String(a.status||'any');if(st!=='any'&&(i.s||'none')!==st)return false;
       if(a.series&&SER[x.s]!==a.series)return false;if(a.sold_as&&TYP[x.t]!==a.sold_as)return false;
       if(a.year_from&&y<Number(a.year_from))return false;if(a.year_to&&y>Number(a.year_to))return false;
       if(a.max_value!=null){const e=valOf(x)??i.target;if(e==null||e>Number(a.max_value))return false}
       return true});
     const g=x=>{const v=valOf(x),p=it(x.id).paid;return v!=null&&p!=null?v-p:-1e12};
     const s=String(a.sort||'');
     if(s==='value_desc')r.sort((p,q)=>(valOf(q)??-1)-(valOf(p)??-1));else if(s==='value_asc')r.sort((p,q)=>(valOf(p)??1e12)-(valOf(q)??1e12));else if(s==='gain_desc')r.sort((p,q)=>g(q)-g(p));else if(s==='newest')r.sort((p,q)=>q.d.localeCompare(p.d));else if(s==='oldest')r.sort((p,q)=>p.d.localeCompare(q.d));else if(s==='name')r.sort((p,q)=>p.n.localeCompare(q.n));
     const lim=Math.max(1,Math.min(50,Number(a.limit)||25));
     return {total_matches:r.length,shown:Math.min(lim,r.length),figures:r.slice(0,lim).map(row)};
   }},
  {name:'collection_summary',description:'Totals for the user\'s collection: owned count, total paid, total logged value, gain, wishlist size, active deals, badges unlocked, and owned counts by series and by how they were sold.',
   execute(){
     const L=all(),o=L.filter(x=>has(x));let paid=0,val=0;const bySeries={},byType={};
     for(const x of o){const i=it(x.id),v=valOf(x);paid+=cost(i);val+=worth(x);const s=SER[x.s]||'Custom';bySeries[s]=(bySeries[s]||0)+1;byType[TYP[x.t]]=(byType[TYP[x.t]]||0)+1}
     return {catalog_size:L.length,owned:o.length,total_paid:Math.round(paid),total_value:Math.round(val),gain:Math.round(val-paid),wishlist:L.filter(x=>it(x.id).s==='want').length,deals:L.filter(isDeal).length,badges_unlocked:achievements(L).filter(b=>b.got).length,owned_by_series:bySeries,owned_by_type:byType,note:'Figures without a logged value count at what was paid.'};
   }},
  {name:'character_progress',description:'For each main character, how many releases the user owns versus how many are in the catalog.',
   execute(){const cat=all().filter(x=>x.t!=='C');return CHARS.map(([n,f])=>{const a=cat.filter(x=>f(x.n));return {character:n,owned:a.filter(x=>has(x)).length,total:a.length}})}}
];
function bubble(cls,text){const d=document.createElement('div');d.className='msg '+cls;d.textContent=text;$('chat').append(d);$('chat').scrollTop=$('chat').scrollHeight;return d}
// The tool-use loop. Claude can't see the collection directly: it asks for
// data by "calling" a tool, this page runs the matching function and sends the
// result back, and Claude repeats until it has enough to answer.
const TOOL_DEFS=AITOOLS.map(t=>({name:t.name,description:t.description,input_schema:t.inputSchema||{type:'object',properties:{}}}));
async function ask(q){
  q=String(q||'').trim().slice(0,600);if(!q||!aiOn()||askCtl)return;
  $('askIn').value='';bubble('me',q);turns.push({role:'user',content:q});
  const out=bubble('ai thinking','Checking your vault');
  askCtl=new AbortController();const sig=askCtl.signal;$('askStop').classList.remove('hide');$('askGo').disabled=true;
  const msgs=turns.slice(-10).map(t=>({role:t.role,content:t.content}));
  if(msgs[0].role!=='user')msgs.shift();
  const trace=[];
  try{
    let answer='';
    for(let round=0;round<5;round++){
      const r=await callAI({tier:'fast',max_tokens:900,system:RULES(),tools:TOOL_DEFS,messages:msgs});
      if(sig.aborted)throw {code:'cancelled'};
      const content=Array.isArray(r&&r.content)?r.content:[];
      const uses=content.filter(b=>b.type==='tool_use');
      if(r.stop_reason!=='tool_use'||!uses.length){answer=textOf(r);break}
      msgs.push({role:'assistant',content});
      out.textContent='Looking up: '+uses.map(u=>u.name.replace(/_/g,' ')).join(', ');
      msgs.push({role:'user',content:uses.map(u=>{
        const tool=AITOOLS.find(t=>t.name===u.name);let res;
        try{if(!tool)throw new Error('Unknown tool');res=JSON.stringify(tool.execute(u.input||{}))}catch(e){res='Error: '+(e.message||e)}
        trace.push(u.name+'('+JSON.stringify(u.input||{})+')');
        return {type:'tool_result',tool_use_id:u.id,content:res.slice(0,30000)};
      })});
    }
    if(!answer)answer="I couldn't finish looking that up. Try asking a narrower question.";
    out.classList.remove('thinking');out.textContent=answer;turns.push({role:'assistant',content:answer});
    if(trace.length){const d=document.createElement('details');d.className='trace';const s=document.createElement('summary');s.textContent='How I answered ('+trace.length+' lookup'+(trace.length>1?'s':'')+')';const p=document.createElement('pre');p.textContent=trace.join('\n');d.append(s,p);out.append(d)}
  }catch(e){out.remove();turns.pop();if(!(e&&e.code==='cancelled'))bubble('ai err',aiErr(e))}
  finally{askCtl=null;$('askStop').classList.add('hide');$('askClr').classList.toggle('hide',!turns.length);aiAvail()}
}
$('askGo').addEventListener('click',()=>ask($('askIn').value));
$('askIn').addEventListener('keydown',e=>{if(e.key==='Enter')ask($('askIn').value)});
$('askChips').addEventListener('click',e=>{const b=e.target.closest('.chip');if(b)ask(b.textContent)});
$('askStop').addEventListener('click',()=>{if(askCtl)askCtl.abort()});
$('askClr').addEventListener('click',()=>{turns=[];$('chat').innerHTML='';$('askClr').classList.add('hide')});

// Every theme except Retro builds on the modern "classic" layout and only changes colours (and fonts for Kawaii).
const SKINS=['midnight','light','dark','namek','ocean','ember','kawaii'];
function setSkin(k){
  const r=document.documentElement;
  if(SKINS.includes(k)){r.dataset.skin=k;r.classList.add('classic')}else{delete r.dataset.skin;r.classList.remove('classic');k='retro'}
  $('skin').value=k;
  try{localStorage.setItem('capsule-vault-skin',k)}catch(e){}
  chart();if(scr==='home')render();
}
$('skin').value=document.documentElement.dataset.skin||'retro';
// The AI Lab stays hidden until the AI server function is deployed (see README).
if(!AI_ENABLED){const t=document.querySelector('[data-v="ai"]');if(t)t.remove()}
$('skin').addEventListener('change',()=>setSkin($('skin').value));


/* ---------- Home dashboard ----------
   Everything here comes from the user's own records: logged prices, what they paid,
   and dates. Nothing is estimated from outside data. */
const VKEY='capsule-vault-viewed';
let seen=[];try{const v=JSON.parse(localStorage.getItem(VKEY)||'[]');if(Array.isArray(v))seen=v.filter(x=>typeof x==='string').slice(0,12)}catch(e){}
function viewed(id){seen=[id,...seen.filter(x=>x!==id)].slice(0,12);try{localStorage.setItem(VKEY,JSON.stringify(seen))}catch(e){}}
let range=0;
const byId=id=>all().find(f=>f.id===id);
function mini(x,right){const i=it(x.id);return `<li><button class="mrow" data-open="${esc(x.id)}"><span class="th">${thumb(x,i)}</span><span class="mt"><span class="nm">${tpTag(x)}${lineTag(x)}${esc(x.n)}</span><span class="meta">${esc(x.tp?x.br:SER[x.s]||'Your entry')}${x.d?' · '+esc(fd(x.d)):''}</span></span><span class="mv">${right||''}</span></button></li>`}
const emptyLi=t=>`<li class="mempty">${esc(t)}</li>`;
// Collection value over time, built only from dates the user recorded.
function series(){
  const own=all().filter(x=>has(x));if(!own.length)return [];
  const rows=own.map(x=>{const i=it(x.id),h=(i.hist||[]).filter(p=>Array.isArray(p)&&/^\d{4}-\d{2}-\d{2}$/.test(p[0])).slice().sort((a,b)=>a[0].localeCompare(b[0]));const start=i.date||(h[0]&&h[0][0])||i.added||null;return{x,i,h,start,q:nCopies(i)}});
  const ds=new Set([today()]);for(const r of rows){if(r.start)ds.add(r.start);for(const p of r.h)ds.add(p[0])}
  const dates=[...ds].sort();
  return dates.map(d=>{let t=0;for(const r of rows){if(r.start&&r.start>d)continue;let v=null;for(const p of r.h)if(p[0]<=d)v=p[1];t+=v!=null?v*r.q:cost(r.i)}return [d,t]});
}
function homeChart(pts){
  const s=$('hChart'),W=s.clientWidth,H=s.clientHeight;if(!W)return;
  if(pts.length<2){s.innerHTML=`<text class="ct-t" x="${W/2}" y="${H/2}" text-anchor="middle">Log prices on your figures to see your value over time</text>`;return}
  const t=pts.map(p=>Date.parse(p[0])),v=pts.map(p=>p[1]);
  let mn=Math.min(...v),mx=Math.max(...v);if(mx===mn){mx+=1;mn=Math.max(0,mn-1)}
  const t0=t[0],t1=t[t.length-1]||t0+1,X=k=>8+(t1===t0?0:(t[k]-t0)/(t1-t0))*(W-16),Y=val=>10+(1-(val-mn)/(mx-mn))*(H-24);
  const d=pts.map((p,k)=>`${k?'L':'M'}${X(k).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
  const up=v[v.length-1]>=v[0],cs=getComputedStyle(document.documentElement),c=(cs.getPropertyValue(up?'--up':'--dn')||'#4ade80').trim();
  s.innerHTML=`<defs><linearGradient id="hg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${esc(c)}" stop-opacity=".35"/><stop offset="1" stop-color="${esc(c)}" stop-opacity="0"/></linearGradient></defs><path d="${d}L${X(pts.length-1).toFixed(1)},${H}L${X(0).toFixed(1)},${H}Z" fill="url(#hg)"/><path d="${d}" fill="none" stroke="${esc(c)}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><text class="ct-t" x="8" y="${H-2}">${esc(pts[0][0])}</text><text class="ct-t" x="${W-8}" y="${H-2}" text-anchor="end">today</text>`;
}
function home(L){
  const h=new Date().getHours();
  $('hGreet').textContent=(h<12?'Good morning':h<18?'Good afternoon':'Good evening')+(state.sc&&state.sc.name?', '+state.sc.name:', collector');
  const all_=series();let pts=all_;
  if(range&&all_.length){const cut=new Date(Date.now()-range*864e5).toISOString().slice(0,10);const before=all_.filter(p=>p[0]<cut);pts=all_.filter(p=>p[0]>=cut);if(before.length)pts=[[cut,before[before.length-1][1]],...pts]}
  for(const b of $('hRng').children)b.setAttribute('aria-pressed',String(+b.dataset.r===range));
  $('hSplit').textContent='';
  if(pts.length>=2){const a=pts[0][1],b=pts[pts.length-1][1],d=b-a;
    // Split the change: what came from newly added figures vs. changes in logged values.
    const c0=pts[0][0];let added=0;for(const x of all().filter(has)){const i=it(x.id),st=i.date||((i.hist||[])[0]||[])[0]||i.added;if(st&&st>c0){const h0=(i.hist||[]).filter(q=>q[0]<=st);added+=h0.length?h0[h0.length-1][1]*nCopies(i):cost(i)}}
    if(added){const vc=d-added;$('hSplit').textContent=`${added>=0?'+':'-'}${money(Math.abs(added))} from figures you added · ${vc>=0?'+':'-'}${money(Math.abs(vc))} from value changes`}$('hChg').innerHTML=`<span class="${d>=0?'up':'dn'}">${d>=0?'▲ +':'▼ -'}${esc(money(Math.abs(d)))}${a?' ('+esc(pct(b/a-1))+')':''}</span> <span class="meta">${range?({7:'past week',30:'past month',91:'past 3 months',365:'past year'})[range]:'all time'}</span>`}
  else $('hChg').innerHTML='';
  requestAnimationFrame(()=>homeChart(pts));
  const own=L.filter(x=>has(x));
  const tops=own.filter(x=>valOf(x)!=null).sort((a,b)=>valOf(b)-valOf(a)).slice(0,4);
  $('hTop').innerHTML=tops.length?tops.map(x=>mini(x,esc(money2(valOf(x))))).join(''):emptyLi(own.length?'Log a value on any figure you own to see your most valuable ones.':'Mark figures as OWN in the Vault to start your collection.');
  homeMore(L,own);
  $('hComp').innerHTML=Object.entries(LINES).filter(([k])=>k!=='all').map(([k,l])=>{const a=L.filter(x=>!x.tp&&x.t!=='C'&&lineOf(x)===k&&!(x.d>NOW)),o=a.filter(x=>has(x)).length;return `<button class="cline" data-l="${k}"><span>${esc(l.n)}</span><span class="prog" style="--lc:${l.c}"><i style="width:${a.length?o/a.length*100:0}%"></i></span><em>${o}/${a.length}</em></button>`}).join('')+`<p class="note">Released figures only. ${own.filter(x=>x.tp).length} 3rd party owned.</p>`;
  const rec=own.filter(x=>it(x.id).date||it(x.id).added).sort((a,b)=>(it(b.id).date||it(b.id).added).localeCompare(it(a.id).date||it(a.id).added)).slice(0,4);
  $('hRecent').innerHTML=rec.length?rec.map(x=>mini(x,esc(fdd(it(x.id).date||it(x.id).added)))).join(''):emptyLi('Figures you mark as owned show up here.');
  const W=L.filter(x=>it(x.id).s==='want');
  const wl=[...W.filter(isDeal),...W.filter(x=>!isDeal(x)&&x.d>NOW).sort((a,b)=>a.d.localeCompare(b.d)),...W.filter(x=>!isDeal(x)&&!(x.d>NOW))].slice(0,4);
  $('hWish').innerHTML=wl.length?wl.map(x=>mini(x,isDeal(x)?'<span class="deal">DEAL</span>':x.d>NOW?'<span class="soon">COMING</span>':it(x.id).target!=null?'target '+esc(money2(it(x.id).target)):'')).join(''):emptyLi('Tap WANT on a figure to build your wishlist.');
  const vw=seen.map(byId).filter(Boolean).slice(0,4);
  $('hViewed').innerHTML=vw.length?vw.map(x=>mini(x,valOf(x)!=null?esc(money2(valOf(x))):'')).join(''):emptyLi('Figures you open show up here.');
  const soon=L.filter(x=>x.d>NOW&&x.t!=='C').sort((a,b)=>a.d.localeCompare(b.d)).slice(0,4);
  $('hSoon').innerHTML=soon.length?soon.map(x=>mini(x,esc(fd(x.d)))).join(''):emptyLi('No upcoming releases in the catalog.');
}
const fdd=d=>{const[y,m,dd]=String(d).split('-');return (MON[+m-1]||'')+' '+(+dd||'')+', '+y};
$('hRng').addEventListener('click',e=>{const b=e.target.closest('[data-r]');if(!b)return;range=+b.dataset.r;render()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-open]');if(b&&!b.closest('#scrim'))open(b.dataset.open)});
$('hComp').addEventListener('click',e=>{const b=e.target.closest('[data-l]');if(!b)return;setLine(b.dataset.l);setScr('col','all')});
$('lines').addEventListener('click',e=>{const b=e.target.closest('[data-l]');if(b)setLine(b.dataset.l)});
document.querySelector('.qa').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;const g=b.dataset.go;
  if(g==='scan')setScr('scan');
  else if(g==='search'){setScr('col','all');setTimeout(()=>$('q').focus(),50)}
  else{setScr('prof');setTimeout(()=>{$('nName').scrollIntoView({block:'center'});$('nName').focus()},50)}});
$('bnav').addEventListener('click',e=>{const b=e.target.closest('[data-scr]');if(b)setScr(b.dataset.scr)});
$('abMe').addEventListener('click',()=>setScr('prof'));
addEventListener('resize',()=>{if(scr==='home')homeChart(lastPts())});
const lastPts=()=>{const a=series();if(!range)return a;const cut=new Date(Date.now()-range*864e5).toISOString().slice(0,10);const b=a.filter(p=>p[0]<cut),p=a.filter(q=>q[0]>=cut);return b.length?[[cut,b[b.length-1][1]],...p]:p};

/* ---------- More Home cards: grails, spotlight, value changes, spending, goal, preorders ---------- */
const DASH=[['grail','Your grails'],['spot','Spotlight'],['top','Most valuable'],['move','Biggest value changes'],['spend','Monthly spending'],['goal','Collection goal'],['comp','Completion'],['pre','Preorders & release reminders'],['recent','Recent acquisitions'],['wish','Wishlist activity'],['viewed','Recently viewed'],['soon','Coming soon']];
const dashHide=()=>new Set((state.dash&&state.dash.hide)||[]);
function homeMore(L,own){
  const hid=dashHide();for(const c of $('hGrid').children)c.classList.toggle('hide',hid.has(c.dataset.k));
  const gr=L.filter(x=>it(x.id).fav&&!GONE.has(it(x.id).s));
  const grAll=L.filter(x=>it(x.id).fav),grGot=grAll.filter(has).length;
  $('hGrail').innerHTML=(grAll.length?`<p class="note" style="margin:0 0 8px">${grGot} of ${grAll.length} grails acquired</p>`:'')+(gr.length?gr.slice(0,12).map(x=>{const v=valOf(x);return `<button class="gcard" data-open="${esc(x.id)}"><span class="gpic">${thumb(x,it(x.id))}</span><span class="gn">${esc(x.n)}</span><span class="gv">${v!=null?esc(money2(v)):has(x)?'':'WANTED'}</span></button>`}).join(''):`<p class="note">Open a figure and tap ★ GRAIL to pin your favorites here.</p>`);
  const pool=gr.length?gr:own;
  if(pool.length){const d=today(),h=[...d].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7),x=pool[h%pool.length],i=it(x.id);
    $('hSpot').innerHTML=`<button class="spot" data-open="${esc(x.id)}"><span class="gpic">${thumb(x,i)}</span><span><b>${esc(x.n)}</b><span class="meta">${esc(x.tp?x.br:SER[x.s]||'Your entry')} · ${esc(fd(x.d))}</span><span class="meta">${i.date?'In your vault since '+esc(fdd(i.date)):i.s==='want'?'On your wishlist':'In your vault'}</span></span></button><p class="note">A new pick from your ${gr.length?'grails':'vault'} every day.</p>`}
  else $('hSpot').innerHTML='<p class="note">Add figures to your vault and one gets the spotlight each day.</p>';
  const mv=own.map(x=>{const h=(it(x.id).hist||[]);return h.length>1?{x,d:h[h.length-1][1]-h[0][1],a:h[0][1]}:null}).filter(Boolean).sort((a,b)=>Math.abs(b.d)-Math.abs(a.d)).slice(0,4);
  $('hMove').innerHTML=mv.length?mv.map(m=>mini(m.x,`<span class="${m.d>=0?'up':'dn'}">${m.d>=0?'+':'-'}${esc(money(Math.abs(m.d)))}${m.a?' ('+esc(pct(m.d/m.a))+')':''}</span>`)).join('')+'<li class="mempty">From your first to your latest logged price.</li>':emptyLi('Log at least two prices on a figure to see how its value moved.');
  const mons=[];const now=new Date();for(let k=5;k>=0;k--){const dt=new Date(now.getFullYear(),now.getMonth()-k,1);mons.push(dt.toISOString().slice(0,7))}
  const sp=Object.fromEntries(mons.map(m=>[m,0]));
  for(const x of all()){const i=it(x.id);if(!i.s||i.s==='want'||i.s==='pre')continue;const m=(i.date||'').slice(0,7);if(m in sp&&!i.viaTrade)sp[m]+=(i.paid||0)+(i.shipc||0)+(i.fees||0);for(const c of (Array.isArray(i.copies)?i.copies:[])){const cm=(c.d||'').slice(0,7);if(cm in sp)sp[cm]+=+c.p||0}}
  const mx=Math.max(1,...Object.values(sp)),tot=Object.values(sp).reduce((a,b)=>a+b,0);
  $('hSpend').innerHTML=tot?`<div class="bars">${mons.map(m=>`<div class="bcol"><span class="bv">${sp[m]?esc(money(sp[m])):''}</span><span class="bb"><i style="height:${sp[m]/mx*100}%"></i></span><span class="bl">${esc(MON[+m.slice(5)-1])}</span></div>`).join('')}</div><p class="note">${esc(money(tot))} in the last 6 months, from purchase dates you entered.</p>`:'<p class="note">Add a "Bought on" date and price to your figures to see monthly spending.</p>';
  const goal=state.dash&&state.dash.goal,on=own.length;
  $('hGoal').innerHTML=goal?`<div class="gbig"><b>${on}</b> / ${goal}</div><span class="prog" style="--lc:var(--acc)"><i style="width:${Math.min(100,on/goal*100)}%;background:var(--acc)"></i></span><p class="note">${on>=goal?'Goal reached. Set a bigger one in Profile.':goal-on+' to go.'}</p>`:'<p class="note">Set a goal in Profile → Home screen, like owning 100 figures.</p>';
  const soonLim=new Date(Date.now()+62*864e5).toISOString().slice(0,7);
  const pr=L.filter(x=>{const s2=it(x.id).s;return s2==='pre'||s2==='ship'||(s2==='want'&&x.d>NOW&&x.d<=soonLim)}).sort((a,b)=>(a.d||'').localeCompare(b.d||'')).slice(0,5);
  $('hPre').innerHTML=pr.length?pr.map(x=>{const s2=it(x.id).s;return mini(x,s2==='ship'?'SHIPPING':s2==='pre'?esc(fd(x.d)):'<span class="soon">RELEASES '+esc(fd(x.d)).toUpperCase()+'</span>')}).join(''):emptyLi('Set a figure to Preordered and it shows up here with its release month.');
}
$('photoPref').addEventListener('change',()=>{state.photoPref=$('photoPref').value==='catalog'?'catalog':null;if(!state.photoPref)delete state.photoPref;persist();render()});
function dashCfgUI(){$('photoPref').value=mineFirst()?'mine':'catalog';const hid=dashHide();$('dashCfg').innerHTML=DASH.map(([k,l])=>`<label class="chk"><input type="checkbox" data-dk="${k}"${hid.has(k)?'':' checked'}> ${esc(l)}</label>`).join('');$('goalIn').value=(state.dash&&state.dash.goal)||''}
$('dashCfg').addEventListener('change',e=>{const c=e.target.closest('[data-dk]');if(!c)return;const h=dashHide();c.checked?h.delete(c.dataset.dk):h.add(c.dataset.dk);state.dash=Object.assign({},state.dash,{hide:[...h]});persist()});
$('goalIn').addEventListener('change',()=>{const n=parseInt($('goalIn').value,10);state.dash=Object.assign({},state.dash,{goal:n>0?Math.min(n,100000):null});persist()});

/* ---------- Shelves ---------- */
$('shChips').addEventListener('click',e=>{const b=e.target.closest('[data-sh]');if(!b)return;shSel=b.dataset.sh;render()});
$('shAdd').addEventListener('click',()=>{const n=$('shNew').value.trim().slice(0,40);if(!n)return $('shNew').focus();state.shelves=(state.shelves||[]).concat({id:'sh'+Date.now().toString(36),n,ids:[]});shSel=state.shelves[state.shelves.length-1].id;$('shNew').value='';persist();render();refreshBulkShelves()});
$('shNew').addEventListener('keydown',e=>{if(e.key==='Enter')$('shAdd').click()});
$('shRen').addEventListener('click',()=>{const z=(state.shelves||[]).find(q=>q.id===shSel);const n=$('shNew').value.trim().slice(0,40);if(!z)return;if(!n){$('shNew').placeholder='Type the new name here, then tap RENAME';return $('shNew').focus()}z.n=n;$('shNew').value='';persist();render();refreshBulkShelves()});
$('shDel').addEventListener('click',()=>{const z=(state.shelves||[]).find(q=>q.id===shSel);if(!z)return;snap('Shelf deleted: '+z.n);state.shelves=state.shelves.filter(q=>q.id!==shSel);shSel='';persist();render();refreshBulkShelves()});

/* ---------- Compare ---------- */
function cmpView(){
  const xs=cmpIds.map(byId).filter(Boolean);$('cmpClr').classList.toggle('hide',!xs.length);
  if(!xs.length){$('cmpT').innerHTML='';$('cmpHelp').classList.remove('hide');return}
  $('cmpHelp').classList.toggle('hide',xs.length>1);
  const rows=[['',x=>`<button class="mrow cmph" data-open="${esc(x.id)}"><span class="th">${thumb(x,it(x.id))}</span></button><b>${esc(x.n)}</b>`],
    ['Line',x=>esc(x.tp?x.br+' (3rd party)':LINES[lineOf(x)].n)],['Series',x=>esc(SER[x.s]||'—')],['Released',x=>esc(fd(x.d)||'—')],
    ['Sold as',x=>esc(x.tp?'3rd party':TYP[x.t]||'—')],['Rarity',x=>x.t==='C'||x.tp?'—':esc(stars(RAR[x.t]))],['Retail',x=>retail(x)!=null?esc(money2(retail(x))):'—'],
    ['Latest value',x=>valOf(x)!=null?esc(money2(valOf(x))):'—'],['Prices logged',x=>String((it(x.id).hist||[]).length)],['Your status',x=>esc(STAT[it(x.id).s||''])],['',x=>`<button class="pbtn" data-cmprm="${esc(x.id)}">REMOVE</button>`]];
  $('cmpT').innerHTML=rows.map(([k,f])=>`<tr><th scope="row">${esc(k)}</th>${xs.map(x=>`<td>${f(x)}</td>`).join('')}</tr>`).join('');
}
$('cmpT').addEventListener('click',e=>{const b=e.target.closest('[data-cmprm]');if(!b)return;cmpIds=cmpIds.filter(q=>q!==b.dataset.cmprm);saveCmp();render()});
$('cmpClr').addEventListener('click',()=>{cmpIds=[];saveCmp();render()});

/* ---------- Bulk select ---------- */
let selMode=false;const sel=new Set();
function togglePick(id){sel.has(id)?sel.delete(id):sel.add(id);$('bulkN').textContent=sel.size+' selected';render()}
function refreshBulkShelves(){$('bulkSh').innerHTML='<option value="">Add to shelf...</option>'+(state.shelves||[]).map(z=>`<option value="${esc(z.id)}">${esc(z.n)}</option>`).join('')}
$('bulkS').innerHTML='<option value="-">Set status...</option>'+Object.entries(STAT).map(([k,l])=>`<option value="${k}">${l}</option>`).join('');
refreshBulkShelves();
$('selB').addEventListener('click',()=>{selMode=!selMode;sel.clear();$('selB').setAttribute('aria-pressed',String(selMode));$('selB').textContent=selMode?'DONE':'SELECT';$('bulkN').textContent='0 selected';render()});
$('bulkAll').addEventListener('click',()=>{for(const li of $('list').querySelectorAll('.row[data-id]'))sel.add(li.dataset.id);$('bulkN').textContent=sel.size+' selected';render()});
$('bulkGo').addEventListener('click',()=>{
  if(!sel.size)return;const st=$('bulkS').value,shId=$('bulkSh').value;if(st==='-'&&!shId)return;
  snap(`Updated ${sel.size} figure${sel.size===1?'':'s'}`);
  for(const id of sel){if(st!=='-'){const pt={s:st||null};if((st==='sold'||st==='traded')&&!it(id).soldOn)pt.soldOn=today();upd(id,pt)}}
  if(shId){const z=(state.shelves||[]).find(q=>q.id===shId);if(z){z.ids=[...new Set([...z.ids,...sel])];persist()}}
  toast('BULK EDIT',sel.size+' figure'+(sel.size===1?'':'s')+' updated');sel.clear();$('bulkN').textContent='0 selected';$('bulkS').value='-';$('bulkSh').value='';render()});

/* ---------- Trade calculator ---------- */
let tDraft={give:[],get:[],cashIn:null,cashOut:null};
const tVal=x=>{const v=valOf(x);return v!=null?v:retail(x)};
const tConf=x=>{const cut=new Date(Date.now()-180*864e5).toISOString().slice(0,10),n=(it(x.id).hist||[]).filter(q=>q[0]>=cut).length;return n>=6?'high':n>=3?'moderate':n?'low':'none'};
function tSearch(q,box,side){
  q=q.trim().toLowerCase();if(q.length<2){$(box).innerHTML='';return}
  const ws=q.split(/\s+/),pool=all().filter(x=>{const h=(x.n+' '+(x.ch||'')+' '+(x.br||'')).toLowerCase();return ws.every(w=>h.includes(w))});
  if(side==='give')pool.sort((a,b)=>has(b)-has(a));
  $(box).innerHTML=pool.slice(0,8).map(x=>`<li><button class="mrow" data-tadd="${side}" data-id="${esc(x.id)}"><span class="th">${thumb(x,it(x.id))}</span><span class="mt"><span class="nm">${esc(x.n)}</span><span class="meta">${esc(x.tp?x.br:SER[x.s]||'')}${has(x)?' · OWNED':''}</span></span><span class="mv">ADD</span></button></li>`).join('')||emptyLi('No match.');
}
function tSide(side){
  const rows=tDraft[side];let t=0;
  $(side==='give'?'tgList':'trList').innerHTML=rows.map((r,k)=>{const x=byId(r.id);if(!x)return'';const v=r.v!=null?r.v:tVal(x);t+=v||0;const i=it(x.id),c=tConf(x);
    return `<li><span class="th">${thumb(x,i)}</span><span class="mt"><span class="nm">${esc(x.n)}</span><span class="meta">${esc(i.cond||'condition not set')} · ${r.v!=null?'your value':valOf(x)!=null?'logged value, '+c+' confidence':x.rt||i.msrp?'launch price':'no value yet'}</span></span><input class="inp" type="number" inputmode="decimal" min="0" step="0.01" data-tv="${side}:${k}" value="${v!=null?esc(v):''}" placeholder="$" aria-label="Value of ${esc(x.n)}"><button class="x" data-trm="${side}:${k}" aria-label="Remove ${esc(x.n)}">✕</button></li>`}).join('');
  return t;
}
function tradeView(){
  const g=tSide('give')+(tDraft.cashIn||0),r=tSide('get')+(tDraft.cashOut||0);
  $('tgCash').value=tDraft.cashIn??'';$('trCash').value=tDraft.cashOut??'';
  $('tgTot').textContent='Total: '+money(g);$('trTot').textContent='Total: '+money(r);
  const d=r-g,missing=[...tDraft.give,...tDraft.get].filter(q=>{const x=byId(q.id);return x&&q.v==null&&tVal(x)==null}).length;
  $('tSum').innerHTML=(tDraft.give.length||tDraft.get.length)?`<div class="tbal"><span>You give <b>${esc(money(g))}</b></span><span>You get <b>${esc(money(r))}</b></span></div><div class="tbar"><i style="left:${Math.max(4,Math.min(96,50+(g+r?d/(g+r)*50:0)))}%"></i></div><p class="${d>=0?'up':'dn'}" style="margin:8px 0 0;font-weight:700">${d===0?'Even trade':d>0?'You come out '+money(d)+' ahead':'You give up '+money(-d)+' more'}</p>${missing?`<p class="note">${missing} figure${missing===1?' has':'s have'} no value yet. Type one in so the totals are complete.</p>`:''}`:'<p class="note" style="margin:0">Add figures to each side to compare the trade.</p>';
  const H=(state.trades||[]).slice().reverse();
  $('tHist').innerHTML=H.length?H.map(t=>`<li class="thist"><div><b>${esc(fdd(t.d))}${t.done?' · COMPLETED':' · SAVED'}</b><span class="meta">Give: ${esc(t.give.map(q=>(byId(q.id)||{n:q.id}).n).join(', ')||'—')}${t.cashIn?' + '+esc(money(t.cashIn)):''}</span><span class="meta">Get: ${esc(t.get.map(q=>(byId(q.id)||{n:q.id}).n).join(', ')||'—')}${t.cashOut?' + '+esc(money(t.cashOut)):''}</span><span class="meta">${esc(money(t.tg))} for ${esc(money(t.tr))}</span></div><div class="pacts" style="margin:0">${t.done?'':`<button class="pbtn" data-tload="${esc(t.id)}">OPEN</button>`}<button class="pbtn" data-tdel="${esc(t.id)}">DELETE</button></div></li>`).join(''):emptyLi('Saved and completed trades show up here.');
}
const tTotals=()=>{const sum=side=>tDraft[side].reduce((a,q)=>{const x=byId(q.id);return a+((q.v!=null?q.v:x&&tVal(x))||0)},0);return{tg:sum('give')+(tDraft.cashIn||0),tr:sum('get')+(tDraft.cashOut||0)}};
$('tgQ').addEventListener('input',()=>tSearch($('tgQ').value,'tgRes','give'));
$('trQ').addEventListener('input',()=>tSearch($('trQ').value,'trRes','get'));
$('vTrade').addEventListener('click',e=>{
  const a=e.target.closest('[data-tadd]');if(a){const side=a.dataset.tadd;if(!tDraft[side].some(q=>q.id===a.dataset.id)&&tDraft[side].length<12)tDraft[side].push({id:a.dataset.id,v:null});$(side==='give'?'tgQ':'trQ').value='';$(side==='give'?'tgRes':'trRes').innerHTML='';return tradeView()}
  const rm=e.target.closest('[data-trm]');if(rm){const [side,k]=rm.dataset.trm.split(':');tDraft[side].splice(+k,1);return tradeView()}
  const ld=e.target.closest('[data-tload]');if(ld){const t=(state.trades||[]).find(q=>q.id===ld.dataset.tload);if(t)tDraft={give:t.give.map(q=>({...q})),get:t.get.map(q=>({...q})),cashIn:t.cashIn,cashOut:t.cashOut,from:t.id};return tradeView()}
  const dl=e.target.closest('[data-tdel]');if(dl){snap('Trade deleted');state.trades=(state.trades||[]).filter(q=>q.id!==dl.dataset.tdel);persist();return tradeView()}
});
$('vTrade').addEventListener('change',e=>{const el=e.target.closest('[data-tv]');if(!el)return;const [side,k]=el.dataset.tv.split(':');if(tDraft[side][+k])tDraft[side][+k].v=num(el.value);tradeView()});
$('tgCash').addEventListener('change',()=>{tDraft.cashIn=num($('tgCash').value);tradeView()});
$('trCash').addEventListener('change',()=>{tDraft.cashOut=num($('trCash').value);tradeView()});
function tRecord(done){
  if(!tDraft.give.length&&!tDraft.get.length)return null;
  const {tg,tr}=tTotals(),fix=side=>tDraft[side].map(q=>{const x=byId(q.id);return{id:q.id,v:q.v!=null?q.v:x?tVal(x):null}});
  const rec={id:tDraft.from||'tr'+Date.now().toString(36),d:today(),give:fix('give'),get:fix('get'),cashIn:tDraft.cashIn||0,cashOut:tDraft.cashOut||0,tg,tr,done:!!done};
  state.trades=(state.trades||[]).filter(q=>q.id!==rec.id).concat(rec);return rec;
}
$('tSave').addEventListener('click',()=>{const r=tRecord(false);if(r){tDraft.from=r.id;persist();toast('TRADE SAVED','Find it under Trade history');tradeView()}});
$('tDone').addEventListener('click',()=>{
  if(!tDraft.give.length&&!tDraft.get.length)return;
  if(!confirm('Mark this trade as completed? Figures you give become "Traded" and figures you get are added to your vault.'))return;
  snap('Trade completed');const rec=tRecord(true);
  for(const q of rec.give){const pt={s:'traded',soldOn:today()};if(q.v!=null)pt.soldFor=q.v;upd(q.id,pt)}
  for(const q of rec.get){const base=rec.get.reduce((a,z)=>a+(z.v||0),0);const paid=base?Math.round((q.v||0)/base*Math.max(0,rec.tg-rec.cashOut)*100)/100:Math.round(Math.max(0,rec.tg-rec.cashOut)/rec.get.length*100)/100;upd(q.id,{s:'own',date:today(),paid,shop:'Trade',viaTrade:true})}
  tDraft={give:[],get:[],cashIn:null,cashOut:null};toast('TRADE COMPLETED','Your vault is updated');render();
});
$('tClear').addEventListener('click',()=>{tDraft={give:[],get:[],cashIn:null,cashOut:null};tradeView()});

/* ---------- Spending ---------- */
// Every number here comes from prices and dates you entered. Value is never mixed into spending.
function purchases(){
  const out=[];
  for(const x of all()){const i=it(x.id);if(!i.s||i.s==='want')continue;
    if(i.viaTrade){for(const c of (Array.isArray(i.copies)?i.copies:[]))if(+c.p)out.push({x,d:c.d||'',amt:+c.p,pre:false});continue}  // got in a trade: no money spent
    const main=(i.paid||0)+(i.shipc||0)+(i.fees||0);if(main)out.push({x,d:i.date||'',amt:main,pre:i.s==='pre'});
    for(const c of (Array.isArray(i.copies)?i.copies:[]))if(+c.p)out.push({x,d:c.d||'',amt:+c.p,pre:false})}
  return out;
}
function moneyView(L){
  const P=purchases(),dated=P.filter(p=>p.d),y=today().slice(0,4),m=today().slice(0,7);
  const spentAll=P.filter(p=>!p.pre).reduce((a,p)=>a+p.amt,0),thisYear=dated.filter(p=>p.d.startsWith(y)&&!p.pre).reduce((a,p)=>a+p.amt,0),thisMonth=dated.filter(p=>p.d.startsWith(m)&&!p.pre).reduce((a,p)=>a+p.amt,0);
  const preC=P.filter(p=>p.pre).reduce((a,p)=>a+p.amt,0)+L.filter(x=>it(x.id).s==='pre').reduce((a,x)=>a+(it(x.id).bal||0),0);
  const byYear={},byMaker={},byChar={};for(const p of P){if(p.pre)continue;if(p.d){const yy=p.d.slice(0,4);byYear[yy]=(byYear[yy]||0)+p.amt}const mk=p.x.tp?p.x.br:p.x.t==='C'?'Your entries':'Bandai Spirits';byMaker[mk]=(byMaker[mk]||0)+p.amt;const ck=charKey(p.x)||'Other';byChar[ck]=(byChar[ck]||0)+p.amt}
  const n=P.filter(p=>!p.pre).length,avg=n?spentAll/n:0,bud=state.dash&&state.dash.budget;
  const top=(o,k=6)=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,k);
  const barsOf=o=>{const e=top(o),mx=Math.max(1,...e.map(q=>q[1]));return e.length?e.map(([k,v])=>`<div class="hbar"><span>${esc(k)}</span><span class="prog"><i style="width:${v/mx*100}%;background:var(--acc)"></i></span><em>${esc(money(v))}</em></div>`).join(''):'<p class="note">Nothing yet.</p>'};
  const yrs=Object.keys(byYear).sort().reverse();
  $('mGrid').innerHTML=`
  <div class="win card"><h3 class="sec">MONEY SPENT</h3><div class="hstats"><div class="st"><span>THIS MONTH</span><b>${esc(money(thisMonth))}</b></div><div class="st"><span>THIS YEAR</span><b>${esc(money(thisYear))}</b></div><div class="st"><span>ALL TIME</span><b>${esc(money(spentAll))}</b></div><div class="st"><span>PURCHASES</span><b>${n}</b></div><div class="st"><span>AVERAGE</span><b>${esc(money(avg))}</b></div><div class="st"><span>PREORDERS</span><b>${esc(money(preC))}</b></div></div><p class="note">Spending counts what you paid, shipping and fees, including extra copies. Preorders are money committed but not yet spent on figures in hand. ${(u=>u?u+' purchase'+(u===1?' has':'s have')+' no date, so '+(u===1?'it only counts':'they only count')+' in All time.':'')(P.filter(p=>!p.pre&&!p.d).length)} Figures you got in a trade aren't counted as spending.</p></div>
  <div class="win card"><h3 class="sec">MONTHLY BUDGET</h3><label class="fl">Budget per month ($)<input class="inp" id="mBud" type="number" inputmode="decimal" min="0" step="1" value="${bud??''}" placeholder="e.g. 150"></label>${bud?`<div class="gbig" style="margin-top:10px"><b>${esc(money(Math.max(0,bud-thisMonth)))}</b> left this month</div><span class="prog"><i style="width:${Math.min(100,thisMonth/bud*100)}%;background:${thisMonth>bud?'var(--dn)':'var(--acc)'}"></i></span><p class="note">${esc(money(thisMonth))} of ${esc(money(bud))} spent${thisMonth>bud?', over budget':''}.</p>`:'<p class="note">Set a budget to see what\'s left this month.</p>'}</div>
  <div class="win card"><h3 class="sec">BY YEAR</h3>${yrs.length?yrs.map(k=>`<div class="hbar"><span>${k}</span><span class="prog"><i style="width:${byYear[k]/Math.max(...Object.values(byYear))*100}%;background:var(--acc)"></i></span><em>${esc(money(byYear[k]))}</em></div>`).join(''):'<p class="note">Add "Bought on" dates to see spending by year.</p>'}</div>
  <div class="win card"><h3 class="sec">BY MAKER</h3>${barsOf(byMaker)}</div>
  <div class="win card"><h3 class="sec">BY CHARACTER</h3>${barsOf(byChar)}</div>
  <div class="win card"><h3 class="sec">BIGGEST PURCHASES</h3><ul class="mini">${P.filter(p=>!p.pre).sort((a,b)=>b.amt-a.amt).slice(0,5).map(p=>mini(p.x,esc(money2(p.amt)))).join('')||emptyLi('Nothing yet.')}</ul></div>`;
  $('mBud').addEventListener('change',()=>{const v=num($('mBud').value);state.dash=Object.assign({},state.dash,{budget:v});persist();moneyView(all())});
}

/* ---------- CSV / JSON export and CSV import ---------- */
const csvCell=v=>{v=v==null?'':String(v);if(/^[=+\-@\t\r]/.test(v))v="'"+v;return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
const COLS=['id','name','line','series','maker','released','status','copies','paid','shipping','fees','total_cost','value','retail','condition','packaging','bought_on','bought_from','stored_in','wish_target','sold_for','sold_on','grail','barcode','mods','notes'];
function exportRows(){return all().filter(x=>{const i=it(x.id);return i.s||i.fav||i.notes||i.hist}).map(x=>{const i=it(x.id);return[x.id,x.n,x.tp?'3rd party':LINES[lineOf(x)].n,SER[x.s]||'',x.tp?x.br:x.t==='C'?'Your entry':'Bandai Spirits',x.d,STAT[i.s||''],nCopies(i),i.paid,i.shipc,i.fees,cost(i)||'',valOf(x),retail(x),i.cond,i.pack,i.date,i.shop,i.spot,i.target,i.soldFor,i.soldOn,i.fav?'yes':'',i.bar,i.mods,i.notes]})}
$('xCsv').addEventListener('click',()=>{const t=[COLS,...exportRows()].map(r=>r.map(csvCell).join(',')).join('\r\n');download(`capsule-vault-${today()}.csv`,'\ufeff'+t,'text/csv');toast('EXPORTED',exportRows().length+' figures')});
$('xJson').addEventListener('click',()=>{download(`capsule-vault-${today()}.json`,JSON.stringify({app:'capsule-vault',v:2,exported:new Date().toISOString(),...state},null,1),'application/json');state.backedUp=today();persist()});
function parseCSV(t){const rows=[];let row=[],f='',q=false;t=t.replace(/^\ufeff/,'');for(let k=0;k<t.length;k++){const c=t[k];if(q){if(c==='"'){if(t[k+1]==='"'){f+='"';k++}else q=false}else f+=c}else if(c==='"')q=true;else if(c===','){row.push(f);f=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[k+1]==='\n')k++;row.push(f);rows.push(row);row=[];f=''}else f+=c}if(f||row.length){row.push(f);rows.push(row)}return rows.filter(r=>r.some(v=>v.trim()))}
const IMPF=[['id','Figure id'],['name','Figure name'],['status','Status'],['paid','Paid'],['value','Current value'],['condition','Condition'],['bought_on','Bought on'],['bought_from','Bought from'],['stored_in','Stored in'],['wish_target','Wishlist target'],['copies','Copies'],['notes','Notes']];
const GUESS={id:/^(id|figure.?id)$/i,name:/name|figure|title|item/i,status:/status|owned|state/i,paid:/paid|price|cost|purchase/i,value:/value|worth|market/i,condition:/cond/i,bought_on:/date|bought.?on|purchased/i,bought_from:/store|shop|seller|from|retailer/i,stored_in:/stor|location|shelf/i,wish_target:/target/i,copies:/cop|qty|quantity|count/i,notes:/note|comment/i};
let imp=null;
$('iPick').addEventListener('click',()=>$('iFile').click());
$('iFile').addEventListener('change',async()=>{const f=$('iFile').files[0];$('iFile').value='';if(!f)return;if(f.size>5e6){$('iMap').innerHTML='<p class="note">That file is over 5 MB. Split it into smaller files.</p>';return}
  const rows=parseCSV(await f.text());if(rows.length<2){$('iMap').innerHTML='<p class="note">That file has no rows to import.</p>';return}
  const head=rows[0].map(h=>h.trim()),map={};for(const [k] of IMPF){const j=head.findIndex(h=>h.toLowerCase()===k.replace('_',' ')||h.toLowerCase()===k);map[k]=j>=0?j:head.findIndex(h=>GUESS[k].test(h))}
  if(map.id>=0&&map.name===map.id)map.name=-1;
  imp={head,rows:rows.slice(1,2001),map,file:f.name};impUI()});
const STATIN=s=>{s=String(s||'').trim().toLowerCase();if(!s)return undefined;for(const [k,l] of Object.entries(STAT))if(s===k||s===l.toLowerCase())return k||null;if(/^(yes|y|own|have|in collection|owned)$/.test(s))return 'own';if(/wish|want/.test(s))return 'want';if(/pre/.test(s))return 'pre';if(/sold/.test(s))return 'sold';return 'bad'};
function impMatch(r){const g=k=>imp.map[k]>=0?String(r[imp.map[k]]??'').trim():'';const id=g('id');if(id&&byId(id))return byId(id);const n=g('name').toLowerCase();if(!n)return null;return all().find(x=>x.n.toLowerCase()===n)||null}
function impParse(){const out=[],errs=[];imp.rows.forEach((r,k)=>{const g=f=>imp.map[f]>=0?String(r[imp.map[f]]??'').trim():'';const x=impMatch(r);if(!x){errs.push(`Row ${k+2}: no figure matches "${g('id')||g('name')||'(blank)'}"`);return}
  const pt={},num2=(f,key)=>{const v=g(f);if(!v)return;const n=parseFloat(v.replace(/[$,\s]/g,''));if(isFinite(n)&&n>=0)pt[key]=n;else errs.push(`Row ${k+2}: "${v}" isn't a number for ${f}`)};
  const st=STATIN(g('status'));if(st==='bad')errs.push(`Row ${k+2}: unknown status "${g('status')}"`);else if(st!==undefined)pt.s=st;
  num2('paid','paid');num2('value','val');num2('wish_target','target');
  const cp=parseInt(g('copies'),10);if(cp>1)pt.copies=Array.from({length:Math.min(cp,99)-1},()=>({}));
  const d=g('bought_on');if(d){const dd=/^\d{4}-\d{2}-\d{2}$/.test(d)?d:(()=>{const t=Date.parse(d);return isFinite(t)?new Date(t).toISOString().slice(0,10):null})();if(dd)pt.date=dd;else errs.push(`Row ${k+2}: can't read the date "${d}"`)}
  for(const [f,key,max] of [['condition','cond',40],['bought_from','shop',80],['stored_in','spot',80],['notes','notes',2000]]){const v=g(f);if(v)pt[key]=v.slice(0,max)}
  if(pt.s===undefined&&(pt.paid!=null||pt.date))pt.s='own';
  out.push({x,pt,dup:out.some(o=>o.x.id===x.id)})});return{out,errs}}
function impUI(){
  if(!imp){$('iMap').innerHTML='';return}
  const {out,errs}=impParse();
  $('iMap').innerHTML=`<p class="note">${esc(imp.file)}: ${imp.rows.length} rows. Match your columns:</p><div class="imap">${IMPF.map(([k,l])=>`<label class="fl">${esc(l)}<select class="inp" data-imap="${k}"><option value="-1">— not in file —</option>${imp.head.map((h,j)=>`<option value="${j}"${imp.map[k]===j?' selected':''}>${esc(h||'Column '+(j+1))}</option>`).join('')}</select></label>`).join('')}</div>
  <p><b>${out.length}</b> rows match a figure${out.filter(o=>o.dup).length?`, ${out.filter(o=>o.dup).length} are repeats of the same figure (the last one wins)`:''}, ${out.filter(o=>HAVE.has(it(o.x.id).s)).length} are already in your vault.</p>
  <ul class="mini">${out.slice(0,8).map(o=>mini(o.x,esc([STAT[o.pt.s??it(o.x.id).s??'']||'',o.pt.paid!=null?money2(o.pt.paid):''].filter(Boolean).join(' · ')))).join('')}</ul>
  ${errs.length?`<details class="trace" open><summary>${errs.length} problem${errs.length===1?'':'s'} (these rows are skipped)</summary><pre>${esc(errs.slice(0,50).join('\n'))}${errs.length>50?'\n…':''}</pre></details>`:''}
  <div class="pacts"><button class="pbtn gold" id="iMerge"${out.length?'':' disabled'}>MERGE INTO MY VAULT</button><button class="pbtn" id="iReplace"${out.length?'':' disabled'}>REPLACE MY VAULT</button><button class="pbtn" id="iCancel">CANCEL</button></div>
  <p class="note">Merge updates only the fields in the file and keeps everything else. Replace clears your current records first. Either way, UNDO works right after.</p>`;
}
$('iMap').addEventListener('change',e=>{const s2=e.target.closest('[data-imap]');if(!s2)return;imp.map[s2.dataset.imap]=+s2.value;impUI()});
$('iMap').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.id==='iCancel'){imp=null;return impUI()}
  const {out}=impParse();if(!out.length)return;
  if(b.id==='iReplace'&&!confirm(`Replace your whole vault with ${out.length} figures from this file? Your current figure records are cleared (shelves and settings stay).`))return;
  snap(b.id==='iReplace'?'Vault replaced from CSV':'CSV merged');
  if(b.id==='iReplace')state.items={};
  for(const o of out)upd(o.x.id,o.pt);
  toast('IMPORT DONE',out.length+' figures');imp=null;impUI();render()});

/* ---------- More achievements (no spending pressure: most reward organizing and care) ---------- */
function relDone(L){ // released official figures per character, all owned → that set is complete
  const cat=L.filter(x=>x.t!=='C'&&!x.tp&&!(x.d>NOW));let n=0;
  for(const [,f] of ALLCHARS){const a=cat.filter(x=>f(x.n));if(a.length>=2&&a.every(has))n++}return n}
function seriesDone(L){const cat=L.filter(x=>x.t!=='C'&&!x.tp&&!(x.d>NOW)),by={};for(const x of cat)(by[x.s]=by[x.s]||[]).push(x);return Object.values(by).filter(a=>a.length>=2&&a.every(has)).length}
function moreBadges(L,owned){
  const accDone=owned.some(x=>{const a=it(x.id).acc;return Array.isArray(a)&&a.length&&a.every(q=>q[1]==='inc'||q[1]==='repl'||q[1]==='cust')});
  const first=owned.map(x=>it(x.id).date||it(x.id).added).filter(Boolean).sort()[0];
  const anniv=first&&Date.now()-Date.parse(first)>=365*864e5?1:0;
  const org=owned.length>=5&&owned.every(x=>it(x.id).spot)?1:0;
  return [
    ['scan','FIRST SCAN','Identify a figure with Capsule Scan',state.scanned?1:0,1],
    ['char','CHARACTER COMPLETE','Own every released figure of one character',relDone(L),1],
    ['saga','SERIES COMPLETE','Own every released figure in one series',seriesDone(L),1],
    ['acc','ALL PARTS ACCOUNTED','Finish an accessory checklist',accDone?1:0,1],
    ['shelf','SHELF BUILDER','Put a figure on a custom shelf',(state.shelves||[]).some(z=>z.ids.length)?1:0,1],
    ['trade','TRADER','Complete a trade',(state.trades||[]).filter(t=>t.done).length?1:0,1],
    ['org','FULLY ORGANIZED','Set a storage spot for every figure you own (5 or more)',org,1],
    ['backup','SAFE KEEPING','Download a backup of your vault',state.backedUp?1:0,1],
    ['grail','GRAIL ACQUIRED','Own a figure you marked as a grail',owned.some(x=>it(x.id).fav)?1:0,1],
    ['anniv','ONE YEAR IN','Collect for a year (from your first purchase date)',anniv,1]
  ];
}

/* ---------- Ratings ---------- */
$('eRate').addEventListener('click',e=>{const b=e.target.closest('[data-rt]');if(!b)return;const [k,n]=b.dataset.rt.split(':');const r=Object.assign({},it(cur).rate||{});r[k]=r[k]===+n?0:+n;if(!r[k])delete r[k];upd(cur,{rate:Object.keys(r).length?r:null});fill()});

/* ---------- Printing: QR labels and inventory report ---------- */
const figLink=id=>SITE+'#fig-'+encodeURIComponent(id);
function qrSvg(text){const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:3,margin:0,scalable:true})}
function printNow(html,cls){const a=$('printArea');a.className=cls;a.innerHTML=html;document.body.classList.add('printing');setTimeout(()=>{window.print();setTimeout(()=>{document.body.classList.remove('printing');a.innerHTML=''},400)},60)}
const label=x=>{const i=it(x.id);return `<div class="lbl1">${qrSvg(figLink(x.id))}<div><b>${esc(x.n)}</b><span>${esc(x.tp?x.br:SER[x.s]||'')} · ${esc(fd(x.d))}</span>${i.spot?`<span>Stored in: ${esc(i.spot)}</span>`:''}<span class="lid">${esc(x.id)}</span></div></div>`};
$('eQr').addEventListener('click',()=>{const x=byId(cur);if(x)printNow(`<h1>Capsule Vault label</h1><div class="lbls">${label(x)}</div><p class="pnote">Scanning opens this figure's page. Only the catalog details are public; your prices and notes stay on your own devices and account.</p>`,'p-lbl')});
$('qrBtn').addEventListener('click',()=>{const o=all().filter(has);if(!o.length)return toast('QR LABELS','Mark some figures as owned first');printNow(`<h1>Capsule Vault labels · ${o.length} figures</h1><div class="lbls">${o.map(label).join('')}</div><p class="pnote">Each code opens that figure's page. Only catalog details are public.</p>`,'p-lbl')});
$('repBtn').addEventListener('click',()=>{
  const o=all().filter(has).sort((a,b)=>a.n.localeCompare(b.n));if(!o.length)return toast('INVENTORY','Mark some figures as owned first');
  let tc=0,tv=0;const rows=o.map(x=>{const i=it(x.id),c=cost(i),v=worth(x);tc+=c;tv+=v;const ph=okId(i.photo)?photoUrl(i.photo):catImg(x)?catImg(x).t:'';const cat=IMAGES[x.id]||{};
    return `<tr><td class="pimg">${ph?`<img src="${esc(ph)}" alt="">`:''}</td><td><b>${esc(x.n)}</b><br><small>${esc(x.id)}${cat.pid?' · '+esc(cat.pid):''}${cat.jan||i.bar?' · '+esc(cat.jan||i.bar):''}</small></td><td>${esc(x.tp?x.br:x.t==='C'?'Your entry':'Bandai Spirits')}</td><td>${esc(i.date||'')}</td><td class="r">${c?esc(money2(c)):''}</td><td class="r">${v?esc(money2(v)):''}</td><td>${esc([i.cond,i.pack].filter(Boolean).join(' / '))}</td><td class="r">${nCopies(i)}</td><td>${esc(i.spot||'')}</td><td>${esc(i.rcpt||'')}</td></tr>`}).join('');
  printNow(`<h1>Collection inventory</h1><p class="pnote"><b>Personal inventory record, not a certified appraisal.</b> Values are the owner's own logged prices (or purchase cost where none was logged), not professional valuations. Generated ${esc(fdd(today()))} from Capsule Vault.</p>
  <table class="rep"><thead><tr><th></th><th>Figure</th><th>Maker</th><th>Bought</th><th class="r">Cost</th><th class="r">Recorded value</th><th>Condition</th><th class="r">Copies</th><th>Stored in</th><th>Receipt</th></tr></thead><tbody>${rows}</tbody>
  <tfoot><tr><td></td><td colspan="3"><b>${o.length} figures</b></td><td class="r"><b>${esc(money2(tc))}</b></td><td class="r"><b>${esc(money2(tv))}</b></td><td colspan="4"></td></tr></tfoot></table>`,'p-rep');
});

/* ---------- Collection timeline (only dates you recorded) ---------- */
function events(){
  const ev=[],own=[];
  for(const x of all()){const i=it(x.id),ph=okId(i.photo);
    const d=i.date||i.added;if(d&&(i.s&&i.s!=='want'&&i.s!=='pre')){ev.push({d,t:'buy',x,txt:i.viaTrade?'Got in a trade':'Added to your vault'+(cost(i)&&!i.viaTrade?' · '+money2((i.paid||0)+(i.shipc||0)+(i.fees||0)):''),ph});own.push([d,x])}
    for(const c of (Array.isArray(i.copies)?i.copies:[]))if(c.d)ev.push({d:c.d,t:'buy',x,txt:'Another copy'+(+c.p?' · '+money2(+c.p):''),ph});
    if(i.s==='sold'&&i.soldOn)ev.push({d:i.soldOn,t:'sold',x,txt:'Sold'+(i.soldFor!=null?' for '+money2(i.soldFor):''),ph});
    if(i.s==='traded'&&i.soldOn)ev.push({d:i.soldOn,t:'traded',x,txt:'Traded away',ph});
    if((i.s==='pre'||i.s==='ship')&&i.preOn)ev.push({d:i.preOn,t:'pre',x,txt:'Preordered'+(x.d?' · releases '+fd(x.d):''),ph})}
  for(const t of (state.trades||[]))if(t.done)ev.push({d:t.d,t:'trade',txt:`Trade: ${t.give.length} out, ${t.get.length} in`});
  own.sort((a,b)=>a[0].localeCompare(b[0]));for(const n of [1,10,25,50,100,250,500])if(own[n-1])ev.push({d:own[n-1][0],t:'mile',txt:n===1?'Your first figure':`Figure #${n} in your vault`,x:own[n-1][1]});
  const cat=all().filter(x=>x.t!=='C'&&!x.tp&&!(x.d>NOW));
  for(const [nm,f] of ALLCHARS){const a=cat.filter(x=>f(x.n));if(a.length<2||!a.every(has))continue;const ds=a.map(x=>it(x.id).date||it(x.id).added);if(ds.every(Boolean))ev.push({d:ds.sort().pop(),t:'done',txt:`Completed ${nm} (${a.length} figures)`})}
  return ev.sort((a,b)=>b.d.localeCompare(a.d));
}
function timeView(){
  const ev=events(),ys=[...new Set(ev.map(e=>e.d.slice(0,4)))].sort().reverse(),mk=[...new Set(ev.filter(e=>e.x).map(e=>e.x.tp?e.x.br:'Bandai Spirits'))].sort();
  const keep=(id,opts,first)=>{const v=$(id).value;$(id).innerHTML=`<option value="">${first}</option>`+opts.map(o=>`<option${o===v?' selected':''}>${esc(o)}</option>`).join('')};
  keep('tmY',ys,'All years');keep('tmM',mk,'All makers');
  const y=$('tmY').value,t=$('tmT').value,m=$('tmM').value,c=$('tmC').value.trim().toLowerCase();
  const r=ev.filter(e=>(!y||e.d.startsWith(y))&&(!t||(t==='photo'?e.ph:e.t===t))&&(!m||(e.x&&(e.x.tp?e.x.br:'Bandai Spirits')===m))&&(!c||(e.x&&(e.x.n+' '+(e.x.ch||'')).toLowerCase().includes(c))||(!e.x&&e.txt.toLowerCase().includes(c))));
  const IC={buy:'＋',sold:'$',traded:'⇄',trade:'⇄',pre:'⏳',mile:'★',done:'✓'};
  $('tmList').innerHTML=r.length?r.slice(0,300).map(e=>`<li class="tev t-${e.t}"><span class="tdot">${IC[e.t]||'•'}</span><span class="tdate">${esc(fdd(e.d))}</span>${e.x?`<button class="mrow" data-open="${esc(e.x.id)}"><span class="th">${thumb(e.x,it(e.x.id))}</span><span class="mt"><span class="nm">${esc(e.x.n)}</span><span class="meta">${esc(e.txt)}</span></span></button>`:`<b class="tx">${esc(e.txt)}</b>`}</li>`).join(''):`<li class="mempty">${ev.length?'Nothing matches those filters.':'Your timeline fills in from the dates you record: "Bought on", sale dates, completed trades and preorders.'}</li>`;
}
['tmY','tmT','tmM'].forEach(k=>$(k).addEventListener('change',timeView));$('tmC').addEventListener('input',timeView);

/* ---------- Vault Wrapped ---------- */
function periods(){const n=new Date(),y=n.getFullYear(),m=n.getMonth(),pad=v=>String(v).padStart(2,'0');const mk=(yy,mm)=>`${yy}-${pad(mm+1)}`;const lm=m?[y,m-1]:[y-1,11];
  return [['month',`This month (${MON[m]} ${y})`,mk(y,m)+'-01',mk(y,m)+'-31'],['lastm',`Last month (${MON[lm[1]]} ${lm[0]})`,mk(lm[0],lm[1])+'-01',mk(lm[0],lm[1])+'-31'],['year',`This year (${y})`,y+'-01-01',y+'-12-31'],['lasty',`Last year (${y-1})`,(y-1)+'-01-01',(y-1)+'-12-31'],['all','All time','0000','9999']]}
function wrapData(p){
  const [, label, a, b]=p,inP=d=>d&&d>=a&&d<=b+'~';
  const got=all().filter(x=>{const i=it(x.id);return i.s&&i.s!=='want'&&i.s!=='pre'&&inP(i.date||i.added)});
  const spent=purchases().filter(q=>!q.pre&&inP(q.d)).reduce((s2,q)=>s2+q.amt,0);
  const cnt=(arr,f)=>{const o={};for(const x of arr){const k=f(x);if(k)o[k]=(o[k]||0)+1}return Object.entries(o).sort((q,w)=>w[1]-q[1])[0]};
  const fav=cnt(got,charKey),mk=cnt(got,x=>x.tp?x.br:x.t==='C'?null:'Bandai Spirits'),gr=got.filter(x=>it(x.id).fav);
  const ownAt=d=>all().filter(x=>{const i=it(x.id),dd=i.date||i.added;return dd&&dd<=d+'~'&&(i.s&&i.s!=='want'&&i.s!=='pre')&&!(GONE.has(i.s)&&i.soldOn&&i.soldOn<=d)}).length;
  const startN=a==='0000'?0:ownAt(new Date(Date.parse(a)-864e5).toISOString().slice(0,10)),endN=ownAt(b>today()?today():b);
  const top=got.filter(x=>valOf(x)!=null).sort((q,w)=>valOf(w)-valOf(q))[0];
  const done=events().filter(e=>e.t==='done'&&inP(e.d)).length;
  const pics=got.filter(x=>okId(it(x.id).photo)||catImg(x)).slice(0,3);
  return {label,got,spent,fav,mk,gr,startN,endN,top,done,pics};
}
const loadImg=src=>new Promise(r=>{const im=new Image();im.crossOrigin='anonymous';im.onload=()=>r(im);im.onerror=()=>r(null);im.src=src;setTimeout(()=>r(null),6000)});
async function drawWrap(){
  const p=periods().find(q=>q[0]===$('wrP').value)||periods()[0],d=wrapData(p),hide=$('wrM').checked;
  const [W,H]=$('wrS').value.split('x').map(Number),c=$('wrC');c.width=W;c.height=H;const g=c.getContext('2d');
  const cs=getComputedStyle(document.documentElement),acc=(cs.getPropertyValue('--acc')||'#ff8a1c').trim()||'#ff8a1c';
  g.fillStyle='#0a0a0c';g.fillRect(0,0,W,H);
  const rg=g.createRadialGradient(W*.85,H*.08,10,W*.85,H*.08,W*.9);rg.addColorStop(0,acc+'55');rg.addColorStop(1,'#0a0a0c00');g.fillStyle=rg;g.fillRect(0,0,W,H);
  try{await document.fonts.load('800 64px Inter')}catch(e){}
  const F=(w,sz)=>`${w} ${sz}px Inter, system-ui, sans-serif`;let y=H<1200?110:150;
  g.fillStyle=acc;g.font=F(800,34);g.fillText('CAPSULE VAULT',80,y);g.fillStyle='#f5f5f7';g.font=F(800,H<1200?76:92);g.fillText('Vault Wrapped',80,y+=H<1200?90:110);
  g.fillStyle='#8e8e9a';g.font=F(500,38);g.fillText(d.label,80,y+=60);
  y+=H<1200?60:130;g.fillStyle='#f5f5f7';g.font=F(800,H<1200?140:190);g.fillText(String(d.got.length),80,y+=H<1200?120:150);
  g.font=F(600,40);g.fillStyle='#8e8e9a';g.fillText(d.got.length===1?'figure added':'figures added',80,y+=56);
  const rows=[['Collection',`${d.startN} → ${d.endN} figures`],d.fav&&['Most collected',`${d.fav[0]} (${d.fav[1]})`],!hide&&d.spent?['Spent',money(d.spent)]:null,!hide&&d.top?['Most valuable',`${d.top.n.slice(0,26)}${d.top.n.length>26?'…':''} · ${money(valOf(d.top))}`]:d.top?['Standout',d.top.n.slice(0,34)]:null,d.gr.length?['Grails acquired',String(d.gr.length)]:null,d.done?['Sets completed',String(d.done)]:null,d.mk&&['Top maker',d.mk[0]]].filter(Boolean);
  y+=H<1200?40:80;const rowH=H<1200?86:110;for(const [k,v] of rows){if(y+rowH>H-120)break;g.fillStyle='#8e8e9a';g.font=F(500,30);g.fillText(k.toUpperCase(),80,y);g.fillStyle='#f5f5f7';g.font=F(700,42);g.fillText(v,80,y+48);y+=rowH}
  if(d.pics.length&&y<H-330){const sz=Math.min(260,(W-160-40)/3),py=Math.min(H-sz-150,y+20);let px=80;
    for(const x of d.pics){const i=it(x.id),src=okId(i.photo)?photoUrl(i.photo):catImg(x).f;const im=await loadImg(src);g.fillStyle='#1b1b21';g.beginPath();g.roundRect?g.roundRect(px,py,sz,sz,24):g.rect(px,py,sz,sz);g.fill();
      if(im){g.save();g.beginPath();g.roundRect?g.roundRect(px,py,sz,sz,24):g.rect(px,py,sz,sz);g.clip();const k=Math.min(sz/im.width,sz/im.height);g.drawImage(im,px+(sz-im.width*k)/2,py+(sz-im.height*k)/2,im.width*k,im.height*k);g.restore()}px+=sz+20}}
  g.fillStyle='#8e8e9a';g.font=F(500,30);g.fillText('getcapsulevault.com',80,H-80);
  $('wrNote').textContent=d.got.length?'Made from the dates and prices you recorded.':'No figures with a purchase date in this period yet. Add "Bought on" dates to fill it in.';
}
$('wrBtn').addEventListener('click',()=>{const v=$('wrP').value;$('wrP').innerHTML=periods().map(p=>`<option value="${p[0]}">${esc(p[1])}</option>`).join('');$('wrP').value=v||'year';$('wrap').classList.add('show');drawWrap()});
['wrP','wrS','wrM'].forEach(k=>$(k).addEventListener('change',drawWrap));
$('wrX').addEventListener('click',()=>$('wrap').classList.remove('show'));
$('wrap').addEventListener('click',e=>{if(e.target===$('wrap'))$('wrap').classList.remove('show')});
const wrBlob=()=>new Promise(r=>{try{$('wrC').toBlob(r,'image/png')}catch(e){r(null)}});
$('wrDl').addEventListener('click',async()=>{const b=await wrBlob();if(!b){$('wrNote').textContent="This image can't be saved because a photo blocked it. Try again without that photo.";return}const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=`vault-wrapped-${$('wrP').value}.png`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)});
$('wrSh').addEventListener('click',async()=>{const b=await wrBlob();if(!b)return;const f=new File([b],'vault-wrapped.png',{type:'image/png'});
  try{if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:'My Vault Wrapped'});return}}catch(e){if(e&&e.name==='AbortError')return}
  $('wrNote').textContent="Sharing images isn't supported in this browser, so use DOWNLOAD IMAGE instead."});

/* ---------- Preorder center ---------- */
$('eRecv').addEventListener('click',()=>{const i=it(cur);snap('Marked received');upd(cur,{s:'own',date:today(),paid:(i.paid||0)+(i.bal||0)||null,bal:null,preDue:null});toast('RECEIVED','Moved into your vault');fill()});
$('eCancel').addEventListener('click',()=>{if(!confirm('Mark this preorder as canceled? It stays in your history.'))return;snap('Preorder canceled');upd(cur,{s:'cancel'});fill()});
const icsDate=d=>d.replace(/-/g,'');
const icsEsc=t=>String(t).replace(/[\\,;]/g,m=>'\\'+m).replace(/\n/g,'\\n');
$('eIcs').addEventListener('click',()=>{
  const x=byId(cur),i=it(cur);if(!x)return;const evs=[];
  const add=(d,title)=>{if(!d)return;const end=new Date(Date.parse(d)+864e5).toISOString().slice(0,10);evs.push(`BEGIN:VEVENT\r\nUID:${cur}-${icsDate(d)}-${evs.length}@getcapsulevault.com\r\nDTSTAMP:${new Date().toISOString().replace(/[-:]/g,'').slice(0,15)}Z\r\nDTSTART;VALUE=DATE:${icsDate(d)}\r\nDTEND;VALUE=DATE:${icsDate(end)}\r\nSUMMARY:${icsEsc(title)}\r\nDESCRIPTION:${icsEsc(figLink(cur))}\r\nEND:VEVENT`)};
  add(i.eta,`${x.n} expected delivery`);add(i.preDue,`${x.n} payment due${i.bal?' ($'+i.bal+')':''}`);if(!i.eta&&x.d)add(x.d+'-01',`${x.n} releases (month)`);
  if(!evs.length)return toast('CALENDAR','Add an expected delivery or payment date first');
  download(`${cur}-preorder.ics`,`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Capsule Vault//EN\r\n${evs.join('\r\n')}\r\nEND:VCALENDAR\r\n`,'text/calendar')});

/* ---------- Grail hunter: saved searches ---------- */
$('eSrchAdd').addEventListener('click',()=>{const n=$('eSrchN').value.trim().slice(0,40),u=$('eSrchU').value.trim();if(!n)return $('eSrchN').focus();
  let url;try{url=new URL(u)}catch(e){return $('eSrchU').focus()}if(!/^https?:$/.test(url.protocol))return $('eSrchU').focus();
  const sr=(it(cur).srch||[]).slice(0,19);sr.push({n,u:url.href});upd(cur,{srch:sr});$('eSrchN').value='';$('eSrchU').value='';fill()});
$('eSrch').addEventListener('click',e=>{const b=e.target.closest('[data-srm]');if(!b)return;const sr=(it(cur).srch||[]).slice();sr.splice(+b.dataset.srm,1);upd(cur,{srch:sr});fill()});

/* ---------- Kitbash Lab: your own compatibility tests ---------- */
const KST={yes:'Confirmed compatible',mod:'Compatible with modification',no:'Not compatible',untested:'Untested'};
const figByName=t=>{t=String(t||'').trim().toLowerCase();if(!t)return null;return all().find(x=>x.n.toLowerCase()===t)||null};
function kitList(){const dl=$('kList');if(!dl.children.length)dl.innerHTML=all().filter(x=>x.t!=='C').map(x=>`<option value="${esc(x.n)}">`).join('')}
function kitView(){kitList();
  const q=$('kQ').value.trim().toLowerCase(),K=(state.kits||[]).slice().reverse().filter(k=>!q||(k.an+' '+k.bn+' '+k.p).toLowerCase().includes(q));
  $('kitList').innerHTML=K.length?K.map(k=>`<li class="win kit k-${k.s}"><div><b>${esc(k.an)}</b> <span class="meta">${esc(k.p.toLowerCase())} on</span> <b>${esc(k.bn)}</b><span class="kst">${esc(KST[k.s])}</span>${k.n?`<span class="meta">${esc(k.n)}</span>`:''}<span class="meta">${esc(fdd(k.d))}</span></div><button class="x" data-krm="${esc(k.id)}" aria-label="Delete this test">✕</button></li>`).join(''):emptyLi((state.kits||[]).length?'No tests match.':'No tests yet. Swap a part between two figures, then record what happened.');
}
$('kAdd').addEventListener('click',()=>{const an=$('kA').value.trim().slice(0,140),bn=$('kB').value.trim().slice(0,140);if(!an)return $('kA').focus();if(!bn)return $('kB').focus();
  const a=figByName(an),b=figByName(bn);state.kits=(state.kits||[]).concat({id:'k'+Date.now().toString(36),a:a?a.id:null,b:b?b.id:null,an,bn,p:$('kP').value,s:KST[$('kS').value]?$('kS').value:'untested',n:$('kN').value.trim().slice(0,300),d:today()}).slice(-500);
  $('kA').value='';$('kB').value='';$('kN').value='';persist();kitView();toast('SAVED','Compatibility test recorded')});
$('kitList').addEventListener('click',e=>{const b=e.target.closest('[data-krm]');if(!b)return;snap('Test deleted');state.kits=(state.kits||[]).filter(k=>k.id!==b.dataset.krm);persist();kitView()});
$('kQ').addEventListener('input',kitView);

/* ---------- Community catalog corrections ----------
   Suggestions go to a Supabase table that signed-in users can only add to. Nothing changes the
   catalog until an admin reviews it and the change is committed to the catalog files. */
function openFix(id){kitList();const x=id?byId(id):null;$('fxFig').value=x?x.n:'';$('fxTxt').value='';$('fxUrl').value='';$('fxMsg').textContent=sb?(myUid?'':'Sign in to send a suggestion, so we can follow up if needed.'):'Suggestions need the cloud setup.';$('fixS').classList.add('show')}
$('eFix').addEventListener('click',()=>openFix(cur));
$('fxX').addEventListener('click',()=>$('fixS').classList.remove('show'));
$('fixS').addEventListener('click',e=>{if(e.target===$('fixS'))$('fixS').classList.remove('show')});
$('fxGo').addEventListener('click',async()=>{
  if(!sb||!myUid){$('fxMsg').textContent='Sign in first, then send it.';return}
  const txt=$('fxTxt').value.trim(),url=$('fxUrl').value.trim();if(txt.length<5){$('fxMsg').textContent='Add a few words about what should change.';return}
  if(url){try{const u=new URL(url);if(!/^https?:$/.test(u.protocol))throw 0}catch(e){$('fxMsg').textContent="That evidence link doesn't look right.";return}}
  const f=figByName($('fxFig').value);$('fxGo').disabled=true;$('fxMsg').textContent='Sending...';
  const {error}=await sb.from('corrections').insert({user_id:myUid,figure_id:f?f.id:null,figure_name:$('fxFig').value.trim().slice(0,140)||null,kind:$('fxType').value,details:txt.slice(0,2000),evidence:url.slice(0,500)||null});
  $('fxGo').disabled=false;
  $('fxMsg').textContent=error?(/relation|does not exist|schema cache/i.test(error.message)?"The corrections inbox isn't set up yet. Your suggestion wasn't sent.":"Couldn't send it: "+error.message):'Thanks! It will be reviewed before anything changes.';
  if(!error){$('fxTxt').value='';$('fxUrl').value=''}});
let isAdmin=false;
async function checkAdmin(){isAdmin=false;$('admBox').classList.add('hide');if(!sb||!myUid)return;try{const {data,error}=await sb.from('admins').select('user_id').eq('user_id',myUid).maybeSingle();isAdmin=!error&&!!data;$('admBox').classList.toggle('hide',!isAdmin)}catch(e){}}
$('admLoad').addEventListener('click',async()=>{if(!isAdmin)return;const {data,error}=await sb.from('corrections').select('*').order('created_at',{ascending:false}).limit(100);
  if(error){$('admList').innerHTML=emptyLi("Couldn't load: "+error.message);return}
  $('admList').innerHTML=(data||[]).length?data.map(c=>`<li class="win kit"><div><b>${esc(c.figure_name||c.figure_id||'New figure')}</b> <span class="kst">${esc(c.status)}</span><span class="meta">${esc(c.kind)} · ${esc(String(c.created_at).slice(0,10))}</span><span>${esc(c.details)}</span>${c.evidence?`<a href="${esc(c.evidence)}" target="_blank" rel="noopener noreferrer">Evidence</a>`:''}${c.review_note?`<span class="meta">Note: ${esc(c.review_note)}</span>`:''}</div>${c.status==='open'?`<div class="pacts" style="margin:0"><button class="pbtn" data-cfx="${c.id}:accepted">ACCEPT</button><button class="pbtn" data-cfx="${c.id}:rejected">REJECT</button></div>`:''}</li>`).join(''):emptyLi('No suggestions yet.')});
$('admList').addEventListener('click',async e=>{const b=e.target.closest('[data-cfx]');if(!b)return;const [id,st]=b.dataset.cfx.split(':');const note=prompt(st==='accepted'?'Note (what you changed in the catalog):':'Reason for rejecting:')||null;
  const {error}=await sb.from('corrections').update({status:st,review_note:note,reviewed_at:new Date().toISOString(),reviewed_by:myUid}).eq('id',id);if(error)return toast('ERROR',error.message);$('admLoad').click()});

/* ---------- Delete my data ---------- */
function delUI(){$('delInfo').textContent=myUid?`This permanently deletes your saved collection, your public showcase and your uploaded photos, then clears this device and signs you out. Your account ID is ${myUid}. To also remove your sign-in email afterwards, send a privacy request with that ID (see the Privacy page).`:'You are not signed in, so your collection only lives on this device. This clears it from this browser. Download a backup first if you might want it back.'}
$('delGo').addEventListener('click',async()=>{
  if($('delIn').value.trim().toUpperCase()!=='DELETE'){$('delMsg').textContent='Type DELETE in the box first.';return $('delIn').focus()}
  $('delGo').disabled=true;$('delMsg').textContent='Deleting...';wiping=true;clearTimeout(saveT);
  try{
    if(sb&&myUid){
      // Every photo this account uploaded lives in its own folder; also catch any listed in the collection.
      const paths=new Set(Object.values(state.items).map(i=>i&&i.photo).filter(okId));
      try{const {data}=await sb.storage.from('photos').list(myUid,{limit:1000});for(const f of data||[])paths.add(myUid+'/'+f.name)}catch(e){}
      const mine=[...paths].filter(p=>p.startsWith(myUid+'/'));
      for(let k=0;k<mine.length;k+=100){const {error}=await sb.storage.from('photos').remove(mine.slice(k,k+100));if(error)throw error}
      let r=await sb.from('showcases').delete().eq('user_id',myUid);if(r.error)throw r.error;
      r=await sb.from('vaults').delete().eq('user_id',myUid);if(r.error)throw r.error;
      await sb.auth.signOut();
    }
    for(const k of Object.keys(localStorage))if(k.startsWith('capsule-vault'))localStorage.removeItem(k);
    $('delMsg').textContent='Done. Your data is deleted.';setTimeout(()=>location.replace(location.pathname),900);
  }catch(e){wiping=false;$('delGo').disabled=false;$('delMsg').textContent="Something didn't delete ("+(e.message||e)+"). Nothing on this device was cleared. Check your connection and try again."}
});

/* List or grid view for the collection */
let grid=false;try{grid=localStorage.getItem('capsule-vault-grid')==='1'}catch(e){}
function gridUI(){$('list').classList.toggle('grid',grid);$('vw').textContent=grid?'LIST':'GRID'}
$('vw').addEventListener('click',()=>{grid=!grid;try{localStorage.setItem('capsule-vault-grid',grid?'1':'0')}catch(e){}gridUI()});
gridUI();

/* ---------- Scan ----------
   Take a photo, then pick which figure it is. No AI guess is shown until the AI server function is switched on. */
let snBlob=null;
$('snView').addEventListener('click',()=>$('snFile').click());
$('snFile').addEventListener('change',async()=>{
  const f=$('snFile').files[0];$('snFile').value='';if(!f)return;
  if(!/^image\//.test(f.type)){$('snMsg').textContent="That file isn't a photo.";return}
  try{snBlob=await shrink(f)||f}catch(e){snBlob=f}
  const u=URL.createObjectURL(snBlob);$('snPrev').innerHTML=`<img src="${esc(u)}" alt="Your photo">`;
  $('snMsg').textContent=assets?'Now search for the figure below and tap it to save this photo to it.':'Now search for the figure below. Sign in to save the photo to it; without an account only the figure opens.';
  // If the photo shows a barcode and this browser can read barcodes, use it.
  if('BarcodeDetector' in window){try{const bd=new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e']});const bmp=await createImageBitmap(f);const r=await bd.detect(bmp);if(r[0]&&r[0].rawValue){$('snBar').value=r[0].rawValue;return barLookup(r[0].rawValue)}}catch(e){}}
  $('snQ').focus();
});
let snBar=null;
function barLookup(code){
  code=String(code||'').replace(/\D/g,'');
  if(!/^\d{8}(\d{4,5})?$/.test(code)){$('snBarMsg').textContent='A barcode is 8, 12 or 13 digits.';return}
  const id=barIndex().get(code)||barIndex().get(code.padStart(13,'0'));
  if(id){snBar=null;const x=byId(id);$('snBarMsg').textContent=`Barcode ${code} is ${x?x.n:id}.`;$('snQ').value=x?x.n:'';snSearch();return}
  snBar=code;$('snBarMsg').textContent=`Barcode ${code} isn't linked to a figure yet. Search below and tap the figure to link it, so the next scan finds it.`;$('snQ').focus();snSearch();
}
$('snBarGo').addEventListener('click',()=>barLookup($('snBar').value));
$('snBar').addEventListener('keydown',e=>{if(e.key==='Enter')barLookup($('snBar').value)});
const ownLine=x=>{const i=it(x.id);if(!HAVE.has(i.s))return '';const n=nCopies(i),c=cost(i);return ` · <b class="owned">YOU OWN ${n>1?n+' COPIES':'THIS'}</b>${c?' · spent '+esc(money(c)):''}${i.cond?' · '+esc(i.cond):''}`};
function snSearch(){
  const q=$('snQ').value.trim().toLowerCase();if(/^\d{8,13}$/.test(q))return barLookup(q);
  if(q.length<2){$('snRes').innerHTML='';return}
  const words=q.split(/\s+/);
  const r=all().filter(x=>{const h=(x.n+' '+(x.ch||'')+' '+(x.br||'')+' '+(SER[x.s]||'')).toLowerCase();return words.every(w=>h.includes(w))}).sort((a,b)=>has(b)-has(a)||b.d.localeCompare(a.d)).slice(0,20);
  $('snRes').innerHTML=r.length?r.map(x=>`<li><button class="mrow" data-sn="${esc(x.id)}"><span class="th">${thumb(x,it(x.id))}</span><span class="mt"><span class="nm">${tpTag(x)}${lineTag(x)}${esc(x.n)}</span><span class="meta">${esc(x.tp?x.br:SER[x.s]||'Your entry')}${x.d?' · '+esc(fd(x.d)):''}${ownLine(x)}</span></span><span class="mv">${snBar?'LINK BARCODE':snBlob&&assets?'SAVE PHOTO':'OPEN'}</span></button></li>`).join(''):emptyLi('No match. Try fewer words, or add it as a new entry in Profile.');
}
$('snQ').addEventListener('input',snSearch);
$('snRes').addEventListener('click',async e=>{
  const b=e.target.closest('[data-sn]');if(!b)return;const id=b.dataset.sn;
  state.scanned=1;
  if(snBar){upd(id,{bar:snBar});toast('BARCODE LINKED',snBar);snBar=null;$('snBarMsg').textContent='';}
  if(snBlob&&assets){
    b.querySelector('.mv').textContent='SAVING...';
    try{const a=await uploadPhoto(snBlob);const old=it(id).photo;upd(id,{photo:a.id});if(okId(old)&&old!==a.id)deletePhoto(old);snBlob=null;resetScan('Photo saved.')}
    catch(err){b.querySelector('.mv').textContent='FAILED';$('snMsg').textContent="The photo couldn't be uploaded. Check your connection and try again.";return}
  }
  open(id);
});
function resetScan(msg){$('snPrev').innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/></svg><b>Tap to take a photo</b>';$('snQ').value='';$('snRes').innerHTML='';if(msg)$('snMsg').textContent=msg}

/* ---------- Install as an app (PWA) ---------- */
if('serviceWorker' in navigator&&location.protocol==='https:')addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').catch(()=>{})});

{const h=location.hash.slice(1);if(SCR[h]&&!/^sc-/.test(h))scr='';setScr(SCR[h]?h:'home');
 const fm=/^fig-(.+)$/.exec(h);if(fm){const id=decodeURIComponent(fm[1]);if(byId(id))open(id)}}
route();

/* ---------- Accounts (Supabase Auth, email magic link) ---------- */
function authUI(email){
  $('authBtn').classList.toggle('hide',!sb);
  $('authBtn').textContent=myUid?'SIGN OUT':'SIGN IN';
  $('who').textContent=myUid?(email||'Signed in'):'Not signed in';
  const ini=myUid&&email?email[0].toUpperCase():'';
  $('pAv').textContent=ini||'?';$('abMeT').textContent=myUid?ini||'ME':'SIGN IN';$('abMe').classList.toggle('on',!!myUid);
}
async function loadVault(){
  setSync('Loading your vault...');
  const {data,error}=await sb.from('vaults').select('data,updated_at').eq('user_id',myUid).maybeSingle();
  if(error){setSync("Can't reach your account right now. Changes are saved on this device.");return}
  const remote=data&&data.data?norm(data.data):null;
  const remoteHas=remote&&(Object.keys(remote.items).length||remote.custom.length);
  const localHas=Object.keys(state.items).length||state.custom.length;
  // Don't let the account copy overwrite newer changes made on this device that never reached the cloud.
  let localDirty=false;try{localDirty=localStorage.getItem(DIRTY)==='1'}catch(e){}
  const remoteT=(remote&&remote._t)||(data&&data.updated_at)||'';
  if(remoteHas&&localDirty&&localHas&&(state._t||'')>remoteT){await flush();setSync('Kept the newer changes from this device and synced them to your account.');return}
  if(remoteHas){state=remote;try{localStorage.setItem(KEY,JSON.stringify(state));localStorage.removeItem(DIRTY)}catch(e){}dirty=false;render();if(cur)fill()}
  else if(localHas){await flush()}  // first sign-in: upload what was tracked on this device
  setSync('Synced to your account. Open it on any device.');
}
async function onAuth(session){
  const uid=session&&session.user?session.user.id:null,email=session&&session.user?session.user.email:'';
  if(uid===myUid){authUI(email);return}
  const wasSignedIn=!!myUid;
  myUid=uid;ref=uid?{uid}:null;assets=!!uid;
  authUI(email);
  aiAvail();if(view==='shelf')scPanel();if(cur)fill();checkAdmin();
  if(!uid){
    if(wasSignedIn){state=fresh();try{localStorage.removeItem(KEY)}catch(e){}render()}  // don't leave a private vault on a shared device
    setSync(sb?'Saved on this device. Sign in to sync across devices.':'Saved on this device.');
    return;
  }
  await loadVault();
}
$('authBtn').addEventListener('click',async()=>{
  if(!sb)return;
  if(myUid){if(dirty)await flush();await sb.auth.signOut();return}
  $('aMsg').textContent='';$('auth').classList.add('show');setTimeout(()=>$('aEmail').focus(),30);
});
const closeAuth=()=>$('auth').classList.remove('show');
$('aX').addEventListener('click',closeAuth);
$('auth').addEventListener('click',e=>{if(e.target===$('auth'))closeAuth()});
async function sendLink(){
  const email=$('aEmail').value.trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){$('aMsg').textContent='Enter a valid email address.';return}
  $('aGo').disabled=true;$('aMsg').textContent='Sending...';
  const {error}=await sb.auth.signInWithOtp({email,options:{emailRedirectTo:SITE}});
  $('aGo').disabled=false;
  $('aMsg').textContent=error?"Couldn't send the link: "+error.message:'Check your inbox for a sign-in link from Capsule Vault. You can close this window.';
}
$('aGo').addEventListener('click',sendLink);
$('aEmail').addEventListener('keydown',e=>{if(e.key==='Enter')sendLink()});

// When you come back to the tab, pull in changes made on your other devices.
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&myUid&&!dirty&&!writing)loadVault()});

aiAvail();authUI('');
if(sb){
  // Supabase recommends not awaiting other Supabase calls inside this callback, so hand off with setTimeout.
  sb.auth.onAuthStateChange((event,session)=>{setTimeout(()=>onAuth(session),0)});
}else{
  setSync('Saved on this device. Add your Supabase keys in js/config.js to turn on accounts and sync.');
}
