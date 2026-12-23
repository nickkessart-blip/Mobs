import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const root=process.cwd();
const port=4177;
const origin="http://127.0.0.1:"+port;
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
  page.on("pageerror",error=>errors.push(label+" pageerror: "+error.message));
  page.on("console",message=>{if(message.type()==="error")errors.push(label+" console: "+message.text());});
  page.on("request",request=>{try{if(new URL(request.url()).origin!==origin)external.push(request.url());}catch{}});
  await page.goto(origin,{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__GAME_READY__===true,{timeout:10000});
  if(label==="mobile"){
    const rotate=await page.locator("#rotateNotice").evaluate(el=>getComputedStyle(el).display);
    if(rotate!=="none")throw new Error("Landscape device incorrectly shows portrait warning");
  }
  await page.locator('[data-action="start-tutorial"]').click();
  await page.waitForFunction(()=>window.__GAME_STATS__?.scene==="arena",{timeout:15000});
  await delay(4200);
  const stats=await page.evaluate(()=>window.__GAME_STATS__);
  if(!stats||stats.wave<1)throw new Error(label+" arena did not spawn its first wave");
  const canvas=page.locator("#game canvas");
  if(await canvas.count()!==1)throw new Error(label+" Phaser canvas missing");
  const box=await canvas.boundingBox();
  if(!box||box.width<300||box.height<180)throw new Error(label+" canvas too small: "+JSON.stringify(box));
  if(label==="mobile"){
    await page.locator("#openShop").tap();
  }else{
    await page.locator("#openShop").click();
  }
  if(await page.locator("#shopPanel").evaluate(el=>el.hidden))throw new Error(label+" shop did not open");
  if(label==="mobile")await page.locator("#closeShop").tap();else await page.locator("#closeShop").click();
  if(label==="mobile"){
    const r=await canvas.boundingBox();
    await page.touchscreen.tap(Math.round(r.x+r.width*.5),Math.round(r.y+r.height*.5));
  }
  await page.screenshot({path:path.join(output,label+".png"),fullPage:true});
  await page.close();
}
try{
  const output=path.join(os.tmpdir(),"ascension-smoke");
  await fs.mkdir(output,{recursive:true});
  await waitServer();
  browser=await chromium.launch({headless:true,args:["--disable-dev-shm-usage"]});
  await testContext(await browser.newContext({viewport:{width:1280,height:720}}),"desktop");
  await testContext(await browser.newContext({viewport:{width:915,height:412},deviceScaleFactor:1,isMobile:true,hasTouch:true}),"mobile");
  if(external.length)throw new Error("Unexpected external requests: "+external.join(", "));
  if(errors.length)throw new Error(errors.join("\n"));
  console.log("ASCENSION browser smoke: PASS — desktop, landscape touch, first wave, shop, no console errors or external requests");
}catch(error){
  console.error(error);
  process.exitCode=1;
}finally{
  if(browser)await browser.close();
  server.kill();
}