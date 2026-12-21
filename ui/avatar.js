(() => {
  const dialog = $('avatar-editor'), canvas = $('avatar-crop'), ctx = canvas.getContext('2d');
  const zoom = $('avatar-zoom'), file = $('photo'), size = canvas.width;
  const initial = () => ({source:'', x:0.5, y:0.5, zoom:1, preview:''});
  let saved = initial(), draft, image, drag, revision = 0;
  try {
    const stored = JSON.parse(localStorage.getItem('avatarEdit') || 'null');
    if (stored && stored.source && stored.preview) saved = stored;
    else if (localStorage.avatar) saved.source = saved.preview = localStorage.avatar;
  } catch {}
  function showAvatar() {
    if (!saved.preview) return;
    const icon = new Image(); icon.alt = ''; icon.src = saved.preview;
    $('avatar').replaceChildren(icon);
  }
  showAvatar();
  function draw() {
    ctx.fillStyle = '#213330'; ctx.fillRect(0,0,size,size);
    zoom.value = draft.zoom;
    $('avatar-scale').value = Math.round(draft.zoom*100) + '%';
    zoom.disabled = $('apply-avatar').disabled = !image;
    $('pick-avatar').textContent = image ? 'Выбрать другое фото' : 'Выбрать фото';
    if (!image) {
      ctx.fillStyle='#afc5bd'; ctx.font='48px Segoe UI'; ctx.textAlign='center';
      ctx.fillText('＋',size/2,size/2+14); return;
    }
    const crop = Math.min(image.width,image.height)/draft.zoom;
    const clamp = (v,max) => Math.max(crop/2,Math.min(max-crop/2,v*max))/max;
    draft.x=clamp(draft.x,image.width); draft.y=clamp(draft.y,image.height);
    ctx.drawImage(image,draft.x*image.width-crop/2,draft.y*image.height-crop/2,crop,crop,0,0,size,size);
  }
  async function load(src, fresh) {
    const id=++revision;
    const pic=new Image(); pic.src=src;
    $('apply-avatar').disabled=true;
    try {
      await pic.decode();
      if (id!==revision || !dialog.open) return;
      if (fresh) {
        const scale=Math.min(1,1024/Math.max(pic.width,pic.height));
        const copy=document.createElement('canvas');
        copy.width=Math.max(1,Math.round(pic.width*scale)); copy.height=Math.max(1,Math.round(pic.height*scale));
        copy.getContext('2d').drawImage(pic,0,0,copy.width,copy.height);
        draft={...initial(),source:copy.toDataURL('image/webp',.9)};
        image=copy;
      } else image=pic;
      $('avatar-error').textContent='';
      draw();
    } catch {
      if(id===revision && dialog.open){draw();$('avatar-error').textContent='Не удалось открыть фото. Попробуй другое изображение.';}
    }
  }
  $('avatar').onclick=()=>{
    draft={...saved}; image=null; drag=null;
    $('avatar-error').textContent=''; dialog.showModal();draw();
    if(draft.source)load(draft.source,false);
  };
  $('pick-avatar').onclick=()=>file.click();
  file.onchange=async ()=>{
    const chosen=file.files[0];file.value='';
    if(!chosen)return;
    const url=URL.createObjectURL(chosen);
    try {await load(url,true);} finally {URL.revokeObjectURL(url);}
  };
  zoom.oninput=()=>{draft.zoom=Number(zoom.value);draw();};
  function move(dx,dy){
    if(!image)return;
    const crop=Math.min(image.width,image.height)/draft.zoom;
    draft.x-=dx*crop/image.width;draft.y-=dy*crop/image.height;draw();
  }
  canvas.onpointerdown=e=>{
    if(!image || e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];
  };
  canvas.onpointermove=e=>{
    if(!drag||!canvas.hasPointerCapture(e.pointerId))return;
    const width=canvas.getBoundingClientRect().width;
    move((e.clientX-drag[0])/width,(e.clientY-drag[1])/width);drag=[e.clientX,e.clientY];
  };
  canvas.onlostpointercapture=()=>drag=null;
  canvas.onkeydown=e=>{
    const delta={ArrowLeft:[-.025,0],ArrowRight:[.025,0],ArrowUp:[0,-.025],ArrowDown:[0,.025]}[e.key];
    if(delta){e.preventDefault();move(...delta);}
  };
  $('cancel-avatar').onclick=()=>dialog.close();
  dialog.onclose=()=>{revision++;drag=null;image=null;};
  $('apply-avatar').onclick=()=>{
    if(!image)return;
    draft.preview=canvas.toDataURL('image/webp',.88);
    try {localStorage.setItem('avatarEdit',JSON.stringify(draft));}
    catch {$('avatar-error').textContent='Не удалось сохранить фото. Попробуй изображение поменьше.';return;}
    saved={...draft};localStorage.removeItem('avatar');showAvatar();dialog.close();
  };
})();
