// Capsule Vault: an S.H.Figuarts collection tracker (Dragon Ball first, plus other lines and 3rd party figures).
// Data flow: an action changes `state` -> persist() saves it -> render() redraws the screen.
import { RAW } from './catalog.js';
import { TP } from './thirdparty.js';
import { OTHER, CHL_OTHER } from './lines.js';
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
const norm=o=>{const s=fresh();if(o&&typeof o==='object'){if(o.items&&typeof o.items==='object')s.items=o.items;if(Array.isArray(o.custom))s.custom=o.custom.filter(c=>c&&c.id&&c.n);if(Array.isArray(o.badges))s.badges=o.badges.filter(b=>typeof b==='string');if(o.sc&&typeof o.sc==='object')s.sc={on:!!o.sc.on,name:String(o.sc.name||'').slice(0,40),vals:!!o.sc.vals}}return s};
let state=fresh();
try{const r=localStorage.getItem(KEY);if(r)state=norm(JSON.parse(r))}catch(e){}
let view='all',year=null,cur=null,ref=null,assets=null,writing=false,again=false,saveT=null;
const all=()=>CAT.concat(CAT2,TPC,state.custom.map(c=>({id:c.id,no:'',n:c.n,d:c.d||'',t:'C',s:''})));
const it=id=>state.items[id]||{};
const today=()=>new Date().toISOString().slice(0,10);
const valOf=x=>{const i=it(x.id);const h=i.hist||[];return i.val!=null?i.val:(h.length?h[h.length-1][1]:null)};
const capSvg=(s,big)=>`<svg viewBox="0 0 16 16" style="color:${SCOL[s]||SCOL['']}" aria-hidden="true"><use href="#cap"/></svg>`;
// What an owned figure is worth in your records: latest logged value x copies, or what you paid if nothing is logged.
const worth=x=>{const i=it(x.id),v=valOf(x);return v!=null?v*(i.qty||1):(i.paid||0)};
const isDeal=x=>{const i=it(x.id);if(i.s!=='want'||i.target==null)return false;const v=valOf(x);return v!=null&&v<=i.target};
const retail=x=>{const m=it(x.id).msrp;return m!=null?m:(x.rt??null)};
const lineTag=x=>{const k=lineOf(x);return k==='db'||x.tp?'':`<span class="ltag" style="--lc:${LINES[k].c}">${esc(LINES[k].n)}</span>`};
const tpTag=x=>x.tp?`<span class="tp3" title="3rd party figure by ${esc(x.br)}">3P</span>`:'';
const thumb=(x,i)=>okId(i.photo)?`<img src="${esc(photoUrl(i.photo))}" alt="" loading="lazy">`:capSvg(x.s);

function setSync(t){$('sync').textContent=t}
function persist(){
  dirty=true;
  try{localStorage.setItem(KEY,JSON.stringify(state))}catch(e){}
  if(ref){clearTimeout(saveT);saveT=setTimeout(flush,700)}
}
async function flush(){
  if(!ref)return;
  if(writing){again=true;return}
  writing=true;
  try{
    // upsert = insert the row, or update it if this user already has one
    const {error}=await sb.from('vaults').upsert({user_id:myUid,data:state,updated_at:new Date().toISOString()});
    if(error)throw error;
    dirty=false;setSync('Synced to your account. Open it on any device.');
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
  const L=all().filter(x=>it(x.id).s==='own').sort((a,b)=>(a.d||'9').localeCompare(b.d||'9'));
  const vals=!!(state.sc&&state.sc.vals);let total=0;
  const figs=L.map(x=>{const i=it(x.id),v=valOf(x);if(v!=null)total+=v;const f={n:x.n,d:x.d||'',s:x.s||''};if(vals&&v!=null)f.v=v;if(okId(i.photo))f.p=i.photo;return f});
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
    $('spShelf').innerHTML=figs.length?figs.map(f=>{const x={s:typeof f.s==='string'?f.s:''};return `<div class="sh"><span class="pic">${okId(f.p)?`<img src="${esc(photoUrl(f.p))}" alt="" loading="lazy">`:capSvg(x.s)}</span><span class="cap">${esc(f.n)}</span><span class="pv">${typeof f.v==='number'?esc(money2(f.v)):'&nbsp;'}</span></div>`}).join(''):'<p class="empty" style="grid-column:1/-1">This shelf is empty for now.</p>';
  }catch(e){$('spSub').textContent="Couldn't load this showcase right now."}
}
window.addEventListener('hashchange',route);
$('spBack').addEventListener('click',()=>{location.hash='';route();render()});

function stats(){
  const L=all();let own=0,ownTp=0,paid=0,val=0,want=0,soon=0,deal=0;
  for(const x of L){const i=it(x.id);if(x.d>NOW)soon++;if(i.s==='want')want++;if(isDeal(x))deal++;if(i.s==='own'){if(x.tp)ownTp++;else own++;paid+=i.paid||0;val+=worth(x)}}
  // The headline counts every figure you own; third-party ones are called out separately.
  $('sOwn').textContent=String(own+ownTp);$('sOwnL').textContent='FIGURES OWNED';
  $('sVal').textContent=money(val);$('sPaid').textContent=money(paid);
  const g=val-paid;$('sGain').textContent=(g>0?'+':'')+money(g);
  $('sGainBox').className='st'+(g>0?' g':g<0?' r':'');
  const LL=L.filter(inLine);
  $('cAll').textContent=LL.filter(x=>!x.tp).length;$('cTp').textContent=TPC.length;$('cOwn').textContent=LL.filter(x=>it(x.id).s==='own').length;$('cWant').textContent=want;$('cSoon').textContent=soon;
  $('cDeal').textContent=deal;$('tDeal').classList.toggle('hot',deal>0);
  return L;
}
function timeline(L){
  const ys={};for(let y=2009;y<=2027;y++)ys[y]={n:0,o:0};
  const tv=view==='tp';L=L.filter(x=>!!x.tp===tv&&inLine(x));
  for(const x of L){const y=+String(x.d).slice(0,4);if(ys[y]){ys[y].n++;if(it(x.id).s==='own')ys[y].o++}}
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
    if(view==='own'&&i.s!=='own')return false;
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
    const soon=(x.d>NOW?' · <span class="soon">COMING</span>':'')+(isDeal(x)?'<span class="deal">DEAL</span>':'');
    return `<li class="row" data-id="${esc(x.id)}"><button class="open" data-act="open"><span class="th">${thumb(x,i)}</span><span class="nm">${tpTag(x)}${line!=='db'||scr!=='col'?lineTag(x):''}${esc(x.n)}</span><span class="meta">${esc(fd(x.d))} · ${x.tp?esc(x.br)+(x.ch?' · '+esc(x.ch):''):esc(SER[x.s]||'Your entry')+' · '+`<span class="stars" title="${RARN[RAR[x.t]]}">${stars(RAR[x.t])}</span>`}${soon}</span></button><span class="val">${vh}</span><span class="tg"><button class="own" data-act="own" aria-pressed="${i.s==='own'}">OWN</button><button class="want" data-act="want" aria-pressed="${i.s==='want'}">WANT</button></span></li>`}).join('');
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
  const owned=L.filter(x=>it(x.id).s==='own');
  let val=0,doubled=0,dayOne=0;
  for(const x of owned){const i=it(x.id),v=valOf(x);val+=worth(x);if(v!=null&&i.paid&&v>=2*i.paid)doubled=1;if(i.date&&x.d&&i.date.slice(0,7)===x.d)dayOne=1}
  const logs=Object.values(state.items).reduce((a,i)=>a+((i.hist||[]).length),0);
  const photos=Object.values(state.items).filter(i=>okId(i.photo)).length;
  const series=new Set(owned.map(x=>x.s).filter(Boolean)).size;
  const maxChar=Math.max(0,...ALLCHARS.map(([,f])=>owned.filter(x=>!x.tp&&f(x.n)).length));
  const ys={};for(const x of L){if(!x.d||x.d>NOW||x.t==='C'||x.tp)continue;const y=x.d.slice(0,4);(ys[y]=ys[y]||[]).push(x)}
  const fullYear=Object.values(ys).some(a=>a.length>=2&&a.every(x=>it(x.id).s==='own'))?1:0;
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
  $('chars').innerHTML=charsFor().map(([name,f])=>{const all=cat.filter(x=>f(x.n)),o=all.filter(x=>it(x.id).s==='own').length;return `<button class="chr${o&&o===all.length?' done':''}" data-c="${esc(name)}"><span>${esc(name)}</span><span class="prog"><i style="width:${all.length?o/all.length*100:0}%"></i></span><em>${o}/${all.length}</em></button>`}).join('');
}
function shelfView(L){
  const o=L.filter(x=>it(x.id).s==='own'&&inLine(x)).sort((a,b)=>(a.d||'9').localeCompare(b.d||'9'));
  let val=0;for(const x of o)val+=worth(x);
  $('shSum').textContent=o.length?`${o.length} figure${o.length===1?'':'s'} on display · worth ${money(val)} · oldest first`:'';
  $('shelf').innerHTML=o.length?o.map(x=>{const i=it(x.id),v=valOf(x);return `<button class="sh" data-id="${esc(x.id)}" aria-label="${esc(x.n)}"><span class="pic">${thumb(x,i)}</span><span class="cap">${esc(x.n)}</span><span class="pv">${v!=null?esc(money2(v)):'&nbsp;'}</span></button>`}).join(''):`<p class="empty" style="grid-column:1/-1">YOUR SHELF IS EMPTY. Tap OWN on figures in the roster to put them on display.</p>`;
}
/* ---------- Screens (bottom navigation) ---------- */
let scr='home';
const SCR={home:'scrHome',col:'scrBrowse',disc:'scrBrowse',scan:'scrScan',prof:'scrProf'};
const DEFV={col:'all',disc:'want'};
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
    $('brT').textContent=scr==='col'?'COLLECTION':'DISCOVER';
    $('lines').classList.toggle('hide',scr!=='col');$('tlBox').classList.toggle('hide',scr!=='col');
    linesUI();if(scr==='col')timeline(L);
    $('catNote').textContent=scr==='col'?CATNOTE[line]||'':'';
  }
  if(scr==='home')home(L);
  if(scr==='prof')badges(L,A);
  const sv=view==='shelf',av=view==='ai';
  $('list').classList.toggle('hide',sv||av);$('vShelf').classList.toggle('hide',!sv);$('vAi').classList.toggle('hide',!av);$('fbox').classList.toggle('hide',sv||av);
  const tv=view==='tp';$('tpNote').classList.toggle('hide',!tv);$('fb').classList.toggle('hide',!tv);$('ft').classList.toggle('hide',tv);
  
  if(br){if(sv){shelfView(L);scPanel()}else if(av)aiAvail();else list(L)}
  checkBadges(A);
}
function setView(v){view=v;render()}
const CATNOTE={db:'Catalog from the Kanzenshuu S.H.Figuarts list and Tamashii Web announcements, current to November 2026. Dates are Japanese release months. Rarity stars are an estimate from how each figure was sold.'};
for(const k of ['csm','jjk','mha','ds','all'])CATNOTE[k]='Dragon Ball from the Kanzenshuu S.H.Figuarts list; Chainsaw Man, Jujutsu Kaisen, My Hero Academia and Demon Slayer from Tamashii Web product pages, current to December 2026, without reissues. Dates are Japanese release months.';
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
  const W=all().filter(x=>it(x.id).s==='want');
  if(!W.length){out.innerHTML='<p>Your wishlist is empty. Tap WANT on a few figures first, then come back and make a wish.</p>';return}
  const est=x=>{const v=valOf(x);return v!=null?v:(it(x.id).target??null)};
  let pool=bud==null?W:W.filter(x=>est(x)!=null&&est(x)<=bud),note='';
  if(!pool.length){
    const unk=W.filter(x=>est(x)==null);
    if(unk.length){pool=unk;note="Nothing on your wishlist has a known price inside that budget, so here's one with no price logged yet. Check eBay sold to see if it fits."}
    else{const ch=W.slice().sort((a,b)=>est(a)-est(b))[0];out.innerHTML=`<p>Every wishlist figure is over ${esc(money(bud))}. The cheapest is <b>${esc(ch.n)}</b> at about ${esc(money2(est(ch)))}, so you'd need ${esc(money(est(ch)-bud))} more.</p>`;return}
  }
  const bag=[];for(const x of pool){bag.push(x);if(isDeal(x))bag.push(x,x)}
  const x=bag[Math.floor(Math.random()*bag.length)],i=it(x.id),e=est(x);
  const why=isDeal(x)?'It is at or under your target price right now.':e!=null&&bud!=null?`It fits your budget with ${money(bud-e)} to spare.`:'';
  out.innerHTML=`<div class="wport">${thumb(x,i)}</div><h3>YOUR WISH IS GRANTED</h3><p style="color:var(--ink);font-size:1.15em">${esc(x.n)}</p><p>${e!=null?'About '+esc(money2(e))+(valOf(x)==null?' (your target)':''):'No price logged yet'}${isDeal(x)?' <span class="deal">DEAL</span>':''}</p><p>${esc(why||note)}</p><div class="acts"><button class="pbtn" id="wAgain">WISH AGAIN</button><button class="pbtn gold" id="wOpen" data-id="${esc(x.id)}">OPEN FIGURE</button></div>`;
}

function upd(id,patch){
  if(patch.s==='own'&&!it(id).added)patch=Object.assign({added:today()},patch);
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

function fill(){
  const x=all().find(f=>f.id===cur);if(!x)return close();const i=it(cur);
  $('eName').textContent=x.n;
  $('eMeta').textContent=(x.tp?[x.br,x.no?'#'+x.no:'',fd(x.d),SER[x.s],x.ch,'3rd party']:[x.no?'#'+x.no:'',fd(x.d),SER[x.s]||'Your entry',TYP[x.t]]).filter(Boolean).join(' · ')+(x.d>NOW?' · COMING':'');
  $('ePort').innerHTML=(okId(i.photo)?`<img src="${esc(photoUrl(i.photo))}" alt="Your photo of ${esc(x.n)}">`:capSvg(x.s))+`<span class="tag">${okId(i.photo)?'YOUR PHOTO':'NO PHOTO YET'}</span>`;
  const qn=encodeURIComponent(x.tp?x.br+' '+x.n+' Dragon Ball figure':'S.H.Figuarts '+x.n);
  $('eG').href='https://www.google.com/search?tbm=isch&q='+qn;
  $('eB').href='https://www.ebay.com/sch/i.html?_nkw='+qn+'&LH_Sold=1&LH_Complete=1';
  $('eUp').classList.toggle('hide',!assets);$('eRm').classList.toggle('hide',!assets||!okId(i.photo));
  if(!assets)$('eUpMsg').textContent=sb?'Sign in to upload photos.':'Photo uploads need the cloud setup from the README.';else $('eUpMsg').textContent='';
  const v=valOf(x),p=i.paid,h=i.hist||[];
  $('eLv').textContent=v!=null?money2(v):'--';
  const hp=$('eHp');
  if(v!=null&&p){const r=v/p;hp.classList.toggle('neg',r<1);hp.firstElementChild.style.width=Math.min(100,Math.max(4,r>=1?50+Math.min(50,(r-1)*50):r*50))+'%';$('eHpT').textContent=(v-p>=0?'+':'-')+money(Math.abs(v-p))+' ('+pct(v/p-1)+') vs what you paid'}
  else{hp.classList.remove('neg');hp.firstElementChild.style.width='0%';$('eHpT').textContent=v==null?'Log a value to charge the power level.':'Add what you paid to see gain or loss.'}
  const today=new Date().toISOString().slice(0,10);
  const held=i.date?Math.max(0,Math.round((Date.parse(today)-Date.parse(i.date))/864e5)):null;
  const ann=held&&held>=30&&p&&v!=null?Math.pow(v/p,365/held)-1:null;
  const vs=h.map(q=>q[1]);
  const owned=all().filter(f=>it(f.id).s==='own'&&valOf(f)!=null).sort((a,b)=>valOf(b)-valOf(a));
  const rank=owned.findIndex(f=>f.id===cur);
  const rows=[
    ['Released',fd(x.d)||'—'],['Age',age(x.d)],
    x.tp?['Maker',x.br]:['Sold as',TYP[x.t]],['Rarity',x.t==='C'||x.tp?'—':stars(RAR[x.t])+' '+RARN[RAR[x.t]]],
    ['Original retail',retail(x)!=null?money2(retail(x))+(i.msrp==null&&x.rt?' (launch price)':''):'—'],['Value vs retail',retail(x)&&v!=null?pct(v/retail(x)-1):'—'],
    ['Days owned',held!=null?held.toLocaleString():'—'],['Yearly return',ann!=null?pct(ann):'—'],
    ['All-time high',vs.length?money2(Math.max(...vs)):'—'],['All-time low',vs.length?money2(Math.min(...vs)):'—'],
    ['Change since 1st log',vs.length>1?pct(vs[vs.length-1]/vs[0]-1):'—'],['Prices logged',String(vs.length)],
    ['Copies',String(i.qty||1)],['Stored in',i.spot||'—'],
    ['Rank in your vault',rank>=0?'#'+(rank+1)+' of '+owned.length:'—'],['Gap to target',i.target!=null&&v!=null?(v-i.target>0?money(v-i.target)+' over':money(i.target-v)+' under'):'—']
  ];
  $('eKv').innerHTML=rows.map(([k,val])=>`<div><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`).join('');
  for(const b of $('eSeg').children)b.setAttribute('aria-pressed',String((i.s||'')===b.dataset.s));
  $('ePaid').value=i.paid??'';$('eVal').value=i.val??'';$('eMsrp').value=i.msrp??'';$('eMsrp').placeholder=x.rt?String(x.rt):'';$('eCond').value=i.cond||'';$('eDate').value=i.date||'';$('eTarget').value=i.target??'';$('eQty').value=i.qty??'';$('eShop').value=i.shop||'';$('eSpot').value=i.spot||'';$('eNotes').value=i.notes||'';
  $('eHist').innerHTML=h.map((q,k)=>`<li><span>${esc(q[0])}</span><span>${esc(money2(q[1]))} <button data-k="${k}" aria-label="Remove entry">✕</button></span></li>`).reverse().join('');
  $('eDel').classList.toggle('hide',x.t!=='C');
  chart();
}
function open(id){viewed(id);cur=id;$('scrim').classList.add('show');fill();setTimeout(()=>{chart();$('eX').focus()},30)}
function close(){$('scrim').classList.remove('show');cur=null;render()}

$('list').addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const id=b.closest('.row').dataset.id;const a=b.dataset.act;
  if(a==='open')return open(id);
  const x=all().find(f=>f.id===id),off=it(id).s===a;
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

$('eSeg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const s=b.dataset.s||null;if((it(cur).s||null)===s)return;snap(s==='own'?'Marked as owned':s==='want'?'Moved to wishlist':'No longer tracked');upd(cur,{s});fill()});
[['eQty','qty',v=>{const n=parseInt(v,10);return n>1?Math.min(n,999):null}],['eShop','shop',v=>v.trim().slice(0,80)||null],['eSpot','spot',v=>v.trim().slice(0,80)||null],['ePaid','paid',num],['eVal','val',num],['eMsrp','msrp',num],['eTarget','target',num],['eCond','cond',v=>v||null],['eDate','date',v=>v||null],['eNotes','notes',v=>v.trim().slice(0,2000)||null]].forEach(([el,k,f])=>$(el).addEventListener('change',()=>{upd(cur,{[k]:f($(el).value)});if(k==='paid'&&it(cur).paid!=null&&it(cur).s!=='own')upd(cur,{s:'own'});fill()}));
$('eLogB').addEventListener('click',()=>{const v=num($('eLog').value);if(v==null)return $('eLog').focus();snap('Logged '+money2(v));const h=(it(cur).hist||[]).slice();h.push([new Date().toISOString().slice(0,10),v]);upd(cur,{hist:h.slice(-60),val:v});$('eLog').value='';fill()});
$('eHist').addEventListener('click',e=>{const b=e.target.closest('button[data-k]');if(!b)return;snap('Price entry deleted');const h=(it(cur).hist||[]).slice();h.splice(+b.dataset.k,1);upd(cur,{hist:h});fill()});
$('eDone').addEventListener('click',close);$('eX').addEventListener('click',close);
$('scrim').addEventListener('click',e=>{if(e.target===$('scrim'))close()});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(cur)close();else{closeWish();$('auth').classList.remove('show')}});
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
$('bCopy').addEventListener('click',async()=>{const t=JSON.stringify({app:'capsule-vault',v:1,...state});try{await navigator.clipboard.writeText(t);$('bMsg').textContent='Copied.'}catch(e){$('rTxt').value=t;$('bMsg').textContent='Copy blocked here. The backup is in the Load box; select and copy it.'}});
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
    out.innerHTML=(r.character?`<p class="aih">LOOKS LIKE ${esc(String(r.character).slice(0,80).toUpperCase())}</p>`:'')+ms.map((m,k)=>{const i=it(m.x.id);return `<div class="match${k?'':' top'}"><span class="th">${thumb(m.x,i)}</span><div><span class="nm">${esc(m.x.n)}</span><span class="meta">${esc(fd(m.x.d))} · ${esc(SER[m.x.s])} · ${esc(TYP[m.x.t])}${i.s==='own'?' · <b>OWNED</b>':''}</span><div class="conf"><span class="prog"><i style="width:${m.c}%"></i></span><em>${m.c}% sure</em></div><p class="why">${esc(m.why)}</p><div class="pacts"><button class="pbtn gold" data-add="${esc(m.x.id)}">${i.s==='own'?'USE AS PHOTO':'ADD TO OWNED'}</button><button class="pbtn" data-open="${esc(m.x.id)}">OPEN</button></div></div></div>`}).join('')+(r.tip?`<p class="note">${esc(String(r.tip).slice(0,300))}</p>`:'')+'<p class="note">AI guesses can be wrong, especially between recolours and reissues. Check before you add.</p>';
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
     const L=all(),o=L.filter(x=>it(x.id).s==='own');let paid=0,val=0;const bySeries={},byType={};
     for(const x of o){const i=it(x.id),v=valOf(x);paid+=i.paid||0;val+=v!=null?v:(i.paid||0);const s=SER[x.s]||'Custom';bySeries[s]=(bySeries[s]||0)+1;byType[TYP[x.t]]=(byType[TYP[x.t]]||0)+1}
     return {catalog_size:L.length,owned:o.length,total_paid:Math.round(paid),total_value:Math.round(val),gain:Math.round(val-paid),wishlist:L.filter(x=>it(x.id).s==='want').length,deals:L.filter(isDeal).length,badges_unlocked:achievements(L).filter(b=>b.got).length,owned_by_series:bySeries,owned_by_type:byType,note:'Figures without a logged value count at what was paid.'};
   }},
  {name:'character_progress',description:'For each main character, how many releases the user owns versus how many are in the catalog.',
   execute(){const cat=all().filter(x=>x.t!=='C');return CHARS.map(([n,f])=>{const a=cat.filter(x=>f(x.n));return {character:n,owned:a.filter(x=>it(x.id).s==='own').length,total:a.length}})}}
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
  const own=all().filter(x=>it(x.id).s==='own');if(!own.length)return [];
  const rows=own.map(x=>{const i=it(x.id),h=(i.hist||[]).filter(p=>Array.isArray(p)&&/^\d{4}-\d{2}-\d{2}$/.test(p[0])).slice().sort((a,b)=>a[0].localeCompare(b[0]));const start=i.date||(h[0]&&h[0][0])||i.added||null;return{x,i,h,start,q:i.qty||1}});
  const ds=new Set([today()]);for(const r of rows){if(r.start)ds.add(r.start);for(const p of r.h)ds.add(p[0])}
  const dates=[...ds].sort();
  return dates.map(d=>{let t=0;for(const r of rows){if(r.start&&r.start>d)continue;let v=null;for(const p of r.h)if(p[0]<=d)v=p[1];t+=v!=null?v*r.q:(r.i.paid||0)}return [d,t]});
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
  if(pts.length>=2){const a=pts[0][1],b=pts[pts.length-1][1],d=b-a;$('hChg').innerHTML=`<span class="${d>=0?'up':'dn'}">${d>=0?'▲ +':'▼ -'}${esc(money(Math.abs(d)))}${a?' ('+esc(pct(b/a-1))+')':''}</span> <span class="meta">${range?({7:'past week',30:'past month',91:'past 3 months',365:'past year'})[range]:'all time'}</span>`}
  else $('hChg').innerHTML='';
  requestAnimationFrame(()=>homeChart(pts));
  const own=L.filter(x=>it(x.id).s==='own');
  const top=own.filter(x=>valOf(x)!=null).sort((a,b)=>valOf(b)-valOf(a))[0];
  $('hTop').innerHTML=top?`<ul class="mini">${mini(top,esc(money2(valOf(top))))}</ul><p class="note">Based on the latest value you logged.</p>`:`<p class="note">${own.length?'Log a value on any figure you own to see your most valuable one.':'Mark figures as OWN in the Collection tab to start your vault.'}</p>`;
  $('hComp').innerHTML=Object.entries(LINES).filter(([k])=>k!=='all').map(([k,l])=>{const a=L.filter(x=>!x.tp&&x.t!=='C'&&lineOf(x)===k&&!(x.d>NOW)),o=a.filter(x=>it(x.id).s==='own').length;return `<button class="cline" data-l="${k}"><span>${esc(l.n)}</span><span class="prog" style="--lc:${l.c}"><i style="width:${a.length?o/a.length*100:0}%"></i></span><em>${o}/${a.length}</em></button>`}).join('')+`<p class="note">Released figures only. ${own.filter(x=>x.tp).length} 3rd party owned.</p>`;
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
  $('snQ').focus();
});
function snSearch(){
  const q=$('snQ').value.trim().toLowerCase();
  if(q.length<2){$('snRes').innerHTML='';return}
  const words=q.split(/\s+/);
  const r=all().filter(x=>{const h=(x.n+' '+(x.ch||'')+' '+(x.br||'')+' '+(SER[x.s]||'')).toLowerCase();return words.every(w=>h.includes(w))}).sort((a,b)=>(it(b.id).s==='own')-(it(a.id).s==='own')||b.d.localeCompare(a.d)).slice(0,20);
  $('snRes').innerHTML=r.length?r.map(x=>`<li><button class="mrow" data-sn="${esc(x.id)}"><span class="th">${thumb(x,it(x.id))}</span><span class="mt"><span class="nm">${tpTag(x)}${lineTag(x)}${esc(x.n)}</span><span class="meta">${esc(x.tp?x.br:SER[x.s]||'Your entry')}${x.d?' · '+esc(fd(x.d)):''}${it(x.id).s==='own'?' · OWNED':''}</span></span><span class="mv">${snBlob&&assets?'SAVE PHOTO':'OPEN'}</span></button></li>`).join(''):emptyLi('No match. Try fewer words, or add it as a new entry in Profile.');
}
$('snQ').addEventListener('input',snSearch);
$('snRes').addEventListener('click',async e=>{
  const b=e.target.closest('[data-sn]');if(!b)return;const id=b.dataset.sn;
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

{const h=location.hash.slice(1);if(SCR[h]&&!/^sc-/.test(h))scr='';setScr(SCR[h]?h:'home')}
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
  const {data,error}=await sb.from('vaults').select('data').eq('user_id',myUid).maybeSingle();
  if(error){setSync("Can't reach your account right now. Changes are saved on this device.");return}
  const remote=data&&data.data?norm(data.data):null;
  const remoteHas=remote&&(Object.keys(remote.items).length||remote.custom.length);
  const localHas=Object.keys(state.items).length||state.custom.length;
  if(remoteHas){state=remote;try{localStorage.setItem(KEY,JSON.stringify(state))}catch(e){}dirty=false;render();if(cur)fill()}
  else if(localHas){await flush()}  // first sign-in: upload what was tracked on this device
  setSync('Synced to your account. Open it on any device.');
}
async function onAuth(session){
  const uid=session&&session.user?session.user.id:null,email=session&&session.user?session.user.email:'';
  if(uid===myUid){authUI(email);return}
  const wasSignedIn=!!myUid;
  myUid=uid;ref=uid?{uid}:null;assets=!!uid;
  authUI(email);
  aiAvail();if(view==='shelf')scPanel();if(cur)fill();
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
