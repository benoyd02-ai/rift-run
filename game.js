(() => {
  'use strict';
  const canvas = document.getElementById('arena');
  const ctx = canvas.getContext('2d');
  const map = document.getElementById('minimap');
  const mctx = map.getContext('2d');
  const ui = {
    overlay:document.getElementById('startOverlay'), end:document.getElementById('endOverlay'),
    start:document.getElementById('startButton'), again:document.getElementById('againButton'),
    health:document.getElementById('healthFill'), healthLabel:document.getElementById('healthLabel'),
    ammo:document.getElementById('ammoValue'), reserve:document.getElementById('reserveValue'),
    alive:document.getElementById('aliveValue'), kills:document.getElementById('killsValue'),
    zone:document.getElementById('zoneValue'), time:document.getElementById('timeValue'),
    best:document.getElementById('bestValue'), title:document.getElementById('endTitle'),
    kicker:document.getElementById('endKicker'), summary:document.getElementById('endSummary'),
    intelTitle:document.getElementById('intelTitle'), intelText:document.getElementById('intelText'),
    flash:document.getElementById('damageFlash'), sound:document.getElementById('soundButton'),
    hint:document.getElementById('crosshairHint')
  };
  const WORLD={w:1800,h:1300};
  const keys=new Set();
  const obstacles=[
    {x:250,y:210,w:180,h:100},{x:600,y:145,w:120,h:180},{x:1000,y:200,w:220,h:90},{x:1400,y:210,w:150,h:140},
    {x:300,y:540,w:130,h:210},{x:690,y:520,w:220,h:110},{x:1110,y:500,w:125,h:220},{x:1450,y:580,w:190,h:100},
    {x:190,y:930,w:220,h:95},{x:570,y:950,w:145,h:170},{x:950,y:910,w:210,h:110},{x:1320,y:940,w:130,h:180},{x:1550,y:1060,w:130,h:90}
  ];
  let seed=7097;
  const seeded=()=>{seed=(seed*48271)%2147483647;return seed/2147483647;};
  const trees=Array.from({length:92},()=>({x:60+seeded()*(WORLD.w-120),y:60+seeded()*(WORLD.h-120),r:10+seeded()*12,tint:Math.floor(seeded()*4)}));
  const rocks=Array.from({length:60},()=>({x:55+seeded()*(WORLD.w-110),y:55+seeded()*(WORLD.h-110),r:5+seeded()*9}));
  const grass=Array.from({length:290},()=>({x:seeded()*WORLD.w,y:seeded()*WORLD.h,h:4+seeded()*8,phase:seeded()*6.28}));
  const fog=Array.from({length:18},()=>({x:seeded()*WORLD.w,y:seeded()*WORLD.h,r:50+seeded()*100,phase:seeded()*6.28}));
  let game=null, last=0, soundOn=true, audio=null, best=Number(localStorage.getItem('riftrun-best')||0);
  const fmt=n=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(Math.floor(n%60)).padStart(2,'0')}`;
  ui.best.textContent=fmt(best);
  const rand=(a,b)=>a+Math.random()*(b-a);
  function tone(freq=260,dur=.045,type='sine',gain=.02){
    if(!soundOn)return;
    try{audio ||= new (window.AudioContext||window.webkitAudioContext)(); const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.value=freq;g.gain.value=gain;o.connect(g);g.connect(audio.destination);o.start();g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+dur);o.stop(audio.currentTime+dur);}catch{}
  }
  function circleRect(x,y,r,b){const nx=Math.max(b.x,Math.min(x,b.x+b.w)),ny=Math.max(b.y,Math.min(y,b.y+b.h));return (x-nx)**2+(y-ny)**2<r*r;}
  function blocked(x,y,r){return x<r||y<r||x>WORLD.w-r||y>WORLD.h-r||obstacles.some(b=>circleRect(x,y,r,b));}
  function moveEntity(e,dx,dy){if(!blocked(e.x+dx,e.y,e.r))e.x+=dx;if(!blocked(e.x,e.y+dy,e.r))e.y+=dy;}
  function newGame(){
    const player={x:900,y:650,r:12,hp:100,ammo:24,reserve:96,reload:0,shot:0,angle:0,inv:0};
    const bots=[];
    for(let i=0;i<10;i++){let a=i/10*Math.PI*2;let x=900+Math.cos(a)*rand(430,580),y=650+Math.sin(a)*rand(330,500);if(blocked(x,y,14)){x=rand(120,1680);y=rand(120,1180);}bots.push({x,y,r:12,hp:72,angle:rand(0,6.28),speed:rand(42,57),cool:rand(.2,1.8),wander:rand(0,1),alive:true,flash:0,id:i});}
    const crates=[];for(let i=0;i<9;i++){let x=rand(100,1700),y=rand(100,1200);if(!blocked(x,y,12))crates.push({x,y,type:i%3===0?'med':'ammo',taken:false});}
    game={player,bots,crates,bullets:[],particles:[],time:0,kills:0,active:true,zone:{x:900,y:650,r:630,min:90,shrinkAfter:22,shrinkDuration:145,damage:0},outside:0,lastIntel:0,cam:{x:0,y:0},won:false};
    ui.overlay.classList.add('hidden');ui.end.classList.add('hidden');ui.hint.textContent='CLICK TO FIRE';ui.hint.style.display='block';
    ui.intelTitle.textContent='ZONE UPDATE';ui.intelText.textContent='Stay sharp. The safe zone will begin closing soon.';updateUi();last=performance.now();requestAnimationFrame(loop);tone(440,.11,'triangle',.035);
  }
  function finish(win){if(!game||!game.active)return;game.active=false;game.won=win;ui.kicker.textContent=win?'EXTRACTION SECURED':'MATCH COMPLETE';ui.title.textContent=win?'Last one standing.':'Run ended.';ui.summary.textContent=`${game.kills} eliminations · ${fmt(game.time)} survived`;ui.end.classList.remove('hidden');ui.hint.style.display='none';tone(win?620:130,.35,'sawtooth',.03);if(game.time>best){best=game.time;localStorage.setItem('riftrun-best',best);ui.best.textContent=fmt(best);}}
  function updateUi(){if(!game)return;const p=game.player,z=game.zone;ui.health.style.width=Math.max(0,p.hp)+'%';ui.healthLabel.textContent=Math.ceil(Math.max(0,p.hp));ui.ammo.textContent=p.reload>0?'…':p.ammo;ui.reserve.textContent=p.reserve;ui.alive.textContent=game.bots.filter(b=>b.alive).length+1;ui.kills.textContent=game.kills;ui.time.textContent=fmt(game.time);let left=Math.max(0,z.shrinkAfter+z.shrinkDuration-game.time);ui.zone.textContent=game.time<z.shrinkAfter?fmt(z.shrinkAfter-game.time):fmt(left);}
  function burst(x,y,color,count=6,power=85){for(let i=0;i<count;i++){const a=rand(0,Math.PI*2),s=rand(power*.25,power);game.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:rand(.18,.48),max:.48,r:rand(1,3),color});}}
  function shoot(from,to,owner,damage,speed){const x=from.x+Math.cos(to)*16,y=from.y+Math.sin(to)*16;game.bullets.push({x,y,px:x,py:y,vx:Math.cos(to)*speed,vy:Math.sin(to)*speed,life:1.5,owner,damage});}
  function fire(){if(!game?.active)return;const p=game.player;if(p.reload>0||p.shot>0||p.ammo<=0)return;p.ammo--;p.shot=.17;shoot(p,p.angle,'player',36,630);burst(p.x+Math.cos(p.angle)*18,p.y+Math.sin(p.angle)*18,'#ffe790',3,42);tone(205,.055,'square',.023);updateUi();}
  function reload(){if(!game?.active)return;const p=game.player;if(p.reload>0||p.ammo>=24||p.reserve<=0)return;p.reload=1.15;tone(300,.07,'triangle',.017);}
  function pickup(){if(!game?.active)return;const p=game.player;const c=game.crates.find(v=>!v.taken&&Math.hypot(v.x-p.x,v.y-p.y)<38);if(!c){ui.intelTitle.textContent='NO SUPPLY IN REACH';ui.intelText.textContent='Move closer to a marked crate, then press E.';return;}c.taken=true;if(c.type==='med'){p.hp=Math.min(100,p.hp+35);ui.intelTitle.textContent='MED KIT SECURED';ui.intelText.textContent='Health restored by 35.';}else{p.reserve=Math.min(180,p.reserve+30);ui.intelTitle.textContent='AMMO SECURED';ui.intelText.textContent='Thirty rounds added to reserves.';}tone(680,.1,'triangle',.03);updateUi();}
  function update(dt){if(!game?.active)return;const p=game.player;game.time+=dt;const z=game.zone;
    const vx=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0),vy=(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0);if(vx||vy){const n=Math.hypot(vx,vy);moveEntity(p,vx/n*205*dt,vy/n*205*dt);}
    p.shot=Math.max(0,p.shot-dt);p.inv=Math.max(0,p.inv-dt);if(p.reload>0){p.reload-=dt;if(p.reload<=0){const count=Math.min(24-p.ammo,p.reserve);p.ammo+=count;p.reserve-=count;tone(520,.07,'triangle',.02);}}
    if(game.time>z.shrinkAfter){const progress=Math.min(1,(game.time-z.shrinkAfter)/z.shrinkDuration);z.r=630-(630-z.min)*progress;if(progress>.12&&game.time-game.lastIntel>30){game.lastIntel=game.time;ui.intelTitle.textContent='ZONE IS MOVING';ui.intelText.textContent='The boundary is closing. Rotate toward the bright circle.';}}
    const outside=Math.hypot(p.x-z.x,p.y-z.y)>z.r-p.r;if(outside){game.outside+=dt;z.damage+=dt;p.hp-=dt*7.8;if(z.damage>.38){z.damage=0;ui.flash.style.opacity='.7';setTimeout(()=>ui.flash.style.opacity='0',90);}}else game.outside=Math.max(0,game.outside-dt*1.6);
    for(const b of game.bots){if(!b.alive)continue;b.flash=Math.max(0,b.flash-dt);b.cool-=dt;b.wander-=dt;let dx=p.x-b.x,dy=p.y-b.y,d=Math.hypot(dx,dy);if(b.wander<=0){b.wander=rand(.45,1.5);b.angle+=rand(-1.6,1.6);}let mx=Math.cos(b.angle),my=Math.sin(b.angle);if(d<340){mx=dx/(d||1);my=dy/(d||1);b.angle=Math.atan2(dy,dx);}const zoneOut=Math.hypot(b.x-z.x,b.y-z.y)>z.r-18;if(zoneOut){mx=(z.x-b.x)/(Math.hypot(z.x-b.x,z.y-b.y)||1);my=(z.y-b.y)/(Math.hypot(z.x-b.x,z.y-b.y)||1);}moveEntity(b,mx*b.speed*dt,my*b.speed*dt);
      if(d<460&&b.cool<=0){shoot(b,Math.atan2(dy,dx)+rand(-.12,.12),'bot',rand(7,11),390);b.cool=rand(1.15,2.1);}
    }
    for(let i=game.bullets.length-1;i>=0;i--){const q=game.bullets[i];q.px=q.x;q.py=q.y;q.x+=q.vx*dt;q.y+=q.vy*dt;q.life-=dt;let hit=blocked(q.x,q.y,2);if(!hit&&q.owner==='player'){for(const b of game.bots){if(b.alive&&Math.hypot(b.x-q.x,b.y-q.y)<b.r+3){b.hp-=q.damage;b.flash=.11;burst(q.x,q.y,'#f4d7a2',5,72);hit=true;if(b.hp<=0){b.alive=false;game.kills++;burst(b.x,b.y,'#ff795e',10,105);tone(115,.12,'triangle',.025);}break;}}}else if(!hit&&q.owner==='bot'&&Math.hypot(p.x-q.x,p.y-q.y)<p.r+3){if(p.inv<=0){p.hp-=q.damage;p.inv=.09;burst(q.x,q.y,'#ff9679',5,70);ui.flash.style.opacity='.52';setTimeout(()=>ui.flash.style.opacity='0',80);}hit=true;}if(hit||q.life<=0)game.bullets.splice(i,1);}
    for(let i=game.particles.length-1;i>=0;i--){const a=game.particles[i];a.life-=dt;a.x+=a.vx*dt;a.y+=a.vy*dt;a.vx*=.94;a.vy*=.94;if(a.life<=0)game.particles.splice(i,1);}
    if(p.hp<=0||game.outside>9){finish(false);return;}if(game.bots.every(b=>!b.alive)){finish(true);return;}
    game.cam.x=Math.max(0,Math.min(WORLD.w-canvas.width,p.x-canvas.width/2));game.cam.y=Math.max(0,Math.min(WORLD.h-canvas.height,p.y-canvas.height/2));updateUi();
  }
  function drawFighter(x,y,angle,coat,trim,flash=false){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    ctx.fillStyle='#0c120e77';ctx.beginPath();ctx.ellipse(1,5,15,9,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#171d19';ctx.fillRect(-8,4,6,10);ctx.fillRect(3,4,6,10);
    ctx.fillStyle=flash?'#fff5cd':coat;ctx.beginPath();ctx.roundRect(-9,-8,18,19,5);ctx.fill();
    ctx.fillStyle=trim;ctx.fillRect(-8,-1,16,3);ctx.fillStyle='#171d19';ctx.fillRect(-12,-3,5,11);ctx.fillRect(8,-3,5,11);
    ctx.fillStyle=flash?'#fff5cd':'#d0ad83';ctx.beginPath();ctx.arc(0,-12,6.5,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=coat;ctx.beginPath();ctx.arc(0,-14,7,Math.PI,Math.PI*2);ctx.fill();ctx.fillRect(-7,-14,14,3);
    ctx.fillStyle='#202923';ctx.fillRect(4,-3,18,4);ctx.fillStyle=trim;ctx.fillRect(16,-4,7,2);
    ctx.restore();
  }
  function draw(){
    ctx.clearRect(0,0,1000,650);const c=game?.cam||{x:0,y:0};ctx.save();ctx.translate(-c.x,-c.y);
    ctx.fillStyle='#283629';ctx.fillRect(c.x,c.y,1000,650);
    // Soft, irregular ground patches give the forest floor depth without image assets.
    for(let i=0;i<54;i++){const x=((i*197+73)%WORLD.w),y=((i*311+91)%WORLD.h);if(x<c.x-60||x>c.x+1060||y<c.y-60||y>c.y+710)continue;ctx.fillStyle=i%3?'#34433255':'#18271c55';ctx.beginPath();ctx.ellipse(x,y,42+(i%5)*7,18+(i%4)*6,(i%7)*.4,0,Math.PI*2);ctx.fill();}
    // Pale dirt tracks and a winding stream cut across the map.
    ctx.lineCap='round';ctx.strokeStyle='#a2977252';ctx.lineWidth=32;ctx.beginPath();ctx.moveTo(90,790);ctx.bezierCurveTo(430,700,425,430,810,430);ctx.bezierCurveTo(1120,430,1130,760,1690,685);ctx.stroke();ctx.strokeStyle='#c0b18b33';ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle='#356b6380';ctx.beginPath();ctx.moveTo(1270,0);ctx.bezierCurveTo(1240,170,1380,240,1305,375);ctx.bezierCurveTo(1245,480,1370,580,1325,760);ctx.bezierCurveTo(1295,925,1420,1040,1370,1300);ctx.lineTo(1515,1300);ctx.bezierCurveTo(1550,1080,1430,950,1492,780);ctx.bezierCurveTo(1555,605,1425,485,1487,370);ctx.bezierCurveTo(1560,225,1405,150,1455,0);ctx.closePath();ctx.fill();
    ctx.strokeStyle='#9dc6a035';ctx.lineWidth=2;ctx.beginPath();for(let i=0;i<18;i++){const y=(i*83+(game?.time||0)*12)%WORLD.h,x=1360+Math.sin(i*2.1+(game?.time||0)*.2)*38;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();
    const now=game?.time||performance.now()/1000;
    for(const g of grass){if(g.x<c.x-10||g.x>c.x+1010||g.y<c.y-10||g.y>c.y+660)continue;const sway=Math.sin(now*1.2+g.phase)*2.5;ctx.strokeStyle=g.h>9?'#99aa6655':'#788b5555';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(g.x,g.y);ctx.quadraticCurveTo(g.x+sway,g.y-g.h*.55,g.x+sway*1.8,g.y-g.h);ctx.stroke();}
    for(const r of rocks){if(r.x<c.x-20||r.x>c.x+1020||r.y<c.y-20||r.y>c.y+670)continue;ctx.fillStyle='#11190f66';ctx.beginPath();ctx.ellipse(r.x+2,r.y+4,r.r*1.35,r.r*.72,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#737862';ctx.beginPath();ctx.ellipse(r.x,r.y,r.r,r.r*.7,-.25,0,Math.PI*2);ctx.fill();ctx.fillStyle='#a3a58a66';ctx.beginPath();ctx.ellipse(r.x-r.r*.25,r.y-r.r*.2,r.r*.42,r.r*.18,-.3,0,Math.PI*2);ctx.fill();}
    for(const t of trees){if(t.x<c.x-45||t.x>c.x+1045||t.y<c.y-45||t.y>c.y+695)continue;ctx.fillStyle='#10170d66';ctx.beginPath();ctx.ellipse(t.x+4,t.y+9,t.r*1.4,t.r*.8,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#604b35';ctx.fillRect(t.x-2,t.y-1,5,12);const colors=['#3f653d','#4c7141','#365c39','#587746'];ctx.fillStyle=colors[t.tint];ctx.beginPath();ctx.arc(t.x,t.y-5,t.r,0,Math.PI*2);ctx.fill();ctx.fillStyle='#89a36b55';ctx.beginPath();ctx.arc(t.x-t.r*.24,t.y-t.r*.48,t.r*.48,0,Math.PI*2);ctx.fill();}
    for(const b of obstacles){ctx.fillStyle='#11170f65';ctx.beginPath();ctx.roundRect(b.x+4,b.y+7,b.w,b.h,7);ctx.fill();ctx.fillStyle='#504d3d';ctx.beginPath();ctx.roundRect(b.x,b.y,b.w,b.h,6);ctx.fill();ctx.fillStyle='#686550';ctx.fillRect(b.x+6,b.y+7,b.w-12,7);ctx.fillStyle='#323b30';ctx.fillRect(b.x+8,b.y+20,b.w-16,b.h-28);ctx.strokeStyle='#899071';ctx.lineWidth=1;ctx.strokeRect(b.x+.5,b.y+.5,b.w-1,b.h-1);ctx.fillStyle='#a19b72';for(let x=b.x+15;x<b.x+b.w-12;x+=24){ctx.fillRect(x,b.y+10,3,3);}}
    for(const f of fog){if(f.x<c.x-f.r||f.x>c.x+1000+f.r||f.y<c.y-f.r||f.y>c.y+650+f.r)continue;const fx=f.x+Math.sin(now*.08+f.phase)*22,fy=f.y+Math.cos(now*.06+f.phase)*12;const grad=ctx.createRadialGradient(fx,fy,2,fx,fy,f.r);grad.addColorStop(0,'#c2d0bd0a');grad.addColorStop(1,'#c2d0bd00');ctx.fillStyle=grad;ctx.beginPath();ctx.arc(fx,fy,f.r,0,Math.PI*2);ctx.fill();}
    // Zone wash and softly glowing boundary.
    const z=game?.zone||{x:900,y:650,r:630};ctx.save();ctx.fillStyle='#a644353e';ctx.beginPath();ctx.rect(c.x,c.y,1000,650);ctx.arc(z.x,z.y,z.r,0,Math.PI*2,true);ctx.fill('evenodd');ctx.restore();ctx.shadowColor='#d1ff91';ctx.shadowBlur=12;ctx.strokeStyle='#d1ff91';ctx.lineWidth=2;ctx.setLineDash([10,8]);ctx.beginPath();ctx.arc(z.x,z.y,z.r,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.shadowBlur=0;
    if(game)for(const cr of game.crates){if(cr.taken)continue;ctx.fillStyle='#10170f66';ctx.beginPath();ctx.ellipse(cr.x,cr.y+11,13,6,0,0,Math.PI*2);ctx.fill();ctx.fillStyle=cr.type==='med'?'#d8ff78':'#8bdcf0';ctx.fillRect(cr.x-8,cr.y-8,16,16);ctx.strokeStyle='#162018';ctx.lineWidth=2;ctx.strokeRect(cr.x-8,cr.y-8,16,16);ctx.fillStyle='#142017';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText(cr.type==='med'?'+':'•',cr.x,cr.y+4);}
    if(game){
      for(const q of game.bullets){ctx.strokeStyle=q.owner==='player'?'#e8ffac':'#ff9b7b';ctx.lineWidth=2;ctx.globalAlpha=.75;ctx.beginPath();ctx.moveTo(q.px,q.py);ctx.lineTo(q.x,q.y);ctx.stroke();ctx.globalAlpha=1;ctx.fillStyle=q.owner==='player'?'#f4ffd2':'#ffc09e';ctx.beginPath();ctx.arc(q.x,q.y,2,0,Math.PI*2);ctx.fill();}
      for(const a of game.particles){ctx.globalAlpha=Math.max(0,a.life/a.max);ctx.fillStyle=a.color;ctx.beginPath();ctx.arc(a.x,a.y,a.r,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
      for(const b of game.bots){if(!b.alive)continue;drawFighter(b.x,b.y,b.angle,'#8b4a3b','#e9aa72',b.flash>0);ctx.fillStyle='#0c120e';ctx.fillRect(b.x-15,b.y-26,30,4);ctx.fillStyle='#ff9b7f';ctx.fillRect(b.x-15,b.y-26,30*Math.max(0,b.hp/72),4);}
      const p=game.player;drawFighter(p.x,p.y,p.angle,'#88a64b','#d2eb7b',p.inv>0);
    }
    ctx.restore();
    const vignette=ctx.createRadialGradient(500,325,210,500,325,590);vignette.addColorStop(0,'#03090400');vignette.addColorStop(1,'#0309048a');ctx.fillStyle=vignette;ctx.fillRect(0,0,1000,650);drawMap();
  }
  function drawMap(){mctx.clearRect(0,0,map.width,map.height);mctx.fillStyle='#18231a';mctx.fillRect(0,0,map.width,map.height);const sx=map.width/WORLD.w,sy=map.height/WORLD.h;mctx.strokeStyle='#ffffff0d';mctx.lineWidth=1;for(let i=1;i<6;i++){mctx.beginPath();mctx.moveTo(i*map.width/6,0);mctx.lineTo(i*map.width/6,map.height);mctx.stroke();}if(!game)return;const z=game.zone;mctx.strokeStyle='#c5f75d';mctx.lineWidth=1.2;mctx.beginPath();mctx.arc(z.x*sx,z.y*sy,z.r*sx,0,Math.PI*2);mctx.stroke();for(const b of game.bots){if(!b.alive)continue;mctx.fillStyle='#ff765e';mctx.beginPath();mctx.arc(b.x*sx,b.y*sy,2.1,0,Math.PI*2);mctx.fill();}mctx.fillStyle='#d9ff88';mctx.beginPath();mctx.arc(game.player.x*sx,game.player.y*sy,3.4,0,Math.PI*2);mctx.fill();}
  function loop(t){if(!game?.active)return;const dt=Math.min(.04,(t-last)/1000||0);last=t;update(dt);draw();if(game?.active)requestAnimationFrame(loop);}
  function aim(e){const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*canvas.width/r.width,y=(e.clientY-r.top)*canvas.height/r.height;const p=game?.player;if(p)game.player.angle=Math.atan2(y+game.cam.y-p.y,x+game.cam.x-p.x);}
  window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright',' '].includes(k))e.preventDefault();keys.add(k);if(k==='r')reload();if(k==='e')pickup();if(k===' '&&game?.active)fire();});window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('mousemove',aim);canvas.addEventListener('mousedown',e=>{aim(e);fire();});canvas.addEventListener('contextmenu',e=>e.preventDefault());
  ui.start.addEventListener('click',newGame);ui.again.addEventListener('click',newGame);ui.sound.addEventListener('click',()=>{soundOn=!soundOn;ui.sound.textContent=soundOn?'◖':'◗';ui.sound.style.color=soundOn?'var(--lime)':'#849084';});
  // Decorative menu arena; no external art or network assets required.
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2;const b={x:500+Math.cos(a)*rand(170,330),y:325+Math.sin(a)*rand(115,215),r:9,hp:70,alive:true};}
  draw();
})();
