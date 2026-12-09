(function(){
'use strict';
const api=window.__ALCOVE__;
if(!api)return;
const {camera,renderer,sign}=api;
const stage=document.getElementById('stage');
const ui=document.createElement('div');
ui.id='alcove-controls';
ui.innerHTML='<div class="alcove-top"><span>DINa &amp; ZULFAN</span><small>INTIMATE ALCOVE · 3D EXPERIENCE</small></div><div class="alcove-bottom"><button type="button" id="alcove-prev" aria-label="Adegan sebelumnya">←</button><div class="alcove-progress"><strong id="alcove-title">THE ALCOVE</strong><span id="alcove-caption">Sebuah ruang kecil, dirancang untuk momen yang besar.</span><div class="alcove-dots" id="alcove-dots"></div></div><button type="button" id="alcove-next" aria-label="Adegan berikutnya">→</button></div><div class="alcove-hint" id="alcove-hint">GESER UNTUK MENJELAJAH · KETUK PLAK UNTUK DETAIL</div><div class="alcove-detail" id="alcove-detail" hidden><button type="button" id="alcove-close" aria-label="Tutup">×</button><span>THE WEDDING OF</span><strong>Dina &amp; Zulfan</strong><small>14 AGUSTUS 2027 · SURABAYA</small></div>';
document.body.appendChild(ui);
const style=document.createElement('style');
style.textContent=`
#alcove-controls{position:fixed;inset:0;z-index:5;pointer-events:none;color:#f4eadb;font-family:Georgia,serif}
.alcove-top{position:absolute;top:24px;left:clamp(18px,5vw,64px);display:flex;flex-direction:column;gap:5px;letter-spacing:.2em;font-size:11px;text-shadow:0 2px 12px #160e09}
.alcove-top small{font:9px/1.4 system-ui,sans-serif;letter-spacing:.16em;color:#d2c0a7;opacity:.75}
.alcove-bottom{position:absolute;left:clamp(14px,4vw,54px);right:clamp(14px,4vw,54px);bottom:28px;display:flex;align-items:center;gap:18px}
.alcove-bottom button,.alcove-detail button{pointer-events:auto;border:1px solid #c9ad7c66;background:#21191499;color:#f3e5d0;width:42px;height:42px;border-radius:50%;font-size:20px;cursor:pointer;backdrop-filter:blur(10px)}
.alcove-progress{flex:1;display:flex;flex-direction:column;gap:5px;max-width:460px}
.alcove-progress strong{font-size:12px;letter-spacing:.2em;font-weight:400}
.alcove-progress span{font:11px/1.5 system-ui,sans-serif;color:#e0d2c0;opacity:.82}
.alcove-dots{display:flex;gap:6px;margin-top:7px}
.alcove-dots i{width:18px;height:2px;background:#e8d8c366;display:block;transition:width .3s,background .3s}
.alcove-dots i.active{width:34px;background:#d8b985}
.alcove-hint{position:absolute;right:clamp(18px,5vw,64px);bottom:43px;font:8px system-ui,sans-serif;letter-spacing:.15em;color:#e0d2c0a8}
.alcove-detail{pointer-events:auto;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);min-width:min(310px,84vw);padding:34px 28px;background:#eee4d4f2;color:#4c382a;text-align:center;box-shadow:0 24px 80px #100a07aa;display:flex;flex-direction:column;gap:12px}
.alcove-detail[hidden]{display:none}
.alcove-detail button{position:absolute;right:8px;top:8px;width:30px;height:30px;color:#4c382a;background:transparent;border:0}
.alcove-detail span,.alcove-detail small{font:9px system-ui,sans-serif;letter-spacing:.2em}
.alcove-detail strong{font:italic 34px Georgia,serif;font-weight:400}
@media(max-width:600px){.alcove-top{top:17px}.alcove-bottom{bottom:20px;gap:10px}.alcove-bottom button{width:38px;height:38px}.alcove-hint{display:none}.alcove-progress span{font-size:10px}}
@media(prefers-reduced-motion:reduce){.alcove-dots i{transition:none}}
`;
document.head.appendChild(style);
const scenes=[
{title:'THE ALCOVE',caption:'Sebuah ruang kecil, dirancang untuk momen yang besar.',p:[0,3.05,11.9],look:[0,2.55,-1.25],fov:37},
{title:'THE DRAPERY',caption:'Lapisan espresso, olive, dan ivory membingkai ruang dengan lembut.',p:[-3.8,3.1,7.0],look:[0,3.1,-1.8],fov:39},
{title:'THE BOTANICALS',caption:'Rangkaian bunga rendah yang tumbuh organik di sisi instalasi.',p:[3.1,2.15,5.0],look:[1.8,1.2,-.6],fov:43},
{title:'THE INVITATION',caption:'Nama dan tanggal menjadi pusat dari keseluruhan komposisi.',p:[0,3.0,4.7],look:[0,3.05,-2.0],fov:34}
];
let active=0,drag=null,manualUntil=0,detailOpen=false,autoAt=performance.now()+6500;
let currentAim=new THREE.Vector3(0,2.55,-1.25);
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const title=document.getElementById('alcove-title'),caption=document.getElementById('alcove-caption'),dots=document.getElementById('alcove-dots');
scenes.forEach((s,i)=>{const d=document.createElement('i');if(!i)d.className='active';dots.appendChild(d)});
function select(i){active=(i+scenes.length)%scenes.length;title.textContent=scenes[active].title;caption.textContent=scenes[active].caption;[...dots.children].forEach((d,j)=>d.classList.toggle('active',j===active));manualUntil=performance.now()+7000;autoAt=manualUntil+6500}
document.getElementById('alcove-prev').addEventListener('click',()=>select(active-1));
document.getElementById('alcove-next').addEventListener('click',()=>select(active+1));
document.getElementById('alcove-close').addEventListener('click',()=>{detailOpen=false;document.getElementById('alcove-detail').hidden=true});
const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'||e.pointerType==='touch'){drag={x:e.clientX,y:e.clientY,dx:0,dy:0,moved:0};renderer.domElement.setPointerCapture?.(e.pointerId);manualUntil=performance.now()+12000}});
renderer.domElement.addEventListener('pointermove',e=>{if(!drag)return;drag.dx+=(e.clientX-drag.x);drag.dy+=(e.clientY-drag.y);drag.moved+=Math.abs(e.clientX-drag.x)+Math.abs(e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY});
renderer.domElement.addEventListener('pointerup',e=>{
 if(!drag)return;
 const moved=drag.moved;
 if(moved<12){const r=renderer.domElement.getBoundingClientRect();ndc.set(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1);ray.setFromCamera(ndc,camera);if(ray.intersectObject(sign).length){detailOpen=true;document.getElementById('alcove-detail').hidden=false}}
 drag=null;
});
let yaw=0,pitch=0,last=performance.now();
function frame(now){
 const dt=Math.min(.05,(now-last)/1000);last=now;
 if(drag){yaw=Math.max(-.42,Math.min(.42,yaw-drag.dx*.0014));pitch=Math.max(-.16,Math.min(.16,pitch+drag.dy*.0008));drag.dx=0;drag.dy=0}
 else if(now>manualUntil){yaw*=Math.pow(.12,dt);pitch*=Math.pow(.12,dt)}
 if(now>=autoAt&&!drag&&!detailOpen){active=(active+1)%scenes.length;title.textContent=scenes[active].title;caption.textContent=scenes[active].caption;[...dots.children].forEach((d,j)=>d.classList.toggle('active',j===active));autoAt=now+6500;}
 const s=scenes[active];
 const target=new THREE.Vector3(...s.p),look=new THREE.Vector3(...s.look);
 const drift=(!reduced&&!drag&&!detailOpen)?Math.sin(now*.00022)*.025:0;
 target.x+=yaw*2.2;target.y+=pitch*1.6+drift;
 camera.position.lerp(target,1-Math.pow(.001,dt));
 const currentLook=new THREE.Vector3();camera.getWorldDirection(currentLook);
 const aim=look.clone().add(new THREE.Vector3(yaw*1.1,pitch*.7,0));
 currentAim.lerp(aim,1-Math.pow(.001,dt));camera.lookAt(currentAim);
 camera.fov+=(s.fov-camera.fov)*Math.min(1,dt*2.2);camera.updateProjectionMatrix();
 requestAnimationFrame(frame);
}
select(0);requestAnimationFrame(frame);
})();