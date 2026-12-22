import {makeBundle, readBundle} from './bundle.js';
const $=id=>document.getElementById(id);
const shapes={
 search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',upload:'M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5',
 close:'M5 5l14 14M19 5 5 19',check:'M3 12l6 6L21 5',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1',
 menu:'M3 6h18M3 12h18M3 18h18',desktop:'M2 4h20v13H2zM12 17v4M7 21h10',phone:'M6 2h12v20H6zM11 18h2',reset:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
 expand:'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-4 4v7m3-7v7',
 changes:'M8 5h12v16H4V5h4M8 3h8v4H8zM8 12h8M8 16h6',
 site:'M4 3h16v18H4zM4 8h16M9 8v13',news:'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h5',
 arrow:'M6 18 18 6M6 6h12v12'
};
const el=(tag,cls='',str='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=str;return e};
function icon(key){
 const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
 s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');p.setAttribute('d',shapes[key]);s.append(p);return s;
}
document.querySelectorAll('[data-icon]').forEach(e=>e.prepend(icon(e.dataset.icon)));
const button=(txt,fn,cls='')=>{const e=el('button',cls,txt);e.onclick=fn;return e};
const kinds={site:'Разделы сайта',cms:'Новости',archive:'Архив новостей'};
const labels={title:'Title',description:'Description',h1:'H1',note:'Комментарий для АПЦ'};
const tips={title:'Заголовок в поиске и вкладке браузера',description:'Описание для поисковой выдачи',h1:'Основной заголовок на странице',note:'Здесь можно предложить изменения ссылок, структуры или адреса страницы.'};
const titleOf=(p,k)=>labels[k]|| (k.startsWith('alt.')?'Alt · '+k.split('.')[1]+' · '+p.images.find(i=>i[0]===k)[1].split('/').pop():'Блок '+k.split('.')[1]+' · '+p.blocks.find(i=>i[0]===k)[1].toUpperCase());
const maxLen=k=>k==='note'?5000:k.startsWith('text.')?30000:k==='description'?3000:1500;
const fmt='apc-seo-v1';
let pages,revision,selected,byUrl,tab='meta',dirty={},only=false,storageKey,lastValue=null,unsafe=false,conflict=false,toastTimer,frame,frameReady=false,previewToken=0,phone=false;
const value=(p,k)=>dirty[p.id]?.[k]??p.fields[k];
const changes=()=>pages.filter(p=>dirty[p.id]);
const length=s=>Array.from(s).length;
const here=()=>dirty[selected.id]||{};
function tell(t){clearTimeout(toastTimer);$('toast').hidden=false;$('toast').textContent=t;toastTimer=setTimeout(()=>$('toast').hidden=true,4100)}
function showMessage(title,contents,actions=[]){
 $('modalTitle').textContent=title;
 $('content').replaceChildren(...contents.map(x=>typeof x==='string'?el('p','',x):x));
 $('buttons').replaceChildren(...actions);
 $('modal').setAttribute('aria-labelledby','modalTitle');
 if(!$('modal').open)$('modal').showModal();
 $('content').scrollTop=0;
}
const close=()=>$('modal').close();
$('close').onclick=close;
function help(){
 showMessage('Как передать правки',[
 '1. Выберите страницу слева. Измените заголовки, описание, текст или подписи Alt. Технические задачи можно оставить в комментарии.',
 '2. Проверьте результат в макете и откройте обзор правок. Для каждой страницы видны исходный и новый варианты.',
 '3. Нажмите «Скачать правки» и отправьте ZIP команде Агропромцифры. Внутри есть отчет review.html и данные changes.json.',
 '4. Чтобы продолжить работу на другом компьютере, загрузите ZIP или changes.json в этот редактор.',
 'Черновик хранится локально в этом профиле браузера. Очистка данных сайта удалит его. Перед завершением работы скачайте архив. Не вводите личные данные и пароли.',
 'Сайт остается без изменений до проверки и публикации командой АПЦ.'
 ],[button('Понятно',close,'primary')])
}
$('openInfo').onclick=$('status').onclick=help;
function issue(msg){
 unsafe=true;$('warn').textContent=msg;$('warn').hidden=false;$('status').textContent='Скачайте архив';
}
function warnOther(){conflict=true;issue('Черновик изменен в другой вкладке. Здесь автосохранение остановлено. Скачайте свои правки и обновите страницу перед объединением.')}
function persist(){
 if(conflict)return;
 try{
  if(localStorage.getItem(storageKey)!==lastValue){warnOther();return}
  const next=Object.keys(dirty).length?JSON.stringify(dirty):null;
  if(next===null)localStorage.removeItem(storageKey);else localStorage.setItem(storageKey,next);
  lastValue=next;unsafe=false;$('warn').hidden=true;
  $('status').replaceChildren(icon('check'),document.createTextNode(next?'Сохранено в браузере':'Только в браузере'));
 }catch{issue('Браузер не смог сохранить черновик. Скачайте архив до закрытия страницы.')}
}
window.addEventListener('storage',e=>{if(storageKey && (e.key===storageKey||e.key===null) && e.newValue!==lastValue)warnOther()});
window.addEventListener('beforeunload',e=>{if(unsafe&&Object.keys(dirty).length){e.preventDefault();e.returnValue=''}});
function payload(){
 return {format:fmt,revision,createdAt:new Date().toISOString(),pages:changes().map(p=>({
  url:p.url,name:p.name,changes:Object.entries(dirty[p.id]).map(([key,after])=>({key,label:titleOf(p,key),before:p.fields[key],after}))
 }))};
}
function accept(p,key,v){
 if(!Object.hasOwn(p.fields,key)||typeof v!=='string'||v.length>Math.max(maxLen(key),p.fields[key].length)||v.includes('\u0000'))throw Error('В пакете есть неизвестное поле или недопустимое значение.');
}
function restore(){
 try{
  lastValue=localStorage.getItem(storageKey);
  if(!lastValue)return;
  const draft=JSON.parse(lastValue),safe={};
  if(!draft||typeof draft!=='object'||Array.isArray(draft))throw Error();
  for(const [id,delta] of Object.entries(draft)){
   const p=pages.find(x=>x.id===id);if(!p)throw Error();
   for(const [k,v] of Object.entries(delta)){accept(p,k,v);if(v!==p.fields[k])(safe[id]??={})[k]=v}
  }
  dirty=safe;persist();
 }catch{conflict=true;issue('Локальные данные недоступны. Работайте через скачивание и загрузку архива.')}
}
function review(exporting=false){
 const packet=payload();
 if(!packet.pages.length)return showMessage('Пока нет правок',['Измените любое поле. Вы сможете скачать все изменения одним архивом.'],[button('Вернуться',close)]);
 const parts=[],blank=[];
 for(const p of packet.pages){
  const block=el('section','diff');
  block.append(button(p.name,()=>{close();choose(byUrl.get(p.url))},'link'),el('small','',p.url));
  for(const c of p.changes){
   block.append(el('b','',c.label));
   if(c.before)block.append(el('del','',c.before));
   block.append(el('ins','',c.after||'Удалено'));
   if(!c.after.trim() && (c.key==='title'||c.key==='h1'))blank.push(p.name);
  }
  parts.push(block);
 }
 const n=packet.pages.length, count=packet.pages.reduce((s,p)=>s+p.changes.length,0);
 parts.unshift('Страниц с изменениями: '+n+'. Измененных полей: '+count+'. В архиве будут отчет и данные для повторной загрузки.');
 if(blank.length)parts.unshift(el('p','attention','Проверьте пустые Title или H1. Страницы: '+[...new Set(blank)].join(', ')));
 showMessage(exporting?'Передача правок':'Обзор правок',parts,[button('Вернуться',close),button('Скачать ZIP',()=>{
  try{
   const a=document.createElement('a'),url=URL.createObjectURL(makeBundle(packet));
   a.href=url;a.download='APC-SEO-'+packet.createdAt.slice(0,19).replace(/[T:]/g,'-')+'.zip';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);close();tell('Отправьте скачанный ZIP команде АПЦ. Черновик остался в браузере.');
  }catch{showMessage('Архив не создан',['Пакет слишком большой. Сократите объем правок перед выгрузкой.'])}
 },'primary')])
}
$('export').onclick=()=>review(true);
$('allChanges').onclick=()=>review();
$('load').onclick=()=>$('file').click();
$('file').onchange=async()=>{
 const file=$('file').files[0];$('file').value='';if(!file)return;
 try{
  const data=await readBundle(file);
  if(data?.format!==fmt||data.revision!==revision)throw Error('Файл создан для другой версии сайта. Проверьте исходную версию.');
  if(!Array.isArray(data.pages)||!data.pages.length||data.pages.length>pages.length)throw Error('Нет подходящих страниц.');
  const imported={},conflicts=[],summary=[];let first=null;
  for(const r of data.pages){
   const p=byUrl.get(r.url);
   if(!p||imported[p.id]||!Array.isArray(r.changes)||!r.changes.length||r.changes.length>Object.keys(p.fields).length)throw Error('Некорректный список страниц.');
   first??=p;imported[p.id]={};
   for(const c of r.changes){
    const k=c.key;
    if(typeof k!=='string'||Object.hasOwn(imported[p.id],k)||c.before!==p.fields[k]||c.before===c.after)throw Error('Исходные значения не совпадают или есть повторы.');
    accept(p,k,c.after);
    imported[p.id][k]=c.after;
    if(dirty[p.id]?.[k]!==undefined&&dirty[p.id][k]!==c.after)conflicts.push(p.name+' · '+titleOf(p,k));
   }
   summary.push(el('p','summary',p.name+' · '+r.changes.length));
  }
  const merge=overwrite=>{
   for(const [id,fields] of Object.entries(imported)){
    dirty[id]=overwrite?{...dirty[id],...fields}:{...fields,...dirty[id]};
   }
   persist();close();choose(first);tell('Правки загружены. Проверьте их в обзоре.');
  };
  const msg=['Страниц в пакете: '+summary.length+'. Остальные поля вашего черновика сохранятся.'];
  if(conflicts.length)msg.push(el('p','attention','Совпадают поля, но различаются правки: '+conflicts.length+'. '+conflicts.slice(0,8).join(', ')));
  showMessage('Загрузка правок',msg.concat(summary),[button('Отмена',close),...(conflicts.length?[button('Сохранить свои при совпадении',()=>merge(false))]:[]),button(conflicts.length?'Принять версию из файла':'Загрузить',()=>merge(true),'primary')]);
 }catch(e){showMessage('Файл не загружен',[String(e.message).slice(0,220),'Выберите ZIP из редактора или changes.json из этого архива. Текущий черновик сохранен.'],[button('Закрыть',close)])}
};
function reset(all){
 if(!Object.keys(dirty).length)return tell('Пока нет правок');
 const name=all?'Очистить весь черновик?':'Сбросить правки страницы?';
 showMessage(name,[all?'Все правки в этом браузере будут удалены. Для резервной копии сначала скачайте архив.':'Вернутся исходные значения для страницы «'+selected.name+'».'],[button('Отмена',close),button(all?'Очистить':'Сбросить',()=>{
  if(all){dirty={};only=false}else delete dirty[selected.id];
  persist();close();refresh();tell('Исходные значения восстановлены');
 },'danger')])
}
$('clean').onclick=()=>reset(true);$('resetPage').onclick=()=>reset(false);
function renderList(){
 const q=$('query').value.toLowerCase().trim().replaceAll('ё','е'),group=$('group').value;
 const found=pages.filter(p=>(!group||p.kind===group||group==='news'&&p.kind!=='site')&&(!only||dirty[p.id])&&(!q||[p.name,p.url,p.fields.title,p.fields.h1].join(' ').toLowerCase().replaceAll('ё','е').includes(q)));
 $('total').textContent=found.length;$('changed').setAttribute('aria-pressed',String(only));
 const root=$('list'),old=root.scrollTop;root.replaceChildren();
 let last='';
 for(const p of found){
  if(last!==p.kind){last=p.kind;root.append(el('div','grouptitle',kinds[last]))}
  const link=button('',()=>choose(p),'row');
  link.dataset.id=p.id;
  link.title=p.name+'\n'+p.url;
  if(p===selected)link.setAttribute('aria-current','page');
  link.append(icon(p.kind==='site'?'site':'news'),el('span','',p.name));
  if(dirty[p.id])link.append(el('i','dot'));
  root.append(link);
 }
 if(!found.length)root.append(el('p','empty',only?'Нет подходящих страниц с правками.':'Ничего не найдено. Проверьте адрес или название.'),button('Снять фильтры',()=>{only=false;$('query').value='';$('group').value='';renderList()},'link'));
 root.scrollTop=old;
}
function toggleRail(v){document.body.classList.toggle('navopen',v);if(v)$('query').focus()}
$('show').onclick=()=>toggleRail(true);$('hide').onclick=$('scrim').onclick=()=>toggleRail(false);
$('query').oninput=$('group').onchange=()=>{renderList();$('list').scrollTop=0};
$('changed').onclick=()=>{only=!only;renderList()};
const tabs={meta:'SEO',text:'Текст',alt:'Изображения',note:'Комментарий'};
function keys(t){return t==='meta'?['title','description','h1']:t==='note'?['note']:(t==='alt'?selected.images:selected.blocks).map(i=>i[0])}
function renderTabs(){
 $('tabs').replaceChildren(...Object.entries(tabs).map(([v,n])=>{
  const b=button(n,()=>{tab=v;renderTabs();renderFields()});
  b.dataset.tab=v;b.setAttribute('aria-pressed',v===tab);
  if(['text','alt'].includes(v))b.append(el('small','',keys(v).length));
  if(keys(v).some(k=>Object.hasOwn(here(),k)))b.append(el('i','dot'));
  return b
 }));
}
function stats(){
 const n=Object.keys(dirty).length;$('count').textContent=n;$('count').hidden=!n;
 $('clean').disabled=!n;$('resetPage').disabled=!dirty[selected.id];
 $('sTitle').textContent=value(selected,'title')||'Заголовок не заполнен';
 $('sDesc').textContent=value(selected,'description')||'Описание не заполнено';
 $('path').textContent=selected.url.replace('https://','').replace(/\/$/,'').replaceAll('/',' › ');
}
function field(key,i){
 const isAlt=key.startsWith('alt.'),base=selected.fields[key],box=el('div','field'),head=el('div','fieldhead'),label=el('label'),meter=el('small','meter');
 const name=labels[key]||(isAlt?'Alt '+(i+1):(key.startsWith('text.')?'Блок '+(i+1)+' · '+selected.blocks[i][1].toUpperCase():''));
 label.textContent=name;label.htmlFor='field-'+key;
 if(tips[key] && key!=='note')label.append(el('span','',tips[key]));
 head.append(label,meter);box.append(head);
 if(isAlt){
  const [_,src]=selected.images[i],img=el('img');img.src=src;img.alt='';img.loading='lazy';
  const link=el('a','thumb',src.split('/').pop());link.href=src;link.target='_blank';link.rel='noopener noreferrer';link.prepend(img);box.append(link)
 }
 if(key==='note')box.append(el('p','hint',tips[key]));
 const input=el('textarea');input.id=label.htmlFor;input.maxLength=Math.max(maxLen(key),base.length);input.value=value(selected,key);
 input.rows=key==='note'?6:key==='description'?4:Math.min(10,Math.max(2,Math.ceil(input.value.length/54)));
 input.placeholder=isAlt?'Пустой Alt для декоративного изображения':'Введите текст';
 const undo=button('Вернуть исходный текст',()=>{input.value=base;input.oninput();input.focus()},'link');
 const info=el('div','fieldinfo'),hint=el('small','advice');
 info.append(hint,undo);box.append(input,info);
 function update(){
  const v=input.value,n=length(v),edited=v!==base;
  box.classList.toggle('edited',edited);undo.hidden=!edited;
  meter.textContent=n;
  meter.title='Количество символов';
  hint.textContent=!v.trim()&&['title','description','h1'].includes(key)?'Поле пустое':((key==='title'&&n>70)||(key==='description'&&n>180))?'В выдаче текст может обрезаться.':'';
 }
 input.oninput=()=>{
  const was=!!dirty[selected.id],v=input.value;
  if(v===base){delete here()[key];if(!Object.keys(here()).length)delete dirty[selected.id]}
  else (dirty[selected.id]??={})[key]=v;
  persist();update();stats();renderTabs();
  if(was!==!!dirty[selected.id])renderList();
  previewField(key,true);
 };
 input.onfocus=()=>previewField(key,true);
 update();return box;
}
function renderFields(){
 const f=$('fields');f.replaceChildren();
 if(tab==='alt')f.append(el('p','brief','Опишите смысл изображения для читателя. Для декоративных картинок оставьте Alt пустым.'));
 if(tab==='text')f.append(el('p','brief','Правьте текст по блокам. Изменения ссылок и форматирования укажите в комментарии.'));
 if(tab==='meta'&&selected.kind==='cms')f.append(el('p','brief','В редакторе новостей Title зависит от H1. Отдельный Title потребуется согласовать с разработчиком.'));
 const shown=keys(tab);
 if(!shown.length)f.append(el('p','empty',tab==='alt'?'В основном содержимом страницы нет изображений с Alt.':'На этой странице нет отдельных текстовых блоков.'));
 shown.forEach((key,i)=>f.append(field(key,i)));
 if(tab==='meta'){
  const c=el('div','canonical');c.append(el('b','','Canonical'),el('span','',selected.canonical||'В HTML не указан'));
  c.title='Основной адрес для поисковых систем. Изменения предложите в комментарии.';f.append(c)
 }
}
function refresh(){renderList();stats();renderTabs();renderFields();preview()}
function choose(p){
 selected=p;tab='meta';toggleRail(false);
 $('name').textContent=p.name;$('section').textContent=kinds[p.kind]+(p.url.endsWith('iagri-2026')&&p.kind==='archive'&&p.url.includes('primet-uchastiye-v-delovoy-programme')?' · По прямой ссылке':'');
 $('url').href=p.url;$('url').replaceChildren(document.createTextNode(p.url),icon('arrow'));
 $('url').title='Адрес на основном домене';
 $('stage').scrollTop=0;
 refresh();
}
function size(){
 if(!frame)return;
 const w=phone?390:1366,h=phone?844:820,area=$('screen'),big=document.body.classList.contains('large');
 const ratio=Math.min(1,area.clientWidth/w);
 frame.style.width=w+'px';frame.style.height=(big?Math.max(h,Math.round((innerHeight-172)/ratio)):h)+'px';
 frame.style.transform='scale('+ratio+')';
 area.style.height=(big?Math.max(260,innerHeight-172):Math.ceil(h*ratio))+'px';
 area.classList.toggle('portrait',phone);
}
new ResizeObserver(size).observe($('screen'));
window.addEventListener('resize',size);
function mode(narrow){
 phone=narrow;$('result').classList.toggle('phone',phone);
 $('narrowView').setAttribute('aria-pressed',phone);$('wideView').setAttribute('aria-pressed',!phone);
 $('screen').classList.toggle('portrait',phone);size();
}
$('wideView').onclick=()=>mode(false);$('narrowView').onclick=()=>mode(true);
function large(v){
 document.body.classList.toggle('large',v);
 $('enlarge').replaceChildren(icon(v?'close':'expand'),document.createTextNode(v?'Свернуть':'Развернуть'));
 for(const node of document.querySelectorAll('.bar,#rail,.intro,.work,#show,.preview>:not(#viewslot)'))node.inert=v;
 if(v)$('enlarge').focus();size();
}
$('enlarge').onclick=()=>large(!document.body.classList.contains('large'));
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('modal').open){toggleRail(false);if(document.body.classList.contains('large'))large(false)}});
const originals=new Map();
function previewField(k,scroll=false){
 if(!frameReady||!frame?.contentDocument)return;
 const node=frame.contentDocument.querySelector('[data-key="'+k+'"]');
 if(!node)return;
 if(!originals.has(k))originals.set(k,node.cloneNode(true));
 const changed=Object.hasOwn(here(),k);
 if(k.startsWith('alt.'))node.alt=value(selected,k);
 else if(changed)node.textContent=value(selected,k);
 else if(node.hasAttribute('data-edited'))node.replaceChildren(...originals.get(k).cloneNode(true).childNodes);
 node.toggleAttribute('data-edited',changed);
 if(scroll)frame.contentWindow.scrollTo(0,Math.max(0,node.getBoundingClientRect().top+frame.contentWindow.scrollY-140));
}
async function preview(){
 const token=++previewToken,p=selected;
 frameReady=false;frame?.remove();frame=null;originals.clear();$('unavailable').hidden=true;
 try{
  const res=await fetch('views/'+p.id+'.json');
  if(!res.ok)throw Error();
  const data=await res.json();
  if(token!==previewToken)return;
  const sandbox=el('iframe');frame=sandbox;
  sandbox.setAttribute('sandbox','allow-same-origin');sandbox.title='Макет страницы';sandbox.tabIndex=-1;
  const css=data.styles.map(href=>'<link rel="stylesheet" href="'+href+'">').join('');
  const extra='html,body{scroll-behavior:auto!important}body{pointer-events:none}*[data-edited]{outline:3px solid #00c6a9!important;outline-offset:3px;overflow-wrap:anywhere}*{animation:none!important;transition:none!important}body [data-figure]{background-size:contain;background-position:center;background-repeat:no-repeat}'+['index','about','integrator','expertise','expertise-sowing'].map(s=>'[data-figure="'+s+'"]{background-image:url("'+s+'.webp")}').join('');
  sandbox.onload=()=>{
   if(token!==previewToken||!sandbox.contentDocument?.querySelector('main'))return;
   frameReady=true;Object.keys(here()).forEach(k=>previewField(k));size();
  };
  sandbox.srcdoc='<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="script-src &apos;none&apos;; connect-src &apos;none&apos;; frame-src &apos;none&apos;; form-action &apos;none&apos;">'+css+'<style>'+extra+'</style></head>'+data.html+'</html>';
  $('screen').append(frame);size();
 }catch{if(token===previewToken)$('unavailable').hidden=false}
}
$('retry').onclick=preview;
async function start(){
 try{
  const resp=await fetch('catalog.json');if(!resp.ok)throw Error();
  ({pages,revision}=await resp.json());
  storageKey='apc-seo-v1:'+revision;byUrl=new Map(pages.map(p=>[p.url,p]));
  restore();$('workspace').hidden=false;
  choose(changes()[0]||pages[0]);$('startup').hidden=true;
 }catch(e){console.error(e);$('startup').textContent='Не удалось открыть список страниц. Обновите страницу.'}
}
start();
