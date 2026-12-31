// The private editing page. Reads what can be edited from the page itself (data-edit, data-photo, data-items),
// shows changes in the preview, and publishes through server/editor.js.
import {blocks,photo,plain,readBlocks,rich} from './render.js';

const $=s=>document.querySelector(s), make=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e};
const PATHS={home:'/',about:'/about',library:'/library',visits:'/visits',contact:'/contact',cv:'/cv',book:'/understanding-shakespeares-plays',teachers:'/teachers'};
const KINDS={
  price:{a:'What it is',b:'Price',add:'Add a price'},
  line:{a:'Text',add:'Add a line',longA:true},
  link:{a:'Name',b:'Web address',add:'Add a link',hint:'Paste the full address, starting with https://'},
  text:{a:'Heading',b:'Text',add:'Add news or an event',longB:true,hint:'Leave a blank line between paragraphs.'},
};
const empty=()=>({text:{},photo:{},blocks:{}});
const copy=o=>JSON.parse(JSON.stringify(o));
const view=$('#view'), doc=()=>view.contentDocument;
let page='home', saved=empty(), work=empty(), version=0, history=[], past=[], opening=0, busy=0;

async function api(action,body){
  const form=body instanceof FormData;
  let res;
  try{res=await fetch('/api/edit/'+action,{method:'POST',headers:form?{}:{'Content-Type':'application/json'},body:form?body:JSON.stringify(body||{})})}
  catch{throw new Error('You seem to be offline. Your changes are kept on this device.')}
  const out=await res.json().catch(()=>({}));
  if(res.status===401&&!$('#app').hidden){signedOut('Please sign in again. Your changes are kept on this device.')}
  if(!res.ok||!out.ok)throw Object.assign(new Error(out.error||'Something went wrong. Please try again.'),{status:res.status});
  return out;
}
const say=(text,bad)=>{const s=$('#status');s.textContent=text;s.classList.toggle('bad',!!bad)};

// ---------- Sign in ----------
function signedOut(message=''){
  $('#app').hidden=true;$('#sign-in').hidden=false;$('#ask').hidden=false;$('#enter').hidden=true;note(message);
}
const note=(t,bad)=>{$('#sign-note').textContent=t;$('#sign-note').classList.toggle('bad',!!bad)};
const submit=(form,work)=>form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector('.main');b.disabled=true;note('');try{await work(Object.fromEntries(new FormData(form)))}catch(err){note(err.message,true)}b.disabled=false};
submit($('#ask'),async d=>{await api('code',d);$('#ask').hidden=true;$('#enter').hidden=false;$('#code').value='';$('#code').focus()});
submit($('#enter'),async d=>{await api('sign-in',d);start()});
$('#again').onclick=()=>{$('#enter').hidden=true;$('#ask').hidden=false;note('');$('#email').focus()};
$('#out').onclick=async()=>{try{await api('sign-out')}catch{}signedOut('You’re signed out.')};

// ---------- Unpublished changes stay on this device until published ----------
const draftKey=p=>'edit-'+p;
const drafts={get(p){try{return JSON.parse(localStorage.getItem(draftKey(p)))}catch{return null}},set(p,v){try{v?localStorage.setItem(draftKey(p),JSON.stringify(v)):localStorage.removeItem(draftKey(p))}catch{}}};
const changes=()=>{let n=0;for(const part in work)for(const key of new Set([...Object.keys(work[part]),...Object.keys(saved[part]||{})]))if(JSON.stringify(work[part][key])!==JSON.stringify(saved[part]?.[key]))n++;return n};
const isChanged=(part,key)=>JSON.stringify(work[part][key])!==JSON.stringify(saved[part]?.[key]);
function refresh(){
  const n=changes();
  $('#publish').disabled=!n||!!busy;$('#undo').disabled=!past.length;$('#discard').hidden=!n;
  drafts.set(page,n?{version,work}:null);
  for(const f of document.querySelectorAll('.field'))f.classList.toggle('changed',isChanged(f.dataset.part,f.dataset.key));
  return n;
}
const count=n=>n===1?'1 unpublished change':`${n} unpublished changes`;
function change(part,key,value,{typing,redraw}={}){
  if(!typing||past.at(-1)?.tag!==part+key)past.push({tag:part+key,work:copy(work)});
  if(past.length>60)past.shift();
  work[part][key]=value;show(part,key);
  say(`${count(refresh())} on this page. Visitors won’t see them until you publish.`);
  if(redraw)drawField(part,key);
}

// ---------- Opening a page ----------
async function start(){
  try{await open(page)}catch(e){if(e.status===401)signedOut();else{signedOut();note(e.message,true)}}
}
async function open(p,{fresh}={}){
  const turn=++opening;
  const got=await api('page',{page:p});if(turn!==opening)return;
  page=p;$('#page').value=p;$('#sign-in').hidden=true;$('#app').hidden=false;$('#live').href=PATHS[p];
  $('#fields').replaceChildren(make('p',{className:'hint',textContent:'Opening…'}));
  ({version,history}=got);saved={...empty(),...got.data};work=copy(saved);past=[];
  await new Promise(done=>{view.onload=done;view.src=PATHS[p]+'?edit='+Date.now()});if(turn!==opening)return;
  prepare();
  const d=!fresh&&drafts.get(p);let message='Click any text or photo in the preview, or use the list. Nothing changes for visitors until you publish.';
  if(d){work={...empty(),...d.work};showAll();message=d.version===version?'Your unpublished changes from last time are here.':'Your unpublished changes are here, but this page was published since you made them. Check before you publish.'}
  draw();refresh();say(message);
}
function prepare(){
  const d=doc();
  d.head.append(Object.assign(d.createElement('link'),{rel:'stylesheet',href:'/edit-preview.css'}));
  d.addEventListener('click',e=>{
    const el=e.target.closest(KEYS);
    if(e.target.closest('summary')&&!el)return;
    e.preventDefault();e.stopPropagation();if(!el)return;
    const s=el.dataset,[part,key]=s.edit?['text',s.edit]:s.photo?['photo',s.photo]:['blocks',s.items];
    document.body.classList.remove('look');tabs();
    const f=field(part,key);f?.scrollIntoView({block:'center'});f?.querySelector('textarea,input,button')?.focus({preventScroll:true});
  },true);
  d.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation()},true);
}

// ---------- The preview ----------
const all=(sel)=>doc().querySelectorAll(sel);
const originals=new WeakMap(); // the published look of each element, for undo
function show(part,key){
  const v=work[part][key];
  if(part==='text')for(const el of all(`[data-edit="${key}"]`)){
    if(!originals.has(el))originals.set(el,{html:el.innerHTML,hidden:el.hidden});const o=originals.get(el);
    el.innerHTML=v===undefined?o.html:rich(v);el.hidden=v===undefined?o.hidden:!v;
  }
  if(part==='photo')for(const el of all(`img[data-photo="${key}"]`)){
    if(!originals.has(el))originals.set(el,Object.fromEntries(['src','srcset','sizes','width','height','alt'].map(a=>[a,el.getAttribute(a)])));
    const o=originals.get(el),u=v?.id&&photo(v),to=u?{src:u.large,srcset:u.set,sizes:el.dataset.sizes||'18rem',width:v.w,height:v.h,alt:v.alt}:{...o,alt:v?v.alt:o.alt};
    for(const a in to)to[a]==null?el.removeAttribute(a):el.setAttribute(a,to[a]);
  }
  if(part==='blocks'){
    const list=(v??startingBlocks(key)).filter(i=>i.a||i.b);
    for(const el of all(`[data-items="${key}"]`))el.innerHTML=blocks(el.dataset.kind,list);
    for(const el of all(`[data-blocks="${key}"]`))el.hidden=!list.length;
  }
}
function startingBlocks(key){const el=doc().querySelector(`[data-items="${key}"]`);if(!originals.has(el))originals.set(el,readBlocks(el.dataset.kind,el));return originals.get(el)}
function showAll(before={}){for(const part of Object.keys(empty()))for(const key of new Set([...Object.keys(work[part]),...Object.keys(before[part]||{}),...Object.keys(saved[part]||{})]))show(part,key)}

// ---------- The list of things to edit ----------
const field=(part,key)=>document.querySelector(`.field[data-part="${part}"][data-key="${key}"]`);
const KEYS='[data-edit],[data-photo],[data-items]';
function draw(){
  const box=$('#fields'),groups=new Map(),seen=new Set();box.replaceChildren();
  for(const el of all(`main ${KEYS.split(',').join(',main ')}`)){
    if(el.closest('[aria-hidden=true]'))continue;
    const s=el.dataset,[part,key]=s.edit?['text',s.edit]:s.photo?['photo',s.photo]:['blocks',s.items];
    if(seen.has(part+key))continue;seen.add(part+key);
    const name=el.closest('[data-group]')?.dataset.group||'This page';
    if(!groups.has(name)){const g=make('div',{className:'group'},make('h2',{textContent:name}));groups.set(name,g);box.append(g)}
    const f=make('div',{className:'field'});f.dataset.part=part;f.dataset.key=key;groups.get(name).append(f);drawField(part,key);
  }
}
const LABELS={H1:'Main heading',H2:'Heading',A:'Link or button',BUTTON:'Button',FIGCAPTION:'Who said it',SUMMARY:'Link or button'};
function drawField(part,key){
  const f=field(part,key);if(!f)return;
  const id='f-'+key.replace('.','-');f.replaceChildren();
  if(part==='text'){
    const el=doc().querySelector(`[data-edit="${key}"]`),label=LABELS[el.tagName]||'Text';
    const long=label==='Text',input=make(long?'textarea':'input',{id,value:work.text[key]??plain(el),maxLength:3000});
    if(!long)input.type='text';
    input.oninput=()=>change('text',key,input.value.trim(),{typing:true});
    f.append(make('label',{htmlFor:id,textContent:label}),input);
    if(label!=='Main heading')input.placeholder='Empty: hidden on the page';
  }
  if(part==='photo'){
    const el=doc().querySelector(`img[data-photo="${key}"]`),alt=make('input',{id,type:'text',value:el.getAttribute('alt')||'',maxLength:400});
    alt.oninput=()=>change('photo',key,{...(work.photo[key]||{}),alt:alt.value.trim()},{typing:true});
    f.append(make('div',{className:'pic'},make('img',{src:el.currentSrc||el.src,alt:''}),make('div',{className:'stack'},
      picker('Replace photo',false,async([p])=>change('photo',key,{...p,alt:''},{redraw:true})),
      make('div',{},make('label',{htmlFor:id,className:'cap',textContent:'Describe the photo'}),alt))));
  }
  if(part==='blocks')drawBlocks(f,key,id);
  f.classList.toggle('changed',isChanged(part,key));
}
function drawBlocks(f,key,id){
  const kind=doc().querySelector(`[data-items="${key}"]`).dataset.kind,k=KINDS[kind],list=()=>copy(work.blocks[key]??startingBlocks(key));
  if(k.hint)f.append(make('p',{className:'hint',textContent:k.hint}));
  if(!list().length)f.append(make('p',{className:'hint',textContent:'Nothing here yet, so this section is hidden on the website.'}));
  const move=(i,j)=>{const l=list();if(j<0||j>=l.length)return;l.splice(j,0,l.splice(i,1)[0]);change('blocks',key,l,{redraw:true})};
  list().forEach((item,i)=>{
    const part=(name,long)=>{const input=make(long?'textarea':'input',{id:`${id}-${i}-${name}`,value:item[name],maxLength:name==='a'?2000:6000});if(!long)input.type='text';
      input.oninput=()=>{const l=list();l[i][name]=input.value;change('blocks',key,l,{typing:true})};return make('div',{},make('label',{htmlFor:input.id,textContent:k[name]}),input)};
    const b=(t,fn)=>{const x=make('button',{type:'button',textContent:t,onclick:fn});x.setAttribute('aria-label',`${t}: number ${i+1}`);return x};
    f.append(make('div',{className:'card'},part('a',k.longA),...(k.b?[part('b',k.longB)]:[]),make('div',{className:'row'},b('Up',()=>move(i,i-1)),b('Down',()=>move(i,i+1)),b('Remove',()=>{const l=list();l.splice(i,1);change('blocks',key,l,{redraw:true})}))));
  });
  f.append(make('button',{type:'button',textContent:k.add,onclick:()=>{const l=list();l.push({a:'',b:''});change('blocks',key,l,{redraw:true});[...field('blocks',key).querySelectorAll('.card')].at(-1)?.querySelector('input,textarea').focus()}}));
}

// ---------- Photos: resized here, so big camera files never leave the device and location data is dropped ----------
async function resize(file){
  let im;
  try{im=await createImageBitmap(file,{imageOrientation:'from-image'})}catch{throw new Error(`“${file.name}” can’t be opened. Please use a JPEG, PNG or WebP photo.`)}
  const long=Math.max(im.width,im.height);
  if(long<600)throw new Error(`“${file.name}” is too small. Use a photo at least 1,200 pixels on its longest side.`);
  const widths=[400,800,Math.round(im.width*Math.min(1,1800/long))].map(w=>Math.min(w,im.width));if(widths[1]>widths[2])widths[1]=widths[2];
  const body=new FormData(),names=['s','m','l'];let h=0;
  for(const [i,w] of widths.entries()){
    h=Math.max(1,Math.round(w*im.height/im.width));const c=make('canvas',{width:w,height:h}),x=c.getContext('2d');
    x.fillStyle='#fff';x.fillRect(0,0,w,h);x.imageSmoothingQuality='high';x.drawImage(im,0,0,w,h);
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',i===2?.86:.82));if(!blob)throw new Error(`“${file.name}” couldn’t be prepared. Please try a smaller copy.`);
    body.append(names[i],blob,names[i]+'.jpg');
  }
  im.close?.();
  const {id}=await api('photo',body);
  return {id,s:widths,w:widths[2],h};
}
function picker(label,many,done){
  const input=make('input',{type:'file',accept:'image/jpeg,image/png,image/webp',multiple:many,hidden:true});
  const button=make('button',{type:'button',textContent:label,onclick:()=>input.click()});
  input.onchange=async()=>{
    const files=[...input.files],at=page,ok=[],bad=[];if(!files.length)return;
    busy++;refresh();button.disabled=true;$('#page').disabled=true;
    for(const [i,f] of files.entries()){say(files.length>1?`Uploading photo ${i+1} of ${files.length}…`:'Uploading your photo…');try{ok.push(await resize(f))}catch(e){bad.push(e.message);if(e.status===401)break}}
    busy--;button.disabled=false;$('#page').disabled=false;input.value='';
    if(ok.length&&at===page)await done(ok);refresh();
    if(bad.length)say(bad.join(' '),true);else say(`${files.length>1?'Photos':'Photo'} added. Please describe ${files.length>1?'each one':'it'}, then publish when you’re ready.`);
  };
  return make('div',{},button,input);
}

// ---------- Dialogs ----------
function ask(title,body,yes){
  $('#box-title').textContent=title;$('#box-body').replaceChildren(...body);$('#box-yes').textContent=yes||'';$('#box-yes').hidden=!yes;$('#box-no').textContent=yes?'Cancel':'Close';
  const box=$('#box');box.returnValue='';box.showModal();
  return new Promise(r=>{$('#box-yes').onclick=()=>box.close('yes');$('#box-no').onclick=()=>box.close('');box.onclose=()=>r(box.returnValue==='yes')});
}
$('#box').setAttribute('aria-labelledby','box-title');
const missing=()=>Object.values(work.photo).filter(p=>p.id&&!p.alt).length;

// ---------- Buttons ----------
$('#publish').onclick=async()=>{
  const n=changes(),m=missing();
  const title=$('#page').selectedOptions[0].text;
  if(Object.entries(work.text).some(([k,v])=>!v&&doc().querySelector(`h1[data-edit="${k}"]`)))return say('The main heading can’t be empty.',true);
  if(!await ask(`Publish the ${title} page?`,[make('p',{textContent:`${n===1?'1 change goes':n+' changes go'} live right away. You can go back to an earlier version at any time.`}),...(m?[make('p',{textContent:`${m===1?'1 new photo has':m+' new photos have'} no description yet. You can publish now and add ${m===1?'it':'them'} later.`})]:[])],'Publish'))return;
  busy++;refresh();say('Publishing…');
  try{const sent=copy(work);await api('publish',{page,version,data:sent});drafts.set(page,null);busy--;await open(page,{fresh:true});say('Published. Your changes are on the website.')}
  catch(e){busy--;refresh();say(e.message,true)}
};
$('#undo').onclick=()=>{const p=past.pop();if(!p)return;const before=work;work=p.work;showAll(before);draw();const n=refresh();say(n?`${count(n)} on this page.`:'No unpublished changes.')};
$('#discard').onclick=async()=>{if(await ask('Discard your unpublished changes?',[make('p',{textContent:'This page goes back to what visitors see now. This can’t be undone.'})],'Discard')){drafts.set(page,null);open(page,{fresh:true}).catch(e=>say(e.message,true))}};
$('#versions').onclick=async()=>{
  let chosen;
  const line=(when,who,id,now)=>{const d=make('div',{className:'version'},make('div',{},when,make('small',{textContent:who})));
    if(now)d.append(make('span',{textContent:'On the website now'}));else d.append(make('button',{textContent:'Use this one',onclick:()=>{chosen=[id,when];$('#box').close('')}}));return d};
  const date=t=>new Date(t).toLocaleString([],{dateStyle:'medium',timeStyle:'short'});
  await ask('Earlier versions of this page',[...history.map((v,i)=>line(date(v.saved_at),v.editor+(v.note?` · ${v.note}`:''),v.id,i===0)),line('The original page','As it was before any edits here',0,!history.length)]);
  if(chosen)restore(...chosen);
};
async function restore(id,when){
  if(!await ask('Go back to this version?',[make('p',{textContent:`“${when}” goes live right away. The version on the website now stays in the list.${changes()?' Your unpublished changes will be lost.':''}`})],'Go back'))return;
  try{await api('publish',{page,version,restore:id});drafts.set(page,null);await open(page,{fresh:true});say('Done. That version is on the website now.')}catch(e){say(e.message,true)}
}
$('#page').onchange=e=>open(e.target.value).catch(err=>{say(err.message,true);$('#page').value=page});
const tabs=()=>{const l=document.body.classList.contains('look');$('#show-look').setAttribute('aria-pressed',l);$('#show-edit').setAttribute('aria-pressed',!l)};
$('#show-look').onclick=()=>{document.body.classList.add('look');tabs()};$('#show-edit').onclick=()=>{document.body.classList.remove('look');tabs()};
addEventListener('beforeunload',e=>{if(busy)e.preventDefault()});

start();
