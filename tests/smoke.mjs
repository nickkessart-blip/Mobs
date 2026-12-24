import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const root=process.cwd();
const port=4177;
const origin="http://127.0.0.1:"+port;
const output=path.join(os.tmpdir(),"ascension-smoke");
const server=spawn("python3",["-m","http.server",String(port),"--bind","127.0.0.1"],{cwd:root,stdio:"ignore"});
let browser;
const errors=[];
const external=[];
async function waitServer(){
  for(let i=0;i<50;i++){
    try{const response=await fetch(origin);if(response.ok)return;}catch{}
    await delay(100);
  }
  throw new Error("Static server did not start");
}
async function testContext(context,label){
  const page=await context.newPage();
  await page.addInitScript(()=>localStorage.setItem("ascension.save.v1",JSON.stringify({owned:["guard","archer","healer"],team:["guard","guard","not-a-real-hero"],meta:{},heroPerks:{}})));
  page.on("pageerror",error=>errors.push(label+" pageerror: "+error.message));
  page.on("console",message=>{if(message.type()==="error")errors.push(label+" console: "+message.text());});
  page.on("request",request=>{try{if(new URL(request.url()).origin!==origin)external.push(request.url());}catch{}});
  await page.goto(origin,{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__GAME_READY__===true,{timeout:10000});
  const activate=async locator=>{if(label==="mobile")await locator.tap();else await locator.click();};
  if(label==="mobile"){
    const rotate=await page.locator("#rotateNotice").evaluate(el=>getComputedStyle(el).display);
    if(rotate!=="none")throw new Error("Landscape device incorrectly shows portrait warning");
  }
  await activate(page.locator('[data-building="barracks"]').first());
  if(!(await page.locator(".drawer-head").innerText()).includes("КАЗАРМЫ"))throw new Error(label+" barracks submenu did not open");
  const teamSlots=await page.locator(".team-slots .team-slot").count();
  const teamCards=await page.locator(".hub-team-card").count();
  const rosterCount=await page.locator(".hero-card[data-hero-detail]").count();
  const teamKeys=await page.locator(".team-slots select").evaluateAll(nodes=>nodes.map(node=>node.value));
  if(teamSlots!==3||teamCards!==3||new Set(teamKeys).size!==3)throw new Error(label+" legacy save must migrate to exactly three unique heroes");
  if(rosterCount!==26)throw new Error(label+" barracks archive should expose 26 heroes, got "+rosterCount);
  await activate(page.locator('[data-hero-detail="guard"]').first());
  const dossier=await page.locator(".hero-detail").innerText();
  const dossierChecks={name:dossier.includes("Страж"),history:dossier.toUpperCase().includes("ИСТОРИЯ"),hp:dossier.includes("HP"),q:dossier.includes("Q"),w:dossier.includes("W")};
  if(Object.values(dossierChecks).some(ok=>!ok))throw new Error(label+" hero dossier check failed: "+JSON.stringify({dossierChecks,dossier}));
  await activate(page.locator('[data-action="back-to-roster"]'));
  await activate(page.locator('[data-hero-detail="viy"]'));
  const lockedDossier=await page.locator(".hero-detail").innerText();
  if(!lockedDossier.includes("Вий")||!lockedDossier.includes("каменный страж"))throw new Error(label+" locked hero should have its own dossier and lore");
  await activate(page.locator('[data-action="back-to-roster"]'));
  await activate(page.locator('[data-building="keep"]'));
  await activate(page.locator('[data-action="start-tutorial"]').first());
  await page.waitForFunction(()=>window.__GAME_STATS__?.scene==="arena",{timeout:15000});
  await delay(4200);
  const stats=await page.evaluate(()=>window.__GAME_STATS__);
  if(!stats||stats.wave<1)throw new Error(label+" arena did not spawn its first wave");
  if(stats.enemyHeroes!==3)throw new Error(label+" must spawn exactly three enemy heroes from the shared pool: "+JSON.stringify(stats));
  if(stats.bossVisible)throw new Error(label+" boss appeared before the enemy tower was destroyed");
  const visualState=await page.evaluate(()=>{
    const scene=window.AscensionApp.arenaScene;
    const heroes=scene.units.filter(u=>u.type==="hero");
    return {heroAtlas:scene.textures.exists("heroArtAtlas"),creepAtlas:scene.textures.exists("creepAtlas"),environmentAtlas:scene.textures.exists("environmentAtlas"),structureAtlas:scene.textures.exists("structureAtlas"),propsAtlas:scene.textures.exists("propsAtlas"),terrainAtlas:scene.textures.exists("terrainAtlas"),spriteCount:heroes.filter(u=>!!u.sprite).length,mappedHeroSprites:heroes.filter(u=>u.sprite&&(u.heroKey==="nav"?u.sprite.texture.key==="unitAtlas":u.sprite.texture.key==="heroArtAtlas")).length,heroCount:heroes.length,boss:!!scene.boss,enemyThrone:!!scene.enemyThrone,decorations:scene.decorationLayer?.list?.length||0};
  });
  if(!visualState.heroAtlas||!visualState.creepAtlas||!visualState.environmentAtlas||!visualState.structureAtlas||!visualState.propsAtlas||!visualState.terrainAtlas||visualState.spriteCount<6||visualState.mappedHeroSprites!==visualState.heroCount||visualState.decorations<18||visualState.boss||visualState.enemyThrone)throw new Error(label+" new art atlases or hidden-boss state invalid: "+JSON.stringify(visualState));
  const collisionCheck=await page.evaluate(()=>{
    const scene=window.AscensionApp.arenaScene;
    const heroes=scene.units.filter(u=>u.type==="hero"&&u.side==="L"&&u.alive!==false);
    if(heroes.length<2)return {error:"not enough allied heroes"};
    heroes[0].x=500;heroes[0].y=0;heroes[1].x=500;heroes[1].y=0;
    scene.resolveHeroCollisions();
    return {distance:Math.hypot(heroes[0].x-heroes[1].x,heroes[0].y-heroes[1].y)};
  });
  if(collisionCheck.error||collisionCheck.distance<35.9)throw new Error(label+" allied heroes overlap: "+JSON.stringify(collisionCheck));
  const cursorCheck=await page.evaluate(()=>{
    const scene=window.AscensionApp.arenaScene;
    const target=scene.units.find(u=>u.side==="R"&&u.type==="melee"&&u.alive!==false&&u.hp>0);
    if(!target)return {error:"no enemy creep to test cursor"};
    const point=scene.iso(target.x,target.y);
    scene.setPointer({x:point.x,y:point.y-34});
    scene.cursorClock=0;
    scene.pointerDown({x:point.x,y:point.y-34});
    scene.cursorClock=0;
    const before=target.hp;
    scene.updateCursor(1);
    const after=target.hp;
    scene.setPointer({x:-120,y:-120});
    scene.cursorStun=0.6;scene.drawZonesAndCursor();scene.cursorStun=0;
    return {before,after,target:scene.cursorTarget,pointerInside:scene.pointerInside,clamped:scene.pointerScreen,stunDrawn:true};
  });
  if(cursorCheck.error||cursorCheck.after>=cursorCheck.before||!cursorCheck.target)throw new Error(label+" cursor did not damage the selected enemy: "+JSON.stringify(cursorCheck));
  if(cursorCheck.pointerInside||cursorCheck.clamped.x!==0||cursorCheck.clamped.y!==0)throw new Error(label+" in-game cursor escaped the arena bounds: "+JSON.stringify(cursorCheck));
  const bossGate=await page.evaluate(()=>{
    const scene=window.AscensionApp.arenaScene;
    scene.wave=scene.waveLimit;
    if(scene.enemyTower){scene.enemyTower.alive=false;scene.enemyTower.hp=0;scene.enemyTower.g?.setVisible(false);}
    scene.units.filter(u=>u.side==="R"&&["hero","melee","ranged","fortified"].includes(u.type)).forEach(u=>{u.alive=false;u.hp=0;});
    scene.updateBoss(.1);
    return {boss:!!scene.boss&&scene.boss.alive!==false,tower:scene.enemyTower?.alive,remaining:scene.units.filter(u=>u.side==="R"&&u.type!=="boss"&&u.alive!==false&&u.hp>0).length};
  });
  if(!bossGate.boss||bossGate.tower||bossGate.remaining!==0)throw new Error(label+" boss gate did not unlock after tower, waves and enemy cleanup: "+JSON.stringify(bossGate));
  const canvas=page.locator("#game canvas:not(#miniMapCanvas)");
  if(await canvas.count()!==1)throw new Error(label+" Phaser canvas missing");
  const box=await canvas.boundingBox();
  if(!box||box.width<300||box.height<180)throw new Error(label+" canvas too small: "+JSON.stringify(box));
  if(label==="mobile"){
    const selector="#openShop";
    await page.evaluate(sel=>{
      const button=document.querySelector(sel);
      window.__shopTouchDebug={clicks:0,pointers:0,touches:0};
      button.addEventListener("click",()=>window.__shopTouchDebug.clicks++,true);
      button.addEventListener("pointerdown",()=>window.__shopTouchDebug.pointers++,true);
      button.addEventListener("touchstart",()=>window.__shopTouchDebug.touches++,true);
    },selector);
    const buttonBox=await page.locator(selector).boundingBox();
    if(!buttonBox)throw new Error("mobile shop button has no layout box");
    if(buttonBox.y+buttonBox.height>412)throw new Error("mobile shop button is below the viewport: "+JSON.stringify(buttonBox));
    const hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id||document.elementFromPoint(x,y)?.tagName,{x:buttonBox.x+buttonBox.width/2,y:buttonBox.y+buttonBox.height/2});
    if(hit!=="openShop")throw new Error("mobile shop button is covered by "+hit);
    await page.touchscreen.tap(Math.round(buttonBox.x+buttonBox.width/2),Math.round(buttonBox.y+buttonBox.height/2));
    await delay(250);
  }else{
    await page.locator("#openShop").click();
  }
  const shopHidden=await page.locator("#shopPanel").evaluate(el=>el.hidden);
  if(shopHidden){
    const debug=label==="mobile"?await page.evaluate(()=>{
      const b=document.querySelector("#openShop"),r=b.getBoundingClientRect();
      return {events:window.__shopTouchDebug,button:{x:r.x,y:r.y,w:r.width,h:r.height,display:getComputedStyle(b).display,visibility:getComputedStyle(b).visibility,pointerEvents:getComputedStyle(b).pointerEvents},arena:!!window.AscensionApp?.arenaScene,paused:window.AscensionApp?.arenaScene?.paused,resultHandled:window.AscensionApp?.resultHandled,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.id||document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.tagName};
    }):{};
    throw new Error(label+" shop did not open: "+JSON.stringify(debug));
  }
  const itemButton=page.locator('[data-item="blade"]');
  if(!(await itemButton.isEnabled()))throw new Error(label+" first tutorial item should be affordable");
  if(label==="mobile")await itemButton.tap();else await itemButton.click();
  const goldAfterPurchase=await page.evaluate(()=>window.AscensionApp.run.gold);
  if(goldAfterPurchase>=260)throw new Error(label+" manual item purchase did not spend gold");
  if(label==="mobile")await page.locator("#closeShop").tap();else await page.locator("#closeShop").click();

  // Exercise the stage transition contract without waiting for a full boss fight.
  await page.evaluate(()=>{
    const app=window.AscensionApp;
    app.tutorialActive=false;
    app.onArenaWin({stage:1,waves:3,boss:true});
  });
  const next=page.locator('[data-modal-action="continue-stage"]');
  if(label==="mobile")await next.tap();else await next.click();
  await page.waitForFunction(()=>window.__GAME_STATS__?.scene==="arena"&&window.__GAME_STATS__?.stage===2,{timeout:15000});
  for(const stage of [2,3,4]){
    await delay(4200);
    const current=await page.evaluate(()=>window.__GAME_STATS__);
    if(current.stage!==stage||current.wave<1)throw new Error(label+" stage "+stage+" did not initialize a fresh lane wave");
    if(await canvas.count()!==1)throw new Error(label+" canvas duplicated at stage "+stage);
    if(stage<4){
      await page.evaluate(stageNumber=>window.AscensionApp.onArenaWin({stage:stageNumber,waves:stageNumber+2,boss:true}),stage);
      const nextStage=page.locator('[data-modal-action="continue-stage"]');
      if(label==="mobile")await nextStage.tap();else await nextStage.click();
      await page.waitForFunction(stageNumber=>window.__GAME_STATS__?.scene==="arena"&&window.__GAME_STATS__?.stage===stageNumber+1,stage,{timeout:15000});
    }
  }
  await page.evaluate(()=>window.AscensionApp.onArenaWin({stage:4,waves:6,boss:true}));
  const prestigeModal=await page.locator("#arenaModal").innerText();
  if(!prestigeModal.includes("ПРЕСТИЖ ПРОЙДЕН"))throw new Error(label+" final prestige completion modal missing");
  if(label==="mobile"){
    const back=page.locator('[data-modal-action="back-hub"]');
    await back.tap();
  }else{
    await page.locator('[data-modal-action="back-hub"]').click();
  }
  await page.waitForFunction(()=>window.__GAME_STATS__?.scene==="hub"&&window.AscensionApp.save.prestiges===1,{timeout:10000});
  await page.screenshot({path:path.join(output,label+".png"),fullPage:true});
  await page.close();
}
try{
  await fs.mkdir(output,{recursive:true});
  await waitServer();
  browser=await chromium.launch({headless:true,args:["--disable-dev-shm-usage"]});
  await testContext(await browser.newContext({viewport:{width:1280,height:720}}),"desktop");
  await testContext(await browser.newContext({viewport:{width:915,height:412},deviceScaleFactor:1,isMobile:true,hasTouch:true}),"mobile");
  if(external.length)throw new Error("Unexpected external requests: "+external.join(", "));
  if(errors.length)throw new Error(errors.join("\n"));
  console.log("ASCENSION browser smoke: PASS — desktop, landscape touch, manual item purchase, all four stages, prestige completion, no console errors or external requests");
}catch(error){
  console.error(error);
  process.exitCode=1;
}finally{
  if(browser)await browser.close();
  server.kill();
}