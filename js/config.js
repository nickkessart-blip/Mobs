export const CONFIG = {
  VERSION: "0.1.0",
  WIDTH: 1280,
  HEIGHT: 720,
  ARENA: {
    laneMin: 0, laneMax: 1000, laneHalfWidth: 54, jungleLimit: 120,
    spawnLeft: 122, spawnRight: 878, heroVision: 260, minionVision: 140,
    maxUnits: 52, maxEffects: 100, aiThink: 0.25, towerThink: 0.30,
    hudUpdate: 0.10, fixedMaxDt: 0.05, waveInterval: 18,
    meleePerWave: 3, rangedPerWave: 1, fortifiedEvery: 4,
    meleeHp: 92, meleeDamage: 12, meleeSpeed: 30, meleeRange: 24, meleeCd: 1.25,
    rangedHp: 66, rangedDamage: 15, rangedSpeed: 25, rangedRange: 112, rangedCd: 1.55,
    fortifiedHp: 310, fortifiedDamage: 27, fortifiedSpeed: 20, fortifiedRange: 28, fortifiedCd: 1.65,
    towerRange: 178, towerDamage: 31, towerCd: 1.20,
    baseRange: 32, respawnTime: 9, cursorTargetLock: 3,
    cursorCd: 0.55, cursorBossCap: 18, cursorBossDps: 28, cursorTowerCap: 12,
    cursorMinDamage: 3, cursorMaxDamage: 20,
    neutralCampReward: 40, neutralRespawn: 0,
    campPositions: [{x:340,y:-112},{x:660,y:112}],
    campGuardCount: 2, campGuardHp: 100, campGuardDamage: 17,
    campGuardRange: 28, campGuardCd: 1.4, campGuardSpeed: 18,
    castInterval: 10, castDuration: 1.8, castRadius: 100, castDamage: 112,
    sparkInterval: 14, sparkLife: 4, sparkBossHeal: 180, sparkBossShield: 260,
    cursorStrikeInterval: 13, cursorStrikeDuration: 1.15, cursorStrikeRadius: 78,
    cursorStunDuration: 1.5
  },
  ECONOMY: {
    startGold: 60, creepGoldMin: 10, creepGoldMax: 15,
    enemyHeroGoldMin: 50, enemyHeroGoldMax: 80,
    campGold: 40, bossGoldMin: 150, bossGoldMax: 200,
    stageEssence: 100, bossEssence: 50, partialWaveEssence: 12,
    tutorialEssence: 60
  },
  PROGRESSION: {
    teamSize: 3, futureTeamSize: 5, stages: 4,
    wavesPerStage: [3,4,5,6],
    bossHp: [1500,2200,3200,4600],
    bossDamage: [28,34,41,50],
    towerHp: [850,1000,1150,1350],
    throneHp: [1500,1650,1800,2100],
    enemyHeroWaves: [2,2,3,3],
    runStartGold: 60,
    offlineEssencePerHour: 6,
    offlineCapHours: 8
  },
  AI: {
    retreatAt: 0.30, recoverAt: 0.65, aggroRange: 260,
    supportRange: 230, structureWaveRange: 170,
    jungleMaxOffset: 120, jungleSafeEnemyRange: 240,
    jungleBeforeWaveSeconds: 6, distancePenalty: 0.045,
    threatToAlly: 24, threatToStructure: 18, executeBonus: 16,
    roleBonus: { tankHero: 18, carrySiege: 15, carryExecute: 15, supportThreat: 12, mageCluster: 12 },
    weights: { threatenedHero:100, enemyHero:88, fortified:82, ranged:74, melee:64, tower:58, boss:56, neutral:32 }
  },
  HEROES: [
    {key:"guard",name:"Страж",role:"tank",rarity:"free",hp:480,damage:20,range:45,speed:34,attackCd:1.12,color:"#7896d8",q:"shield",w:"taunt",tag:"щит",short:"Танк линии"},
    {key:"spear",name:"Копейщица",role:"fighter",rarity:"free",hp:370,damage:28,range:42,speed:42,attackCd:0.92,color:"#d59b67",q:"pierce",w:"dash",tag:"прокол",short:"Боец ближнего боя"},
    {key:"archer",name:"Лучница",role:"carry",rarity:"free",hp:285,damage:27,range:150,speed:37,attackCd:1.02,color:"#84bb72",q:"volley",w:"retreat",tag:"залп",short:"Дальний керри"},
    {key:"healer",name:"Целительница",role:"support",rarity:"free",hp:325,damage:15,range:126,speed:34,attackCd:1.18,color:"#d7d1b3",q:"heal",w:"bless",tag:"лечение",short:"Поддержка"},
    {key:"bomber",name:"Подрывник",role:"mage",rarity:"free",hp:295,damage:30,range:132,speed:33,attackCd:1.2,color:"#c28cce",q:"bomb",w:"mine",tag:"взрыв",short:"Маг и AoE"},
    {key:"viy",name:"Вий",role:"tank",rarity:"rare",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#83a2a3",q:"ward",w:"taunt",tag:"страж взгляда",short:"Щит союзникам"},
    {key:"volkh",name:"Волх",role:"fighter",rarity:"rare",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#b78d64",q:"bleed",w:"dash",tag:"кровавый след",short:"Рывок и кровотечение"},
    {key:"sirin",name:"Сирин",role:"carry",rarity:"rare",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#d0a6bf",q:"pierce",w:"retreat",tag:"пронзающая песня",short:"Выстрел сквозь ряд"},
    {key:"mara",name:"Мара",role:"mage",rarity:"rare",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#9f7cae",q:"poison",w:"mine",tag:"сонная отрава",short:"Яд и ловушки"},
    {key:"rusalka",name:"Русалка",role:"support",rarity:"rare",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#76b8b2",q:"heal",w:"ward",tag:"водный покров",short:"Лечение и защита"},
    {key:"leshiy",name:"Леший",role:"tank",rarity:"epic",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#6f9a58",q:"summon",w:"ward",tag:"лесная стража",short:"Призывает стража"},
    {key:"morozko",name:"Морозко",role:"mage",rarity:"epic",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#83c4db",q:"frost",w:"silence",tag:"ледяная печать",short:"Замедление и немота"},
    {key:"zhar",name:"Жар-птица",role:"carry",rarity:"epic",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#e19a52",q:"volley",w:"echo",tag:"перо феникса",short:"Повторный залп"},
    {key:"vedma",name:"Болотница",role:"support",rarity:"epic",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#a6aa67",q:"heal",w:"poison",tag:"горький отвар",short:"Лечение и яд"},
    {key:"kościej",name:"Кощей",role:"tank",rarity:"epic",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#c0c1a8",q:"drain",w:"ward",tag:"неживая кость",short:"Крадёт здоровье"},
    {key:"bereginya",name:"Берегиня",role:"support",rarity:"epic",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#c3a9d8",q:"heal",w:"bless",tag:"обережный круг",short:"Групповая поддержка"},
    {key:"zmey",name:"Змей Горыныч",role:"mage",rarity:"legendary",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#db7355",q:"bomb",w:"poison",tag:"три дыхания",short:"Тройной огненный удар"},
    {key:"perun",name:"Перун",role:"fighter",rarity:"legendary",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#d6bb5f",q:"execute",w:"dash",tag:"громовой приговор",short:"Казнь ослабленных целей"},
    {key:"alkonost",name:"Алконост",role:"carry",rarity:"legendary",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#d5b9e8",q:"volley",w:"echo",tag:"голос рассвета",short:"Эхо атаки"},
    {key:"chernobog",name:"Чернобог",role:"mage",rarity:"legendary",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#8e83b5",q:"frost",w:"drain",tag:"тьма бездны",short:"Контроль и вампиризм"},
    {key:"domovoi",name:"Домовой",role:"support",rarity:"common",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#bd946b",q:"ward",w:"heal",tag:"домашний дух",short:"Укрепляет команду"},
    {key:"poludnica",name:"Полудница",role:"carry",rarity:"common",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#c8b36c",q:"pierce",w:"mark",tag:"солнечный знак",short:"Метка цели"},
    {key:"upyr",name:"Упырь",role:"fighter",rarity:"common",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#9f626a",q:"bleed",w:"lifesteal",tag:"голод крови",short:"Вампиризм"},
    {key:"zorya",name:"Зоря",role:"support",rarity:"rare",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#d8a9a0",q:"heal",w:"silence",tag:"заря тишины",short:"Лечение и контроль"},
    {key:"nav",name:"Навь",role:"mage",rarity:"common",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#827b9c",q:"poison",w:"drain",tag:"прах навий",short:"Отравление"},
    {key:"strannik",name:"Странник",role:"fighter",rarity:"rare",hp:0,damage:0,range:0,speed:0,attackCd:0,color:"#9f9e84",q:"dash",w:"execute",tag:"путь клинка",short:"Рывок и казнь"}
  ],
  ROLE_STATS: {
    tank:{hp:460,damage:21,range:44,speed:34,attackCd:1.12},
    fighter:{hp:370,damage:27,range:44,speed:41,attackCd:0.94},
    carry:{hp:285,damage:27,range:148,speed:37,attackCd:1.02},
    support:{hp:325,damage:16,range:126,speed:34,attackCd:1.16},
    mage:{hp:300,damage:29,range:132,speed:34,attackCd:1.18}
  },
  SYNERGIES: [
    {heroes:["guard","spear"],name:"Стена и копьё",effect:"Обоим +10% HP",type:"hp",value:0.10},
    {heroes:["archer","healer"],name:"Око и свет",effect:"Обоим +15% скорости атаки",type:"speed",value:0.15},
    {heroes:["guard","bomber"],name:"Сталь и порох",effect:"Обоим +10% урона по области",type:"aoe",value:0.10}
  ],
  ITEMS: [
    {key:"blade",name:"Клинок костореза",cost:220,desc:"+15% урона атаки",stat:"damage",value:0.15},
    {key:"mail",name:"Кольчуга из корней",cost:260,desc:"+22% максимального HP",stat:"hp",value:0.22},
    {key:"boots",name:"Сапоги следопыта",cost:300,desc:"+12% скорости и -8% перезарядки атаки",stat:"speed",value:0.12},
    {key:"tome",name:"Книга шёпота",cost:420,desc:"+20% урона способностей",stat:"spell",value:0.20},
    {key:"amulet",name:"Оберег последней искры",cost:480,desc:"+8% сопротивления урону и регенерация",stat:"defense",value:0.08},
    {key:"fang",name:"Клык упыря",cost:600,desc:"8% вампиризма от автоатак",stat:"lifesteal",value:0.08}
  ],
  GACHA: {
    singleCost:100, tenCost:900, firstTenDiscount:0.5,
    rarePlusBase:0.05, softPityStart:70, hardPity:80,
    softPityStep:0.02, dust:{common:10,rare:25,epic:60,legendary:120},
    rarityWeights:{legendary:0.02,epic:0.18,rare:0.80},
    banners:{
      standard:{name:"Стандартный портал",featured:"viy",featuredByRarity:{rare:"viy",epic:"leshiy",legendary:"perun"},type:"standard"},
      seasonal:{name:"Зов Нави",featured:"mara",featuredByRarity:{rare:"mara",epic:"morozko",legendary:"chernobog"},type:"seasonal"}
    }
  },
  META: [
    {key:"startingGold",tree:"base",name:"Запас казначея",desc:"+25 стартового золота за уровень",baseCost:30,max:10},
    {key:"goldGain",tree:"base",name:"Доля добычи",desc:"+5% золота за награды за уровень",baseCost:40,max:10},
    {key:"towerHealth",tree:"base",name:"Каменная кладка",desc:"+5% HP башни и трона за уровень",baseCost:45,max:10},
    {key:"portalSpeed",tree:"base",name:"Проводимость портала",desc:"Снижает стоимость одиночной крутки на 2% (до 20%)",baseCost:55,max:10},
    {key:"heroHealth",tree:"heroes",name:"Живучесть отряда",desc:"+4% HP всем героям за уровень",baseCost:45,max:10},
    {key:"heroDamage",tree:"heroes",name:"Закалка оружия",desc:"+3% урона всем героям за уровень",baseCost:55,max:10},
    {key:"tankRole",tree:"heroes",name:"Клятва стража",desc:"+3% HP и сопротивления танкам за уровень",baseCost:40,max:10},
    {key:"carryRole",tree:"heroes",name:"Охотничий инстинкт",desc:"+3% урона керри за уровень",baseCost:40,max:10},
    {key:"supportRole",tree:"heroes",name:"Тёплый круг",desc:"+3% силы лечения поддержки за уровень",baseCost:40,max:10},
    {key:"cursorDamage",tree:"cursor",name:"Тяжёлое касание",desc:"+5% урона курсора; лимит босса сохраняется",baseCost:35,max:10},
    {key:"cursorSpeed",tree:"cursor",name:"Быстрый отклик",desc:"-2.5% интервала автоудара за уровень",baseCost:45,max:10},
    {key:"cursorControl",tree:"cursor",name:"Железная воля",desc:"+0.1 с к оглушению курсора от босса за уровень",baseCost:50,max:8}
  ],
  ENEMY_HEROES: ["volkh","mara","domovoi","upyr","morozko","vedma","viy","sirin","rusalka","kościej","perun","zhar"]
};

export function getHero(key){
  const found=CONFIG.HEROES.find(h=>h.key===key);
  if(!found) return null;
  if(found.rarity==="free") return {...found};
  const base=CONFIG.ROLE_STATS[found.role]||CONFIG.ROLE_STATS.fighter;
  return {...base,...found,hp:base.hp,damage:base.damage,range:base.range,speed:base.speed,attackCd:base.attackCd};
}
