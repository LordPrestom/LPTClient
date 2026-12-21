const seasons = {
  winter: {accent:'#78caff', sky:'#465f88', far:'#8499b7', near:'#516681', ground:'#c5e7fa', tree:'#284c63', light:'#e8f9ff', base:'#101d2c'},
  spring: {accent:'#e896be', sky:'#bc96ad', far:'#9b9eae', near:'#758d85', ground:'#96b67f', tree:'#eaa4bd', light:'#ffe5e7', base:'#201820'},
  summer: {accent:'#82d891', sky:'#74b1b7', far:'#629e90', near:'#407d72', ground:'#91b954', tree:'#357551', light:'#ffeabb', base:'#101e19'},
  autumn: {accent:'#eda65d', sky:'#b78664', far:'#a5786c', near:'#865b52', ground:'#c18a4e', tree:'#ba5d36', light:'#ffdb94', base:'#241b16'}
};
const seasonButtons = [...document.querySelectorAll('[data-season]')];
const rootStyle = document.documentElement.style;

function syncPicker(hex) {
  $('color').value=hex;
  save();
}
const weather = {
  winter: {count:46, size:4, time:14},
  spring: {count:22, size:8, time:17},
  summer: {count:17, size:4, time:11},
  autumn: {count:23, size:10, time:15}
};
function updateWeather(key) {
  const existing = document.getElementById('season-weather');
  if (existing && existing.dataset.theme === key) return;
  if (existing) existing.remove();
  const effect = weather[key];
  if (!effect) return;
  const layer = document.createElement('div');
  layer.id = 'season-weather';
  layer.dataset.theme = key;
  layer.setAttribute('aria-hidden','true');
  for (let i=0; i<effect.count; i++) {
    const particle = document.createElement('i');
    const depth = 0.55 + Math.random()*0.65;
    const seconds = effect.time/depth;
    particle.style.left = (100*(i+Math.random())/effect.count)+'%';
    particle.style.setProperty('--size',effect.size*depth+'px');
    particle.style.setProperty('--wind',(Math.random()*70-35)+'px');
    particle.style.setProperty('--angle',(Math.random()*180)+'deg');
    particle.style.opacity = 0.55*depth;
    particle.style.animationDuration = seconds+'s';
    particle.style.animationDelay = -Math.random()*seconds+'s';
    if (key==='summer') particle.style.top = (22+76*Math.random())+'%';
    layer.appendChild(particle);
  }
  document.body.prepend(layer);
}
function setSeason(key) {
  updateWeather(key);
  drawIsland(key);
  const settings=seasons[key];
  const previous=localStorage.lptSeason||'plain';
  localStorage.setItem('lptAccent.'+previous,$('color').value);
  localStorage.lptSeason=key;
  document.body.classList.toggle('seasonal',Boolean(settings));
  if(settings) {
    rootStyle.setProperty('--season-base',settings.base);
    rootStyle.setProperty('--season-tint',settings.sky);
  }
  seasonButtons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.season===key)));
  $('plainTheme').setAttribute('aria-pressed',String(!settings));
  syncPicker(localStorage.getItem('lptAccent.'+key)||(settings?settings.accent:'#328b60'));
}
let seasonTransition;
let requestedSeason;
function chooseSeason(key, button) {
  if (key === (requestedSeason ?? localStorage.lptSeason)) return;
  requestedSeason = key;
  seasonTransition?.skipTransition();
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setSeason(key);
    return;
  }
  const bounds = button.getBoundingClientRect();
  const x = bounds.left + bounds.width / 2;
  const y = bounds.top + bounds.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth-x), Math.max(y, innerHeight-y));
  rootStyle.setProperty('--reveal-x', x + 'px');
  rootStyle.setProperty('--reveal-y', y + 'px');
  rootStyle.setProperty('--reveal-radius', Math.ceil(radius) + 'px');
  const transition = document.startViewTransition(() => {
    if (requestedSeason === key) setSeason(key);
  });
  seasonTransition = transition;
  transition.finished.then(() => {
    if (seasonTransition === transition) seasonTransition = undefined;
  });
}
seasonButtons.forEach(button=>{
  button.onclick=()=>chooseSeason(button.dataset.season, button);
});
$('plainTheme').onclick=()=>chooseSeason('plain', $('plainTheme'));
setSeason(Object.hasOwn(seasons,localStorage.lptSeason)?localStorage.lptSeason:'plain');

for (const button of seasonButtons) {
  const count = button.dataset.season === 'winter' ? 15 : 9;
  const particles = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const mote = document.createElement('i');
    mote.className = 'season-mote';
    mote.setAttribute('aria-hidden', 'true');
    mote.style.setProperty('--left', ((i + Math.random()) * 100 / count) + '%');
    const size = button.dataset.season === 'winter' || button.dataset.season === 'summer' ? 2 : 4;
    mote.style.setProperty('--size', (size + Math.random() * 2) + 'px');
    const duration = 4 + Math.random() * 4;
    mote.style.setProperty('--time', duration + 's');
    mote.style.setProperty('--delay', (-duration * Math.random()) + 's');
    particles.append(mote);
  }
  button.querySelector('span').before(particles);
}
