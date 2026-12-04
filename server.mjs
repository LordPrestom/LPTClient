import http from 'node:http';
import {randomBytes, createHash} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {mkdir,rename,unlink,readFile,writeFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import {fileURLToPath} from 'node:url';

export const guild = '1578363180357517514';
export const participant = '1578363762702811196';
export const admin = '1578363938196946945';
export const techAdmin = '1578363941384364112';
export const owner = '1578363935621644358';
export const ban = '1578453149750923425';
const hasBan=member=>Array.isArray(member?.roles)&&member.roles.includes(ban);
export function role(member){
  if(!Array.isArray(member?.roles) || member.pending || hasBan(member)) return null;
  if(member.roles.includes(owner)) return 'Овнер';
  if(member.roles.includes(techAdmin)) return 'Тех.админ';
  if(member.roles.includes(admin)) return 'Админ';
  return member.roles.includes(participant) ? 'Игрок' : null;
}
const canPublishRelease = rank => ['Овнер', 'Тех.админ', 'Админ'].includes(rank);
const id=()=>randomBytes(32).toString('hex');
function fail(status,message){throw Object.assign(Error(message),{status});}
function denyBanned(status=403){
  throw Object.assign(Error('Доступ к LPT CLIENT заблокирован ролью «Бан» на Discord-сервере LPT CLIENT.'),{status,reason:'banned'});
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const html=body=>'<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>LPT CLIENT</title><style>body{background:#101917;color:#e7f4ee;font:17px system-ui;max-width:640px;margin:12vh auto;padding:24px}a,button{color:#95edba}section{background:#1d2b27;padding:22px;border-radius:16px}input,button{margin:8px;padding:8px;background:#13221c;color:white;border:1px solid #72877a;border-radius:7px}</style><h1>LPT CLIENT</h1>'+body+'</html>';

const communityLink = '<a href="https://discord.gg/T59sCzzfQE">Вступить в Discord-сервер LPT CLIENT</a>';
const projectLink = '<a href="https://github.com/LordPrestom/LPTClient">Проект LordPrestom на GitHub</a>';
const homePage = html('<section><h2>Лаунчер Minecraft сообщества LPT CLIENT</h2><p>Этот сайт обслуживает вход и обновления приложения LPT CLIENT для Windows. Разработчик — команда LordPrestomTEAM.</p><p>Чтобы войти, открой LPT CLIENT на своём компьютере и выбери «Войти через Discord». Приложение покажет доступные обновления после входа.</p><p>' + communityLink + '</p>' + projectLink + '</section>');
const signedInPage = html('<section><h2>Вход подтверждён</h2><p>Можно закрыть вкладку.</p></section>');
const verificationFile = 'google6b611e116af480bb.html';
const publisherScript = `const form = document.querySelector('#publish');
const button = form.querySelector('button');
const result = document.querySelector('#result');

function waitToRetry(seconds) {
  const until = Date.now() + seconds * 1000;
  function update() {
    const left = Math.ceil((until - Date.now()) / 1000);
    if (left > 0) {
      result.textContent = 'Discord временно отложил проверку роли. Повторить публикацию можно через ' + left + ' с. Файл уже выбран.';
      setTimeout(update, 1000);
      return;
    }
    result.textContent = 'Можно снова нажать «Опубликовать». Файл уже выбран.';
    button.disabled = false;
  }
  update();
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (button.disabled) return;
  button.disabled = true;
  result.textContent = 'Отправляем обновление…';
  try {
    const response = await fetch('/release?v=' + encodeURIComponent(form.elements.version.value), {
      method: 'POST',
      headers: {'Content-Type': 'application/octet-stream'},
      body: form.elements.file.files[0]
    });
    const retry = Number(response.headers.get('Retry-After'));
    if (response.status === 503 && Number.isFinite(retry) && retry > 0) {
      waitToRetry(retry);
      return;
    }
    result.textContent = await response.text();
    if (response.ok) form.reset();
  } catch {
    result.textContent = 'Соединение прервалось. Проверь статус обновления перед повторной отправкой.';
  }
  button.disabled = false;
});`;

export function makeServer({origin,secret,storage,request=fetch}){
  const base=new URL(origin);
  const local=base.hostname==='127.0.0.1'||base.hostname==='localhost';
  if(base.origin!==origin||(!local&&base.protocol!=='https:')||!secret)throw Error('Проверь PUBLIC_ORIGIN и DISCORD_CLIENT_SECRET');
  const cookie=(name,value,age)=>name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(base.protocol==='https:'?'; Secure':'');
  const flows=new Map(),sessions=new Map(),downloadSessions=new Map();
  const dir=path.resolve(storage), manifest=path.join(dir,'latest.json');
  const memberRequests=new Map(), memberCooldowns=new Map();
  let sharedRetryAt=0;

  function postpone(token,seconds,shared=false){
    const until=Date.now()+Math.ceil(seconds*1000);
    memberCooldowns.set(token,{until});
    if(shared)sharedRetryAt=Math.max(sharedRetryAt,until);
    throw memberDelay(until);
  }
  function memberDelay(until){
    return Object.assign(Error('Ожидаем повторной проверки ролей Discord.'),{status:503,retryAt:until});
  }
  async function readMember(token){
    let res;
    try{
      res=await request('https://discord.com/api/v10/users/@me/guilds/'+guild+'/member',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
    }catch{postpone(token,5);}
    if(res.status===429){
      const limit=await res.json().catch(()=>null);
      const header=res.headers.get('Retry-After');
      const delay=Math.max(Number(header)||0,Number(limit?.retry_after)||0,
        header && !Number.isFinite(Number(header)) ? (Date.parse(header)-Date.now())/1000||0 : 0);
      const scope=res.headers.get('X-RateLimit-Scope');
      console.warn('Discord membership returned HTTP 429');
      postpone(token,delay>0 ? delay : 5,Boolean(limit?.global)||scope==='global'||scope==='shared'||res.headers.get('X-RateLimit-Global')==='true');
    }
    if(res.status>=500 && res.status<=599){
      console.warn('Discord membership returned HTTP',res.status);
      postpone(token,5);
    }
    if([403,404].includes(res.status))fail(403,'Вход доступен участникам Discord-сервера LPT CLIENT.');
    if(res.status===401)fail(401,'Войди в Discord ещё раз.');
    if(!res.ok)fail(502,'Discord отклонил запрос ролей (HTTP '+res.status+').');
    let member;
    try{member=await res.json();}catch{postpone(token,5);}
    const rank=role(member);
    if(!rank&&hasBan(member))denyBanned();
    if(member?.pending)fail(403,'Заверши вступление в Discord-сервер LPT CLIENT.');
    if(!rank)fail(403,'Для входа в LPT CLIENT нужна роль игрока, админа, техадмина или овнера на новом Discord-сервере.');
    return {rank,name:member.user?.global_name||member.user?.username||member.nick||'Участник'};
  }
  function checkCooldown(token){
    const until=Math.max(sharedRetryAt,memberCooldowns.get(token)?.until||0);
    if(until>Date.now())throw memberDelay(until);
  }
  function membership(token){
    checkCooldown(token);
    if(!memberRequests.has(token)){
      memberRequests.set(token,readMember(token).finally(()=>memberRequests.delete(token)));
    }
    return memberRequests.get(token);
  }
  async function refreshUser(session){
    try{
      session.user=await membership(session.token);
      session.verifiedAt=Date.now();
      return session.user;
    }catch(e){
      if(e.status===401||e.status===403)session.user=null;
      throw e;
    }
  }
  async function latest(){try{return JSON.parse(await readFile(manifest,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
  return http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'");
    const now=Date.now();
    for(const map of [flows,sessions,downloadSessions,memberCooldowns])for(const [k,v] of map)if(v.until<=now)map.delete(k);
    const cookies=Object.fromEntries((req.headers.cookie||'').split(';').map(p=>p.trim().split('=')));
    const send=(body,type='text/plain; charset=utf-8')=>{res.setHeader('Content-Type',type);res.end(body);};
    const json=obj=>send(JSON.stringify(obj),'application/json');
    const redirect=url=>{res.writeHead(303,{Location:url});res.end();};
    try{
      if(req.headers.host!==base.host)fail(400,'Неверный адрес сервера.');
      const u=new URL(req.url,origin),route=req.method+' '+u.pathname;
      if (u.pathname === '/' + verificationFile && (req.method === 'GET' || req.method === 'HEAD')) {
        return send('google-site-verification: ' + verificationFile, 'text/html; charset=utf-8');
      }
      if(route==='GET /healthz')return json({status:'ok',revision:process.env.RENDER_GIT_COMMIT||null});
      if(route==='POST /device'){
        if(flows.size>1000)fail(429,'Повтори позже.');
        const key=id(),proof=id();flows.set(key,{proof,until:now+300000});
        return json({key,proof});
      }
      if(route==='GET /login'){
        const key=u.searchParams.get('key'), f=flows.get(key);
        if (!f || f.finished || (f.state && f.state !== cookies.login)) fail(400,'Начни вход из лаунчера.');
        if (!f.state) f.state = id();
        res.setHeader('Set-Cookie',cookie('login',f.state,300));
        const args=new URLSearchParams({client_id:'1577099138544177262',redirect_uri:origin+'/callback',response_type:'code',scope:'identify guilds.members.read',state:key,prompt:'consent'});
        return redirect('https://discord.com/oauth2/authorize?' + args);
      }
      if(route==='GET /callback'){
        const key=u.searchParams.get('state'),f=flows.get(key);
        if(!f?.state||f.state!==cookies.login)fail(400,'Подтверждение устарело.');
        delete f.state; f.finished=true;
        try{
          if(!u.searchParams.get('code'))fail(403,'Вход отменён.');
          const token=await request('https://discord.com/api/v10/oauth2/token',{method:'POST',body:new URLSearchParams({client_id:'1577099138544177262',client_secret:secret,grant_type:'authorization_code',code:u.searchParams.get('code'),redirect_uri:origin+'/callback'}),signal:AbortSignal.timeout(10000)});
          if(!token.ok)fail(401,'Discord отклонил вход.');
          const t=await token.json();
          const sid=id();sessions.set(sid,{token:t.access_token,tokenUntil:Date.now()+t.expires_in*1000,until:Date.now()+Math.min(t.expires_in,3600)*1000});
          f.sid=sid;res.setHeader('Set-Cookie',[cookie('session',sid,3600),cookie('login','',0)]);return redirect('/signed-in');
        }catch(e){f.error=e.status||503;f.banned=e.reason==='banned';throw e;}
      }
      if(route==='GET /device'){
        const key=u.searchParams.get('key'), f=flows.get(key);
        if(!f||req.headers.authorization!=='Bearer '+f.proof)fail(403,'Вход недоступен.');
        if(f.error){flows.delete(key);if(f.banned)denyBanned();fail(f.error,'Discord не подтвердил вход или членство на сервере.');}
        if(!f.sid)return json({waiting:true});
        const browserSession=sessions.get(f.sid);
        if(!browserSession)fail(401,'Сеанс истёк. Открой вход из лаунчера ещё раз.');
        let user;
        try{user=await membership(browserSession.token);}
        catch(e){if(e.retryAt)return json({waiting:true});throw e;}
        if(flows.get(key)!==f||f.until<=Date.now())fail(403,'Начни вход из лаунчера ещё раз.');
        browserSession.user=user;
        browserSession.verifiedAt=Date.now();
        const downloadKey=id();
        downloadSessions.set(downloadKey,{session:browserSession,until:browserSession.tokenUntil});
        flows.delete(key);
        // Older launchers accept only Игрок, Админ and Овнер in the rank field.
        return json({...user,rank:user.rank==='Тех.админ'?'Админ':user.rank,displayRank:user.rank,downloadKey});
      }
      if(route==='GET /desktop/latest'||route==='GET /desktop/download'){
        const bearer=req.headers.authorization||'';
        const desktop=bearer.startsWith('Bearer ')?downloadSessions.get(bearer.slice(7)):null;
        if(!desktop)fail(401,'Сеанс истёк. Войди через Discord ещё раз.');
        try{await refreshUser(desktop.session);}
        catch(e){
          if(e.status===401||e.status===403)downloadSessions.delete(bearer.slice(7));
          // Older launchers return to sign-in on a 401 from their update check.
          if(route==='GET /desktop/latest'&&e.reason==='banned')denyBanned(401);
          throw e;
        }
        const release=await latest();
        if(route==='GET /desktop/latest')return json({release});
        if(!release||release.hash!==u.searchParams.get('hash'))fail(409,'Опубликована другая версия.');
        const file=path.join(dir,release.hash+'.exe'),info=await stat(file);
        res.setHeader('Content-Type','application/octet-stream');res.setHeader('Content-Length',String(info.size));
        return await pipeline(createReadStream(file),res);
      }
      const s=sessions.get(cookies.session);
      if (!s && (route === 'GET /' || route === 'HEAD /')) return send(homePage, 'text/html; charset=utf-8');
      if(!s)fail(401,'Для входа открой раздел «Аккаунты» в LPT CLIENT.');
      // Login completion carries no permission. Only the device exchange grants launcher access.
      if(route==='GET /signed-in')return send(signedInPage,'text/html; charset=utf-8');
      if(route==='GET /'){
        // Existing launchers open / when a publisher explicitly clicks the management button.
        const user=s.user;
        if(!canPublishRelease(user?.rank))return send(signedInPage,'text/html; charset=utf-8');
        return send(html('<p>LPT CLIENT · '+esc(user.name)+' · '+esc(user.rank)+'</p><section><h2>Опубликовать обновление</h2><form id="publish"><input name="version" placeholder="1.0.1" required><input name="file" type="file" accept=".exe" required><button>Опубликовать</button></form><p id="result" role="status"></p><script src="/publish.js"></script></section>'),'text/html; charset=utf-8');
      }
      if(route==='GET /download' || route==='POST /download'){
        if(req.method==='POST' && req.headers.origin!==origin)fail(403,'Неверный источник запроса.');
        await membership(s.token);
        const release=await latest();if(!release)fail(404,'Обновлений пока нет.');
        const file=path.join(dir,release.hash+'.exe'),info=await stat(file);
        if(req.method==='GET'){
          const size=(info.size / (1024 * 1024)).toLocaleString('ru-RU',{maximumFractionDigits:1});
          return send(html('<section><h2>Обновление LPT CLIENT для Windows</h2><p>Разработчик — команда LordPrestomTEAM.</p><p>LPT-Client-'+esc(release.version)+'.exe · '+size+' МиБ</p><details><summary>Контрольная сумма SHA-256</summary><code style="overflow-wrap:anywhere">'+esc(release.hash)+'</code></details><form method="post" action="/download?hash='+esc(release.hash)+'"><button>Скачать .exe</button></form></section>'),'text/html; charset=utf-8');
        }
        if(u.searchParams.get('hash')!==release.hash)fail(409,'Вышла другая версия. Открой страницу обновления ещё раз.');
        res.setHeader('Content-Type','application/octet-stream');
        res.setHeader('Content-Length',String(info.size));
        res.setHeader('Content-Disposition','attachment; filename="LPT-Client-'+release.version+'.exe"');
        return await pipeline(createReadStream(file),res);
      }
      if(route==='GET /publish.js'){
        if(!canPublishRelease(s.user?.rank))fail(403,'Для публикации нужна роль админа, техадмина или овнера.');
        return send(publisherScript,'text/javascript; charset=utf-8');
      }
      if(route==='POST /release'){
        if(req.headers.origin!==origin||req.headers['content-type']!=='application/octet-stream')fail(403,'Неверный источник запроса.');
        if(!s.user)fail(403,'Заверши вход в лаунчере перед публикацией.');
        if(!canPublishRelease(s.user.rank))fail(403,'Право публикации отозвано.');
        checkCooldown(s.token);
        if(now-s.verifiedAt>60000 && !canPublishRelease((await refreshUser(s)).rank))fail(403,'Право публикации отозвано.');
        const version=u.searchParams.get('v');if(!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version))fail(400,'Укажи версию в формате 1.0.1.');
        await mkdir(dir,{recursive:true});const tmp=path.join(dir,id()+'.tmp'),meta=tmp+'.json',hash=createHash('sha256');
        let bytes=0,first=Buffer.alloc(0);
        try{
          await pipeline(req,new Transform({transform(chunk,enc,cb){bytes+=chunk.length;if(bytes>160*1024*1024)return cb(Object.assign(Error('Слишком большой файл'),{status:413}));if(first.length<2)first=Buffer.concat([first,chunk.subarray(0,2-first.length)]);hash.update(chunk);cb(null,chunk);}}),createWriteStream(tmp,{flags:'wx'}));
          if(first.toString()!=='MZ')fail(400,'Выбери Windows EXE.');
          if(!canPublishRelease((await refreshUser(s)).rank))fail(403,'Право публикации отозвано.');
          const digest=hash.digest('hex');await rename(tmp,path.join(dir,digest+'.exe'));
          await writeFile(meta,JSON.stringify({version,hash:digest}));await rename(meta,manifest);
          return send('Обновление опубликовано.');
        }finally{await Promise.all([tmp,meta].map(p=>unlink(p).catch(()=>{})));}
      }
      fail(404,'Страница не найдена.');
    }catch(e){if(!res.headersSent&&!res.destroyed){res.statusCode=e.status||503;if(e.retryAt)res.setHeader('Retry-After',String(Math.max(1,Math.ceil((e.retryAt-Date.now())/1000))));if(e.reason==='banned')res.setHeader('X-LPT-Reason','banned');send(e.status?e.message:'Сервис временно недоступен.');}else res.end();}
  });
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const origin=process.env.PUBLIC_ORIGIN||'http://127.0.0.1:47831';
  const server=makeServer({origin,secret:process.env.DISCORD_CLIENT_SECRET,storage:process.env.RELEASE_DIR||'releases'});
  server.listen(Number(process.env.PORT||47831),process.env.BIND_HOST||'127.0.0.1',()=>console.log('LPT CLIENT: '+origin));
}
