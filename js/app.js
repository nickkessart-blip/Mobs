import {CONFIG as C,getHero} from "./config.js";
import {rollGacha,stageReward,upgradeCost,getGachaPool} from "./rules.js";
import {ArenaScene} from "./arena.js";
import {heroArtFrame,atlasBackgroundPosition,ITEM_ICON_FRAME,ABILITY_VFX_FRAME} from "./art.js";
import {installAudioUnlock,setAudioScene,playSfx} from "./audio.js";

const SAVE_KEY="ascension.save.v1";
const $=id=>document.getElementById(id);
const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const freshSave=()=>({
  version:1,essence:0,dust:0,owned:["guard","spear","archer","healer","bomber"],
  team:["guard","archer","healer"],meta:{},activeBanner:"standard",
  gacha:{standard:{pity:0,guaranteedFeatured:false,pulls:0,last:[]},seasonal:{pity:0,guaranteedFeatured:false,pulls:0,last:[]}},
  tutorialDone:false,prestiges:0,lastSeen:Date.now(),run:null,heroPerks:{}
});
function loadSave(){
  try{
    const raw=localStorage.getItem(SAVE_KEY);
    if(!raw)return freshSave();
    const parsed=JSON.parse(raw)||{},base=freshSave();
    const validKeys=new Set(C.HEROES.map(hero=>hero.key));
    const owned=[...new Set([...base.owned,...(Array.isArray(parsed.owned)?parsed.owned:[])])]
      .filter(key=>validKeys.has(key));
    const team=[];
    const requested=Array.isArray(parsed.team)?parsed.team:base.team;
    for(const key of requested){
      if(validKeys.has(key)&&owned.includes(key)&&!team.includes(key)&&team.length<3)team.push(key);
    }
    for(const key of [...base.team,...owned]){
      if(team.length>=3)break;
      if(owned.includes(key)&&!team.includes(key))team.push(key);
    }
    return {
      ...base,...parsed,owned,team,
      meta:{...base.meta,...(parsed.meta||{})},
      heroPerks:{...(base.heroPerks||{}),...(parsed.heroPerks||{})},
      gacha:{
        standard:{...base.gacha.standard,...(parsed.gacha?.standard||{})},
        seasonal:{...base.gacha.seasonal,...(parsed.gacha?.seasonal||{})}
      }
    };
  }catch(error){return freshSave();}
}

class AscensionApp{
  constructor(){
    this.save=loadSave();this.run=this.save.run||null;this.activeTab="run";this.selectedBuilding="keep";this.selectedHeroDetail=this.save.team[0]||"guard";this.arenaGame=null;this.arenaScene=null;
    this.selectedShopHero=this.save.team[0]||"guard";this.tutorialElapsed=0;this.tutorialBossShown=false;this.tutorialActive=false;this.resultHandled=false;this.pullResults=[];
    this.awardOffline();this.persist();installAudioUnlock();setAudioScene("hub");this.installTouchActivation();this.bindUI();this.renderHub();this.updateTop();
    window.AscensionApp=this;
    window.__GAME_READY__=true;
    window.__GAME_STATS__={scene:"hub",fps:0,frameMs:0,activeUnits:0,effects:0,gameObjects:0,stage:this.run?.stage||0,wave:0,gold:this.run?.gold||0,enemies:0};
    this.bindDiagnostics();
    if("serviceWorker" in navigator && location.protocol==="https:")navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).then(reg=>reg.update()).catch(()=>{});
  }
  awardOffline(){
    const elapsed=Math.max(0,Math.min(C.PROGRESSION.offlineCapHours*3600,(Date.now()-(this.save.lastSeen||Date.now()))/1000));
    const amount=Math.floor(elapsed/3600*C.PROGRESSION.offlineEssencePerHour);
    if(amount>0){this.save.essence+=amount;this.offlineToast="Офлайн-доход: +"+amount+" Эссенции.";}
    this.save.lastSeen=Date.now();
  }
  persist(){
    this.save.run=this.tutorialActive?null:this.run;this.save.lastSeen=Date.now();
    try{localStorage.setItem(SAVE_KEY,JSON.stringify(this.save));}catch(error){this.toast("Не удалось сохранить прогресс в этом браузере.");}
  }
  installTouchActivation(){
    const root=$("app"),lastActivation=new WeakMap();
    let syntheticClick=false;
    const activate=(event)=>{
      const button=event.target?.closest?.("button");
      if(!button||!root.contains(button)||button.disabled)return;
      const now=Date.now(),last=lastActivation.get(button)||0;
      if(now-last<260)return;
      lastActivation.set(button,now);
      event.preventDefault?.();
      syntheticClick=true;
      try{button.click();}finally{syntheticClick=false;}
    };
    root.addEventListener("pointerup",event=>{
      if(event.pointerType==="touch"||event.pointerType==="pen")activate(event);
    });
    root.addEventListener("touchend",activate,{passive:false});
    root.addEventListener("click",event=>{
      if(syntheticClick)return;
      const button=event.target?.closest?.("button");
      if(button&&Date.now()-(lastActivation.get(button)||0)<350){
        event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
      }
    },true);
  }
  bindUI(){
    $("app").addEventListener("click",event=>{if(event.target.closest("button"))playSfx("button-click",.26);});
    document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click",()=>{this.activeTab=btn.dataset.tab;this.renderHub();}));
    $("hubContent").addEventListener("click",event=>{
      const building=event.target.closest("[data-building]");
      if(building){this.selectedBuilding=building.dataset.building;this.renderHub();return;}
      const heroCard=event.target.closest("[data-hero-detail]");
      if(heroCard){this.selectedHeroDetail=heroCard.dataset.heroDetail;this.selectedBuilding="training";this.renderHub();return;}
      const btn=event.target.closest("[data-action]");if(!btn)return;
      const action=btn.dataset.action;
      if(action==="start-tutorial")this.startTutorial();
      if(action==="new-run")this.startNewRun();
      if(action==="continue-run")this.resumeRun();
      if(action==="select-banner"){this.save.activeBanner=btn.dataset.banner;this.persist();this.renderHub();}
      if(action==="pull-one")this.pull(1);
      if(action==="pull-ten")this.pull(10);
      if(action==="reroll-banner")this.rerollBanner();
      if(action==="buy-hero-perk")this.buyHeroPerk(btn.dataset.hero);
      if(action==="buy-meta")this.buyMeta(btn.dataset.key);
      if(action==="show-all-heroes"){this.selectedBuilding="barracks";this.renderHub();}
      if(action==="toggle-team-hero")this.toggleTeamHero(btn.dataset.hero);
      if(action==="open-building"){this.selectedBuilding=btn.dataset.building;this.renderHub();}
      if(action==="back-to-roster"){this.selectedBuilding="barracks";this.renderHub();}
    });
    $("hubContent").addEventListener("change",event=>{
      const select=event.target.closest("[data-slot]");if(!select)return;
      const slot=Number(select.dataset.slot),key=select.value;
      const other=this.save.team.indexOf(key);
      if(other>=0&&other!==slot){const old=this.save.team[slot];this.save.team[slot]=key;this.save.team[other]=old;}
      else this.save.team[slot]=key;
      this.persist();this.renderHub();
    });
    $("arenaModal").addEventListener("click",event=>{
      const btn=event.target.closest("[data-modal-action]");if(btn)this.handleModalAction(btn.dataset.modalAction);
    });
    $("openShop").addEventListener("click",()=>this.toggleShop(true));
    $("closeShop").addEventListener("click",()=>this.toggleShop(false));
    $("shopHeroTabs").addEventListener("click",event=>{
      const btn=event.target.closest("[data-hero]");if(!btn)return;
      this.selectedShopHero=btn.dataset.hero;this.renderShop();
    });
    $("shopItems").addEventListener("click",event=>{
      const btn=event.target.closest("[data-item]");if(btn)this.buyItem(btn.dataset.item);
    });
    $("pauseToggle").addEventListener("click",()=>this.togglePause());
    $("leaveArena").addEventListener("click",()=>this.showPauseModal());
    $("cursorLockToggle").addEventListener("click",()=>this.arenaScene?.togglePointerLock());
    $("speedToggle").addEventListener("click",()=>{
      if(!this.arenaScene)return;this.arenaScene.setSpeed(this.arenaScene.speed===1?2:1);
      $("speedToggle").textContent="Скорость ×"+this.arenaScene.speed;
    });
    window.addEventListener("beforeunload",()=>this.persist());
    document.addEventListener("visibilitychange",()=>{if(document.hidden)this.persist();});
    window.addEventListener("resize",()=>this.checkOrientation());
    this.checkOrientation();
  }
  bindDiagnostics(){
    const panel=$("debugOverlay");
    if(!panel)return;
    this.debugVisible=new URLSearchParams(location.search).get("debug")==="1";
    panel.hidden=!this.debugVisible;
    document.addEventListener("keydown",event=>{
      if(event.key==="F3"){this.debugVisible=!this.debugVisible;panel.hidden=!this.debugVisible;this.refreshDiagnostics();event.preventDefault();}
    });
    this.refreshDiagnostics();
  }
  refreshDiagnostics(){
    const panel=$("debugOverlay");if(!panel||panel.hidden)return;
    const s=window.__GAME_STATS__||{};
    panel.textContent="ASCENSION DEBUG  ·  F3\n"+"FPS "+(s.fps??0)+"  |  frame "+(s.frameMs??0)+" ms\n"+"Units "+(s.activeUnits??0)+"  ·  FX "+(s.effects??0)+"  ·  objects "+(s.gameObjects??0);
  }
  checkOrientation(){}
  updateTop(){
    $("essenceCount").textContent=Math.floor(this.save.essence);
    $("dustCount").textContent=Math.floor(this.save.dust);
    $("prestigeLabel").textContent="Престиж "+(this.save.prestiges+1);
    $("goldCount").textContent=this.run?.gold??0;
    $("stageTitle").textContent="Этап "+(this.run?.stage||1);
    $("waveLabel").textContent="Волна 0/"+(C.PROGRESSION.wavesPerStage[(this.run?.stage||1)-1]||3);
  }
  heroSpriteStyle(key){
    const frame=heroArtFrame(key);
    if(frame>=0)return "background-image:url('./assets/art-atlas.webp');background-size:800% 400%;background-position:"+atlasBackgroundPosition(frame,8,4)+";";
    const legacy=Math.max(0,C.HEROES.findIndex(hero=>hero.key===key));
    return "background-image:url('./assets/unit-atlas.svg');background-size:500% 600%;background-position:"+atlasBackgroundPosition(legacy,5,6)+";";
  }
  heroPortrait(key,small=false){
    return '<span class="sprite-portrait '+(small?"small":"")+'" style="'+this.heroSpriteStyle(key)+'" aria-hidden="true"></span>';
  }
  uiIconStyle(frame){return "background-image:url('./assets/ui/ui-icons-atlas.webp');background-size:800% 400%;background-position:"+atlasBackgroundPosition(frame,8,4)+";";}
  abilityIcon(key,label){
    const frame=ABILITY_VFX_FRAME[key]??0;
    return '<span class="game-icon ability-icon" style="background-image:url(\'./assets/vfx/vfx-atlas.webp\');background-size:600% 300%;background-position:'+atlasBackgroundPosition(frame,6,3)+';" title="'+esc(label||key)+'" aria-label="'+esc(label||key)+'"></span>';
  }
  itemIcon(key){const frame=ITEM_ICON_FRAME[key]??0;return '<span class="game-icon item-icon" style="'+this.uiIconStyle(frame)+'" aria-hidden="true"></span>';}
  renderHub(){
    setAudioScene("hub");
    if(window.__GAME_STATS__)window.__GAME_STATS__.scene="hub";
    this.refreshDiagnostics();
    $("hubView").classList.add("active");$("arenaView").classList.remove("active");
    const host=$("hubContent");
    const team=this.save.team.slice(0,3).map((key,i)=>{
      const h=getHero(key);if(!h)return "";
      return '<button class="hub-team-card '+(this.selectedHeroDetail===key?"selected":"")+'" data-hero-detail="'+esc(key)+'">'+this.heroPortrait(key)+'<b>'+esc(h.name)+'</b><small>'+esc(h.role)+" · Lv."+((this.save.heroPerks?.[key]||0)+1)+'</small></button>';
    }).join("");
    const progress=this.run?.completedStages||0,stage=this.run?.stage||1;
    const steps=[1,2,3,4].map(n=>'<i class="'+(n<=progress?"done":"")+'"></i>').join("");
    const status=!this.save.tutorialDone
      ? '<small>ПЕРВЫЙ ВХОД</small><strong>Обучение ещё не пройдено</strong><p>Освой бой, ручную покупку предметов и управление целью.</p>'
      : '<small>ПРЕСТИЖ '+(this.save.prestiges+1)+'</small><strong>Этап '+stage+' из 4</strong><div class="hub-progress">'+steps+'</div><p>'+(this.run?"Забег сохранён. Золото: "+this.run.gold:"База готова к следующему походу.")+'</p>';
    const buildings=[
      ["castle","keep","Замок"],["barracks","barracks","Казармы"],["forge","forge","Кузница"],
      ["portal","portal","Портал"],["market","market","Лавка"],["shrine","shrine","Святилище"],["training","training","Площадка героев"]
    ];
    const hotspots=buildings.map(b=>'<button class="building-hotspot '+b[0]+' '+(this.selectedBuilding===b[1]?"active":"")+'" data-building="'+b[1]+'">'+b[2]+'</button>').join("");
    const canStart=this.save.tutorialDone;
    host.innerHTML='<div class="hub-screen">'+
      '<section class="hub-map">'+
        '<div class="hub-map-top"><strong>ASCENSION</strong><span>ЦИТАДЕЛЬ · ПРЕСТИЖ I</span></div>'+
        '<div class="hub-status">'+status+'</div>'+
        hotspots+
        '<button class="hub-start" data-action="'+(!this.save.tutorialDone?"start-tutorial":(this.run?"continue-run":"new-run"))+'">'+(!this.save.tutorialDone?"Начать обучение":(this.run?"Продолжить забег":"⚔  Начать бой"))+'</button>'+
      '</section>'+
      '<section class="hub-bottom">'+
        '<div class="hub-team-panel"><div class="hub-panel-head"><strong>ОТРЯД · '+this.save.team.length+'/3</strong><button class="secondary-button" data-building="barracks">Изменить</button></div><div class="hub-team-cards">'+team+'</div>'+
        '<div class="team-synergy">'+(C.SYNERGIES.filter(x=>x.heroes.every(k=>this.save.team.includes(k))).map(x=>esc(x.name)+" · "+esc(x.effect)).join("<br>")||"Собери подходящую пару, чтобы открыть синергию.")+'</div></div>'+
        '<div class="hub-drawer"><div class="drawer-head"><strong>'+this.buildingTitle(this.selectedBuilding)+'</strong><span class="note">'+this.buildingSubtitle(this.selectedBuilding)+'</span></div><div class="drawer-content">'+this.renderBuildingContent()+'</div></div>'+
      '</section></div>';
    this.updateTop();
    if(this.offlineToast){this.toast(this.offlineToast);this.offlineToast=null;}
    window.__GAME_STATS__={scene:"hub",fps:0,stage:this.run?.stage||0,wave:0,gold:this.run?.gold||0,enemies:0};
  }
  buildingTitle(key){
    return ({keep:"ЦИТАДЕЛЬ",barracks:"КАЗАРМЫ",training:"ГЕРОЙ · ЛИЧНОЕ ДЕЛО",forge:"КУЗНИЦА",market:"ТОРГОВАЯ ЛАВКА",portal:"ПОРТАЛ ГЕРОЕВ",shrine:"СВЯТИЛИЩЕ МЕТЫ"})[key]||"ЦИТАДЕЛЬ";
  }
  buildingSubtitle(key){
    return ({keep:"Управление престижем и походом",barracks:"Состав команды и коллекция",training:"История · навыки · развитие",forge:"Снаряжение и подготовка",market:"Предметы и расходники",portal:"Призывы и гарантии",shrine:"Постоянные улучшения"})[key]||"База";
  }
  renderBuildingContent(){
    if(this.selectedBuilding==="barracks")return this.renderTeamTab();
    if(this.selectedBuilding==="training")return this.renderHeroDetail(this.selectedHeroDetail);
    if(this.selectedBuilding==="portal")return this.renderPortalTab();
    if(this.selectedBuilding==="shrine")return this.renderMetaTab();
    if(this.selectedBuilding==="forge"||this.selectedBuilding==="market")return this.renderHubMarket();
    return this.renderKeepPanel();
  }
  renderKeepPanel(){
    const stage=this.run?.stage||1,progress=this.run?.completedStages||0;
    const button=!this.save.tutorialDone
      ? '<button class="primary-button" data-action="start-tutorial">Начать обучение</button>'
      : this.run
        ? '<div class="button-row"><button class="primary-button" data-action="continue-run">Продолжить этап '+stage+'</button><button class="danger-button" data-action="new-run">Сбросить забег</button></div>'
        : '<button class="primary-button" data-action="new-run">Начать первый этап</button>';
    return '<div class="eyebrow">ГЛАВНОЕ ЗДАНИЕ</div><h1>Цитадель Вознесения</h1><p class="lead">Отсюда начинается каждый поход. Собирай отряд в казармах, усиливай героев, открывай новые судьбы через портал и проходи четыре испытания первого престижа.</p>'+
      '<div class="stat-strip"><div class="stat"><strong>'+stage+'/4</strong><small>этап забега</small></div><div class="stat"><strong>'+progress+'/4</strong><small>победы</small></div><div class="stat"><strong>'+this.save.owned.length+'</strong><small>героев открыто</small></div></div>'+
      '<div class="button-row">'+button+'</div><p class="note">Золото используется в бою. Эссенция открывает мета-улучшения и призывы; дубликаты превращаются в пыль.</p>';
  }
  renderHubMarket(){
    return '<div class="eyebrow">КУЗНИЦА И СНАРЯЖЕНИЕ</div><h1>Подготовка к походу</h1><p class="lead">В бою предметы покупаются вручную за золото и назначаются конкретному герою. Открой магазин во время забега, чтобы покупать предметы прямо на линии.</p>'+
      '<div class="shop-items">'+C.ITEMS.map(item=>'<div class="shop-item"><strong>'+esc(item.name)+'</strong><p>'+esc(item.desc)+'</p><small>'+item.cost+' золота · доступно в бою</small></div>').join("")+'</div>'+
      '<div class="button-row"><button class="primary-button" data-action="'+(this.run?"continue-run":"new-run")+'">'+(this.run?"Вернуться в забег":"Начать поход")+'</button><button class="secondary-button" data-building="barracks">Выбрать героя</button></div>';
  }
  renderHeroDetail(heroKey){
    const h=getHero(heroKey)||getHero("guard"),owned=this.save.owned.includes(h.key);
    const level=this.save.heroPerks?.[h.key]||0,cost=(level+1)*60;
    const baseStats=C.ROLE_STATS[h.role]||C.ROLE_STATS.fighter;
    const heroStats={hp:h.hp||baseStats.hp,damage:h.damage||baseStats.damage,range:h.range||baseStats.range,speed:h.speed||baseStats.speed};
    const lore={
      guard:"Страж вырос в крепости на северной границе Нави. Когда старые ворота пали, он остался последним между тьмой и людьми — и поклялся больше не отступать.",
      spear:"Копейщица — охотница из пограничных поселений. Она знает слабые места чудовищ и наносит короткие, точные удары, не позволяя врагу приблизиться.",
      archer:"Лучница родилась среди лесных дозорных. Её стрелы находят цель даже сквозь болотный туман, а каждый бой делает её взгляд ещё точнее.",
      healer:"Целительница служила при древнем источнике. Она лечит раны отряда и удерживает союзников на линии, пока остальные наносят решающий удар.",
      bomber:"Подрывник собирает запретные смеси из пепла, спор и болотного газа. Его ловушки опасны для врага, но требуют аккуратного выбора момента.",
      viy:"Вий — каменный страж старого кургана. Он открывает глаза лишь тогда, когда нарушают покой мёртвых, и принимает на себя удары, предназначенные его спутникам.",
      volkh:"Волх странствует между забытыми капищами. Он оставляет кровавый след на врагах и не прекращает погоню, пока не исполнит древнюю клятву.",
      sirin:"Сирин поёт над лесными озёрами. Её голос проходит сквозь строй противника, а мелодия помогает союзникам пережить самую тяжёлую схватку.",
      mara:"Мара приходит в сны тех, кто заблудился в тумане. Она смешивает яд и иллюзии, превращая спокойную поляну в смертельную ловушку.",
      rusalka:"Русалка охраняет затопленные мосты. Вода слушается её жеста: она смывает раны союзников и укрывает их холодной защитной волной.",
      leshiy:"Леший — хозяин чащи и хранитель звериных троп. Он поднимает корни из земли и зовёт лесных стражей, когда чужаки подходят к его владениям.",
      morozko:"Морозко хранит границу вечной зимы. Его печати сковывают движение врагов и гасят их боевой пыл.",
      zhar:"Жар-птица возрождается из пепла старых святынь. Каждое перо хранит искру, способную обрушиться на врага повторной волной огня.",
      vedma:"Болотница живёт на границе трёх топей. Её отвары лечат тех, кто заслужил доверие, и отравляют тех, кто пришёл с оружием.",
      "kościej":"Кощей спрятал свою смерть за семью замками. Он вытягивает силы из противников и превращает чужую жизнь в собственную броню.",
      bereginya:"Берегиня — хранительница домашнего огня и семейных оберегов. Её круг защищает союзников, а благословение помогает им вернуться в строй.",
      zmey:"Змей Горыныч родился в огненной расщелине. Три головы спорят о добыче, но в бою дышат в унисон и превращают линию в пылающий коридор.",
      perun:"Перун несёт гром над древними дорогами. Он наказывает ослабленных врагов молнией и первым вступает в бой, когда требуется решающий удар.",
      alkonost:"Алконост поёт о рассвете, которого никто не видел. Её голос повторяет лучшие атаки и обращает страх противника в силу отряда.",
      chernobog:"Чернобог пришёл из пространства между мирами. Он замедляет врагов тенью и поглощает их жизненную силу, чтобы оставаться на поле боя.",
      domovoi:"Домовой живёт в стенах старой крепости. Он кажется маленьким и безобидным, пока не начинает защищать тех, кого считает своей семьёй.",
      poludnica:"Полудница появляется на пустых полях в самый жаркий час. Её знак не даёт врагу скрыться, а точные удары находят цель сквозь пыль.",
      upyr:"Упырь пробудился в кургане после долгой зимы. Он питается силой противника и становится опаснее по мере затягивания боя.",
      zorya:"Зоря открывает утро над пограничными башнями. Её свет исцеляет союзников и лишает противников возможности ответить вовремя.",
      nav:"Навь — голос забытых могил. Она приносит с собой холодный прах, отравляющий тех, кто задержался на проклятой земле.",
      strannik:"Странник не помнит своего первого имени. Он пересекает дороги между мирами и наносит один точный удар там, где враг считает себя в безопасности."
    };
    const qNames={shield:"Каменная защита",pierce:"Пробивающий выпад",volley:"Залп трёх стрел",heal:"Живой источник",bomb:"Гремучая смесь",ward:"Оберег",bleed:"Кровавый след",drain:"Поглощение",frost:"Морозная печать",poison:"Токсичный след",summon:"Зов стража",execute:"Приговор",dash:"Рывок",mark:"Метка цели"};
    const wNames={taunt:"Вызов",dash:"Стремительный шаг",retreat:"Отход",bless:"Благословение",mine:"Скрытая мина",ward:"Оберег",echo:"Эхо удара",silence:"Немота",poison:"Ядовитая зона",drain:"Кража жизни",lifesteal:"Голод крови",mark:"Знак охотника"};
    const qDesc={shield:"Снижает входящий урон и удерживает внимание противников.",pierce:"Пробивает несколько целей на одной линии.",volley:"Быстро поражает несколько врагов в радиусе атаки.",heal:"Восстанавливает здоровье наиболее раненому союзнику.",bomb:"Взрывает область и задевает группу врагов.",ward:"Накладывает защитный щит на себя или союзника.",bleed:"Накладывает периодический урон и усиливает первый удар.",drain:"Наносит урон и возвращает часть здоровья герою.",frost:"Замедляет цель и мешает ей выйти из боя.",poison:"Оставляет опасную область с периодическим уроном.",summon:"Призывает помощника на линию.",execute:"Усиливает удар по ослабленной цели.",dash:"Сближает героя с противником.",mark:"Помечает цель, увеличивая получаемый ею урон."};
    const wDesc={taunt:"Провоцирует врагов рядом и защищает союзников.",dash:"Быстро меняет позицию и сокращает дистанцию.",retreat:"Отходит от опасности, сохраняя дальнюю дистанцию.",bless:"Усиливает союзника и ускоряет восстановление.",mine:"Оставляет ловушку на пути врага.",ward:"Создаёт дополнительный защитный барьер.",echo:"Повторяет часть следующей атаки.",silence:"На короткое время мешает врагу применять умения.",poison:"Распространяет яд на ближайших противников.",drain:"Похищает жизненную силу противника.",lifesteal:"Временно усиливает вампиризм от атак.",mark:"Накладывает метку для приоритетной атаки."};
    const sprite=this.heroPortrait(h.key);
    return '<div class="hero-detail"><div class="hero-detail-art">'+sprite+'</div><div class="hero-detail-info">'+
      '<div class="eyebrow">'+(owned?"ОТКРЫТЫЙ ГЕРОЙ":"ЗАПИСЬ АРХИВА")+' · '+esc(h.rarity.toUpperCase())+'</div><h2>'+esc(h.name)+'</h2><div class="hero-role">'+esc(h.role.toUpperCase())+' · УРОВЕНЬ '+(level+1)+'</div><p class="hero-short">'+esc(h.short)+'</p><div class="hero-stats"><span>HP <b>'+heroStats.hp+'</b></span><span>Урон <b>'+Math.round(heroStats.damage)+'</b></span><span>Дальность <b>'+heroStats.range+'</b></span><span>Скорость <b>'+heroStats.speed+'</b></span></div>'+
      '<div class="eyebrow">ИСТОРИЯ</div><div class="hero-lore">'+esc(lore[h.key]||"Этот герой пришёл из одного из забытых миров. Его прошлое связано с разломами Нави, а сила раскрывается через сражения и личные знаки.")+'</div>'+
      '<div class="hero-skill-grid"><div class="hero-skill">'+this.abilityIcon(h.q,"Q · "+(qNames[h.q]||h.tag))+'<span class="skill-key">Q</span><div><b>'+esc(qNames[h.q]||h.tag)+'</b><small>'+esc(qDesc[h.q]||"Боевой навык, который помогает отряду контролировать линию.")+'</small></div></div>'+
      '<div class="hero-skill">'+this.abilityIcon(h.w,"W · "+(wNames[h.w]||"Тактический приём"))+'<span class="skill-key">W</span><div><b>'+esc(wNames[h.w]||"Тактический приём")+'</b><small>'+esc(wDesc[h.w]||"Тактический приём для выживания или добивания цели.")+'</small></div></div></div>'+
      '<div class="hero-detail-actions"><span class="note">Пробуждение: '+level+'/3 · '+cost+' пыли</span>'+
      '<button class="primary-button" data-action="buy-hero-perk" data-hero="'+h.key+'" '+(!owned||level>=3||this.save.dust<cost?"disabled":"")+'>'+(!owned?"Нужно открыть героя":level>=3?"Максимальный уровень":"Пробудить · "+cost+" ◆")+'</button>'+
      '<button class="secondary-button" data-action="toggle-team-hero" data-hero="'+h.key+'" '+(!owned?"disabled":"")+'>'+(this.save.team.includes(h.key)?"В составе отряда":"Добавить в отряд")+'</button>'+
      '<button class="secondary-button" data-action="back-to-roster">Назад к героям</button></div></div></div>';
  }
  renderRunTab(){
    const run=this.run;
    if(!this.save.tutorialDone){
      return '<div class="hub-hero"><div><div class="eyebrow">ПЕРВЫЙ ВХОД · ОБУЧЕНИЕ</div><h1>ПУТЬ ВОЗНЕСЕНИЯ</h1><p class="lead">Ты не управляешь героями напрямую. Собирай отряд, следи за линией, помогай курсором, покупай предметы и учись читать атаки босса. Обучение специально завершится поражением: это часть истории, а не ошибка.</p><div class="stat-strip"><div class="stat"><strong>3</strong><small>героя в команде</small></div><div class="stat"><strong>4</strong><small>этапа первого престижа</small></div><div class="stat"><strong>60</strong><small>Эссенции за обучение</small></div></div><button class="primary-button" data-action="start-tutorial">Начать обучение</button></div><div class="card panel-stack"><div class="eyebrow">КАК ИГРАТЬ</div><h2>Автономная команда</h2><p class="note">Герои сами выбирают цели, атакуют, отходят при опасности и используют две способности.</p><h3>Курсор</h3><p class="note">Наведи указатель на врага. На телефоне коснись врага, чтобы зафиксировать цель. Удары проходят автоматически по таймеру.</p><h3>Линия и лес</h3><p class="note">Волны идут к базам противников. Каждая четвёртая волна усилена. Лесные лагеря дают дополнительное золото.</p><h3>Босс</h3><p class="note">Прерывай каст, уничтожай искры и уводи курсор из зоны прицеливания.</p></div></div>';
    }
    const progress=run?run.completedStages:0;
    return '<div class="hub-hero"><div><div class="eyebrow">ХАБ · ПРЕСТИЖ '+(this.save.prestiges+1)+'</div><h1>ВОЗВРАЩЕНИЕ В ЛЕС</h1><p class="lead">Собери трёх героев, подготовь отряд и пробейся через четыре линии. Победа открывает следующий этап; поражение сохраняет заработанную Эссенцию.</p><div class="stat-strip"><div class="stat"><strong>'+(run?run.stage:1)+'/4</strong><small>текущий этап</small></div><div class="stat"><strong>'+(run?run.gold: C.ECONOMY.startGold)+'</strong><small>золото забега</small></div><div class="stat"><strong>'+progress+'/4</strong><small>пройдено</small></div></div><div class="button-row">'+(run?'<button class="primary-button" data-action="continue-run">Продолжить забег</button><button class="danger-button" data-action="new-run">Начать заново</button>':'<button class="primary-button" data-action="new-run">Начать первый этап</button>')+'</div><p class="note">Команда всегда состоит из трёх героев. Предметы в бою покупаются вручную. Золото теряется при поражении.</p></div><div class="card"><div class="eyebrow">МАРШРУТ ПРЕСТИЖА</div><h2>Четыре испытания</h2><div class="panel-stack">'+[1,2,3,4].map((n)=>'<div class="team-slot"><label>ЭТАП '+n+'</label><strong>'+["Забытый тракт","Болотная гряда","Каменный круг","Чертоги Нави"][n-1]+'</strong><p class="note">'+C.PROGRESSION.wavesPerStage[n-1]+' волны до босса</p></div>').join("")+'</div></div></div>';
  }
  renderTeamTab(){
    const owned=this.save.owned.map(key=>getHero(key)).filter(Boolean);
    const slots=this.save.team.map((key,i)=>'<div class="team-slot"><label>СЛОТ '+(i+1)+'</label><select data-slot="'+i+'">'+owned.map(h=>'<option value="'+esc(h.key)+'" '+(h.key===key?"selected":"")+'>'+esc(h.name)+' — '+esc(h.short)+'</option>').join("")+'</select></div>').join("");
    const cards=C.HEROES.map(h=>{
      const unlocked=this.save.owned.includes(h.key),selected=this.save.team.includes(h.key);
      return '<button class="hero-card '+(selected?"selected ":"")+(unlocked?"":"locked")+'" data-hero-detail="'+esc(h.key)+'" aria-label="'+esc(h.name)+(unlocked?"":" — закрыт")+'">'+
        '<div class="hero-title">'+this.heroPortrait(h.key,true)+esc(h.name)+'</div><p>'+esc(h.short)+'</p>'+
        '<div class="hero-meta"><span>'+esc(h.role)+'</span><span class="'+(unlocked?"":"locked-label")+'">'+(unlocked?esc(h.rarity.toUpperCase()):"ЗАКРЫТ")+'</span></div></button>';
    }).join("");
    const synergies=C.SYNERGIES.filter(item=>item.heroes.every(key=>this.save.team.includes(key)));
    return '<div class="eyebrow">КАЗАРМЫ · КОЛЛЕКЦИЯ</div><h1>Герои и отряд</h1><p class="lead">В первом престиже всегда три героя. Выбери портрет, чтобы изучить историю, навыки и характеристики. Закрытых героев можно получить через Портал.</p>'+
      '<div class="team-slots">'+slots+'</div><div class="card"><h3>Синергии отряда</h3>'+(synergies.length?synergies.map(item=>'<p class="note"><b>'+esc(item.name)+'</b> — '+esc(item.effect)+'</p>').join(""):'<p class="note">Пока нет активной синергии. Попробуй другую комбинацию героев.</p>')+'</div>'+
      '<div class="eyebrow" style="margin:14px 0 8px">ПОЛНЫЙ АРХИВ · '+C.HEROES.length+' ГЕРОЕВ</div><div class="hero-grid">'+cards+'</div>';
  }
  toggleTeamHero(heroKey){
    if(!this.save.owned.includes(heroKey))return;
    if(this.save.team.includes(heroKey)){
      this.toast("Этот герой уже входит в отряд.");
      return;
    }
    // The first prestige always has exactly three occupied hero slots.
    this.save.team=[...this.save.team.slice(0,2),heroKey];
    this.selectedHeroDetail=heroKey;
    this.persist();this.renderHub();
  }

  renderPortalTab(){
    const key=this.save.activeBanner||"standard",banner=C.GACHA.banners[key],g=this.save.gacha[key];
    const featured=getHero(g.customFeatured||banner.featured);
    const seasonal=getHero(this.save.gacha.seasonal.customFeatured||C.GACHA.banners.seasonal.featured);
    const discount=Math.max(0,10-(g.pulls||0));
    const priceOne=this.pullCost(1),priceTen=this.pullCost(10);
    const last=(g.last||[]).slice(0,10);
    return '<div class="eyebrow">ПОРТАЛ ГЕРОЕВ</div><h1>ЗОВ ЭССЕНЦИИ</h1><p class="lead">Выбирай: вложить ресурс в мету или рискнуть ради новой механики. Дубликаты превращаются в пыль, базовые статы не зависят от редкости.</p><div class="banner-card '+(key==="standard"?"active":"")+'"><div><div class="eyebrow">СТАНДАРТНЫЙ</div><h2>Портал судеб</h2><p>Все обычные, редкие, эпические и легендарные герои.</p></div><button class="secondary-button" data-action="select-banner" data-banner="standard">'+(key==="standard"?"Выбран":"Выбрать")+'</button></div><div class="banner-card '+(key==="seasonal"?"active":"")+'" style="margin-top:10px"><div><div class="eyebrow">СЕЗОННЫЙ</div><h2>Зов Нави</h2><p>Повышенное внимание к ограниченному герою: '+esc(seasonal.name)+'.</p></div><button class="secondary-button" data-action="select-banner" data-banner="seasonal">'+(key==="seasonal"?"Выбран":"Выбрать")+'</button></div><div class="pity-row"><span>Круток: <b>'+g.pulls+'</b></span><span>Гарантия Rare+: <b>'+Math.max(0,C.GACHA.hardPity-g.pity)+'</b></span><span>50/50: <b>'+(g.guaranteedFeatured?"гарант баннера":"активен")+'</b></span><span>Скидка: <b>'+(discount>0?discount+" круток":"использована")+'</b></span></div><div class="card"><div class="eyebrow">ГЕРОЙ БАННЕРА</div><h2>'+esc(featured.name)+'</h2><p class="note">'+esc(featured.short)+' · '+esc(featured.tag)+'</p><div class="button-row"><button class="primary-button" data-action="pull-one">Крутка · '+priceOne+' Эссенции</button><button class="secondary-button" data-action="pull-ten">10 круток · '+priceTen+' Эссенции</button></div><p class="note">Rare+ — базовый шанс 5%, soft pity с 70-й, hard pity на 80-й. После проигрыша 50/50 следующий Rare+ гарантированно баннерный.</p><div class="button-row"><button class="secondary-button" data-action="reroll-banner">Сменить фокус · 40 пыли</button></div></div>'+(last.length?'<h3 style="margin-top:18px">Последние результаты</h3><div class="result-list">'+last.map(r=>'<div class="result-item"><b class="rarity-'+esc(r.rarity)+'">'+esc(r.name)+'</b><br><span class="note">'+esc(r.rarity)+(r.duplicate?" · дубликат +"+r.dust+" пыли":" · новый герой")+'</span></div>').join("")+'</div>':"");
  }
  pullCost(count){
    const g=this.save.gacha[this.save.activeBanner];
    const discount=Math.max(0,10-(g.pulls||0));
    const rate= Math.max(.8,1-(this.save.meta.portalSpeed||0)*.02);
    if(count===10&&(g.pulls||0)===0)return Math.ceil(450*rate);
    let cost=0;
    for(let i=0;i<count;i++)cost+=i<discount?50:100;
    return Math.ceil(cost*rate);
  }
  pull(count){
    const key=this.save.activeBanner,g=this.save.gacha[key],cost=this.pullCost(count);
    if(this.save.essence<cost){this.toast("Недостаточно Эссенции.");return;}
    this.save.essence-=cost;
    const results=[];
    for(let i=0;i<count;i++){
      const banner=C.GACHA.banners[key],featuredKey=g.customFeatured||banner.featured;
      const roll=rollGacha({pity:g.pity,guaranteedFeatured:g.guaranteedFeatured,featuredKey});
      g.pity=roll.pity;g.guaranteedFeatured=roll.guaranteedFeatured;g.pulls++;
      let hero;
      const tierFeatured=(getHero(featuredKey)?.rarity===roll.rarity?featuredKey:banner.featuredByRarity?.[roll.rarity])||null;
      if(roll.isFeatured&&tierFeatured)hero=getHero(tierFeatured);
      const pool=getGachaPool(C.HEROES,roll.rarity,tierFeatured,roll.isFeatured);
      if(!hero&&pool.length)hero=getHero(pool[Math.floor(Math.random()*pool.length)].key);
      if(!hero){const fallback=C.HEROES.filter(h=>h.rarity!=="free");hero=getHero(fallback[Math.floor(Math.random()*fallback.length)].key);}
      const duplicate=this.save.owned.includes(hero.key),dust=duplicate?(C.GACHA.dust[hero.rarity]||10):0;
      if(duplicate)this.save.dust+=dust;else this.save.owned.push(hero.key);
      results.push({key:hero.key,name:hero.name,rarity:hero.rarity,duplicate,dust});
    }
    g.last=results.concat(g.last||[]).slice(0,12);
    this.persist();this.updateTop();this.renderHub();
    const newCount=results.filter(r=>!r.duplicate).length;
    this.toast("Портал открыт: "+newCount+" новых героев, "+results.filter(r=>r.duplicate).reduce((s,r)=>s+r.dust,0)+" пыли.");
  }
  renderMetaTab(){
    const groups=[["base","БАЗА","Экономика и строения"],["heroes","ГЕРОИ","Сила и роли"],["cursor","КУРСОР","Активный контроль"]];
    const perks=this.save.owned.map(key=>{
      const h=getHero(key),level=this.save.heroPerks?.[key]||0,cost=(level+1)*60;
      return '<div class="meta-upgrade"><b>'+esc(h.name)+'</b><p>Личный знак: +5% к HP и урону за уровень.</p><div class="upgrade-foot"><span>Уровень '+level+'/3 · '+(level>=3?"MAX":cost+" ◆")+'</span><button class="secondary-button" data-action="buy-hero-perk" data-hero="'+key+'" '+(level>=3||this.save.dust<cost?"disabled":"")+'>Улучшить</button></div></div>';
    }).join("");
    return '<div class="eyebrow">МЕТА-ПРОГРЕСС</div><h1>ТРИ ИСТОЧНИКА СИЛЫ</h1><p class="lead">База улучшает экономику и защиту, герои — свои боевые параметры, курсор — активное вмешательство. Эффекты не умножаются бесконтрольно друг на друга.</p><div class="meta-grid">'+groups.map(group=>'<section class="meta-tree"><div class="eyebrow">'+group[1]+'</div><h2>'+group[2]+'</h2>'+C.META.filter(m=>m.tree===group[0]).map(m=>{const level=this.save.meta[m.key]||0,cost=upgradeCost(m.baseCost,level);return '<div class="meta-upgrade"><b>'+esc(m.name)+'</b><p>'+esc(m.desc)+'</p><div class="upgrade-foot"><span>Уровень '+level+'/'+m.max+' · '+(level>=m.max?"MAX":cost+" ✧")+'</span><button class="secondary-button" data-action="buy-meta" data-key="'+m.key+'" '+(level>=m.max||this.save.essence<cost?"disabled":"")+'>Улучшить</button></div></div>';}).join("")+'</section>').join("")+'</div><section class="meta-tree" style="margin-top:12px"><div class="eyebrow">ПЕРСОНАЛЬНЫЕ ЗНАКИ · ПЫЛЬ</div><h2>Пробуждение коллекции</h2><p class="note">Дубликаты не дают +1 к характеристикам автоматически. Пыль тратится на отдельные знаки героев.</p>'+perks+'</section>';
  }
  buyHeroPerk(heroKey){
    const hero=getHero(heroKey);if(!hero)return;
    const level=this.save.heroPerks?.[heroKey]||0,cost=(level+1)*60;
    if(level>=3||this.save.dust<cost){this.toast("Недостаточно пыли или достигнут предел.");return;}
    this.save.dust-=cost;this.save.heroPerks ||= {};this.save.heroPerks[heroKey]=level+1;
    this.persist();this.renderHub();this.toast("Знак пробуждён: "+hero.name+".");
  }
  rerollBanner(){
    const key=this.save.activeBanner,g=this.save.gacha[key],cost=40;
    if(this.save.dust<cost){this.toast("Нужно 40 пыли для смены фокуса.");return;}
    const current=g.customFeatured||C.GACHA.banners[key].featured;
    const pool=C.HEROES.filter(h=>["rare","epic","legendary"].includes(h.rarity)&&h.key!==current);
    if(!pool.length){this.toast("Нет героев для смены фокуса.");return;}
    const next=pool[Math.floor(Math.random()*pool.length)];
    this.save.dust-=cost;g.customFeatured=next.key;this.persist();this.renderHub();this.toast("Фокус портала изменён: "+next.name+".");
  }
  buyMeta(key){
    const def=C.META.find(m=>m.key===key);if(!def)return;
    const level=this.save.meta[key]||0,cost=upgradeCost(def.baseCost,level);
    if(level>=def.max){this.toast("Достигнут предел улучшения.");return;}
    if(this.save.essence<cost){this.toast("Недостаточно Эссенции.");return;}
    this.save.essence-=cost;this.save.meta[key]=level+1;this.persist();this.renderHub();this.toast("Улучшение приобретено: "+def.name+".");
  }
  renderCodexTab(){
    const heroes=C.HEROES.map(h=>'<div class="result-item"><b class="rarity-'+esc(h.rarity)+'">'+esc(h.name)+'</b><br><span class="note">'+esc(h.role)+' · '+esc(h.short)+'</span><br><span class="note">'+(this.save.owned.includes(h.key)?"Открыт":"Закрыт")+'</span></div>').join("");
    return '<div class="eyebrow">АРХИВ</div><h1>ЛЕТОПИСЬ ГЕРОЕВ</h1><p class="lead">Редкость отражает сложность механики. Скины будут только визуальными и не изменят силу персонажа.</p><div class="result-list">'+heroes+'</div>';
  }
  roleIcon(role){return ({tank:"⬟",fighter:"⚔",carry:"➶",support:"✚",mage:"✧"})[role]||"◆";}
  toast(message){
    const el=$("hubToast");if(!el)return;el.textContent=message;el.classList.add("show");
    clearTimeout(this.toastTimer);this.toastTimer=setTimeout(()=>el.classList.remove("show"),2600);
  }
  startTutorial(){
    this.tutorialElapsed=0;this.tutorialBossShown=false;this.tutorialActive=true;this.resultHandled=false;
    this.run={stage:1,gold:260,completedStages:0,bossesKilled:0,wavesCleared:0,totalWaves:0,essenceEarned:0,heroItems:{}};
    this.startArena({stage:1,team:this.save.team.slice(0,C.PROGRESSION.teamSize),gold:260,tutorial:true,meta:{}});
  }
  startNewRun(){
    this.tutorialActive=false;
    this.run={stage:1,gold:C.ECONOMY.startGold+(this.save.meta.startingGold||0)*25,completedStages:0,bossesKilled:0,wavesCleared:0,totalWaves:0,essenceEarned:0,heroItems:{}};
    this.persist();this.startArena({stage:1});
  }
  resumeRun(){if(!this.run){this.startNewRun();return;}this.startArena({stage:this.run.stage||1});}
  startArena(options={}){
    setAudioScene("battle");
    $("hubView").classList.remove("active");$("arenaView").classList.add("active");$("shopPanel").hidden=true;$("arenaModal").hidden=true;
    const stage=options.stage||this.run?.stage||1;
    const session={
      stage,team:options.team||this.save.team,meta:this.save.meta,heroPerks:this.save.heroPerks,
      tutorial:!!options.tutorial,gold:options.gold??this.run?.gold??C.ECONOMY.startGold,
      waveOffset:this.run?.totalWaves||0,heroItems:this.run?.heroItems||{}
    };
    window.__ASCENSION_SESSION__=session;
    if(!this.arenaGame){
      const box=$("game").getBoundingClientRect();
      const ratio=box.width>100&&box.height>100?box.width/box.height:1280/720;
      const designHeight=ratio>1.82?Math.max(390,Math.min(720,Math.round(1280/ratio))):720;
      this.arenaGame=new Phaser.Game({
        type:Phaser.CANVAS,width:1280,height:designHeight,parent:"game",
        backgroundColor:"#0d160f",pixelArt:true,antialias:false,roundPixels:true,
        scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},
        render:{pixelArt:true,antialias:false,roundPixels:true},
        fps:{target:60,forceSetTimeOut:false},
        scene:[ArenaScene]
      });
    }else{
      this.arenaGame.scene.stop("ArenaScene");
      this.arenaGame.scene.start("ArenaScene",{session});
    }
    this.resultHandled=false;this.updateTop();
  }
  onArenaReady(scene){
    this.arenaScene=scene;this.selectedShopHero=(scene.session.team||this.save.team)[0]||"guard";
    this.refreshBattleUI(scene);this.refreshDiagnostics();
    $("goldCount").textContent=scene.session.gold||this.run?.gold||0;
    $("stageTitle").textContent="Этап "+scene.session.stage+" · "+["Забытый тракт","Болотная гряда","Каменный круг","Чертоги Нави"][scene.session.stage-1];
    $("waveLabel").textContent="Волна 0/"+scene.waveLimit;
    $("objectiveLabel").textContent="Фаза 1 · герои и крипы";
    $("cursorStatus").textContent=scene.session.tutorial?"Обучение: каснись врага":"Коснись врага или наведи курсор";
    $("battleHint").textContent=scene.session.tutorial?"Шаг 1/4: наблюдай — герой сам ищет цель и сражается.":"Герои управляются автоматически. Нажатия нужны только для курсора и магазина.";
    $("pauseToggle").textContent="Пауза";$("speedToggle").textContent="Скорость ×1";
  }
  onArenaEvent(type,value){
    if(type==="gold"){
      if(!this.run)this.run={stage:1,gold:0,completedStages:0,bossesKilled:0,wavesCleared:0,essenceEarned:0};
      const earned=this.tutorialActive?value:Math.round(value*(1+(this.save.meta.goldGain||0)*.05));
      this.run.gold=(this.run.gold||0)+earned;
      if(this.arenaScene)this.arenaScene.session.gold=this.run.gold;
      $("goldCount").textContent=this.run.gold;
      playSfx("coin-pickup",.22);
      if(!this.tutorialActive)this.persist();
    }
  }
  getRunState(){return this.run||{gold:0};}
  log(message){
    const el=$("battleLog");if(!el)return;
    const line=document.createElement("div");line.textContent=message;el.prepend(line);
    while(el.children.length>5)el.lastChild.remove();
  }
  refreshBattleUI(scene=this.arenaScene){
    if(!scene)return;
    const hs=scene.units.filter(u=>u.type==="hero"&&u.side==="L");
    const enemies=scene.units.filter(u=>u.type==="hero"&&u.side==="R");
    $("battleHeroes").innerHTML=hs.map(h=>'<div class="battle-hero">'+this.heroPortrait(h.heroKey,true)+'<strong>'+esc(h.label)+'</strong><small>'+(h.alive?"HP "+Math.max(0,Math.ceil(h.hp))+" / "+h.maxHp:"Погиб · возрождение")+'</small><div class="hp-track"><span style="width:'+Math.max(0,Math.min(100,h.hp/h.maxHp*100))+'%"></span></div></div>').join("");
    $("enemyHeroes").innerHTML=enemies.map(h=>'<div class="battle-hero enemy">'+this.heroPortrait(h.heroKey,true)+'<strong>'+esc(h.label)+'</strong><small>'+(h.alive?"HP "+Math.max(0,Math.ceil(h.hp))+" / "+h.maxHp:"Погиб")+'</small><div class="hp-track"><span style="width:'+Math.max(0,Math.min(100,h.hp/h.maxHp*100))+'%"></span></div></div>').join("")||'<p class="note">Вражеские герои повержены.</p>';
    $("waveLabel").textContent="Волна "+scene.wave+"/"+scene.waveLimit;
    $("goldCount").textContent=this.run?.gold??scene.session.gold??0;
    $("arenaScore").textContent=(scene.playerKills||0)+" : "+(scene.enemyKills||0);
    const elapsed=Math.max(0,Math.floor(scene.elapsed||0));$("arenaTimer").textContent=String(Math.floor(elapsed/60)).padStart(2,"0")+":"+String(elapsed%60).padStart(2,"0");
    $("cursorStatus").textContent=scene.cursorStun>0?"Курсор оглушён: "+scene.cursorStun.toFixed(1)+"с":scene.pointerLocked?"Мышь захвачена · Esc отпустит":scene.cursorTarget?"Цель выбрана · автоатака":"Наведи на врага · автоатака";
    const bossAlive=scene.boss&&scene.boss.alive;
    const towerAlive=scene.enemyTower&&scene.enemyTower.alive;
    const phase=bossAlive?"ФАЗА 3 · БОСС":towerAlive?"ФАЗА 1–2 · ГЕРОИ И ВОЛНЫ":"ФАЗА 3 · БОСС ПОСЛЕ ЗАЧИСТКИ";
    $("objectiveLabel").textContent=bossAlive?"Босс появился · уничтожьте его":towerAlive?"Победите вражеских героев и разрушьте башню":"Башня пала · добейте оставшихся противников";
    $("mapObjective").querySelector("strong").textContent=$("objectiveLabel").textContent;
    $("mapObjective").querySelector("span").textContent=bossAlive?"Босс открыт. Курсор атакует при наведении.":towerAlive?"Сначала вражеские герои и волны крипов.": "После зачистки появится босс.";
    $("battlePhase").textContent=phase;
    this.updateMiniMap(scene);this.updateBattlePlayerHud(scene);this.refreshDiagnostics();
  }
  updateBattlePlayerHud(scene=this.arenaScene){
    if(!scene)return;
    const heroes=scene.units.filter(u=>u.type==="hero"&&u.side==="L");
    const hero=heroes.find(u=>u.heroKey===this.selectedShopHero&&u.alive!==false)||heroes[0];
    if(!hero)return;
    $("battleActivePortrait").setAttribute("style",this.heroSpriteStyle(hero.heroKey));
    $("battleActiveName").textContent=hero.label;
    $("battleActiveHpText").textContent=Math.max(0,Math.ceil(hero.hp))+" / "+hero.maxHp+" HP";
    $("battleActiveHpFill").style.width=Math.max(0,Math.min(100,hero.hp/hero.maxHp*100))+"%";
    const def=getHero(hero.heroKey);
    $("battleAbilityIcons").innerHTML=def
      ? '<span class="battle-skill" title="Q · '+esc(def.q)+'">'+this.abilityIcon(def.q,"Q")+'<small>Q</small></span><span class="battle-skill" title="W · '+esc(def.w)+'">'+this.abilityIcon(def.w,"W")+'<small>W</small></span>'
      : "";
    const items=(hero.items||[]).slice(0,3);
    $("battleItemIcons").innerHTML=[0,1,2].map(i=>{const key=items[i];return '<span class="battle-item-slot '+(key?"filled":"")+'">'+(key?this.itemIcon(key):"")+'</span>';}).join("");
  }
  updateMiniMap(scene=this.arenaScene){
    const canvas=$("miniMapCanvas");if(!canvas||!scene)return;
    const ctx=canvas.getContext("2d");if(!ctx)return;
    const w=canvas.width,h=canvas.height;
    ctx.clearRect(0,0,w,h);ctx.fillStyle="#182a2b";ctx.fillRect(0,0,w,h);
    ctx.fillStyle="#66533d";ctx.fillRect(8,h/2-9,w-16,18);
    ctx.strokeStyle="#8b8060";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(8,h/2);ctx.lineTo(w-8,h/2);ctx.stroke();
    ctx.fillStyle="#6a9dc8";ctx.fillRect(5,h/2-14,6,28);
    ctx.fillStyle="#b9675b";ctx.fillRect(w-11,h/2-14,6,28);
    for(const unit of scene.units){
      if(!unit.alive||unit.type==="camp"||unit.type==="throne")continue;
      const x=8+(unit.x/1000)*(w-16),y=h/2+(unit.y/170)*(h*.39);
      ctx.fillStyle=unit.side==="L"?"#83c8ff":unit.side==="R"?"#fa8d80":"#e6c576";
      const r=unit.type==="hero"?3.6:unit.type==="tower"||unit.type==="boss"?4.5:2;
      ctx.fillRect(Math.round(x-r),Math.round(y-r),r*2,r*2);
    }
  }
  tutorialTick(dt){
    if(!this.tutorialActive||this.resultHandled)return;
    this.tutorialElapsed+=dt;
    if(this.tutorialElapsed>5&&this.tutorialElapsed<=14)$("battleHint").textContent="Шаг 2/4: наведи курсор на врага. На телефоне коснись цели — автоудары идут по таймеру.";
    if(this.tutorialElapsed>14&&this.tutorialElapsed<=25)$("battleHint").textContent="Шаг 3/4: открой магазин и купи предмет для Стража. Это твои 260 учебных золотых.";
    if(this.tutorialElapsed>25&&!this.tutorialBossShown){
      this.tutorialBossShown=true;this.arenaScene?.startTutorialBoss();
      $("battleHint").textContent="Шаг 4/4: нажми на красную область каста и уничтожь золотую искру.";
    }
    if(this.tutorialElapsed>46)this.onArenaLose({stage:1,waves:1,boss:false,tutorial:true});
  }
  onArenaWin(result){
    if(this.resultHandled)return;this.resultHandled=true;
    if(this.tutorialActive){this.resultHandled=false;this.onArenaLose({stage:1,waves:1,boss:false,tutorial:true});return;}
    const stage=result.stage||this.run?.stage||1;
    if(this.run){this.run.completedStages++;this.run.bossesKilled++;this.run.wavesCleared+=result.waves||0;this.run.totalWaves=(this.run.totalWaves||0)+(result.waves||0);}
    this.save.essence+=C.ECONOMY.stageEssence+C.ECONOMY.bossEssence;
    this.run.essenceEarned=(this.run.essenceEarned||0)+C.ECONOMY.stageEssence+C.ECONOMY.bossEssence;
    this.persist();this.updateTop();playSfx("level-up",.48);
    if(this.arenaScene)this.arenaScene.setPaused(true);
    if(stage>=C.PROGRESSION.stages){
      this.save.prestiges++;const earned=this.run.essenceEarned;
      this.run=null;this.persist();this.showArenaModal("ПРЕСТИЖ ПРОЙДЕН","Четыре линии очищены. Получено "+earned+" Эссенции за боссов и глубину. Теперь в хабе можно усилить отряд или открыть новых героев.","Вернуться в хаб","back-hub");
    }else{
      this.run.stage=stage+1;this.persist();
      this.showArenaModal("ЭТАП ПРОЙДЕН","Босс повержен. +"+(C.ECONOMY.stageEssence+C.ECONOMY.bossEssence)+" Эссенции. Золото забега сохранено: "+this.run.gold+". Следующая линия будет опаснее.","Следующий этап","continue-stage","В хаб","back-hub");
    }
  }
  onArenaLose(result){
    if(this.resultHandled)return;this.resultHandled=true;
    if(result.tutorial||this.tutorialActive){
      this.tutorialActive=false;this.save.tutorialDone=true;this.save.essence+=C.ECONOMY.tutorialEssence;
      this.run=null;this.persist();this.updateTop();
      if(this.arenaScene)this.arenaScene.setPaused(true);
      this.showArenaModal("ОБУЧЕНИЕ ЗАВЕРШЕНО","Это поражение было частью обучения. Ты получил стартовые 60 Эссенции. Теперь можно собрать команду и попробовать пройти первый престиж.","В хаб","back-hub");
      return;
    }
    const partial=Math.max(0,result.waves||0)*C.ECONOMY.partialWaveEssence;
    this.save.essence+=partial;
    const kept=this.run?.essenceEarned||0;
    if(this.arenaScene)this.arenaScene.setPaused(true);
    this.run=null;this.persist();this.updateTop();
    this.showArenaModal("ПОРАЖЕНИЕ","Трон пал на этапе "+result.stage+". За глубину и волны получено +"+partial+" Эссенции. Ранее заработанная Эссенция сохранена. Потеряно только золото незавершённого забега.","Вернуться в хаб","back-hub");
  }
  showArenaModal(title,body,primary,action,secondary,secondaryAction){
    const modal=$("arenaModal");modal.hidden=false;
    modal.innerHTML='<div class="modal-card"><div class="eyebrow">ASCENSION · ПРЕСТИЖ I</div><h2>'+esc(title)+'</h2><p>'+esc(body)+'</p><div class="button-row"><button class="primary-button" data-modal-action="'+action+'">'+esc(primary)+'</button>'+(secondary?'<button class="secondary-button" data-modal-action="'+secondaryAction+'">'+esc(secondary)+'</button>':"")+'</div></div>';
  }
  handleModalAction(action){
    if(action==="continue-stage"){this.startArena({stage:this.run?.stage||2});return;}
    if(action==="back-hub"){if(this.arenaGame)this.arenaGame.scene.stop("ArenaScene");this.arenaScene=null;this.tutorialActive=false;$("arenaModal").hidden=true;this.renderHub();return;}
    if(action==="resume"){if(this.arenaScene)this.arenaScene.setPaused(false);$("arenaModal").hidden=true;return;}
    if(action==="retire-run"){this.onArenaLose({stage:this.run?.stage||1,waves:this.arenaScene?.wave||0});return;}
  }
  showPauseModal(){
    if(!this.arenaScene||this.resultHandled)return;
    this.arenaScene.setPaused(true);
    this.showArenaModal("ПАУЗА","Забег можно продолжить или завершить. При выходе ты получишь Эссенцию за уже пройденные волны.","Продолжить","resume","Покинуть линию","retire-run");
  }
  togglePause(){
    if(!this.arenaScene||this.resultHandled)return;
    if(this.arenaScene.paused){this.arenaScene.setPaused(false);$("arenaModal").hidden=true;$("pauseToggle").textContent="Пауза";}
    else this.showPauseModal();
  }
  toggleShop(open){
    if(!this.arenaScene||this.resultHandled)return;
    $("shopPanel").hidden=!open;
    if(open){this.arenaScene.setPaused(true);this.renderShop();}
    else if($("arenaModal").hidden)this.arenaScene.setPaused(false);
  }
  renderShop(){
    const hs=(this.arenaScene?.session.team||this.save.team).map(k=>getHero(k)).filter(Boolean);
    if(!hs.some(h=>h.key===this.selectedShopHero))this.selectedShopHero=hs[0]?.key||"guard";
    $("shopHeroTabs").innerHTML=hs.map(h=>'<button data-hero="'+h.key+'" class="'+(h.key===this.selectedShopHero?"active":"")+'">'+esc(h.name)+'</button>').join("");
    const hero=this.arenaScene?.units.find(u=>u.type==="hero"&&u.side==="L"&&u.heroKey===this.selectedShopHero);
    $("shopItems").innerHTML=C.ITEMS.map(item=>{
      const owned=hero?.items?.includes(item.key),full=(hero?.items?.length||0)>=3;
      return '<div class="shop-item has-icon">'+this.itemIcon(item.key)+'<div class="shop-item-copy"><strong>'+esc(item.name)+'</strong><p>'+esc(item.desc)+'</p></div><button class="secondary-button shop-buy" data-item="'+item.key+'" '+(!this.run||this.run.gold<item.cost||owned||full?"disabled":"")+'>'+ (owned?"Уже куплен":full?"Инвентарь заполнен":item.cost+" золота")+'</button></div>';
    }).join("");
  }
  buyItem(itemKey){
    const item=C.ITEMS.find(i=>i.key===itemKey),hero=this.arenaScene?.units.find(u=>u.type==="hero"&&u.side==="L"&&u.heroKey===this.selectedShopHero);
    if(!item||!hero||!this.run)return;
    if(this.run.gold<item.cost){this.toast("Недостаточно золота.");return;}
    if(hero.items?.includes(item.key)){this.toast("Этот предмет уже куплен.");return;}
    if((hero.items?.length||0)>=3){this.toast("У героя заполнен инвентарь.");return;}
    this.run.gold-=item.cost;this.run.heroItems ||= {};this.run.heroItems[this.selectedShopHero] ||= [];this.run.heroItems[this.selectedShopHero].push(item.key);this.arenaScene.applyItemToHero(hero,item);
    playSfx("coin-pickup",.4);
    if(!this.tutorialActive)this.persist();this.updateTop();this.renderShop();this.refreshBattleUI();
    this.toast(item.name+" куплен для "+hero.label+".");
  }
}

const app=new AscensionApp();