function drawIsland(season) {
  const palettes = {
    winter:['#e6f6ff','#97cbe0','#447590','#23475f','#b4e6ff'],
    spring:['#ade3aa','#84b39c','#f3b8d2','#b279a5','#fcdce8'],
    autumn:['#c4a360','#977c47','#e7a54d','#a65236','#ffcf88'],
    summer:['#b8dc78','#749958','#69bc88','#3e7a68','#f4df98'],
    plain:['#a8dc92','#629980','#63cba6','#397e77','#bde8be']
  };
  const [grass,edge,leaf,shade,highlight]=palettes[season]||palettes.plain;
  const display=document.getElementById('island').getContext('2d');
  const layers=[];
  const pickLayers=[];
  let pickList,material='earth',objectId='';
  function recordBlock(points, surface){
    const path=new Path2D(), matrix=ctx.getTransform();
    points.forEach(([x,y],i)=>{
      const p=matrix.transformPoint({x,y});
      if(i)path.lineTo(p.x,p.y);else path.moveTo(p.x,p.y);
    });
    path.closePath();pickList.push({path,material,objectId,...surface});
  }
  pickIsland=(x,y)=>{
    for(let i=pickLayers.length-1;i>=0;i--){
      const items=pickLayers[i];
      for(let j=items.length-1;j>=0;j--)if(display.isPointInPath(items[j].path,x,y))return items[j];
    }
    let nearest=null,best=9;
    for(const bird of birds){
      if(bird.fall||bird.x===undefined)continue;
      const distance=Math.hypot(x-bird.x,y-bird.y);
      if(distance<best){nearest=bird;best=distance;}
    }
    return nearest?{material:'bird',bird:nearest}:null;
  };
  let ctx=display;
  function newLayer(){
    const canvas=document.createElement('canvas');
    canvas.width=display.canvas.width; canvas.height=display.canvas.height;
    ctx=canvas.getContext('2d');
    pickList=[];pickLayers.push(pickList);
    layers.push(()=>display.drawImage(canvas,0,0));
  }
  function moving(draw){
    const hits=[];pickLayers.push(hits);
    layers.push(t=>{pickList=hits;hits.length=0;material="earth";objectId="";draw(t);});
    newLayer();
  }
  newLayer();
  ctx.clearRect(0,0,600,460);
  const point=(x,y,z)=>[314+(x-y)*24,160+(x+y)*12-z*21];
  function face(points,color) {
    ctx.fillStyle=color;ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();ctx.fill();
  }
  function block(x,y,base,w,d,height,top,left,right) {
    const z=base+height, a=point(x,y,z),b=point(x+w,y,z),c=point(x+w,y+d,z),e=point(x,y+d,z);
        const topCenter=ctx.getTransform().transformPoint({x:(a[0]+c[0])/2,y:(a[1]+c[1])/2});
    recordBlock([a,b,point(x+w,y,base),point(x+w,y+d,base),point(x,y+d,base),e],
      {wx:x,wy:y,w,d,z,base,topCenter});
    face([e,c,point(x+w,y+d,base),point(x,y+d,base)],left);
    face([b,c,point(x+w,y+d,base),point(x+w,y,base)],right);
    face([a,b,c,e],top);
  }
  function pine(x,y,z,size){
    const verts=[],faces=[];
    const needles=({
      winter:['#48716e','#638982','#a8c5c0','#ecf5eb'],
      autumn:['#304e41','#527256','#789161','#a9ab70'],
      spring:['#28594f','#397862','#5d9c79','#95c596']
    })[season]||['#244e49','#326958','#50866a','#78ab83'];
    const phase=.24*Math.sin(x*3+y);
    function ring(radius,height,count,angle,ruffle=0){
      return Array.from({length:count},(_,i)=>{
        const t=angle+2*Math.PI*i/count;
        const tip=i%2===0?1:-.45;
        const r=radius*(1+ruffle*tip*.16);
        verts.push([r*Math.cos(t)*size,r*Math.sin(t)*size,(height-ruffle*tip*.09)*size]);
        return verts.length-1;
      });
    }
    function band(lo,hi,palette,bark=false){
      lo.forEach((v,i)=>{
        const j=(i+1)%lo.length;
        const u=verts[v],w=verts[lo[j]];
        const light=.5+.5*Math.cos(Math.atan2(u[1]+w[1],u[0]+w[0])-2);
        const ids=[v,lo[j],hi[j],hi[i]];
        const marks=[];
        // Store texture coordinates once, so the grain stays attached as the tree moves.
        for(let n=0;n<(bark?3:5);n++){
          const u=.08+((i*7+n*13+lo[0])%23)/31;
          const t=.12+((i*13+n*7+lo[0])%19)/30;
          const width=bark?.09:.19,height=bark?.23:.11;
          const slant=bark?0:(i%2?.06:-.06);
          marks.push({uv:[[u,t],[u+width,t],[u+width+slant,t+height],[u+slant,t+height]],
            color:n%3===0?'#122f302d':'#e9f3d329'});
        }
        faces.push({ids,color:palette[Math.round(light*(palette.length-1))],marks});
      });
    }
    const trunk=ring(.116,0,6,phase),trunkTop=ring(.083,.94,6,phase);
    band(trunk,trunkTop,['#543f36','#73513f','#976e4a'],true);
    faces.push({ids:trunk.slice().reverse(),color:'#755540'});
    for(let tier=0;tier<4;tier++){
      const base=.44+tier*.37,r=.64-tier*.118,angle=phase+tier*.39;
      const skirt=ring(r,base,10,angle,.85);
      const ridge=ring(r*.76,base+.19,10,angle,.25);
      const peak=ring(tier===3?.013:r*.21,base+(tier===3?.54:.62),10,angle);
      faces.push({ids:skirt.slice().reverse(),color:needles[0]});
      band(skirt,ridge,needles.slice(0,3));
      band(ridge,peak,season==='winter'?['#a7c8c4','#d1e6df','#f4f7ed']:needles.slice(1));
      faces.push({ids:peak,color:needles[3]});
    }
    moving(seconds=>{
      material="tree";objectId=x+","+y;
      const tilt={dx:.8,dy:-.6,angle:.019*Math.sin(seconds*1.34+phase)+.22*touchWave(material,objectId)};
      const cs=Math.cos(tilt.angle),sn=Math.sin(tilt.angle);
      const world=verts.map(([u,v,h])=>{
        const along=u*tilt.dx+v*tilt.dy,shift=along*(cs-1)+h*sn;
        return [x+u+shift*tilt.dx,y+v+shift*tilt.dy,h*cs-along*sn];
      });
      const ground=z-Math.min(...world.map(v=>v[2]));
      for(const v of world)v[2]+=ground;
      const projected=world.map(v=>point(...v));
      const depth=world.map(([u,v,h])=>u+v+h*24/21);
      const ordered=faces.map(f=>({f,depth:f.ids.reduce((n,i)=>n+depth[i],0)/f.ids.length})).sort((a,b)=>a.depth-b.depth);
      for(const {f} of ordered){
        const points=f.ids.map(i=>projected[i]),corners=f.ids.map(i=>world[i]);
        // Outward faces wind clockwise in canvas coordinates.
        const area=points.reduce((sum,p,i)=>{
          const q=points[(i+1)%points.length];
          return sum+p[0]*q[1]-p[1]*q[0];
        },0);
        if(area<=0)continue;
        const [xs,ys,zs]=[0,1,2].map(k=>corners.map(v=>v[k]));
        const wx=Math.min(...xs),wy=Math.min(...ys),top=Math.max(...zs);
        const w=Math.max(...xs)-wx,d=Math.max(...ys)-wy;
        const [tx,ty]=point(wx+w/2,wy+d/2,top);
        recordBlock(points,{wx,wy,w,d,base:Math.min(...zs),z:top,topCenter:{x:tx,y:ty}});
        face(points,f.color);
        if(f.marks){
          const [a,b,c,d]=points;
          for(const mark of f.marks){
            const patch=mark.uv.map(([u,t])=>[0,1].map(k=>
              (1-t)*(a[k]+u*(b[k]-a[k]))+t*(d[k]+u*(c[k]-d[k]))));
            face(patch,mark.color);
          }
        }
      }
    });
  }

  function stroke(points,color,width) {
    ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.stroke();
  }
  function glow(x,y,r) {
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#fff6c5dd');g.addColorStop(.28,'#ffd16877');g.addColorStop(1,'#ffbe4500');
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  // Reuse a soft light sample along the projected cone. Its cross-section grows with distance.
  const lightSample=document.createElement('canvas');
  lightSample.width=lightSample.height=64;
  const sample=lightSample.getContext('2d'),falloff=sample.createRadialGradient(32,32,0,32,32,32);
  falloff.addColorStop(0,'#fff6c9');falloff.addColorStop(.32,'#ffdb8dcc');falloff.addColorStop(1,'#ffcb7800');
  sample.fillStyle=falloff;sample.fillRect(0,0,64,64);
  const lamp={x:-.3,y:-.3,z:3.84};
  const sill=3.08, lintel=4.82;
  const corners=[[-.4,-.69],[.4,-.69],[.69,-.4],[.69,.4],[.4,.69],[-.4,.69],[-.69,.4],[-.69,-.4]];
  const panes=corners.map(([x,y],i)=>{
    const [u,v]=corners[(i+1)%corners.length];
    return {x,y,u,v,depth:(x+y+u+v)/4};
  }).sort((a,b)=>a.depth-b.depth);
  const lanternPoint=(x,y,z)=>point(lamp.x+x,lamp.y+y,z);
  const lanternHit={wx:lamp.x-.69,wy:lamp.y-.69,w:1.38,d:1.38,base:sill,z:lintel};
  function drawTowerBase(){
    const sides=panes.filter(side=>side.depth>.01);
    const tone=({x,y,u,v})=>y===v?0:x===u?2:1;
    const radius=z=>.98-(z-.64)*.083;
    function at({x,y,u,v},t,z,r=radius(z)){
      return lanternPoint((x+(u-x)*t)*r,(y+(v-y)*t)*r,z);
    }
    function course(bottom,top,lower,upper,colors,cap){
      const outer=.69*Math.max(lower,upper);
      const surface={wx:lamp.x-outer,wy:lamp.y-outer,w:2*outer,d:2*outer,base:bottom,z:top};
      for(const side of sides){
        const quad=[at(side,0,bottom,lower),at(side,1,bottom,lower),
          at(side,1,top,upper),at(side,0,top,upper)];
        face(quad,colors[tone(side)]);recordBlock(quad,surface);
      }
      const rim=corners.map(([x,y])=>lanternPoint(x*upper,y*upper,top));
      face(rim,cap);recordBlock(rim,surface);
    }
    // A stepped plinth and a slight inward taper carry the gallery above the stonework.
    face(corners.map(([x,y])=>lanternPoint(x*1.15+.07,y*1.15,.36)),'#36484138');
    course(.36,.52,1.08,1.08,['#798781','#687875','#526769'],season==='winter'?'#dce9e5':'#a3aba0');
    course(.52,.67,1.045,1.00,['#a3a797','#89958c','#6d7f7c'],'#c0c2ae');
    const limestone=[['#e6ddc3','#eae1c8','#ded6bd'],['#ccbea0','#d2c5a9','#c9bda5'],['#a6aaa0','#aeb0a4','#9fa59c']];
    const oxide=[['#c27855','#cc805e','#c77955'],['#ae664c','#b96d51','#b46a4e'],['#8c584b','#925f50','#89584d']];
    course(.67,2.82,radius(.67),radius(2.82),['#bfb9a5','#aa9f88','#919588'],'#d2c7ad');
    for(const side of sides){
      const shade=tone(side);
      for(let row=0;row<7;row++){
        const lo=.67+row*(2.15/7), hi=.67+(row+1)*(2.15/7);
        const stones=(row===5||row===6)?oxide[shade]:limestone[shade];
        const seams=row%2===0?[0,.49,1]:[0,.24,.76,1];
        for(let n=1;n<seams.length;n++){
          const a=seams[n-1]+(n===1?0:.013), b=seams[n];
          const top=hi-.020;
          face([at(side,a,lo),at(side,b,lo),at(side,b,top),at(side,a,top)],stones[(row+2*n+shade)%stones.length]);
        }
      }
      if(shade===1){
        // Keep the arch and its inset timber door aligned with the front facet.
        const arch=(left,right,foot,shoulder,crown)=>[
          [left,foot],[right,foot],[right,shoulder],[right-.09,crown-.06],
          [(left+right)/2,crown],[left+.09,crown-.06],[left,shoulder]
        ].map(([t,z])=>at(side,t,z));
        face(arch(.12,.88,.67,1.41,1.63),'#f0e0bb');
        face(arch(.21,.79,.67,1.39,1.53),'#534e43');
        face(arch(.27,.76,.68,1.37,1.46),'#856650');
        stroke([at(side,.50,.71),at(side,.50,1.42)],'#654d3d',.75);
        stroke([at(side,.62,1.02),at(side,.71,1.02)],'#eed49a',1);
      }else if(shade===2){
        const inset=(a,b,lo,hi,color)=>face([at(side,a,lo),at(side,b,lo),at(side,b,hi),at(side,a,hi)],color);
        inset(.39,.64,1.63,2.07,'#d0c8ae');
        inset(.43,.60,1.68,2.03,'#45595a');
        inset(.46,.52,1.70,1.98,'#85a09a');
      }
    }
    course(2.82,2.91,radius(2.82),1.02,['#ccbda1','#baaa91','#9d9989'],'#dbcfb6');
    course(2.91,2.96,1.05,1.05,['#e6d9b9','#cbbc9e','#a6aa9d'],'#eadfc6');
  }
  function galleryRing(bottom,top,scale,color){
    for(const {x,y,u,v,depth} of panes){
      if(depth<=0)continue;
      face([lanternPoint(x*scale,y*scale,top),lanternPoint(u*scale,v*scale,top),
        lanternPoint(u*scale,v*scale,bottom),lanternPoint(x*scale,y*scale,bottom)],color);
    }
    face(corners.map(([x,y])=>lanternPoint(x*scale,y*scale,top)),'#698688');
  }
  function glazing(front,dx,dy){
    for(const {x,y,u,v,depth} of panes){
      if((depth>0)!==front)continue;
      const panePoint=(t,z)=>lanternPoint(x+(u-x)*t,y+(v-y)*t,z);
      const quad=[panePoint(0,lintel),panePoint(1,lintel),panePoint(1,sill),panePoint(0,sill)];
      const tint=ctx.createLinearGradient(...quad[0],...quad[2]);
      tint.addColorStop(0,front?'#c7f4ff43':'#8bb9c353');
      tint.addColorStop(.55,front?'#b3e2ed0d':'#84b8c526');
      tint.addColorStop(1,front?'#75b8c536':'#48748082');
      face(quad,tint);
      if(front){
        recordBlock(quad,lanternHit);
        face([panePoint(.11,lintel-.04),panePoint(.25,lintel-.04),
          panePoint(.60,sill+.30),panePoint(.51,sill+.30)],'#e6ffff32');
        const lit=Math.max(0,(x+u)*dx+(y+v)*dy);
        stroke([panePoint(0,sill+.05),panePoint(1,sill+.05)],'rgba(255,218,143,'+Math.min(.72,.12+.48*lit)+')',1);
      }
      stroke([quad[0],quad[3]],front?'#385659':'#617d80',front?1.8:1.1);
      stroke([panePoint(.035,lintel),panePoint(.035,sill)],'#d8eeea85',.6);
    }
  }
  function drawOptic(dx,dy){
    // Rings run across the shaft. The front lens, ribs and rear cap rotate as one unit.
    const ring=(along,radius)=>Array.from({length:12},(_,i)=>{
      const a=i*Math.PI/6;
      const side=radius*Math.cos(a),height=radius*Math.sin(a);
      return point(lamp.x+dx*along-dy*side,lamp.y+dy*along+dx*side,lamp.z+height);
    });
    const back=ring(-.29,.19),lip=ring(.22,.37),lens=ring(.29,.32);
    const order=Array.from({length:12},(_,i)=>i).sort((a,b)=>{
      const depth=i=>(dx-dy)*Math.cos((i+.5)*Math.PI/6)+24/21*Math.sin((i+.5)*Math.PI/6);
      return depth(a)-depth(b);
    });
    for(const i of order){
      const j=(i+1)%12;
      face([back[i],back[j],lip[j],lip[i]],['#8c7050','#ad9164','#d2af73','#e1bd82','#b19868','#947c57','#796548','#5a5144','#544e48','#66594b','#756248','#806b50'][i]);
      face([lip[i],lip[j],lens[j],lens[i]],'#e1be84');
    }
    if(dx+dy>0){
      const glass=ctx.createLinearGradient(...lens[3],...lens[9]);
      glass.addColorStop(0,'#fffad5');glass.addColorStop(.45,'#fff19b');glass.addColorStop(1,'#e4a443');
      face(lens,glass);
      for(const radius of [.22,.13]){const rib=ring(.30,radius);stroke([...rib,rib[0]],'#c18b498f',.8);}
      face(ring(.31,.095),'#ffffe4');
    }else{
      face(back,'#536467');
      face(ring(-.30,.10),'#c19766');
    }
  }
  function lanternRoof(){
    const foot=lintel+.12, apex=lanternPoint(0,0,foot+.51);
    for(const {x,y,u,v} of panes){
      const light=(x+u)*.5-(y+v)*.27;
      const facet=[lanternPoint(x*1.18,y*1.18,foot),lanternPoint(u*1.18,v*1.18,foot),apex];
      recordBlock(facet,lanternHit);
      face(facet,
        season==='winter'?(light>.18?'#b2c9c6':light<-.18?'#e0eae2':'#c8dad3'):
        (light>.18?'#35585f':light<-.18?'#82a29c':'#557d7e'));
    }
    stroke([apex,lanternPoint(0,0,foot+.78)],'#d7c291',1.6);
  }
  function beamDirection(seconds){
    const angle=seconds*.69-Math.PI/4;
    return [Math.cos(angle),Math.sin(angle)];
  }
  function lightCone(dx,dy){
    ctx.save();ctx.globalCompositeOperation='lighter';
    const exit=.70/Math.max(Math.abs(dx),Math.abs(dy),.70*(Math.abs(dx)+Math.abs(dy))/1.09);
    const broadside=Math.abs(dx-dy)/Math.SQRT2;
    const visibleReach=4.8*broadside;
    for(let i=47;i>=0;i--){
      const t=(i+.5)/48,dist=exit+t*visibleReach;
      const [px,py]=point(lamp.x+dist*dx,lamp.y+dist*dy,lamp.z);
      const r=3+13*t;
      ctx.globalAlpha=.32*broadside*broadside*(1-t);
      ctx.drawImage(lightSample,px-r,py-r*.82,2*r,1.64*r);
    }
    ctx.restore();
  }
  function drawLighthouse(){
    moving(seconds=>{
      const [dx,dy]=beamDirection(seconds);
      if(dx+dy<0)lightCone(dx,dy);
    });
    material="beacon";objectId="tower";
    drawTowerBase();
    material="earth";objectId="";
    moving(seconds=>{
      material="beacon";objectId="tower";
      const [dx,dy]=beamDirection(seconds);
      galleryRing(2.96,sill,1.17,'#425d60');
      glazing(false,dx,dy);
      block(lamp.x-.25,lamp.y-.25,sill,.5,.5,.13,'#c2a679','#807455','#605948');
      block(lamp.x-.085,lamp.y-.085,sill+.13,.17,.17,lamp.z-sill-.13,'#dbc18b','#a08456','#716650');
      drawOptic(dx,dy);
      glazing(true,dx,dy);
      galleryRing(lintel,lintel+.12,1.18,'#314d54');
      lanternRoof();
      const flash=touchWave('beacon','tower');
      if(flash>0){
        ctx.save();ctx.globalAlpha=flash;glow(...point(lamp.x,lamp.y,lamp.z),29);ctx.restore();
      }
      if(dx+dy>0){
        const [lx,ly]=point(lamp.x+dx*.31,lamp.y+dy*.31,lamp.z);
        ctx.save();ctx.globalAlpha=.32*(dx+dy);glow(lx,ly,10);ctx.restore();
      }
    });
  }
  // A small lookout rests beyond the ravine.
  block(-7.65,1.42,-2.1,1.7,1.6,1.5,'#6c8091','#57647a','#384b5f');
  block(-7.85,1.2,-.6,2.1,2,.82,grass,edge,shade);
  pine(-7.16,2.52,.22,1.04);
  const deckX=t=>-5.95+t*2.8;
  const deckZ=(t,seconds)=>.32-(.42+.12*Math.sin(seconds*1.57))*Math.sin(t*Math.PI);
  function fallingPlank(i,age){
    if(age>2.5 || islandMotion.matches)return;
    const t=i/12;
    const time=Math.max(0,age-.045*Math.abs(i-bridge.first));
    const pitch=time*(i%2?2.6:-3.3),yaw=time*Math.sin(i*2.1)*1.9;
    const cp=Math.cos(pitch),sp=Math.sin(pitch),cy=Math.cos(yaw),sy=Math.sin(yaw);
    const x=deckX(t)+.1025+(i-bridge.first)*.075*time;
    const y=2.03+.24*Math.sin(i*2)*time;
    const z=deckZ(t,bridge.phase)+.06+.45*time-4.9*time*time;
    function timber(halfWidth,y0,y1,bottom,top){
      const vertices=[bottom,top].flatMap(h=>[[-halfWidth,y0],[halfWidth,y0],[halfWidth,y1],[-halfWidth,y1]].map(([u,v])=>{
        const side=v*cp-h*sp;
        return [x+u*cy-side*sy,y+u*sy+side*cy,z+v*sp+h*cp];
      }));
      const projected=vertices.map(v=>point(...v));
      const depth=vertices.map(([u,v,h])=>u+v+h*24/21);
      const polygons=[[0,1,2,3],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7]];
      const colors=['#785c49','#947459','#745d4d','#8c6d53','#a17e5c',i%3?'#c6a27a':'#dfbb92'];
      polygons.map((ids,k)=>({ids,color:colors[k],depth:ids.reduce((sum,j)=>sum+depth[j],0)}))
        .sort((a,b)=>a.depth-b.depth)
        .forEach(f=>face(f.ids.map(j=>projected[j]),f.color));
    }
    timber(.1025,-.41,.41,-.06,.06);
    if(i===6)for(const post of [-.41,.40])timber(.04,post,post+.08,.06,.62);
  }
  moving(seconds=>{
    const broken=bridge.brokenAt!==null;
    const age=broken?(touchTime-bridge.brokenAt)/1000:0;
    const height=t=>deckZ(t,seconds)-.28*touchWave('bridge',String(Math.round(t*12)));
    for(let i=0;i<13;i++){
      if(broken && i>=2 && i<=10){fallingPlank(i,age);continue;}
      const t=i/12;material='bridge';objectId=String(i);
      // Keep the resting surface clickable while a plank dips under repeated taps.
      if(!broken){
        const rest=deckZ(t,seconds)+.12,near=deckX(t),far=near+2.8/12;
        recordBlock([point(near,1.62,rest),point(far,1.62,rest),point(far,2.44,rest),point(near,2.44,rest)],{});
      }
      block(deckX(t),1.62,height(t),.205,.82,.12,
        i%3?'#c6a27a':'#dfbb92','#8c6d53','#745d4d');
    }
    for(const y of [1.62,2.43]){
      for(const t of broken?[0,1]:[0,.5,1]){
        material='bridge';objectId=String(Math.round(t*12));
        block(deckX(t),y,height(t),.08,.08,.68,'#ad916b','#80624c','#604a39');
      }
      if(broken){
        for(const end of [0,1]){
          const sway=islandMotion.matches?0:.12*Math.sin(7*age)*Math.exp(-2*age);
          const tail=Array.from({length:8},(_,n)=>{
            const f=n/7,sign=end===0?1:-1;
            return point(deckX(end)+sign*(.24*f+sway*f*f),y,height(end)+.66-.83*f*f);
          });
          stroke(tail,'#d2b78b',1.5);
        }
      }else{
        const rope=Array.from({length:17},(_,n)=>point(deckX(n/16),y,height(n/16)+.66));
        stroke(rope,'#eed3a5',1.5);
        for(let n=1;n<rope.length;n++){
          const [ax,ay]=rope[n-1],[bx,by]=rope[n];
          objectId=String(Math.round((n-.5)*12/16));
          recordBlock([[ax,ay-2],[bx,by-2],[bx,by+2],[ax,ay+2]],{});
        }
      }
    }
  });
  const cells=[];
  for(let x=-4;x<=4;x++)for(let y=-4;y<=4;y++){
    const r=(x/4.7)**2+(y/4.1)**2;
    if(r>1)continue;
    const hash=Math.abs(x*23+y*47+x*y*13);
    cells.push({x,y,r,hash});
  }
  cells.sort((a,b)=>a.x+a.y-b.x-b.y||a.x-b.x);
  for(const {x,y,r,hash} of cells){
    const thickness=1.25+(1-r)*2.8+(hash%6)*.19;
    block(x+.16,y+.16,-thickness-.65,.7,.72,thickness,'#626e7f','#4d596b','#334658');
    block(x,y,-1.22,1.012,1.012,1.22,'#476275',['#48596a','#526374','#435765'][hash%3],['#2c4052','#364855','#384d5c'][hash%3]);
    block(x,y,0,1.012,1.012,.36,hash%4?grass:edge,edge,shade);
    material="water";objectId="stream";
    if(x===0&&y===0){
      // A narrow spring widens into the first full-width stretch of the stream.
      for(let i=0;i<5;i++){
        const width=.27+i*.1825;
        block(.15+i*.17,.5-width/2,.36,.172,width,.055,'#79e3df','#40aaaf','#3995a8');
      }
      // The footing straddles four grass tiles; the spring rocks stand in front of it.
      drawLighthouse();
      material='earth';objectId='spring-rocks';
      const stone=['#94a3a1','#697e81','#475e65'];
      block(.02,.12,.36,.35,.27,.34,...stone);
      block(.03,.65,.36,.32,.23,.25,...stone);
      block(.01,.24,.62,.39,.49,.15,'#99aa98','#738788','#52676e');
      block(.04,.29,.77,.19,.27,.045,grass,edge,shade);
      block(.39,.78,.36,.16,.16,.11,...stone);
      block(.51,.14,.36,.13,.11,.08,...stone);
    }
    if(y===0&&x>0)block(x,y,.36,1,1,.055,'#79e3df','#40aaaf','#3995a8');
    
    if(x===4&&y===0)for(let i=0;i<6;i++){
      const bottom=-3.35+(i%3)*.27;
      block(x+.98,y+i/6,bottom,.09,.167,.42-bottom,'#c1ffff','#a0e7e3',i%2?'#79d9da':'#54bcc5');
      const [px,py]=point(x+1.09,y+i/6,bottom-.18);ctx.fillStyle='#abe5de88';ctx.fillRect(px,py,2,3);
    }
    material="earth";objectId="";
    if(y!==0 && hash%3===1)moving(()=>{
      material="flower";
      for(let n=0;n<3;n++){
        const a=x+.15+n*.18,b=y+.5+(n%2)*.13;
        objectId=x+','+y+','+n;
        const [px,py]=point(a+.035,b+.035,.36);
        ctx.save();ctx.translate(px,py);ctx.rotate(.7*touchWave(material,objectId));ctx.translate(-px,-py);
        block(a,b,.36,.07,.07,.15,grass,edge,shade);
        block(a-.025,b-.025,.51,.12,.12,.05,season==='winter'?highlight:season==='autumn'?'#f1aa60':'#ffdab2',highlight,edge);
        ctx.restore();
      }
    });
    if((x===-3&&y===0)||(x===-2&&y===2)||(x===0&&y===-3)||(x===2&&y===-2))pine(x+.5,y+.5,.36,1.45+(hash%3)*.14);
  }
  ctx=display;
  function fly(seconds){
    // Two birds bank above the treetops along the same wide loop.
    for(let n=0;n<2;n++){
      const bird=birds[n];
      if(bird.fall){
        const age=(touchTime-bird.fall.start)/1000;
        if(age<10){
          if(age<1.8&&!islandMotion.matches){
            ctx.save();
            ctx.translate(bird.x+bird.fall.vx*age,bird.y+8*age+130*age*age);
            ctx.rotate(bird.fall.spin*age);
            stroke([[-3,-2],[0,1],[3,-1],[1,2]],'#e4eee2bd',1.5);
            ctx.restore();
          }
          continue;
        }
        bird.fall=null;
      }
      const phase=seconds*.34+n*.19;
      const x=336+92*Math.cos(phase),y=53+12*Math.sin(phase)+n*6;
      Object.assign(bird,{x,y,vx:-31*Math.sin(phase)});
      const wing=2.6*Math.sin(seconds*4.1+n);
      stroke([[x-5,y-wing],[x-2,y-1],[x,y+1],[x+2,y-1],[x+5,y-wing]],'#e4eee2bd',1.4);
    }
  }
  animateIsland(display,point,seconds=>{
    display.clearRect(0,0,display.canvas.width,display.canvas.height);

    fly(seconds);
    for(const layer of layers)layer(seconds);
    const [dx,dy]=beamDirection(seconds);
    if(dx+dy>=0)lightCone(dx,dy);
  });
}

const islandMotion = matchMedia('(prefers-reduced-motion: reduce)');
let islandFrame = 0;
let renderIsland;
let islandOnScreen = false;

function animateIsland(ctx,point,drawScene) {
  function streak(start,end,width,color) {
    ctx.beginPath();ctx.moveTo(...start);ctx.lineTo(...end);
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  }
  renderIsland = seconds => {
    touchTime=performance.now();
    if(bridge.brokenAt!==null && touchTime-bridge.brokenAt>=bridgeRepairMs)bridge.brokenAt=null;
    for(const [key,touch] of touches)if(touchTime-touch.start>=900)touches.delete(key);
    drawScene(seconds);
    ctx.save();
    ctx.lineCap='round';
    for(let lane=0;lane<5;lane++){
      const y=.12+lane*.18, speed=.65+.09*(lane%3);
      // Each highlight travels along the stream, then turns over the lip.
      const outlet=.39,surface=(5-outlet)/speed, fall=1.04, cycle=surface+fall;
      for(let n=0;n<4;n++){
        const phase=(seconds+lane*1.39+n*cycle/4)%cycle;
        function location(t) {
          if(t<=surface){
            const x=outlet+t*speed,spread=Math.min(1,.26+(x-outlet)*1.25);
            return point(x,.5+(y-.5)*spread,.44);
          }
          const u=(t-surface)/fall;
          return point(5+.065*Math.min(1,5*u),y,.44-3.65*(.22*u+.78*u*u));
        }
        const tail=Math.max(0,phase-.21);
        const color=lane%2?'#efffffd9':'#c2fff6bd';
        if(tail<surface&&phase>surface) {
          streak(location(tail),location(surface),1.6,color);
          streak(location(surface),location(phase),1.6,color);
        } else streak(location(tail),location(phase),1.6,color);
      }
      const u=(seconds*1.35+lane*.38)%1;
      const [x,bottom]=point(5.1,y,-3.27);
      ctx.globalAlpha=(1-u)*.73;
      ctx.fillStyle='#c8fffa';
      ctx.fillRect(x+(lane-2)*u*2,bottom-11*u+23*u*u,2,2.5);
      ctx.globalAlpha=1;
    }
    const water=touches.get('water:stream');
    if(water){
      const t=islandMotion.matches?.5:(touchTime-water.start)/900;
      ctx.globalAlpha=.85*(1-t);ctx.strokeStyle='#efffff';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.ellipse(water.x,water.y,2+8*t,1+4*t,0,0,2*Math.PI);ctx.stroke();
    }
    ctx.restore();
    if(document.getElementById('launch-screen').open)paintLaunchIsland();
  };
  refreshIsland();
}
function refreshIsland(){
  cancelAnimationFrame(islandFrame);
  if(!renderIsland)return;
  if(islandMotion.matches){renderIsland(0);return;}
  if(document.hidden||!islandOnScreen)return;
  let last=-Infinity;
  function tick(now){
    if(now-last>=32){renderIsland(islandMotion.matches?0:now/1000);last=now;}
    islandFrame=requestAnimationFrame(tick);
  }
  islandFrame=requestAnimationFrame(tick);
}
new IntersectionObserver(entries=>{
  islandOnScreen=entries[0].isIntersecting;
  refreshIsland();
}).observe(document.getElementById('island'));
document.addEventListener('visibilitychange',refreshIsland);
islandMotion.addEventListener('change',refreshIsland);
const islandPanel=document.querySelector('.island-home');
const islandCanvas=document.getElementById('island');
let pickIsland;
const birds=[{},{}];
const touches=new Map();
let touchTime=0;
const bridgeRepairMs=30_000;
const bridge={hits:0,lastTap:-Infinity,brokenAt:null,first:6,phase:0};
function tapBridge(board,now){
  if(bridge.brokenAt!==null)return;
  bridge.hits=now-bridge.lastTap<=1000?bridge.hits+1:1;
  bridge.lastTap=now;
  if(bridge.hits<4)return;
  bridge.hits=0;
  bridge.first=Math.max(2,Math.min(10,Number(board)));
  bridge.phase=touchTime/1000;
  bridge.brokenAt=now;
  // Reduced motion has no animation loop to redraw the bridge after its cooldown.
  if(islandMotion.matches)setTimeout(refreshIsland,bridgeRepairMs+16);
}
function touchWave(material,id){
  const touch=touches.get(material+':'+id);
  if(!touch)return 0;
  const t=(touchTime-touch.start)/900;
  return islandMotion.matches?.32:Math.sin(t*11)*Math.exp(-3.4*t)*(1-t);
}
islandPanel.addEventListener('click',event=>{
  if(event.button!==0||event.target.closest('button'))return;
  const r=islandCanvas.getBoundingClientRect();
  if(!r.width||!r.height)return;
  const x=(event.clientX-r.left)*islandCanvas.width/r.width;
  const y=(event.clientY-r.top)*islandCanvas.height/r.height;
  const hit=pickIsland?.(x,y);
  if(hit?.material==='bird'){
    const bird=hit.bird;
    bird.fall={start:performance.now(),vx:bird.vx,spin:bird.vx<0?-4:4};
    if(islandMotion.matches){refreshIsland();setTimeout(refreshIsland,10030);}
    return;
  }
  if(!hit||!['tree','flower','bridge','water','beacon'].includes(hit.material))return;
  const now=performance.now();
  if(hit.material==='bridge')tapBridge(hit.objectId,now);
  touches.set(hit.material+':'+hit.objectId,{start:now,x,y});
  if(islandMotion.matches){refreshIsland();setTimeout(refreshIsland,920);}
});

function paintLaunchIsland(){
  const preview=document.getElementById('launch-island');
  const surface=preview.getContext('2d');
  surface.clearRect(0,0,preview.width,preview.height);
  surface.drawImage(islandCanvas,32,20,480,320,0,0,480,320);
}
