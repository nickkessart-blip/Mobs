import {CONFIG as C} from "./config.js";
import {chooseTarget,shouldRetreat,getWaveComposition,cursorDamage,canFarmNeutral,limitCursorDpsDamage,nearestByDistance} from "./rules.js";
import {playTone,playSfx} from "./audio.js";
import {heroArtFrame} from "./art.js";

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const alive=u=>u && u.alive!==false && u.hp>0;
const SIDE_DIR={L:1,R:-1};
const stageNames=["Забытый тракт","Болотная гряда","Каменный круг","Чертоги Нави"];
const colors={L:0x83a96e,R:0xb65f55,neutral:0x9b865d,gold:0xe4c66e,blue:0x8eb8d9};

export class ArenaScene extends Phaser.Scene{
  constructor(){super({key:"ArenaScene"});this.units=[];this.effects=[];this.zones=[];this.sparks=[];this.wave=0;this.nextWave=0;this.enemyHeroesSpawned=false;this.aiClock=0;this.towerClock=0;this.hudClock=0;this.bossClock=0;this.cursorClock=0;this.cursorBossHits=[];this.cleanupClock=2;this.pointerWorld={x:500,y:0};this.cursorTarget=null;this.cursorLock=0;this.cursorStun=0;this.paused=false;this.speed=1;this.finished=false;}
  init(data={}){
    this.session=data.session||window.__ASCENSION_SESSION__||{};
    this.units=[];this.effects=[];this.zones=[];this.sparks=[];
    this.wave=0;this.nextWave=0;this.enemyHeroesSpawned=false;
    this.aiClock=0;this.towerClock=0;this.hudClock=0;this.bossClock=0;this.cursorClock=0;
    this.cursorBossHits=[];this.cleanupClock=2;this.pointerWorld={x:500,y:0};
    this.cursorTarget=null;this.cursorLock=0;this.cursorStun=0;
    this.paused=false;this.speed=1;this.finished=false;this.elapsed=0;this.playerKills=0;this.enemyKills=0;this._id=0;this.boss=null;
  }
  preload(){
    this.load.spritesheet("unitAtlas","./assets/unit-atlas.svg",{frameWidth:80,frameHeight:80});
    this.load.spritesheet("heroArtAtlas","./assets/art-atlas.webp",{frameWidth:48,frameHeight:48});
    this.load.image("creepAtlasSource","./assets/creeps/creeps-atlas.webp");
    this.load.image("environmentAtlasSource","./assets/environment/environment-atlas.webp");
    this.load.image("structureAtlasSource","./assets/structures/structures-atlas.webp");
    this.load.image("propsAtlasSource","./assets/props/props-atlas.webp");
    this.load.image("terrainAtlasSource","./assets/tiles/terrain-atlas.webp");
    this.load.image("arenaMap","./assets/arena-map.svg");
  }
  create(){
    this.parent=document.getElementById("game");
    this.W=this.scale.gameSize.width||1280;this.H=this.scale.gameSize.height||720;
    this.prepareSpriteAtlas("creepAtlasSource","creepAtlas",96,128,8,4);
    this.prepareSpriteAtlas("environmentAtlasSource","environmentAtlas",128,128,4,4);
    this.prepareSpriteAtlas("structureAtlasSource","structureAtlas",160,160,6,3);
    this.prepareSpriteAtlas("propsAtlasSource","propsAtlas",128,128,6,5);
    this.prepareSpriteAtlas("terrainAtlasSource","terrainAtlas",128,96,4,4);
    this.world=this.add.container(0,0);
    const terrainScale=Math.max(this.W/1280,this.H/720);
    this.terrain=this.add.image(this.W/2,this.H/2,"arenaMap").setDisplaySize(1280*terrainScale,720*terrainScale);
    this.world.add(this.terrain);
    this.bg=this.add.graphics();this.world.add(this.bg);this.drawMap();
    this.decorationLayer=this.add.container(0,0);this.world.add(this.decorationLayer);this.drawEnvironment();
    this.unitLayer=this.add.container(0,0);this.fxLayer=this.add.container(0,0);
    this.overlay=this.add.graphics().setDepth(210);
    this.camera=this.cameras.main;this.camera.setBackgroundColor("#0d160f");
    this.spawnBases();this.spawnHeroes();this.spawnCamps();this.spawnEnemyHeroes();
    this.waveLimit=C.PROGRESSION.wavesPerStage[(this.session.stage||1)-1]||3;
    this.waveOffset=this.session.waveOffset||0;
    this.nextWave=3;
    this.pointerInside=false;this.pointerScreen={x:this.W/2,y:this.H/2};this.pointerLocked=false;
    this.pointerLockHandler=()=>{
      this.pointerLocked=document.pointerLockElement===this.game.canvas;
      if(this.pointerLocked){this.pointerInside=true;this.pointerScreen=this.pointerScreen||{x:this.W/2,y:this.H/2};this.pointerWorld=this.pointerToWorld(this.pointerScreen);}
      const button=document.getElementById("cursorLockToggle");
      if(button)button.textContent=this.pointerLocked?"Отпустить мышь":"Захватить мышь";
      if(!this.pointerLocked){this.pointerInside=false;this.cursorLock=0;this.cursorTarget=null;}
    };
    document.addEventListener("pointerlockchange",this.pointerLockHandler);
    this.events.once("shutdown",()=>{document.removeEventListener("pointerlockchange",this.pointerLockHandler);if(this.input?.mouse?.locked)this.input.mouse.releasePointerLock();});
    this.input.on("pointermove",p=>this.setPointer(p));
    this.input.on("pointerdown",p=>this.pointerDown(p));
    this.input.on("gameout",()=>{const p=this.input.activePointer;if(p?.pointerType!=="touch"){this.pointerInside=false;this.cursorLock=0;this.cursorTarget=null;}});
    this.input.mouse.disableContextMenu();
    this.resizeHandler=()=>this.resizeCanvas();this.scale.on("resize",this.resizeHandler);
    this.events.once("shutdown",()=>this.scale.off("resize",this.resizeHandler));
    this.resizeCanvas();
    this.publishStats();
    if(window.AscensionApp?.onArenaReady) window.AscensionApp.onArenaReady(this);
  }
  resizeCanvas(){
    const canvas=this.game.canvas; if(!canvas)return;
    canvas.style.width="100%";canvas.style.height="100%";canvas.style.objectFit="contain";
  }
  iso(x,y,z=0){return {x:this.W/2+(x-500)*0.76+y*0.36,y:this.H*.46+(x-500)*0.28+y*0.42-z};}
  drawMap(){
    const g=this.bg;g.clear();
    // The terrain texture carries the lane, forests, fences and tower pads.
    // These lightweight accents remain decorative and never participate in collision.
    for(let x=45;x<960;x+=58){
      const p=this.iso(x,Math.sin(x*.04)*16);
      g.fillStyle(x%3===0?0xc1aa7a:0x6a5941,.22);
      g.fillRect(p.x-3,p.y-2,7,3);
    }
    C.ARENA.campPositions.forEach((v)=>{
      const p=this.iso(v.x,v.y);
      g.fillStyle(0x766344,.58);g.fillCircle(p.x,p.y,17);
      g.lineStyle(2,0xe3c16c,.65);g.strokeCircle(p.x,p.y,19);
      g.fillStyle(0xc5ac78,.5);g.fillRect(p.x-6,p.y-2,12,4);
    });
    for(let i=0;i<7;i++){
      const p=this.iso(95+i*145,(i%2?70:-70));
      g.fillStyle(0xa6c48a,.06);g.fillCircle(p.x,p.y,26);
    }
  }
  addUnit(data){
    const u={id:"u"+(this._id=(this._id||0)+1),alive:true,attackTimer:0,thinkTimer:0,abilityQ:2,abilityW:4,regen:0,shield:0,shieldTimer:0,retreat:false,targetId:null,bless:0,stun:0,respawn:0,items:[], ...data};
    this.units.push(u);u.g=this.add.graphics();this.unitLayer.add(u.g);
    const art=this.unitArt(u);
    if(art&&this.textures.exists(art.texture)){u.sprite=this.add.image(0,0,art.texture,art.frame).setOrigin(.5,.92);this.unitLayer.add(u.sprite);}
    return u;
  }
  unitArt(u){
    if(u.type==="hero"){
      const frame=heroArtFrame(u.heroKey);
      if(frame>=0)return {texture:"heroArtAtlas",frame};
      const legacy=Math.max(0,C.HEROES.findIndex(hero=>hero.key===u.heroKey));
      return {texture:"unitAtlas",frame:Math.min(25,legacy)};
    }
    if(u.type==="melee")return {texture:"creepAtlas",frame:1};
    if(u.type==="ranged")return {texture:"creepAtlas",frame:5};
    if(u.type==="fortified")return {texture:"creepAtlas",frame:14};
    if(u.type==="neutral")return {texture:"creepAtlas",frame:u.campIndex%2===0?22:25};
    if(u.type==="boss")return {texture:"creepAtlas",frame:24};
    if(u.type==="tower")return {texture:"structureAtlas",frame:u.side==="L"?0:1};
    if(u.type==="throne")return {texture:"structureAtlas",frame:2};
    return null;
  }
  prepareSpriteAtlas(sourceKey,textureKey,frameWidth,frameHeight,columns,rows){
    // Scene restarts reuse textures already registered in Phaser's global TextureManager.
    if(this.textures.exists(textureKey)){
      if(this.textures.exists(sourceKey))this.textures.remove(sourceKey);
      return true;
    }
    const sourceTexture=this.textures.get(sourceKey);
    const source=sourceTexture?.getSourceImage?.()||sourceTexture?.source?.[0]?.image;
    if(!source)return false;
    try{
      const width=source.width,height=source.height;
      if(width<frameWidth*columns||height<frameHeight*rows)throw new Error("Sprite sheet dimensions do not match frame grid: "+textureKey);
      const canvas=document.createElement("canvas");
      canvas.width=width;canvas.height=height;
      const context=canvas.getContext("2d",{willReadFrequently:true});
      if(!context)throw new Error("2D canvas is unavailable");
      context.drawImage(source,0,0);
      const image=context.getImageData(0,0,width,height),data=image.data;
      const framePixels=frameWidth*frameHeight,borderSize=Math.max(4,Math.min(8,Math.floor(Math.min(frameWidth,frameHeight)/12)));
      const median=values=>{
        if(!values.length)return 0;
        values.sort((a,b)=>a-b);
        return values[(values.length/2)|0];
      };
      for(let frame=0;frame<columns*rows;frame++){
        const frameX=(frame%columns)*frameWidth,frameY=Math.floor(frame/columns)*frameHeight;
        const sampleR=[],sampleG=[],sampleB=[];
        for(let y=0;y<frameHeight;y++){
          for(let x=0;x<frameWidth;x++){
            if(x>=borderSize&&x<frameWidth-borderSize&&y>=borderSize&&y<frameHeight-borderSize)continue;
            const p=((frameY+y)*width+frameX+x)*4;
            if(data[p+3]>35&&(data[p]+data[p+1]+data[p+2])/3<68){
              sampleR.push(data[p]);sampleG.push(data[p+1]);sampleB.push(data[p+2]);
            }
          }
        }
        if(sampleR.length<8)continue;
        const bgR=median(sampleR),bgG=median(sampleG),bgB=median(sampleB);
        const background=new Uint8Array(framePixels),visited=new Uint8Array(framePixels),queue=new Int32Array(framePixels);
        for(let y=0;y<frameHeight;y++){
          for(let x=0;x<frameWidth;x++){
            const local=y*frameWidth+x,p=((frameY+y)*width+frameX+x)*4;
            const delta=Math.max(Math.abs(data[p]-bgR),Math.abs(data[p+1]-bgG),Math.abs(data[p+2]-bgB));
            if(data[p+3]>5&&delta<=10&&(data[p]+data[p+1]+data[p+2])/3<66)background[local]=1;
          }
        }
        let tail=0;
        const seed=index=>{
          if(index>=0&&index<framePixels&&background[index]&&!visited[index]){
            visited[index]=1;queue[tail++]=index;
          }
        };
        for(let y=0;y<frameHeight;y++){
          for(let x=0;x<frameWidth;x++){
            if(x<borderSize||x>=frameWidth-borderSize||y<borderSize||y>=frameHeight-borderSize)seed(y*frameWidth+x);
          }
        }
        for(let q=0;q<tail;q++){
          const index=queue[q],x=index%frameWidth,y=(index/frameWidth)|0;
          if(x>0)seed(index-1);
          if(x<frameWidth-1)seed(index+1);
          if(y>0)seed(index-frameWidth);
          if(y<frameHeight-1)seed(index+frameWidth);
        }
        for(let q=0;q<tail;q++){
          const index=queue[q],x=index%frameWidth,y=(index/frameWidth)|0;
          data[((frameY+y)*width+frameX+x)*4+3]=0;
          // Remove the near-black edge fringe while preserving colored sprite outlines.
          if(x>0&&x<frameWidth-1&&y>0&&y<frameHeight-1){
            const neighbours=[index-1,index+1,index-frameWidth,index+frameWidth];
            for(const near of neighbours){
              const np=((frameY+Math.floor(near/frameWidth))*width+frameX+(near%frameWidth))*4;
              if(data[np+3]>0){
                const nd=Math.max(Math.abs(data[np]-bgR),Math.abs(data[np+1]-bgG),Math.abs(data[np+2]-bgB));
                if(nd<=17&&(data[np]+data[np+1]+data[np+2])/3<78)data[np+3]=Math.min(data[np+3],96);
              }
            }
          }
        }
      }
      context.putImageData(image,0,0);
      const texture=this.textures.addSpriteSheet(textureKey,canvas,{frameWidth,frameHeight});
      if(!texture)throw new Error("Phaser could not register cleaned atlas: "+textureKey);
      this.textures.remove(sourceKey);
      return true;
    }catch(error){
      console.warn("ASCENSION: sprite matte cleanup skipped for "+textureKey,error);
      try{
        const fallback=this.textures.addSpriteSheet(textureKey,source,{frameWidth,frameHeight});
        return !!fallback;
      }catch(fallbackError){
        console.error("ASCENSION: sprite atlas fallback failed for "+textureKey,fallbackError);
        return false;
      }
    }
  }
  drawEnvironment(){
    const add=(texture,frame,x,y,width,height,depthOffset=0)=>{
      if(!this.textures.exists(texture))return;
      const p=this.iso(x,y),sprite=this.add.image(p.x,p.y,texture,frame)
        .setOrigin(.5,.92).setDisplaySize(width,height).setDepth(p.y+depthOffset);
      this.decorationLayer.add(sprite);
    };
    // Broken ground tiles are transparent isometric diamonds after the atlas matte is removed.
    const tiles=[
      [0,64,-190],[1,280,-190],[0,500,-190],[1,720,-190],[0,940,-186],
      [1,140,188],[0,370,188],[1,610,188],[0,850,184]
    ];
    tiles.forEach(([frame,x,y])=>{
      if(!this.textures.exists("terrainAtlas"))return;
      const p=this.iso(x,y),tile=this.add.image(p.x,p.y,"terrainAtlas",frame)
        .setOrigin(.5,.5).setDisplaySize(128,96).setDepth(p.y-12);
      this.decorationLayer.add(tile);
    });
    // Pixel pines replace the old vector triangles from arena-map.svg.
    const treeRows=[
      [0,40,-480,100,122],[1,180,-480,82,102],[0,320,-480,100,122],
      [2,460,-480,86,108],[0,600,-480,100,122],[1,740,-480,82,102],
      [0,880,-480,100,122],[2,1020,-480,86,108],[0,1160,-480,100,122],
      [1,0,480,82,102],[0,145,480,100,122],[2,290,480,86,108],
      [0,435,480,100,122],[1,580,480,82,102],[0,725,480,100,122],
      [2,870,480,86,108],[0,1015,480,100,122]
    ];
    treeRows.forEach(([frame,x,y,w,h])=>add("environmentAtlas",frame,x,y,w,h));
    // Jungle props remain decorative and do not enter collision or unit systems.
    [
      [14,330,-235,96,72],[14,690,235,96,72],
      [4,185,-260,66,54],[4,560,260,66,54],
      [9,305,245,72,70],[10,795,-245,58,78],
      [11,515,-240,48,82],[12,840,245,82,90],
      [8,950,-240,96,72],[6,410,240,92,54]
    ].forEach(([frame,x,y,w,h])=>add("environmentAtlas",frame,x,y,w,h));
    [
      [2,150,-300,94,116],[3,365,-300,82,110],[2,625,-300,94,116],
      [5,885,-295,86,106],[6,65,295,78,62],[8,280,295,82,68],
      [9,490,295,74,62],[17,740,295,88,58],[11,950,292,78,68],
      [18,210,-295,70,44],[20,785,295,68,46]
    ].forEach(([frame,x,y,w,h])=>add("propsAtlas",frame,x,y,w,h));
  }
  spawnBases(){
    const stage=this.session.stage||1,meta=this.session.meta||{};
    const hpMult=1+(meta.towerHealth||0)*0.05;
    this.playerThrone=this.addUnit({side:"L",type:"throne",x:28,y:0,hp:Math.round(C.PROGRESSION.throneHp[stage-1]*hpMult),maxHp:Math.round(C.PROGRESSION.throneHp[stage-1]*hpMult),damage:0,range:0,radius:28,team:"player",label:"Трон"});
    this.playerTower=this.addUnit({side:"L",type:"tower",x:100,y:0,hp:Math.round(C.PROGRESSION.towerHp[stage-1]*hpMult),maxHp:Math.round(C.PROGRESSION.towerHp[stage-1]*hpMult),damage:C.ARENA.towerDamage,range:C.ARENA.towerRange,radius:22,team:"player",attackCd:C.ARENA.towerCd,label:"Башня"});
    this.enemyTower=this.addUnit({side:"R",type:"tower",x:900,y:0,hp:C.PROGRESSION.towerHp[stage-1],maxHp:C.PROGRESSION.towerHp[stage-1],damage:C.ARENA.towerDamage,range:C.ARENA.towerRange,radius:22,team:"enemy",attackCd:C.ARENA.towerCd,label:"Вражеская башня"});
    // The enemy throne and boss stay completely hidden until the first tower is destroyed.
    this.enemyThrone=null;this.boss=null;
  }
  spawnHeroes(){
    const team=this.session.team||["guard","archer","healer"],side="L";
    const synergies=C.SYNERGIES.filter(s=>s.heroes.every(key=>team.includes(key)));
    team.slice(0,3).forEach((key,i)=>{
      const def=this.getDefinition(key),p=this.getStats(def);
      for(const synergy of synergies){
        if(!synergy.heroes.includes(key))continue;
        if(synergy.type==="hp"){p.hp=Math.round(p.hp*(1+synergy.value));p.maxHp=p.hp;}
        if(synergy.type==="speed")p.attackCd/=1+synergy.value;
        if(synergy.type==="aoe")p.aoePower=1+synergy.value;
      }
      const h=this.addUnit({...p,side,type:"hero",heroKey:key,role:def.role,x:145+i*34,y:(i-1)*25,team:"player",label:def.name,regen:2.2,range:p.range,attackCd:p.attackCd});
      h.abilities={q:def.q,w:def.w};h.aiThink=0;
      for(const itemKey of (this.session.heroItems?.[key]||[])){
        const item=C.ITEMS.find(x=>x.key===itemKey);if(item)this.applyItemToHero(h,item,false);
      }
    });
  }
  getDefinition(key){return C.HEROES.find(h=>h.key===key)||C.HEROES[0];}
  getStats(def,player=true){
    const role=C.ROLE_STATS[def.role]||C.ROLE_STATS.fighter;
    const fallback=def.rarity==="free"?def:role;
    const meta=player?(this.session.meta||{}):{};
    const personal=player?(this.session.heroPerks?.[def.key]||0)*.05:0;
    const enemyScale=player?1:1+((this.session.stage||1)-1)*.12;
    const hpFactor=(1+(meta.heroHealth||0)*.04+(def.role==="tank"?(meta.tankRole||0)*.03:0))*(1+personal)*enemyScale;
    const damageFactor=(1+(meta.heroDamage||0)*.03+(def.role==="carry"?(meta.carryRole||0)*.03:0))*(1+personal)*enemyScale;
    return {role:def.role,hp:Math.round(fallback.hp*hpFactor),maxHp:Math.round(fallback.hp*hpFactor),damage:fallback.damage*damageFactor,range:fallback.range,speed:fallback.speed,attackCd:fallback.attackCd,color:Phaser.Display.Color.HexStringToColor(def.color).color,healPower:1+(def.role==="support"?(meta.supportRole||0)*.03:0),itemDefense:def.role==="tank"?(meta.tankRole||0)*.03:0};
  }
  spawnEnemyHeroes(){
    if(this.enemyHeroesSpawned)return;
    this.enemyHeroesSpawned=true;
    const allied=new Set(this.session.team||[]);
    const pool=C.HEROES.filter(hero=>!allied.has(hero.key));
    for(let i=pool.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [pool[i],pool[j]]=[pool[j],pool[i]];
    }
    const keys=pool.slice(0,3).map(hero=>hero.key);
    keys.forEach((key,i)=>{
      const def=this.getDefinition(key),p=this.getStats(def,false);
      const h=this.addUnit({...p,side:"R",type:"hero",heroKey:key,role:def.role,x:855-i*24,y:(i-1)*23,team:"enemy",label:def.name,regen:1.4});
      h.abilities={q:def.q,w:def.w};
    });
  }
  spawnCamps(){
    C.ARENA.campPositions.forEach((pos,i)=>{
      const camp=this.addUnit({side:"N",type:"camp",x:pos.x,y:pos.y,hp:1,maxHp:1,damage:0,range:0,radius:20,label:"Лесной лагерь "+(i+1),campIndex:i});
      camp.g.setVisible(false);
      for(let n=0;n<C.ARENA.campGuardCount;n++){
        const guard=this.addUnit({side:"N",type:"neutral",x:pos.x+(n?18:-18),y:pos.y+(n?12:-12),hp:C.ARENA.campGuardHp,maxHp:C.ARENA.campGuardHp,damage:C.ARENA.campGuardDamage,range:C.ARENA.campGuardRange,speed:C.ARENA.campGuardSpeed,attackCd:C.ARENA.campGuardCd,radius:12,team:"neutral",campIndex:i,label:"Болотный страж"});
        guard.anchor={x:pos.x,y:pos.y};guard.awake=false;
      }
    });
  }
  spawnWave(){
    if(this.wave>=this.waveLimit||this.finished)return;
    this.wave++;const comp=getWaveComposition(this.waveOffset+this.wave);
    for(const side of ["L","R"]){
      const x=side==="L"?115:885;
      for(let i=0;i<comp.melee;i++)this.spawnMinion(side,"melee",x+(side==="L"?-i*15:i*15),(-1+i)*18);
      for(let i=0;i<comp.ranged;i++)this.spawnMinion(side,"ranged",x+(side==="L"?-45:45),8);
      if(comp.fortified)this.spawnMinion(side,"fortified",x+(side==="L"?-68:68),-12);
    }
    if(this.wave===2||this.wave===this.waveLimit-1)this.spawnEnemyHeroes();
    this.nextWave=C.ARENA.waveInterval;
    this.log("Волна "+this.wave+": "+comp.melee+" бойца, "+comp.ranged+" стрелок"+(comp.fortified?" и укреплённый миньон":""));
    playTone(comp.fortified?170:270,0.12,comp.fortified?"sawtooth":"square",0.025);
    this.publishStats();
  }
  spawnMinion(side,type,x,y){
    const active=this.units.filter(u=>alive(u)).length;
    if(active>=C.ARENA.maxUnits){
      const disposable=this.units.filter(u=>alive(u)&&["melee","ranged","fortified"].includes(u.type)).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
      if(!disposable)return null;
      disposable.alive=false;disposable.hp=0;disposable.g?.setVisible(false);
    }
    const key=type==="fortified"?"fortified":type;
    const stage=this.session.stage||1,enemyScale=side==="R"?1+(stage-1)*.10:1;
    const p=key==="fortified"?{hp:Math.round(C.ARENA.fortifiedHp*enemyScale),damage:C.ARENA.fortifiedDamage*enemyScale,speed:C.ARENA.fortifiedSpeed,range:C.ARENA.fortifiedRange,attackCd:C.ARENA.fortifiedCd,radius:15}
      :key==="ranged"?{hp:Math.round(C.ARENA.rangedHp*enemyScale),damage:C.ARENA.rangedDamage*enemyScale,speed:C.ARENA.rangedSpeed,range:C.ARENA.rangedRange,attackCd:C.ARENA.rangedCd,radius:10}
      :{hp:Math.round(C.ARENA.meleeHp*enemyScale),damage:C.ARENA.meleeDamage*enemyScale,speed:C.ARENA.meleeSpeed,range:C.ARENA.meleeRange,attackCd:C.ARENA.meleeCd,radius:12};
    const u=this.addUnit({side,type:key,x,y,hp:p.hp,maxHp:p.hp,...p,team:side==="L"?"player":"enemy",label:key==="fortified"?"Укреплённый миньон":key==="ranged"?"Дальний миньон":"Боец"});
    return u;
  }
  update(time,delta){
    this.lastFrameMs=Number.isFinite(delta)?delta:0;
    if(this.finished)return;
    if(this.paused)return;
    const dt=Math.min(C.ARENA.fixedMaxDt,delta/1000)*this.speed;
    if(dt<=0)return;
    this.elapsed=(this.elapsed||0)+dt;
    this.updateTimers(dt);
    this.nextWave-=dt;
    if(this.nextWave<=0&&this.wave<this.waveLimit)this.spawnWave();
    this.aiClock-=dt;this.towerClock-=dt;this.bossClock-=dt;this.hudClock-=dt;
    if(this.aiClock<=0){this.aiClock=C.ARENA.aiThink;this.thinkHeroes();}
    if(this.towerClock<=0){this.towerClock=C.ARENA.towerThink;this.thinkTowers();}
    this.moveAndAttack(dt);
    this.resolveHeroCollisions();
    this.updateBoss(dt);
    this.cleanupClock-=dt;if(this.cleanupClock<=0){this.cleanupClock=2;this.recycleDeadUnits();}
    this.updateCursor(dt);
    if(window.AscensionApp?.tutorialTick)window.AscensionApp.tutorialTick(dt);
    this.updateEffects(dt);
    this.checkEndConditions();
    this.drawUnits();
    if(this.hudClock<=0){this.hudClock=C.ARENA.hudUpdate;this.publishStats();window.AscensionApp?.refreshBattleUI?.(this);}
  }
  updateTimers(dt){
    for(const u of this.units){
      if(u.alive===false&&u.type==="hero"&&u.team==="player"){
        u.respawn-=dt;if(u.respawn<=0){u.alive=true;u.hp=u.maxHp;u.x=145;u.y=(Math.random()-.5)*35;u.retreat=false;this.log(u.label+" возвращается на линию.");}
        continue;
      }
      if(!alive(u))continue;
      u.attackTimer=Math.max(0,u.attackTimer-dt);u.abilityQ=Math.max(0,u.abilityQ-dt);u.abilityW=Math.max(0,u.abilityW-dt);u.hitFlash=Math.max(0,(u.hitFlash||0)-dt);
      u.shieldTimer=Math.max(0,(u.shieldTimer||0)-dt);if(u.shieldTimer<=0){u.damageReduction=0;if(u.type==="hero")u.shield=0;}
      u.bless=Math.max(0,(u.bless||0)-dt);u.stun=Math.max(0,(u.stun||0)-dt);
      u.silenceTimer=Math.max(0,(u.silenceTimer||0)-dt);u.slowTimer=Math.max(0,(u.slowTimer||0)-dt);if(u.slowTimer<=0)u.moveFactor=1;
      u.markTimer=Math.max(0,(u.markTimer||0)-dt);if(u.markTimer<=0)u.damageTakenMultiplier=1;
      u.echoTimer=Math.max(0,(u.echoTimer||0)-dt);u.lifestealTimer=Math.max(0,(u.lifestealTimer||0)-dt);if(u.lifestealTimer<=0&&u.type==="hero"){u.tempLifesteal=0;u.lifesteal=u.itemLifesteal||0;}
      u.forcedTimer=Math.max(0,(u.forcedTimer||0)-dt);if(u.forcedTimer<=0)u.forcedTarget=null;
      const regen=(u.regen||0)*(u.bless>0?1.2:1)*dt;
      u.hp=Math.min(u.maxHp,u.hp+regen);
      if(u.poison){u.poison.time-=dt;u.hp-=u.poison.dps*dt;if(u.poison.time<=0)u.poison=null;if(u.hp<=0)this.kill(u,null,false);}
    }
  }
  enemies(side){return this.units.filter(u=>alive(u)&&u.side!=="N"&&u.side!==side&&u.type!=="camp"&&!u.invulnerable);}
  allies(side){return this.units.filter(u=>alive(u)&&u.side===side);}
  nearestThreat(hero){
    return this.enemies(hero.side).filter(e=>e.type==="hero"&&dist(hero,e)<C.AI.supportRange)
      .sort((a,b)=>dist(hero,a)-dist(hero,b))[0]||null;
  }
  thinkHeroes(){
    const heroes=this.units.filter(u=>alive(u)&&u.type==="hero");
    for(const h of heroes){
      if(h.stun>0)continue;
      if(shouldRetreat(h)){h.retreat=true;}else if(h.retreat&&h.hp/h.maxHp>C.AI.recoverAt)h.retreat=false;
      if(h.retreat){h.targetId=null;continue;}
      const sideAllies=this.allies(h.side),alliedCreeps=sideAllies.filter(u=>["melee","ranged","fortified"].includes(u.type));
      const threats=this.enemies(h.side).filter(e=>e.type==="hero"&&dist(h,e)<C.AI.supportRange);
      const hurtAlly=sideAllies.filter(a=>a.type==="hero"&&a.hp/a.maxHp<0.58&&dist(h,a)<230).sort((a,b)=>a.hp/a.maxHp-b.hp/a.maxHp)[0];
      const attackingThreats=hurtAlly?threats.filter(e=>dist(e,hurtAlly)<125):[];
      this.useAbilities(h,hurtAlly,threats);
      let candidates=this.enemies(h.side).filter(e=>dist(h,e)<=C.AI.aggroRange);
      const structure=this.enemyStructure(h.side);
      const camp= this.units.filter(u=>u.type==="neutral"&&alive(u)&&Math.abs(u.y)<C.AI.jungleMaxOffset);
      const nearestEnemy= candidates.length?Math.min(...candidates.map(e=>dist(h,e))):Infinity;
      const neutral=camp.sort((a,b)=>dist(h,a)-dist(h,b))[0];
      if(neutral&&canFarmNeutral({hero:h,neutral,enemyDistance:nearestEnemy,nextWaveIn:this.nextWave,combat:candidates.length>0&&nearestEnemy<160})){
        if(neutral.awake||nearestEnemy>200)candidates.push(neutral);
      }
      if(structure&&dist(h,structure)<=C.AI.aggroRange)candidates.push(structure);
      const forced=this.units.find(u=>u.id===h.forcedTarget&&alive(u)&&u.side!==h.side&&dist(h,u)<=C.AI.aggroRange);
      const selected=h.forcedTimer>0&&forced?forced:chooseTarget(h,candidates,{aggroRange:C.AI.aggroRange,alliedCreeps,allowNeutral:nearestEnemy>200,enemyDistance:nearestEnemy,allyUnderThreat:attackingThreats.length>0,threatenedAllyId:hurtAlly?.id,threatenedEnemyIds:attackingThreats.map(e=>e.id),nearbyEnemyCount:candidates.filter(e=>e.side!==h.side).length});
      h.targetId=selected?.id||null;
    }
  }
  enemyStructure(side){
    if(side==="L"){
      if(alive(this.enemyTower))return this.enemyTower;
      if(this.boss&&alive(this.boss))return this.boss;
      return null;
    }
    if(alive(this.playerTower))return this.playerTower;
    return this.playerThrone;
  }
  useAbilities(h,hurtAlly,threats){
    if((h.silenceTimer||0)>0)return;
    const spell=h.abilities||{},enemies=this.enemies(h.side);
    const nearby=enemies.filter(e=>dist(h,e)<=Math.max(h.range+105,170)).sort((a,b)=>dist(h,a)-dist(h,b));
    const target=nearby[0]||null;
    const power=(h.spellPower||1)*(h.aoePower||1);
    // Q: signature ability.
    if(spell.q==="shield"&&h.abilityQ<=0&&threats.length){
      h.damageReduction=.3;h.shieldTimer=3;h.abilityQ=10;this.floatText(h,"ЩИТ",0x9dc4ff);
    }else if(spell.q==="heal"&&h.abilityQ<=0&&hurtAlly){
      this.heal(hurtAlly,58*(h.healPower||1)*(h.spellPower||1));h.abilityQ=5;this.floatText(hurtAlly,"ИСЦЕЛЕНИЕ",0x9df0a3);
    }else if(spell.q==="bless"&&h.abilityQ<=0&&hurtAlly){
      hurtAlly.bless=4;h.abilityQ=11;this.floatText(hurtAlly,"БЛАГОСЛОВЕНИЕ",0xd8d39c);
    }else if(spell.q==="ward"&&h.abilityQ<=0){
      const ally=hurtAlly||h;ally.shield=Math.max(ally.shield||0,85);ally.shieldTimer=4;h.abilityQ=10;this.floatText(ally,"ОБЕРЕГ",0x9dc4ff);
    }else if(spell.q==="volley"&&h.abilityQ<=0&&nearby.length>=2){
      nearby.slice(0,3).forEach(t=>this.damage(h,t,h.damage*.72*(h.spellPower||1)));h.abilityQ=7;this.floatText(h,"ЗАЛП",0xb7e6a3);
    }else if(spell.q==="pierce"&&h.abilityQ<=0){
      const ts=enemies.filter(e=>Math.abs(e.x-h.x)<125&&Math.abs(e.y-h.y)<50).slice(0,4);
      if(ts.length){ts.forEach(t=>this.damage(h,t,h.damage*1.35*(h.spellPower||1)));h.abilityQ=6;this.floatText(h,"ПРОКОЛ",0xe7bd83);}
    }else if((spell.q==="bomb"||spell.q==="poison")&&h.abilityQ<=0&&target){
      this.areaDamage(h,target,100,h.damage*1.65*power,spell.q);h.abilityQ=8;this.floatText(h,spell.q==="bomb"?"БОМБА":"ОТРАВА",0xd4a1d9);
    }else if((spell.q==="bleed"||spell.q==="drain"||spell.q==="frost"||spell.q==="mark")&&h.abilityQ<=0&&target){
      if(spell.q==="bleed"){target.poison={time:4,dps:h.damage*.28};this.damage(h,target,h.damage*.8);this.floatText(target,"КРОВОТЕЧЕНИЕ",0xd98b82);}
      if(spell.q==="drain"){this.damage(h,target,h.damage*1.3*power);this.heal(h,Math.min(70,h.damage*.9));this.floatText(h,"ПОГЛОЩЕНИЕ",0xb6a1d8);}
      if(spell.q==="frost"){target.slowTimer=2.8;target.moveFactor=.5;this.damage(h,target,h.damage*.6);this.floatText(target,"ОБМОРОЗОК",0x9dd8ed);}
      if(spell.q==="mark"){target.markTimer=4;target.damageTakenMultiplier=1.28;this.floatText(target,"МЕТКА",0xe2c36e);}
      h.abilityQ=9;
    }else if(spell.q==="summon"&&h.abilityQ<=0){
      const ally=this.spawnMinion(h.side,"melee",h.x+SIDE_DIR[h.side]*28,h.y+16);
      if(ally){ally.hp=ally.maxHp=Math.round(ally.maxHp*1.2);ally.damage*=1.25;ally.label="Лесной дух";h.abilityQ=16;this.floatText(h,"ПРИЗЫВ",0x9ac77f);}
    }else if(spell.q==="execute"&&h.abilityQ<=0&&target&&target.hp/target.maxHp<.55){
      this.damage(h,target,h.damage*2.3*power);h.abilityQ=10;this.floatText(target,"КАЗНЬ",0xffd77e);
    }else if(spell.q==="dash"&&h.abilityQ<=0&&target){
      h.x=clamp(h.x+SIDE_DIR[h.side]*65,20,980);h.abilityQ=9;this.floatText(h,"РЫВОК",0xe1bb88);
    }
    // W: defensive/utility or second offensive ability.
    if(spell.w==="bless"&&h.abilityW<=0&&hurtAlly){
      hurtAlly.bless=4;h.abilityW=11;this.floatText(hurtAlly,"БЛАГОСЛОВЕНИЕ",0xd8d39c);
    }else if(spell.w==="taunt"&&h.abilityW<=0&&threats.length){
      threats.forEach(t=>{t.forcedTarget=h.id;t.forcedTimer=1.5;});h.abilityW=12;this.floatText(h,"НАСМЕШКА",0xe7a49d);
    }else if(spell.w==="retreat"&&h.abilityW<=0&&threats.some(t=>dist(h,t)<72)){
      h.x=clamp(h.x-SIDE_DIR[h.side]*65,20,980);h.abilityW=8;this.floatText(h,"ОТСКОК",0xb5e8b3);
    }else if(spell.w==="dash"&&h.abilityW<=0&&h.targetId){
      h.x=clamp(h.x+SIDE_DIR[h.side]*48,20,980);h.abilityW=8;
    }else if(spell.w==="mine"&&h.abilityW<=0&&target){
      this.effects.push({type:"mine",x:target.x,y:target.y,side:h.side,time:7,owner:h.id,damage:h.damage*1.35});h.abilityW=12;this.floatText(h,"МИНА",0xd1a0d4);
    }else if(spell.w==="ward"&&h.abilityW<=0){
      this.allies(h.side).filter(a=>a.type==="hero"&&dist(h,a)<190).forEach(a=>{a.shield=Math.max(a.shield||0,55);a.shieldTimer=4;});
      h.abilityW=13;this.floatText(h,"ОБЕРЕЖНЫЙ КРУГ",0xa9d2e7);
    }else if(spell.w==="silence"&&h.abilityW<=0&&target){
      const enemy=nearby.find(e=>e.type==="hero")||target;enemy.silenceTimer=2.4;h.abilityW=13;this.floatText(enemy,"НЕМOТА",0xc6a0d8);
    }else if(spell.w==="echo"&&h.abilityW<=0){
      h.echoTimer=5;h.abilityW=12;this.floatText(h,"ЭХО АТАКИ",0xc9aae4);
    }else if(spell.w==="lifesteal"&&h.abilityW<=0){
      h.tempLifesteal=.18;h.lifesteal=(h.itemLifesteal||0)+h.tempLifesteal;h.lifestealTimer=5;h.abilityW=13;this.floatText(h,"КРОВАВЫЙ ГОЛОД",0xd88983);
    }else if(spell.w==="poison"&&h.abilityW<=0&&target){
      this.areaDamage(h,target,90,h.damage*1.1*power,"poison");h.abilityW=12;this.floatText(target,"ЯДОВИТЫЙ ТУМАН",0xaac66e);
    }else if(spell.w==="execute"&&h.abilityW<=0&&target&&target.hp/target.maxHp<.65){
      this.damage(h,target,h.damage*1.8*power);h.abilityW=12;this.floatText(target,"ПРИГОВОР",0xffd77e);
    }else if(spell.w==="mark"&&h.abilityW<=0&&target){
      target.markTimer=4;target.damageTakenMultiplier=1.3;h.abilityW=11;this.floatText(target,"ЗНАК",0xe2c36e);
    }else if(spell.w==="drain"&&h.abilityW<=0&&target){
      this.damage(h,target,h.damage*.9*power);this.heal(h,h.damage*.55);h.abilityW=10;this.floatText(h,"ОТТОК",0xb6a1d8);
    }else if(spell.w==="frost"&&h.abilityW<=0&&target){
      nearby.slice(0,3).forEach(e=>{e.slowTimer=2.5;e.moveFactor=.6;});h.abilityW=12;this.floatText(h,"МОРОЗ",0x9dd8ed);
    }
  }
  thinkTowers(){
    for(const tower of [this.playerTower,this.enemyTower]){
      if(!alive(tower))continue;
      const targets=this.enemies(tower.side).filter(e=>dist(tower,e)<=tower.range);
      const minions=targets.filter(t=>["melee","ranged","fortified"].includes(t.type));
      const target=(minions.length?minions:targets).sort((a,b)=>dist(tower,a)-dist(tower,b))[0];
      tower.targetId=target?.id||null;
    }
  }
  moveAndAttack(dt){
    for(const u of this.units){
      if(!alive(u)||u.stun>0)continue;
      if(u.type==="hero"){this.heroStep(u,dt);continue;}
      if(["melee","ranged","fortified","neutral"].includes(u.type)){this.minionStep(u,dt);continue;}
      if(u.type==="tower"){this.towerStep(u,dt);continue;}
      if(u.type==="boss"){this.bossAttackStep(u,dt);}
    }
    // Timed neutral camp wake and retreat leash.
    for(const u of this.units.filter(x=>x.type==="neutral"&&alive(x))){
      const intruder=this.units.filter(x=>alive(x)&&x.side!=="N"&&dist(x,u)<125).sort((a,b)=>dist(a,u)-dist(b,u))[0];
      if(intruder){u.awake=true;u.targetId=intruder.id;}
      if(u.awake&&!intruder&&u.anchor&&dist(u,u.anchor)>60){u.targetId=null;u.x+=(u.anchor.x-u.x)*dt*1.5;u.y+=(u.anchor.y-u.y)*dt*1.5;}
      if(u.anchor&&dist(u,u.anchor)<18){u.awake=false;u.targetId=null;}
    }
    for(const e of this.effects.filter(x=>x.type==="mine"&&x.time>0)){
      const target=this.units.find(u=>alive(u)&&u.side!==e.side&&u.side!=="N"&&dist(u,e)<22);
      if(target){this.damage({side:e.side,damage:e.damage},target,e.damage);e.time=0;}
    }
  }
  heroStep(h,dt){
    if(h.retreat){
      const home=h.side==="L"?145:855;h.x+=clamp(home-h.x,-1,1)*h.speed*dt;h.y+=(0-h.y)*dt*1.4;return;
    }
    const target=this.units.find(u=>u.id===h.targetId&&alive(u));
    if(!target){
      const objective=this.enemyStructure(h.side);if(!objective)return;
      if(objective.type==="tower"){
        const support=this.allies(h.side).filter(u=>["melee","ranged","fortified"].includes(u.type)&&dist(u,objective)<=C.AI.structureWaveRange);
        if(!support.length){const wave=this.allies(h.side).filter(u=>["melee","ranged","fortified"].includes(u.type)).sort((a,b)=>dist(h,a)-dist(h,b))[0];if(wave)this.moveToward(h,wave,dt);return;}
      }
      this.moveToward(h,objective,dt);return;
    }
    const d=dist(h,target),reach=h.range+target.radius+7;
    if(d>reach){this.moveToward(h,target,dt);return;}
    if(h.attackTimer<=0){h.attackTimer=h.attackCd;const hit=h.damage*(h.echoTimer>0?1.45:1);this.damage(h,target,hit);if(h.echoTimer>0)h.echoTimer=0;this.flashLine(h,target);}
    if(target.type==="neutral"&&target.hp<target.maxHp*0.2)this.log(h.label+" завершает лесной лагерь.");
  }
  minionStep(u,dt){
    if(u.type==="neutral"){
      const target=this.units.find(x=>x.id===u.targetId&&alive(x));
      if(!u.awake||!target){u.targetId=null;return;}
      this.attackOrMove(u,target,dt);return;
    }
    const enemies=this.enemies(u.side);
    const target=enemies.filter(e=>dist(u,e)<=u.range+e.radius+34).sort((a,b)=>dist(u,a)-dist(u,b))[0];
    if(target){this.attackOrMove(u,target,dt);return;}
    const objective=this.enemyStructure(u.side);
    if(!objective)return;
    this.moveToward(u,objective,dt);
    if(dist(u,objective)<=u.range+objective.radius+8)this.attackOrMove(u,objective,dt);
  }
  attackOrMove(u,target,dt){
    if(!target||!alive(target))return;
    const d=dist(u,target),reach=u.range+target.radius+4;
    if(d>reach){this.moveToward(u,target,dt);return;}
    if(target.type==="tower"||target.type==="throne")u.attackingStructure=true;
    if(u.attackTimer<=0){u.attackTimer=u.attackCd;this.damage(u,target,u.damage);this.flashLine(u,target);}
  }

  resolveHeroCollisions(){
    const heroes=this.units.filter(u=>alive(u)&&u.type==="hero");
    const minDistance=36;
    for(let pass=0;pass<4;pass++){
      for(let i=0;i<heroes.length;i++){
        for(let j=i+1;j<heroes.length;j++){
          const a=heroes[i],b=heroes[j],dx=b.x-a.x,dy=b.y-a.y;
          const d=Math.hypot(dx,dy);
          if(d>=minDistance)continue;
          let ux,uy;
          if(d<.001){const angle=((i*3+j*5)%8)*Math.PI/4;ux=Math.cos(angle);uy=Math.sin(angle);}
          else{ux=dx/d;uy=dy/d;}
          const push=(minDistance-d)*.5;
          a.x=clamp(a.x-ux*push,12,988);a.y=clamp(a.y-uy*push,-150,150);
          b.x=clamp(b.x+ux*push,12,988);b.y=clamp(b.y+uy*push,-150,150);
        }
      }
    }
  }
  moveToward(u,target,dt){
    const dir=SIDE_DIR[u.side]||Math.sign(target.x-u.x);
    const dx=target.x-u.x,dy=target.y-u.y,len=Math.hypot(dx,dy)||1;
    const forward=Math.sign(dx)*Math.min(1,Math.abs(dx)/len);
    const vertical=dy/len;
    u.x=clamp(u.x+forward*u.speed*(u.moveFactor||1)*dt,12,988);
    u.y=clamp(u.y+vertical*u.speed*dt*0.72,-150,150);
  }
  towerStep(tower,dt){
    const target=this.units.find(u=>u.id===tower.targetId&&alive(u));
    if(!target||dist(tower,target)>tower.range){return;}
    if(tower.attackTimer<=0){tower.attackTimer=tower.attackCd;this.damage(tower,target,tower.damage);this.flashLine(tower,target);}
  }
  bossAttackStep(b,dt){
    if(b.stun>0)return;
    if(b.attackTimer<=0){
      const target=nearestByDistance(b,this.units.filter(u=>alive(u)&&u.side==="L"&&(u.type==="hero"||u.type==="melee"||u.type==="ranged"||u.type==="fortified")&&dist(b,u)<=b.range+u.radius));
      if(target){b.attackTimer=1.8;this.damage(b,target,b.damage);this.flashLine(b,target);}
    }
  }
  updateBoss(dt){
    const stage=this.session.stage||1;
    if(this.wave>=this.waveLimit&&!this.boss&&!alive(this.enemyTower)){
      const enemyCreeps=this.units.some(u=>alive(u)&&u.side==="R"&&["melee","ranged","fortified"].includes(u.type));
      const enemyHeroes=this.units.some(u=>alive(u)&&u.side==="R"&&u.type==="hero");
      if(!enemyCreeps&&!enemyHeroes)this.spawnBoss(stage);
    }
    if(!this.boss||!alive(this.boss))return;
    if(this.boss.stun>0)return;
    this.boss.castTimer-=dt;this.boss.sparkTimer-=dt;this.boss.strikeTimer-=dt;
    if(this.boss.castTimer<=0&&!this.zones.length){
      this.boss.castTimer=C.ARENA.castInterval;
      const targets=this.units.filter(u=>alive(u)&&u.side==="L"&&u.type==="hero");
      const center=targets.length?targets.reduce((s,u)=>s+u.x,0)/targets.length:500;
      const zone={type:"cast",x:clamp(center,0,980),y:targets.length?targets.reduce((s,u)=>s+u.y,0)/targets.length:0,r:C.ARENA.castRadius,t:C.ARENA.castDuration,dur:C.ARENA.castDuration,side:"R"};
      this.zones.push(zone);this.log("Босс заряжает удар — нажми на красную область!");
      playTone(155,.3,"sawtooth",.045);playSfx("spell-cast",.5);
    }
    if(this.boss.sparkTimer<=0&&!this.sparks.length){
      this.boss.sparkTimer=C.ARENA.sparkInterval;
      const s={type:"spark",x:820+Math.random()*110,y:(Math.random()-.5)*95,r:15,t:C.ARENA.sparkLife,dur:C.ARENA.sparkLife,hp:65,maxHp:65};
      this.sparks.push(s);this.log("Босс создал искру. Уничтожь её касанием!");
    }
    if(this.boss.strikeTimer<=0&&!this.boss.cursorStrike){
      this.boss.strikeTimer=C.ARENA.cursorStrikeInterval;
      this.boss.cursorStrike={x:this.pointerWorld.x,y:this.pointerWorld.y,t:C.ARENA.cursorStrikeDuration,dur:C.ARENA.cursorStrikeDuration,r:C.ARENA.cursorStrikeRadius};
      this.log("Босс нацелился на курсор — смести указатель до удара!");
    }
    for(const z of [...this.zones]){
      z.t-=dt;if(z.t<=0){this.zones=this.zones.filter(x=>x!==z);this.resolveCast(z);}
    }
    for(const s of [...this.sparks]){
      s.t-=dt;if(s.t<=0){this.sparks=this.sparks.filter(x=>x!==s);this.boss.hp=Math.min(this.boss.maxHp,this.boss.hp+C.ARENA.sparkBossHeal);this.boss.shield=(this.boss.shield||0)+C.ARENA.sparkBossShield;this.log("Искра усилила босса: щит и регенерация.");}
    }
    if(this.boss.cursorStrike){
      const z=this.boss.cursorStrike;z.t-=dt;
      if(z.t<=0){const d=Math.hypot(this.pointerWorld.x-z.x,this.pointerWorld.y-z.y);if(d<z.r){this.cursorStun=C.ARENA.cursorStunDuration+(this.session.meta?.cursorControl||0)*.1;this.log("Курсор оглушён!");}this.boss.cursorStrike=null;}
    }
  }
  startTutorialBoss(){
    if(this.boss)return;
    if(this.enemyTower){this.enemyTower.alive=false;this.enemyTower.hp=0;this.enemyTower.g.setVisible(false);}
    this.boss=this.addUnit({side:"R",type:"boss",x:965,y:0,hp:12000,maxHp:12000,damage:24,range:74,radius:38,attackCd:2.2,team:"enemy",label:"Учебный страж",shield:0});
    this.boss.castTimer=2;this.boss.sparkTimer=5;this.boss.strikeTimer=8;
    this.log("Учебный страж: попробуй прервать каст и уничтожить искру.");
  }
  spawnBoss(stage){
    const hp=C.PROGRESSION.bossHp[stage-1];
    this.boss=this.addUnit({side:"R",type:"boss",x:965,y:0,hp,maxHp:hp,damage:C.PROGRESSION.bossDamage[stage-1],range:74,radius:38,attackCd:1.8,team:"enemy",label:["Костяной жрец","Болотная матерь","Страж камня","Князь Нави"][stage-1],shield:0});
    this.boss.castTimer=3;this.boss.sparkTimer=6;this.boss.strikeTimer=9;
    this.log("Босс вышел на линию. Разрушь его, чтобы завершить этап.");
    this.publishStats();
  }
  resolveCast(zone){
    this.units.filter(u=>alive(u)&&u.side==="L"&&(u.type==="hero"||["melee","ranged","fortified"].includes(u.type))&&dist(u,zone)<zone.r).forEach(u=>this.damage(this.boss,u,C.ARENA.castDamage));
    this.addTextAt(zone.x,zone.y,"УДАР!",0xff776c);playTone(95,.25,"sawtooth",.05);playSfx("spell-impact",.52);
  }
  updateCursor(dt){
    this.cursorLock=Math.max(0,this.cursorLock-dt);this.cursorStun=Math.max(0,this.cursorStun-dt);
    if(this.cursorStun>0)return;
    this.cursorClock-=dt;if(this.cursorClock>0)return;
    if(!this.pointerInside&&this.cursorLock<=0){this.cursorClock=.08;return;}
    let target=null;
    if(this.cursorLock>0&&this.cursorTarget)target=this.units.find(u=>u.id===this.cursorTarget&&alive(u));
    if(!target)target=this.units.filter(u=>alive(u)&&u.side==="R"&&["hero","melee","ranged","fortified","tower","boss"].includes(u.type))
      .filter(u=>this.pointerInside&&this.pointHit(this.pointerScreen,u,18))
      .sort((a,b)=>Math.hypot(this.pointerScreen.x-this.iso(a.x,a.y).x,this.pointerScreen.y-this.iso(a.x,a.y).y+34)-Math.hypot(this.pointerScreen.x-this.iso(b.x,b.y).x,this.pointerScreen.y-this.iso(b.x,b.y).y+34))[0];
    if(target){
      this.cursorClock=Math.max(.08,C.ARENA.cursorCd/(1+(this.session.meta?.cursorSpeed||0)*.025));
      this.cursorTarget=target.id;
      let dmg=cursorDamage(target,this.session.meta?.cursorDamage||0);
      if(target.type==="boss"){
        const limited=limitCursorDpsDamage(dmg,this.cursorBossHits,this.elapsed,C.ARENA.cursorBossDps,1);
        dmg=limited.damage;this.cursorBossHits=limited.recentHits;
        if(dmg>0)this.cursorBossHits.push({t:this.elapsed,damage:dmg});
      }
      if(dmg>0)this.damage({side:"L",type:"cursor",damage:dmg},target,dmg,true);
    }else this.cursorClock=.08;
  }
  togglePointerLock(){
    if(!this.input?.mouse)return;
    if(this.input.mouse.locked)this.input.mouse.releasePointerLock();
    else this.input.mouse.requestPointerLock();
  }
  pointHit(p,u,pad=0){
    const q=this.iso(u.x,u.y);
    const radius=Math.max(22,(u.radius||12)*1.45)+pad;
    return Math.hypot(p.x-q.x,p.y-(q.y-34))<radius;
  }
  setPointer(p){
    let x=Number(p.x),y=Number(p.y);
    if(this.input?.mouse?.locked){
      const current=this.pointerScreen||{x:this.W/2,y:this.H/2};
      x=clamp(current.x+Number(p.movementX||0),0,this.W);
      y=clamp(current.y+Number(p.movementY||0),0,this.H);
      p.x=x;p.y=y;
    }
    this.pointerInside=Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&y>=0&&x<=this.W&&y<=this.H;
    this.pointerScreen={x:clamp(Number.isFinite(x)?x:this.W/2,0,this.W),y:clamp(Number.isFinite(y)?y:this.H/2,0,this.H)};
    this.pointerWorld=this.pointerToWorld(this.pointerScreen);
  }
  pointerToWorld(pointer){
    const dx=pointer.x-this.W/2,dy=pointer.y-this.H*.46;
    const det=.76*.42-.36*.28;
    const worldX=500+(dx*.42-.36*dy)/det;
    const worldY=(.76*dy-.28*dx)/det;
    return {x:clamp(worldX,0,1000),y:clamp(worldY,-170,170)};
  }
  pointerDown(p){
    this.setPointer(p);
    if(!this.pointerInside||this.cursorStun>0)return;
    const world=this.pointerWorld;
    const zone=this.zones.find(z=>Math.hypot(world.x-z.x,world.y-z.y)<z.r*1.4);
    if(zone){this.zones=this.zones.filter(z=>z!==zone);this.boss.stun=1.5;this.damage({side:"L",type:"cursor",damage:85},this.boss,85,true);this.addTextAt(zone.x,zone.y,"ПРЕРВАНО!",0x91e59a);playTone(830,.14,"square",.05);return;}
    const spark=this.sparks.find(s=>Math.hypot(world.x-s.x,world.y-s.y)<38);
    if(spark){spark.hp-=80;this.addTextAt(spark.x,spark.y,"-"+80,0xffdf8b);if(spark.hp<=0){this.sparks=this.sparks.filter(x=>x!==spark);this.addTextAt(spark.x,spark.y,"ИСКРА ПОГАСЛА",0x98e7a0);}return;}
    const target=this.units.filter(u=>alive(u)&&u.side==="R"&&["hero","melee","ranged","fortified","tower","boss"].includes(u.type))
      .filter(u=>this.pointHit(this.pointerScreen,u,26))
      .sort((a,b)=>Math.hypot(this.pointerScreen.x-this.iso(a.x,a.y).x,this.pointerScreen.y-this.iso(a.x,a.y).y+34)-Math.hypot(this.pointerScreen.x-this.iso(b.x,b.y).x,this.pointerScreen.y-this.iso(b.x,b.y).y+34))[0];
    if(target){this.cursorTarget=target.id;this.cursorLock=C.ARENA.cursorTargetLock;this.log("Цель курсора: "+target.label);playTone(520,.035,"square",.02);playSfx("arrow-release",.32);}
  }
  damage(source,target,amount,byCursor=false){
    if(!alive(target)||target.invulnerable)return;
    let d=Math.max(0,amount);
    if(target.shield>0){const absorbed=Math.min(target.shield,d);target.shield-=absorbed;d-=absorbed;}
    const reduction=clamp((target.damageReduction||0)+(target.itemDefense||0),0,0.75);
    d*=1-reduction;d*=target.damageTakenMultiplier||1;
    target.hp-=d;target.hitFlash=.16;
    if(target.type==="hero"||target.type==="tower"||target.type==="throne"||target.type==="boss"||byCursor){if(target.g)this.floatText(target,"-"+Math.round(d),0xffd77e);}
    if(source?.type==="hero"&&source.lifesteal>0&&d>0)this.heal(source,d*source.lifesteal);
    if(target.hp<=0)this.kill(target,source,byCursor);
  }
  heal(target,amount){
    if(!alive(target))return;
    const restored=Math.min(amount,target.maxHp-target.hp);target.hp+=restored;
    this.floatText(target,"+"+Math.round(restored),0x92e59b);
  }
  areaDamage(source,target,radius,damage,type){
    this.units.filter(u=>alive(u)&&u.side!==source.side&&dist(u,target)<radius).forEach(u=>{this.damage(source,u,damage);if(type==="poison")u.poison={time:3,dps:damage*.12};});
    this.effects.push({type:"impact",x:target.x,y:target.y,time:.3,side:source.side});
  }
  kill(u,source,byCursor){
    if(!u||u.alive===false)return;
    if(u.type==="hero"&&u.team==="player"){
      this.enemyKills=(this.enemyKills||0)+1;
      u.alive=false;u.hp=0;u.respawn=C.ARENA.respawnTime;u.g.setVisible(false);this.log(u.label+" погибает — возрождение через 9 секунд.");return;
    }
    u.alive=false;u.hp=0;u.g.setVisible(false);
    if(u.type==="melee"||u.type==="ranged"||u.type==="fortified"){
      if(byCursor){const gold=Math.floor(C.ECONOMY.creepGoldMin+Math.random()*(C.ECONOMY.creepGoldMax-C.ECONOMY.creepGoldMin+1));window.AscensionApp?.onArenaEvent("gold",gold);}
      return;
    }
    if(u.type==="hero"&&u.side==="R"){this.playerKills=(this.playerKills||0)+1;const gold=Math.floor(C.ECONOMY.enemyHeroGoldMin+Math.random()*(C.ECONOMY.enemyHeroGoldMax-C.ECONOMY.enemyHeroGoldMin+1));window.AscensionApp?.onArenaEvent("gold",gold);this.log("Вражеский герой повержен: +"+gold+" золота.");return;}
    if(u.type==="neutral"){
      const camp=this.units.filter(x=>x.type==="neutral"&&x.campIndex===u.campIndex);
      if(camp.every(x=>!alive(x))){
        const gold=C.ECONOMY.campGold;window.AscensionApp?.onArenaEvent("gold",gold);
        this.log("Лесной лагерь очищен: +"+gold+" золота.");
      }return;
    }
    if(u.type==="tower"&&u.side==="R"){this.log("Вражеская башня разрушена!");this.addTextAt(u.x,u.y,"БАШНЯ ПАЛА",0xffd77e);playSfx("tower-destroy",.55);}
    if(u.type==="boss"){const gold=Math.floor(C.ECONOMY.bossGoldMin+Math.random()*(C.ECONOMY.bossGoldMax-C.ECONOMY.bossGoldMin+1));window.AscensionApp?.onArenaEvent("gold",gold);this.finished=true;window.AscensionApp?.onArenaWin({stage:this.session.stage,waves:this.wave,boss:true});}
    if(u.type==="throne"&&u.side==="L"){this.finished=true;window.AscensionApp?.onArenaLose({stage:this.session.stage,waves:this.wave,boss:false});}
    playTone(u.type==="tower"?110:180,.18,"sawtooth",.035);
  }
  flashLine(a,b){
    this.effects.push({type:"line",x:a.x,y:a.y,x2:b.x,y2:b.y,time:.13,side:a.side});
  }
  floatText(u,text,color){this.addTextAt(u.x,u.y,text,color);}
  addTextAt(x,y,text,color){
    const p=this.iso(x,y);
    const t=this.add.text(p.x,p.y-35,String(text),{fontFamily:"monospace",fontSize:"13px",fontStyle:"bold",color:"#"+color.toString(16).padStart(6,"0"),stroke:"#10140f",strokeThickness:3}).setOrigin(.5).setDepth(200);
    this.tweens.add({targets:t,y:t.y-22,alpha:0,duration:680,onComplete:()=>t.destroy()});
  }
  log(message){window.AscensionApp?.log(message);}
  recycleDeadUnits(){
    this.units=this.units.filter(u=>{
      if(u.alive!==false)return true;
      if(u.type==="hero"&&u.team==="player")return true;
      if(["tower","throne","boss","camp"].includes(u.type))return true;
      u.sprite?.destroy();u.g?.destroy();return false;
    });
  }
  updateEffects(dt){
    this.effects=this.effects.filter(e=>(e.time-=dt)>0);
  }
  checkEndConditions(){
    if(this.finished)return;
    if(this.playerThrone.hp<=0){this.finished=true;window.AscensionApp?.onArenaLose({stage:this.session.stage,waves:this.wave,boss:false});}
  }
  drawUnits(){
    const sorted=this.units.filter(u=>alive(u)&&u.type!=="camp").sort((a,b)=>this.iso(a.x,a.y).y-this.iso(b.x,b.y).y);
    for(const u of this.units){if(u.sprite&&u.alive===false)u.sprite.setVisible(false);if(u.g&&u.type==="camp")u.g.setVisible(false);}
    for(const u of sorted){
      if(!u.g)continue;
      u.g.clear();u.g.setVisible(true);
      const p=this.iso(u.x,u.y),g=u.g;
      g.setDepth(p.y+1);
      if(u.sprite){
        const w=u.type==="boss"?150:u.type==="tower"?100:u.type==="throne"?112:u.type==="hero"?82:u.type==="neutral"?70:u.type==="fortified"?68:58;
        const h=u.type==="boss"?150:u.type==="tower"?116:u.type==="throne"?118:u.type==="hero"?86:u.type==="neutral"?72:u.type==="fortified"?72:66;
        u.sprite.setVisible(true).setPosition(p.x,p.y-2).setDisplaySize(w,h).setDepth(p.y);
        u.sprite.setFlipX(u.side==="R");
        if(u.side==="R"&&u.type!=="neutral")u.sprite.setTint(0xffded8);
        else u.sprite.clearTint();
      }
      if(u.hitFlash>0){g.fillStyle(u.side==="L"?0x9fd6ff:0xff9a87,.95);g.fillCircle(p.x,p.y-46,5+u.hitFlash*12);}
      if(u.type==="tower"||u.type==="throne"){this.drawStructure(g,u,p);continue;}
      if(u.type==="boss"){
        g.fillStyle(0x080a07,.42);g.fillEllipse(p.x,p.y+5,84,20);this.drawHp(g,p,u);continue;
      }
      if(u.type==="neutral"||["melee","ranged","fortified"].includes(u.type)){
        g.fillStyle(0x060a0a,.42);g.fillEllipse(p.x,p.y+4,u.type==="fortified"?48:34,12);
        if(u.type==="fortified"){g.lineStyle(2,0xe6bf6e,.9);g.strokeCircle(p.x,p.y-21,23);}
        this.drawHp(g,p,u);continue;
      }
      if(u.type==="hero"){
        g.fillStyle(0x050805,.48);g.fillEllipse(p.x,p.y+5,46,13);
        g.lineStyle(2,u.side==="L"?0x78bfff:0xff847a,.95);g.strokeEllipse(p.x,p.y+1,36,13);
        if(u.shield>0||u.shieldTimer>0){g.lineStyle(2,0x93bbff,.85);g.strokeCircle(p.x,p.y-28,28);}
        this.drawHp(g,p,u);
      }
    }
    this.drawZonesAndCursor();
  }
  drawMonster(g,u,p){
    const c=u.side==="N"?0x8a6c45:0x9d7350;
    g.fillStyle(0x090c08,.5);g.fillEllipse(p.x,p.y+3,28,8);
    g.fillStyle(c,1);g.fillPoints([{x:p.x,y:p.y-26},{x:p.x+16,y:p.y-17},{x:p.x+12,y:p.y-5},{x:p.x,y:p.y},{x:p.x-12,y:p.y-5},{x:p.x-16,y:p.y-17}],true);
    g.fillStyle(0xdac99b,1);g.fillRect(p.x-5,p.y-22,3,3);g.fillRect(p.x+3,p.y-22,3,3);this.drawHp(g,p,u);
  }
  drawStructure(g,u,p){
    const left=u.side==="L",col=left?0x668d70:0x9b514b;
    g.fillStyle(0x080a07,.5);g.fillEllipse(p.x,p.y+8,u.radius*2.6,13);
    if(u.type==="tower"){
      if(u.sprite){this.drawHp(g,p,u);return;}
      g.fillStyle(left?0x435f4b:0x6f3a38);g.fillPoints([{x:p.x,y:p.y-73},{x:p.x+23,y:p.y-57},{x:p.x+18,y:p.y-5},{x:p.x-18,y:p.y-5},{x:p.x-23,y:p.y-57}],true);
      g.fillStyle(col);g.fillRect(p.x-16,p.y-54,32,49);g.fillStyle(0x263328);g.fillRect(p.x-5,p.y-35,10,29);
      g.fillStyle(0xc0ad75);g.fillRect(p.x-19,p.y-62,38,8);
    }else if(u.type==="throne"){
      if(u.sprite){this.drawHp(g,p,u);return;}
      g.fillStyle(0x554a36);g.fillRect(p.x-22,p.y-56,44,55);g.fillStyle(0x9e844f);g.fillRect(p.x-28,p.y-64,56,11);g.fillStyle(0x7dc7cf);g.fillRect(p.x-6,p.y-80,12,19);
    }else{
      if(u.sprite){this.drawHp(g,p,u);return;}
      g.fillStyle(0x432d3b);g.fillPoints([{x:p.x,y:p.y-83},{x:p.x+30,y:p.y-57},{x:p.x+25,y:p.y-9},{x:p.x-25,y:p.y-9},{x:p.x-30,y:p.y-57}],true);
      g.fillStyle(0x9b3b4a);g.fillRect(p.x-20,p.y-58,40,47);g.fillStyle(0xe4b178);g.fillRect(p.x-11,p.y-75,22,17);
      g.fillStyle(0xe35b54);g.fillRect(p.x-8,p.y-70,5,4);g.fillRect(p.x+3,p.y-70,5,4);
      g.fillStyle(0x3a1c29);g.fillPoints([{x:p.x-10,y:p.y-78},{x:p.x-26,y:p.y-100},{x:p.x-5,y:p.y-83}],true);g.fillPoints([{x:p.x+10,y:p.y-78},{x:p.x+26,y:p.y-100},{x:p.x+5,y:p.y-83}],true);
    }
    this.drawHp(g,p,u);
  }
  drawHp(g,p,u){
    const width=u.type==="boss"?100:u.type==="tower"?46:32;
    const y=p.y-(u.type==="boss"?106:u.type==="tower"?85:42);
    g.fillStyle(0x080a08,.85);g.fillRect(p.x-width/2,y,width,6);
    const fraction=clamp(u.hp/u.maxHp,0,1);
    g.fillStyle(u.side==="L"?0x81c27c:u.side==="N"?0xc1a06b:0xd56b61,1);g.fillRect(p.x-width/2,y,width*fraction,4);
  }
  drawZonesAndCursor(){
    const g=this.overlay;g.clear();
    for(const z of this.zones){
      const p=this.iso(z.x,z.y);g.fillStyle(0xf1494c,.22);g.fillCircle(p.x,p.y,z.r*.95);g.lineStyle(3,0xff6a60,.95);g.strokeCircle(p.x,p.y,z.r*.95);
      g.fillStyle(0xffc7bd,1);g.fillRect(p.x-43,p.y-4,86,8);
    }
    for(const spark of this.sparks){
      const p=this.iso(spark.x,spark.y);g.fillStyle(0xf0cd67,1);g.fillPoints([{x:p.x,y:p.y-16},{x:p.x+12,y:p.y},{x:p.x,y:p.y+16},{x:p.x-12,y:p.y}],true);g.lineStyle(2,0xfff0ac,1);g.strokePoints([{x:p.x,y:p.y-16},{x:p.x+12,y:p.y},{x:p.x,y:p.y+16},{x:p.x-12,y:p.y}],true);
    }
    if(this.boss?.cursorStrike){
      const strike=this.boss.cursorStrike,p=this.iso(strike.x,strike.y);
      const progress=1-strike.t/strike.dur;
      g.fillStyle(0xe34f54,.12+progress*.12);g.fillCircle(p.x,p.y,strike.r);
      g.lineStyle(3,0xf06a65,.95);g.strokeCircle(p.x,p.y,strike.r*(.75+.25*progress));
      g.lineStyle(2,0xffb0a7,.8);g.lineBetween(p.x-12,p.y,p.x+12,p.y);g.lineBetween(p.x,p.y-12,p.x,p.y+12);
    }
    for(const e of this.effects){
      if(e.type==="line"){const a=this.iso(e.x,e.y),b=this.iso(e.x2,e.y2);g.lineStyle(2,e.side==="L"?0xe4e9d8:0xff9b8e,.6);g.lineBetween(a.x,a.y-18,b.x,b.y-18);}
      if(e.type==="impact"){const p=this.iso(e.x,e.y);g.lineStyle(2,e.side==="L"?0xe4c66e:0xe67868,.7);g.strokeCircle(p.x,p.y,25*(1-e.time/.3));}
    }
    if(this.pointerInside){const p=this.iso(this.pointerWorld.x,this.pointerWorld.y);g.lineStyle(2,0xffd66e,.95);g.strokeCircle(p.x,p.y,10);g.lineBetween(p.x-14,p.y,p.x+14,p.y);g.lineBetween(p.x,p.y-14,p.x,p.y+14);}
    if(this.cursorStun>0){const cursor=this.iso(this.pointerWorld.x,this.pointerWorld.y);g.lineStyle(3,0xff746b,.9);g.strokeCircle(cursor.x,cursor.y,20);}
  }
  publishStats(){
    const playerHeroes=this.units.filter(u=>u.type==="hero"&&u.side==="L");
    window.__GAME_STATS__={scene:"arena",fps:Math.round(this.game.loop.actualFps||0),frameMs:Math.round((this.lastFrameMs||0)*10)/10,activeUnits:this.units.filter(alive).length,effects:this.effects.length+this.sparks.length+this.zones.length,gameObjects:(this.children?.list?.length||0)+(this.world?.list?.length||0),stage:this.session.stage||1,wave:this.wave,waveMax:this.waveLimit,gold:window.AscensionApp?.getRunState()?.gold||0,enemies:this.units.filter(u=>alive(u)&&u.side==="R").length,heroes:playerHeroes.length,enemyHeroes:this.units.filter(u=>alive(u)&&u.side==="R"&&u.type==="hero").length,playerKills:this.playerKills||0,enemyKills:this.enemyKills||0,hp:Math.round(this.playerThrone.hp),cursorStun:this.cursorStun||0,cursorTarget:this.cursorTarget,bossVisible:!!(this.boss&&alive(this.boss)),paused:this.paused};
  }
  applyItemToHero(hero,item,announce=true){
    hero.items ||= [];if(hero.items.includes(item.key))return;hero.items.push(item.key);
    if(item.stat==="damage")hero.damage*=1+item.value;
    if(item.stat==="hp"){hero.maxHp=Math.round(hero.maxHp*(1+item.value));hero.hp=Math.min(hero.maxHp,hero.hp+hero.maxHp*.25);}
    if(item.stat==="speed"){hero.speed*=1+item.value;hero.attackCd*=.92;}
    if(item.stat==="spell")hero.spellPower=(hero.spellPower||1)+item.value;
    if(item.stat==="defense"){hero.itemDefense=(hero.itemDefense||0)+item.value;hero.regen=(hero.regen||0)+1.2;}
    if(item.stat==="lifesteal"){hero.itemLifesteal=(hero.itemLifesteal||0)+item.value;hero.lifesteal=(hero.itemLifesteal||0)+(hero.tempLifesteal||0);}
    if(announce)this.floatText(hero,"ПРЕДМЕТ",0xe4c66e);
  }
  setPaused(value){this.paused=!!value;}
  setSpeed(value){this.speed=value;}
}