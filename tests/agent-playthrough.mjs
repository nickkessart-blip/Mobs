import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import fs from "node:fs/promises";
import path from "node:path";
const root=process.cwd(),port=4178,origin="http://127.0.0.1:"+port,output="/tmp/ascension-agent-playthrough";
const server=spawn("python3",["-m","http.server",String(port),"--bind","127.0.0.1"],{cwd:root,stdio:"ignore"});
let browser;const errors=[],failed=[];
async function waitServer(){for(let i=0;i<60;i++){try{const r=await fetch(origin);if(r.ok)return;}catch{}await delay(100);}throw new Error("Agent playthrough: local server did not start");}
async function run(){
 await fs.mkdir(output,{recursive:true});await waitServer();browser=await chromium.launch({headless:true,args:["--disable-dev-shm-usage"]});
 const context=await browser.newContext({viewport:{width:1365,height:768},deviceScaleFactor:1}),page=await context.newPage();
 page.on("pageerror",error=>errors.push(error.message));page.on("console",message=>{if(message.type()==="error")errors.push(message.text());});
 page.on("requestfailed",request=>failed.push(request.url()+" · "+(request.failure()?.errorText||"failed")));
 page.on("request",request=>{if(new URL(request.url()).origin!==origin)failed.push("external request: "+request.url());});
 await page.goto(origin,{waitUntil:"domcontentloaded"});await page.waitForFunction(()=>window.__GAME_READY__===true,{timeout:15000});
 const hubArt=await page.locator(".hub-map").evaluate(el=>getComputedStyle(el).backgroundImage);
 if(!hubArt.includes("hub-village.webp"))throw new Error("New isometric hub background was not applied");
 await page.screenshot({path:path.join(output,"01-hub.png"),fullPage:true});
 await page.locator('[data-action="start-tutorial"]').first().click();
 await page.waitForFunction(()=>window.__GAME_STATS__?.scene==="arena"&&window.AscensionApp?.arenaScene,{timeout:15000});
 await page.waitForFunction(()=>window.__GAME_STATS__?.wave>=1,{timeout:15000});await delay(400);
 const audit=await page.evaluate(()=>{
  const scene=window.AscensionApp.arenaScene,canvas=document.querySelector("#game canvas:not(#miniMapCanvas)"),rect=canvas.getBoundingClientRect();
  const target=scene.units.find(u=>u.side==="R"&&u.type==="melee"&&u.alive!==false&&u.hp>0);
  if(!target)return {error:"enemy melee creep not found"};
  const p=scene.iso(target.x,target.y);
  return {id:target.id,x:rect.left+(p.x/scene.W)*rect.width,y:rect.top+((p.y-34)/scene.H)*rect.height,atlases:["heroArtAtlas","creepAtlas","environmentAtlas","structureAtlas"].every(k=>scene.textures.exists(k)),heroes:scene.units.filter(u=>u.type==="hero").map(u=>({key:u.heroKey,texture:u.sprite?.texture?.key})),decorations:scene.decorationLayer?.list?.length||0};
 });
 if(audit.error||!audit.atlases||audit.decorations<18)throw new Error("Arena art audit failed: "+JSON.stringify(audit));
 if(audit.heroes.length!==6||audit.heroes.some(h=>h.key==="nav"?h.texture!=="unitAtlas":h.texture!=="heroArtAtlas"))throw new Error("Hero sprites did not map to expected atlases: "+JSON.stringify(audit.heroes));
 await page.mouse.move(audit.x,audit.y);await page.mouse.click(audit.x,audit.y);
 await page.waitForFunction(id=>window.AscensionApp.arenaScene.cursorTarget===id,audit.id,{timeout:5000});
 await page.locator("#openShop").click();await page.waitForFunction(()=>!document.querySelector("#shopPanel").hidden,{timeout:5000});
 const before=await page.evaluate(()=>window.AscensionApp.run.gold),blade=page.locator('[data-item="blade"]');
 if(!(await blade.isEnabled()))throw new Error("Tutorial blade should be affordable");await blade.click();
 const bought=await page.evaluate(()=>{const app=window.AscensionApp,hero=app.arenaScene.units.find(u=>u.type==="hero"&&u.side==="L"&&u.heroKey==="guard");return {gold:app.run.gold,items:hero?.items||[]};});
 if(bought.gold>=before||!bought.items.includes("blade"))throw new Error("Shop purchase failed: "+JSON.stringify(bought));
 await page.locator("#closeShop").click();await page.locator("#pauseToggle").click();
 await page.waitForFunction(()=>!document.querySelector("#arenaModal").hidden,{timeout:5000});
 if(!(await page.locator("#arenaModal").innerText()).includes("ПАУЗА"))throw new Error("Pause modal did not open");
 await page.locator('[data-modal-action="resume"]').click();await page.waitForFunction(()=>window.AscensionApp.arenaScene?.paused===false,{timeout:5000});
 await page.keyboard.press("F3");const diag=await page.locator("#debugOverlay").innerText();
 if(!diag.includes("FPS")||!diag.includes("Units"))throw new Error("F3 diagnostics missing: "+diag);
 await page.screenshot({path:path.join(output,"02-arena.png"),fullPage:true});
 const audio=await page.evaluate(()=>window.__ASCENSION_AUDIO__||null);
 if(!audio?.unlocked||audio.scene!=="battle")throw new Error("Audio unlock or scene switch failed: "+JSON.stringify(audio));
 const pixels=await page.evaluate(()=>{const c=document.querySelector("#game canvas:not(#miniMapCanvas)");try{return c.toDataURL("image/png").length;}catch{return 0;}});
 if(pixels<10000)throw new Error("Arena canvas looks blank: "+pixels);
 if(errors.length)throw new Error("Browser errors: "+errors.join("\n"));if(failed.length)throw new Error("Failed or external requests: "+failed.join("\n"));
 console.log("ASCENSION agent playthrough: PASS — human input, target click, assets, decorations, item purchase, pause/resume, F3 diagnostics, audio unlock and rendered canvas.");console.log("Screenshots: "+output);
}
try{await run();}catch(error){console.error(error);process.exitCode=1;}finally{if(browser)await browser.close();server.kill();}
