const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
(async()=>{
 const out=path.join(__dirname,'screenshots');fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-webgl']});
 const errors=[];
 try{
  for(const [name,viewport] of [['production-mobile-390x844',{width:390,height:844}],['production-desktop-1440x900',{width:1440,height:900}]]){
   const page=await browser.newPage({viewport,deviceScaleFactor:1});
   page.on('pageerror',e=>errors.push(name+': '+e.message));
   page.on('console',m=>{if(m.type()==='error'&&!/favicon|ERR_BLOCKED_BY_CLIENT/.test(m.text()))errors.push(name+' console: '+m.text())});
   const response=await page.goto('http://127.0.0.1:4173/index.html?qa=alcove',{waitUntil:'domcontentloaded',timeout:30000});
   assert.ok(response&&response.ok(),name+': page did not load');
   await page.waitForFunction(()=>!!window.__ALCOVE_TEST__,null,{timeout:30000});
   await page.evaluate(()=>window.__ALCOVE_TEST__.setTime(61.0));
   await page.waitForTimeout(1200);
   const metrics=await page.evaluate(()=>{
    const canvas=document.getElementById('gl-canvas'),g=window.__ALCOVE_TEST__.group;
    const rect=canvas.getBoundingClientRect(),p=window.__ALCOVE_TEST__.plaque.getWorldPosition(new THREE.Vector3()).project(window.__cameraForTest||new THREE.PerspectiveCamera());
    return {canvas:!!canvas,width:canvas.width,height:canvas.height,alcoveVisible:g.visible,plaqueExists:!!window.__ALCOVE_TEST__.plaque,opacity:window.__ALCOVE_TEST__.plaque.material.opacity,bodyWidth:rect.width,bodyHeight:rect.height};
   });
   assert.ok(metrics.canvas&&metrics.width>0&&metrics.height>0,name+': WebGL canvas missing');
   assert.ok(metrics.alcoveVisible&&metrics.plaqueExists&&metrics.opacity>0.7,name+': alcove reveal/fade failed');
   await page.screenshot({path:path.join(out,name+'.png'),fullPage:true});
   await page.close();
  }
  assert.deepEqual(errors,[],errors.join('\n'));
 }finally{await browser.close()}
 console.log('Production alcove render passed at mobile and desktop viewports.');
})().catch(e=>{console.error(e);process.exit(1)});
