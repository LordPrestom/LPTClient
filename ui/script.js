const $=id=>document.getElementById(id),send=s=>window.chrome?.webview?.postMessage(s);let accounts=JSON.parse(localStorage.accounts||'[]'),active=localStorage.active||'',installed={},busy=false;function page(id){document.querySelectorAll('section').forEach(e=>e.classList.toggle('active',e.id===id))}function save(){localStorage.ram=$('ram').value;localStorage.color=$('color').value;document.documentElement.style.setProperty('--accent',$('color').value);$('ramlabel').textContent=$('ram').value;const r=$('ram');if(r){const pct=(+r.value-+r.min)/(+r.max-+r.min)*100;r.style.setProperty('--fill',pct+'%')}paintAccent()}function render(){
  localStorage.accounts=JSON.stringify(accounts);localStorage.active=active;
  const nameEl=document.querySelector('#nicklabel .acc-name');if(nameEl)nameEl.textContent=active||'Выбери аккаунт';
  const chip=$('nicklabel');if(chip)chip.title=active?'Аккаунт: '+active:'Выбрать аккаунт';
  const avatarEl=$('avatar');if(avatarEl){avatarEl.classList.toggle('is-active',Boolean(active));if(!avatarEl.querySelector('img'))avatarEl.textContent=active?active.slice(0,2).toUpperCase():'♙'}
  const count=$('accCount');if(count)count.textContent=String(accounts.length);
  const list=$('list');list.replaceChildren();
  if(!accounts.length){
    const empty=document.createElement('div');empty.className='empty-accounts';
    empty.innerHTML='<span class="empty-icon" aria-hidden="true">&#9678;</span><b>Пока нет аккаунтов</b><small>Добавь никнейм, чтобы начать играть</small>';
    list.append(empty);return;
  }
  accounts.forEach((n,index)=>{
    const card=document.createElement('div');card.className='account-card'+(n===active?' is-active':'');
    card.tabIndex=0;card.setAttribute('role','button');card.style.setProperty('--i',String(index));
    const av=document.createElement('span');av.className='acc-avatar';av.textContent=n.slice(0,2).toUpperCase();av.style.setProperty('--h',String(hueFor(n)));
    const info=document.createElement('span');info.className='account-info';
    const nm=document.createElement('b');nm.className='account-name';nm.textContent=n;
    const sub=document.createElement('span');sub.className='account-sub';sub.textContent=n===active?'Активный аккаунт':'Нажми, чтобы выбрать';
    info.append(nm,sub);
    const del=document.createElement('button');del.type='button';del.className='acc-del';del.textContent='×';del.title='Удалить аккаунт';del.setAttribute('aria-label','Удалить '+n);
    del.onclick=e=>{e.stopPropagation();accounts=accounts.filter(x=>x!==n);if(active===n)active=accounts[0]||'';render()};
    const choose=()=>{active=n;render()};
    card.onclick=choose;
    card.onkeydown=e=>{if(e.target===card && (e.key==='Enter'||e.key===' ')){e.preventDefault();choose()}};
    card.append(av,info,del);
    list.append(card);
  });
}
function hueFor(name){let h=0;for(let i=0;i<name.length;i++)h=(h*31+name.charCodeAt(i))%360;return h}function openAccountDialog() {
  $('nick').value = '';
  $('count').textContent = '0 / 16';
  $('nick-error').textContent = '';
  $('modal').showModal();
  $('nick').focus();
}
function add() {
  const name = $('nick').value.trim();
  const error = !/^[A-Za-z0-9_]{3,16}$/.test(name) ? 'Введи от 3 до 16 латинских букв, цифр или знаков подчёркивания.'
    : accounts.some(account => account.toLowerCase() === name.toLowerCase()) ? 'Такой ник уже есть в списке.' : '';
  $('nick-error').textContent = error;
  if (error) { $('nick').focus(); return; }
  accounts.push(name);
  active = name;
  $('modal').close();
  render();
}
$('nick').addEventListener('keydown', event => { if (event.key === 'Enter') add(); });
$('nick').addEventListener('input', () => { $('nick-error').textContent = ''; });
let operationMessage = '';
let downloadingVersion = null;
let launchPercent=0;
let launching=false;
let cancellable=false, cancelPending=false;
function chooseVersion(value) {
  if (busy) return;
  $('version').value = value;
  localStorage.selectedVersion = $('version').value;
  operationMessage = '';
  refresh();
}
function refresh() {
  const ver = $('version').value;
  const ready = installed[ver] === true;
  document.querySelectorAll('[data-release]').forEach(card => {

    const version = card.dataset.release;
    const hasFiles = installed[version] === true;
    const selected = hasFiles && version === ver;
    card.setAttribute('aria-pressed', String(selected));
    card.querySelector('.version-action').textContent = downloadingVersion === version ? 'Загрузка…' :
      selected ? '✓ Выбрана' : hasFiles ? 'Выбрать' : 'Скачать';
    card.disabled = busy || !(version in installed);
  });
  $('homeVersion').textContent = ver;
  $('settings-folder').textContent='%LOCALAPPDATA%\\LPTOpen\\Minecraft\\'+ver;
  const status = (downloadingVersion ? '' : operationMessage) || (ready ? 'Fabric · Установлена' : 'Fabric · Не установлена');
  $('status').textContent = status;
  $('installStatus').textContent = operationMessage;
  $('version').disabled = busy;
  document.querySelectorAll('.cancel-operation').forEach(button=>{
    button.hidden=launching||!busy||!cancellable;
    button.disabled=cancelPending;
  });
  const screen=$('launch-screen');
  $('launch-version').textContent=ver;
  $('launch-player').textContent=active;
  $('launch-status').textContent=status.replace(/:\s*\d+%$/, '…');
  const track=$('launch-track');
  track.style.setProperty('--loaded',(launchPercent??0)+'%');
  if(launchPercent===null)track.removeAttribute('aria-valuenow');
  else track.setAttribute('aria-valuenow',String(launchPercent));
  $('launch-percent').textContent=launchPercent===null?'':launchPercent+'%';
  $('launch-cancel').disabled=!cancellable||cancelPending;
  if(launching&&busy&&!screen.open){screen.showModal();paintLaunchIsland();}
  if(!busy&&screen.open)screen.close();
  $('play').disabled = busy;
  $('play').textContent = ready ? 'Играть' : 'К скачиванию';
}
function cancelPreparation() {
  if(!busy||!cancellable||cancelPending)return;
  cancelPending=true;
  operationMessage='Отмена…';
  refresh();
  send('cancel');
}
$('launch-screen').addEventListener('cancel',event=>{event.preventDefault();cancelPreparation();});
function startOperation(command, version = $('version').value) {
  if (busy) return;
  launchPercent=0;
  launching=command==='play';
  downloadingVersion = launching ? null : version;
  busy = true;
  cancellable=true; cancelPending=false;
  operationMessage = command === 'download' ? 'Подготовка загрузки…' : 'Запуск Minecraft…';
  refresh();
  send([command, version, active || 'Player', $('ram').value].join('|'));
}
function launch() {
  if (busy) return;
  if (!installed[$('version').value]) return page('versions');
  if (!active) return page('accounts');
  startOperation('play');
}
window.chrome?.webview?.addEventListener('message', e => {
  const m = e.data;
  if (m.kind === 'installed') installed = m.versions;
  else if (typeof m.active === 'boolean') {
    launchPercent=m.progress??null;
    busy = m.active;
    if(!busy){launching=false;downloadingVersion=null;}
    cancellable=Boolean(m.cancellable);
    if(!busy||!cancellable)cancelPending=false;
    operationMessage = cancelPending?'Отмена…':m.message || '';
  } else return;
  refresh();
});
const releaseCards = Array.from(document.querySelectorAll('[data-release]'));
releaseCards.forEach(card => card.addEventListener('click', () => {
  const version = card.dataset.release;
  if (installed[version]) chooseVersion(version);
  else startOperation('download', version);
}));
if (releaseCards.some(card => card.dataset.release === localStorage.selectedVersion)) {
  $('version').value = localStorage.selectedVersion;
}
refresh();
$('ram').value=localStorage.ram||4;$('color').value=localStorage.color||'#328b60';save();render();
window.chrome?.webview?.addEventListener('message', ({data}) => {
  if (data.kind !== 'accountInfo') return;
  $('discord-info').textContent = data.message;
});
send('installed');

const showSection = page;
page = function (id) {
  showSection(id);
  document.querySelectorAll('nav [data-page]').forEach(button => {
    if (button.dataset.page === id) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  if (id === 'mods') searchMods();
};
function randomNick(){$('nick').value=['Shadow','Frost','Lunar','Storm'][Math.floor(Math.random()*4)]+['Craft','Blade','PvP'][Math.floor(Math.random()*3)]+Math.floor(Math.random()*99);$('nick').dispatchEvent(new Event('input'))}$('nick').oninput=()=>$('count').textContent=$('nick').value.length+' / 16';
const PRESET_COLORS=['#48b984','#3b82f6','#6366f1','#8b5cf6','#d946ef','#ec4899','#f43f5e','#ef4444','#f97316','#f59e0b','#eab308','#84cc16','#22c55e','#14b8a6','#06b6d4','#0ea5e9','#64748b','#94a3b8'];
function normalizeHex(v){return String(v||'').trim().toLowerCase()}
function setAccent(hex){const input=$('color');if(!input)return;input.value=hex;save()}
function hslToHex(h,s,l){const f=n=>{const k=(n+h/30)%12,a=s*Math.min(l,1-l),c=l-a*Math.max(-1,Math.min(k-3,9-k,1));return Math.round(255*c).toString(16).padStart(2,'0')};return '#'+f(0)+f(8)+f(4)}
function paintAccent(){
  const input=$('color');if(!input)return;
  const v=normalizeHex(input.value);
  const hexEl=$('colorHex');if(hexEl)hexEl.textContent=input.value.toUpperCase();
  document.querySelectorAll('#swatches [data-color]').forEach(btn=>btn.setAttribute('aria-pressed',String(normalizeHex(btn.dataset.color)===v)));
  const dot=document.querySelector('.color-current .color-dot');if(dot)dot.style.background=input.value;
}
function buildSwatches(){
  const box=$('swatches');if(!box||box.dataset.ready)return;box.dataset.ready='1';
  PRESET_COLORS.forEach(hex=>{
    const b=document.createElement('button');b.type='button';b.className='swatch';b.dataset.color=hex;
    b.style.setProperty('--sw',hex);b.title=hex;b.setAttribute('aria-label','Цвет '+hex);
    b.onclick=()=>setAccent(hex);box.append(b);
  });
  paintAccent();
}
function randomColor(){setAccent(hslToHex(Math.floor(Math.random()*360),0.62,0.56))}
buildSwatches();
{const input=$('color');if(input)input.addEventListener('input',()=>setAccent(input.value));}
paintAccent();
function revealIsland() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  $('island').animate([
    { translate: '0 72%', opacity: 0 },
    { translate: '0 0%', opacity: 1 }
  ], {
    id: 'island-arrival', delay: 250, duration: 1600,
    easing: 'cubic-bezier(.22,.7,.24,1)', fill: 'backwards'
  });
}

const splashStart=performance.now();
function tick(now) {
  const progress=Math.min(100,Math.floor((now-splashStart)/18));
  $('bar').style.transform='scaleX('+progress/100+')';
  $('percent').textContent=progress+'%';
  if(progress<100){
    requestAnimationFrame(tick);
    return;
  }
  const veil=$('veil');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  revealIsland();
  if(!reduced){
    veil.querySelector('.splash-center').animate(
      [{opacity:1,translate:'0 0'},{opacity:0,translate:'0 -10px'}],
      {duration:400,easing:'ease-out',fill:'forwards'}
    );
  }
  const fade=veil.animate([{opacity:1},{opacity:0}],{
    duration:reduced?100:780,easing:'ease-in-out',fill:'forwards'
  });
  fade.finished.then(()=>veil.remove());
}
requestAnimationFrame(tick);

let request=0;
function searchMods(){
  let ver=$('version').value;
  const verEl=$('modsver');if(verEl)verEl.textContent='Minecraft '+ver+' · Fabric';
  $('modstatus').textContent='Поиск модов…';
  const cnt=$('modcount');if(cnt)cnt.textContent='';
  $('modlist').replaceChildren();
  send('catalog|'+ver+'|'+(++request)+'|'+$('modsearch').value.replaceAll('|',' ').trim());
}
function modHue(id){let h=0;const s=String(id||'mod');for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))%360;return h}
function formatCompact(n){try{return new Intl.NumberFormat('ru-RU',{notation:'compact',maximumFractionDigits:1}).format(n)}catch{return String(n)}}
function renderMods(items){
  const list=$('modlist');list.replaceChildren();
  const count=$('modcount');if(count)count.textContent=items.length?String(items.length):'';
  if(!items.length)return;

  items.forEach(item=>{
    const card=document.createElement('article');card.className='mod-card';
    card.style.setProperty('--mh',String(modHue(item.id)));
    card.innerHTML='<div class="mod-thumb"><span class="mod-fallback"></span><img alt="" loading="lazy" decoding="async"></div>'+
      '<div class="mod-body"><div class="mod-top"><h3></h3></div>'+
      '<p class="mod-desc"></p><div class="mod-tags"></div>'+
      '<div class="mod-meta"><span class="mod-author"></span><span class="mod-dl"></span></div></div>'+
      '<button class="mod-get" type="button">Скачать</button>';
    card.querySelector('.mod-fallback').textContent=(item.title||'?').trim().slice(0,1).toUpperCase();
    card.querySelector('h3').textContent=item.title||'Без названия';
    card.querySelector('.mod-desc').textContent=item.description||'Описание недоступно';
    card.querySelector('.mod-get').onclick=()=>openModVersion(item);
    if (item.icon && /^https:\/\/cdn\.modrinth\.com\//i.test(item.icon)) {
      const icon = card.querySelector('img');
      icon.onload = () => card.classList.add('has-icon');
      icon.src = item.icon;
    }
    if (item.author) card.querySelector('.mod-author').textContent = 'от ' + item.author;
    if (Number.isFinite(item.downloads)) card.querySelector('.mod-dl').textContent = '↓ ' + formatCompact(item.downloads);
    for (const category of (item.categories || []).slice(0, 2)) {
      const tag = document.createElement('span');
      tag.textContent = category;
      card.querySelector('.mod-tags').append(tag);
    }
    list.append(card);
  });
}
window.chrome?.webview?.addEventListener('message',e=>{
  let m=e.data;
  if(m.kind==='catalog'&&m.request===request){
    $('modstatus').textContent=m.error?m.error:(!m.items.length?'Ничего не найдено':'');
    renderMods(m.items||[]);
  }
  if(m.kind==='modresult'){
    $('modstatus').textContent=m.message;
    document.querySelectorAll('#modlist button').forEach(b=>b.disabled=false);
  }
});

let pendingMod=null;function openModVersion(item){pendingMod=item.id;$('modtitle').textContent=item.title;const choices=[...document.querySelectorAll('input[name=modgame]')];
  for(const choice of choices){choice.disabled=Array.isArray(item.versions) && !item.versions.includes(choice.value);choice.checked=false;}
  const choice=choices.find(option=>!option.disabled && option.value===$('version').value) || choices.find(option=>!option.disabled);
  if(choice)choice.checked=true;
  $('modconfirm').disabled=!choice;$('modversion').showModal()}$('modconfirm').onclick=()=>{let selected=document.querySelector('input[name=modgame]:checked');if(!pendingMod||!selected)return;document.querySelectorAll('#modlist button').forEach(b=>b.disabled=true);$('modstatus').textContent='Скачивание...';send('getmod|'+selected.value+'|'+pendingMod);pendingMod=null;$('modversion').close()};


document.querySelectorAll('[data-settings]').forEach(tab=>tab.addEventListener('click',()=>{
  for(const button of document.querySelectorAll('[data-settings]')){
    const selected=button===tab;
    button.setAttribute('aria-pressed',String(selected));
    $(button.dataset.settings+'-settings').hidden=!selected;
  }
}));

