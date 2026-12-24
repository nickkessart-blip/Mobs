import assert from "node:assert/strict";
import {CONFIG as C} from "../js/config.js";
import {chooseTarget,shouldRetreat,getWaveComposition,cursorDamage,rollGacha,stageReward,upgradeCost,targetScore,canFarmNeutral,limitCursorDpsDamage,nearestByDistance,getGachaPool} from "../js/rules.js";

const hero={id:"h1",role:"carry",side:"L",x:100,y:0,hp:100,maxHp:100,damage:20};
const threatened={id:"e1",type:"hero",side:"R",x:120,y:0,hp:200,maxHp:200,targetId:"h2",alive:true};
const fortified={id:"e2",type:"fortified",side:"R",x:130,y:0,hp:300,maxHp:300,alive:true};
assert.equal(shouldRetreat({hp:29,maxHp:100,retreat:false}),true,"retreat below 30%");
assert.equal(shouldRetreat({hp:64,maxHp:100,retreat:true}),true,"keep retreating at 64%");
assert.equal(shouldRetreat({hp:66,maxHp:100,retreat:true}),false,"resume above 65%");
assert.equal(shouldRetreat({hp:30,maxHp:100,retreat:false}),false,"30% is not below threshold");

assert.deepEqual(getWaveComposition(1),{melee:3,ranged:1,fortified:0,total:4});
assert.deepEqual(getWaveComposition(4),{melee:3,ranged:1,fortified:1,total:5});
assert.equal(getWaveComposition(8).fortified,1,"every fourth wave has a fortified minion");

const selected=chooseTarget(hero,[fortified,threatened],{aggroRange:260,allyUnderThreat:true,threatenedAllyId:"h2"});
assert.equal(selected,threatened,"carry should prefer nearby enemy hero if target weights are higher");
const tank={...hero,role:"tank"};
assert.ok(targetScore(tank,threatened,{aggroRange:260})>targetScore(tank,fortified,{aggroRange:260})-10);

const tower={id:"t",type:"tower",side:"R",x:900,y:0,hp:800,maxHp:800,alive:true};
assert.equal(targetScore(hero,tower,{aggroRange:1000,alliedCreeps:[]}),-Infinity,"tower must not be attacked without wave support");
assert.ok(Number.isFinite(targetScore(hero,tower,{aggroRange:1000,alliedCreeps:[{alive:true,x:850,y:0}]})));

const boss={type:"boss",maxHp:10000};
assert.equal(cursorDamage(boss,0),C.ARENA.cursorBossCap,"boss per-hit cap is fixed");
assert.equal(cursorDamage(boss,10),C.ARENA.cursorBossCap,"cursor meta cannot increase boss per-hit cap");
assert.ok(cursorDamage(boss,0)<=C.ARENA.cursorBossCap);
const dpsWindow=limitCursorDpsDamage(18,[{t:9.4,damage:18}],10,28,1);
assert.equal(dpsWindow.damage,10,"cursor boss damage must respect rolling DPS cap");
assert.equal(limitCursorDpsDamage(18,[{t:8.9,damage:18}],10,28,1).damage,18,"expired boss hits must leave the rolling window");
const nearest=nearestByDistance({x:0,y:0},[{id:"far",x:90,y:0},{id:"near",x:10,y:0}]);
assert.equal(nearest.id,"near","boss must attack the nearest allied unit, not the farthest");
const creep={type:"melee",maxHp:100};
assert.equal(cursorDamage(creep,0),C.ARENA.cursorMinDamage>2.5?C.ARENA.cursorMinDamage:2.5);

const pity=rollGacha({pity:79,random:()=>0,featuredKey:"viy"});
assert.ok(["rare","epic","legendary"].includes(pity.rarity),"80th pull must guarantee Rare+");
assert.equal(pity.pity,0);
const guaranteed=rollGacha({pity:79,guaranteedFeatured:true,random:()=>0,featuredKey:"mara"});
assert.equal(guaranteed.isFeatured,true,"lost 50/50 must guarantee next featured");
assert.equal(guaranteed.featuredKey,"mara");
const sampleHeroes=[{key:"featured",rarity:"rare"},{key:"other-a",rarity:"rare"},{key:"other-b",rarity:"rare"},{key:"free",rarity:"free"}];
assert.deepEqual(getGachaPool(sampleHeroes,"rare","featured",true).map(h=>h.key),["featured"],"winning 50/50 must award the banner hero");
assert.deepEqual(getGachaPool(sampleHeroes,"rare","featured",false).map(h=>h.key),["other-a","other-b"],"losing 50/50 must exclude the featured hero");

assert.equal(stageReward({completedStages:2,bossesKilled:1,wavesCleared:3}),2*100+50+3*12);
assert.equal(upgradeCost(40,0),40);
assert.equal(upgradeCost(40,1),60);
assert.equal(upgradeCost(40,2),90);

const neutral={alive:true,x:340,y:112};
assert.equal(canFarmNeutral({hero:{x:340,y:80},neutral,enemyDistance:300,nextWaveIn:9,combat:false}),true);
assert.equal(canFarmNeutral({hero:{x:340,y:80},neutral,enemyDistance:100,nextWaveIn:9,combat:false}),false);
assert.equal(canFarmNeutral({hero:{x:340,y:80},neutral,enemyDistance:300,nextWaveIn:2,combat:false}),false);

console.log("ASCENSION rules: PASS — regression checks for 23+ assertions");
