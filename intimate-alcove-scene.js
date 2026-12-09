(function(global){
'use strict';
function createIntimateAlcove(THREE,parent){
  const root=new THREE.Group();root.name='intimate-botanical-alcove';
  parent.add(root);
  const mat=(color,roughness=.94)=>new THREE.MeshStandardMaterial({color,roughness,metalness:0,side:THREE.DoubleSide});
  const espresso=mat(0x493328),olive=mat(0x59604a),ivory=mat(0xe7ddcc),lace=mat(0xf0e7d9),leafMat=mat(0x53634b,.86),leafLight=mat(0x78836a,.86),petal=mat(0xf4eee3,.7),petalWarm=mat(0xe7dac7,.74),gold=mat(0xb99a68,.58);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(10.8,8.2),mat(0x796856));
  floor.rotation.x=-Math.PI/2;floor.position.set(0,-3.79,-50.9);root.add(floor);
  function cloth(fn,material,nu=56,nv=34){
    const p=[],uv=[],idx=[];
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const q=fn(i/nu,j/nv);p.push(q.x,q.y,q.z);uv.push(i/nu,j/nv)}
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,c=a+nu+1,d=c+1;idx.push(a,c,b,b,c,d)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,material);mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);return mesh;
  }
  // Soft side returns frame the installation without closing the passage.
  for(const side of [-1,1]){
    cloth((u,v)=>{const pinch=Math.exp(-Math.pow((v-.48)/.14,2))*.42;const x=side*(3.9-u*1.15+pinch*.22*Math.sin(u*8));const y=-3.72+v*6.8;const z=-49.0-.42*Math.sin(u*Math.PI*8)+.08*Math.sin(v*5+u*7);return new THREE.Vector3(x,y,z)},olive,42,38);
    cloth((u,v)=>{const x=side*(3.25-u*.92+.035*Math.sin(u*28));const y=-3.72+v*6.6;const z=-48.78-.08*Math.cos(u*Math.PI*10)+.035*Math.sin(v*6+u*9);return new THREE.Vector3(x,y,z)},espresso,42,38);
  }
  // Layered overhead swags; irregular folds keep the silhouette intimate.
  function swag(material,x0,x1,top,sag,z,phase){
    return cloth((u,v)=>{const x=x0+(x1-x0)*u;const y=top-sag*Math.sin(Math.PI*u)+.06*Math.sin(u*Math.PI*5+phase)-v*(.32+.06*Math.sin(Math.PI*u));const zz=z-.075*Math.cos(u*Math.PI*12+phase)+v*.24;return new THREE.Vector3(x,y,zz)},material,64,18);
  }
  swag(olive,-3.05,3.05,3.45,.62,-49.1,.2);
  swag(espresso,-3.1,3.1,3.34,.7,-48.72,1.1);
  // Ivory gathered centre panel with a softly scalloped lower hem.
  cloth((u,v)=>{const x=-1.72+u*3.44+Math.sin(u*Math.PI*10)*.045;const hem=-3.35+.48*Math.pow(Math.abs(u-.5)*2,.82);const y=hem+v*(6.05-hem)+.035*(1-v)*Math.cos(u*Math.PI*10);const z=-53.62+.05*Math.cos(u*Math.PI*10)+.02*Math.sin(v*5+u*7);return new THREE.Vector3(x,y,z)},ivory,72,46);
  for(let i=0;i<=34;i++){const u=i/34,x=-1.48+i*(2.96/34),y=-3.35+.48*Math.pow(Math.abs(u-.5)*2,.82);const bead=new THREE.Mesh(new THREE.TorusGeometry(.036,.006,5,12),lace);bead.position.set(x,y,-53.55);root.add(bead)}
  // Slim plaque: readable at the camera's approach, never a giant monogram.
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=560;
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,768,560);ctx.textAlign='center';ctx.fillStyle='#71583f';ctx.font='26px Georgia';ctx.fillText('THE WEDDING OF',384,150);ctx.fillStyle='#4f3527';ctx.font='italic 70px Georgia';ctx.fillText('Dina & Zulfan',384,260);ctx.strokeStyle='#aa8d61';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(220,315);ctx.lineTo(548,315);ctx.stroke();ctx.fillStyle='#71583f';ctx.font='27px Georgia';ctx.fillText('14 AGUSTUS 2027',384,385);
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
  const plaque=new THREE.Mesh(new THREE.PlaneGeometry(2.5,1.82),new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide,depthWrite:false}));
  plaque.position.set(0,.2,-53.48);root.add(plaque);
  // Compact low botanical arrangements; keep the central type unobstructed.
  const sphere=new THREE.SphereGeometry(1,12,9);
  function leaf(parent,x,y,z,s,rot,material){const m=new THREE.Mesh(new THREE.SphereGeometry(1,10,8),material);m.position.set(x,y,z);m.scale.set(s*.24,s,.045);m.rotation.z=rot;parent.add(m);return m}
  function flower(x,y,z,s,material){
    const g=new THREE.Group();g.position.set(x,y,z);root.add(g);
    for(let i=0;i<7;i++){const a=i*Math.PI*2/7,p=new THREE.Mesh(sphere,material);p.position.set(Math.cos(a)*s*.32,Math.sin(a)*s*.32,0);p.scale.set(s*.28,s*.16,s*.08);p.rotation.z=a;g.add(p)}
    const c=new THREE.Mesh(new THREE.SphereGeometry(s*.12,10,8),gold);c.position.z=.025;g.add(c);
  }
  const botanical=[];
  for(const side of [-1,1]){
    const g=new THREE.Group();g.position.set(side*2.1,-3.72,-52.65);root.add(g);botanical.push(g);
    for(let i=0;i<9;i++){const t=i/8;leaf(g,side*(Math.sin(i*2.1)*(.15+t*.28)),.18+t*.86,.02, .19+(i%3)*.035,(i%2?1:-1)*(.5+(i%4)*.16),i%3===0?leafLight:leafMat)}
    flower(side*.35,1.08,-.04,.22,petal);flower(-side*.28,.78,-.02,.18,petalWarm);flower(side*.05,1.36,-.05,.16,petal);
  }
  const practicals=[];
  for(const side of [-1,1]){
    const x=side*2.55,z=-52.15;
    const base=new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,.22,16),gold);base.position.set(x,-3.60,z);root.add(base);
    const glow=new THREE.Mesh(new THREE.SphereGeometry(.045,10,8),new THREE.MeshBasicMaterial({color:0xffd59b}));glow.position.set(x,-3.43,z);root.add(glow);
    const light=new THREE.PointLight(0xffc987,1.1,2.4,2);light.position.set(x,-3.25,z);root.add(light);practicals.push(light);
  }
  root.position.z=0;
  root.userData.plaque=plaque;
  const opacityTargets=[];
  root.traverse(o=>{if(o.isMesh&&o.material){const mats=Array.isArray(o.material)?o.material:[o.material];mats.forEach(m=>{m.transparent=true;opacityTargets.push({m,base:m.opacity===undefined?1:m.opacity})})}});
  root.userData.setOpacity=value=>opacityTargets.forEach(({m,base})=>{m.opacity=base*value;m.needsUpdate=true});
  root.userData.setOpacity(0);
  root.userData.update=(time,reduced)=>{const a=reduced?0:Math.sin(time*.62)*.012;botanical.forEach((g,i)=>{g.rotation.z=(i?1:-1)*a});practicals.forEach((l,i)=>{l.intensity=reduced?1.05:1.05+Math.sin(time*1.3+i)*.08})};
  return root;
}
global.createIntimateAlcove=createIntimateAlcove;
})(window);