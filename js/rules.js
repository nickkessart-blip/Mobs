import {CONFIG as C} from "./config.js";

const distance=(a,b)=>Math.hypot((a.x||0)-(b.x||0),(a.y||0)-(b.y||0));
const unitId=(u)=>String(u.id??u.key??"");

export function shouldRetreat(hero){
  if(hero.retreat) return Number(hero.hp||0)/Math.max(1,hero.maxHp||1) <= C.AI.recoverAt;
  return Number(hero.hp||0)/Math.max(1,hero.maxHp||1) < C.AI.retreatAt;
}

export function targetBaseWeight(target){
  if(target.isNeutral || target.type==="neutral") return C.AI.weights.neutral;
  if(target.type==="boss") return C.AI.weights.boss;
  if(target.type==="tower" || target.type==="throne") return C.AI.weights.tower;
  if(target.type==="hero") return C.AI.weights.enemyHero;
  if(target.isFortified || target.type==="fortified") return C.AI.weights.fortified;
  if(target.type==="ranged") return C.AI.weights.ranged;
  return C.AI.weights.melee;
}

export function targetScore(hero,target,context={}){
  if(!hero || !target || target.alive===false) return -Infinity;
  const d=distance(hero,target);
  const aggro=context.aggroRange??C.AI.aggroRange;
  if(d>aggro) return -Infinity;
  if(target.isNeutral || target.type==="neutral"){
    if(!context.allowNeutral || d>C.AI.jungleMaxOffset*2) return -Infinity;
    if((context.enemyDistance??Infinity)<C.AI.jungleSafeEnemyRange) return -Infinity;
  }
  if(target.type==="tower" || target.type==="throne"){
    const supported=(context.alliedCreeps||[]).some(c=>c.alive!==false && distance(c,target)<=C.AI.structureWaveRange);
    if(!supported && target.type!=="throne") return -Infinity;
  }
  let score=targetBaseWeight(target);
  const role=hero.role||"fighter";
  if(role==="tank" && target.type==="hero") score+=C.AI.roleBonus.tankHero;
  if(role==="carry"){
    if(target.isFortified || target.type==="fortified") score+=C.AI.roleBonus.carrySiege;
    if(target.hp/Math.max(1,target.maxHp)<0.35) score+=C.AI.roleBonus.carryExecute;
  }
  if(role==="support" && context.allyUnderThreat) score+=C.AI.roleBonus.supportThreat;
  if(role==="mage" && (context.nearbyEnemyCount||0)>=2) score+=C.AI.roleBonus.mageCluster;
  if(context.allyUnderThreat && ((context.threatenedEnemyIds||[]).includes(target.id) || target.targetId===context.threatenedAllyId)) score+=C.AI.threatToAlly;
  if(target.attackingStructure) score+=C.AI.threatToStructure;
  if(target.hp<=Math.max(1,hero.damage||0)*2) score+=C.AI.executeBonus;
  score-=d*C.AI.distancePenalty;
  return score;
}

export function chooseTarget(hero,candidates,context={}){
  const ranked=(candidates||[])
    .filter(t=>t && t.alive!==false)
    .map(t=>({target:t,score:targetScore(hero,t,context)}))
    .filter(x=>Number.isFinite(x.score))
    .sort((a,b)=>b.score-a.score || unitId(a.target).localeCompare(unitId(b.target)));
  return ranked[0]?.target??null;
}

export function getWaveComposition(waveNumber){
  const fortified=waveNumber>0 && waveNumber%C.ARENA.fortifiedEvery===0;
  return {
    melee:C.ARENA.meleePerWave,
    ranged:C.ARENA.rangedPerWave,
    fortified:fortified?1:0,
    total:C.ARENA.meleePerWave+C.ARENA.rangedPerWave+(fortified?1:0)
  };
}

export function cursorDamage(target,upgradeLevel=0){
  const multiplier=1+Math.min(10,Math.max(0,upgradeLevel))*0.05;
  if(target.type==="boss") return C.ARENA.cursorBossCap;
  if(target.type==="tower" || target.type==="throne") return Math.min(C.ARENA.cursorTowerCap,Math.max(2,target.maxHp*0.008));
  return Math.max(C.ARENA.cursorMinDamage,Math.min(C.ARENA.cursorMaxDamage,target.maxHp*0.025*multiplier));
}

export function rollGacha({pity=0,guaranteedFeatured=false,random=Math.random,featuredKey="viy"}={}){
  const nextPity=Math.max(0,pity)+1;
  let chance=C.GACHA.rarePlusBase;
  if(nextPity>=C.GACHA.softPityStart){
    chance=Math.min(1,chance+(nextPity-C.GACHA.softPityStart+1)*C.GACHA.softPityStep);
  }
  if(nextPity>=C.GACHA.hardPity) chance=1;
  if(random()>=chance){
    return {rarity:"common",isFeatured:false,featuredKey,pity:nextPity,guaranteedFeatured};
  }
  const rarityRoll=random();
  let rarity="rare";
  if(rarityRoll<C.GACHA.rarityWeights.legendary) rarity="legendary";
  else if(rarityRoll<C.GACHA.rarityWeights.legendary+C.GACHA.rarityWeights.epic) rarity="epic";
  const isFeatured=guaranteedFeatured || random()<0.5;
  return {
    rarity,isFeatured,featuredKey,pity:0,
    guaranteedFeatured:!isFeatured
  };
}

export function stageReward({completedStages=0,wavesCleared=0,bossesKilled=0}={}){
  return Math.max(0,completedStages)*C.ECONOMY.stageEssence
    +Math.max(0,bossesKilled)*C.ECONOMY.bossEssence
    +Math.max(0,wavesCleared)*C.ECONOMY.partialWaveEssence;
}

export function upgradeCost(baseCost,level){
  return Math.round(baseCost*Math.pow(1.5,Math.max(0,level)));
}

export function isStructureSupported(target,alliedCreeps){
  if(!target || !["tower","throne"].includes(target.type)) return true;
  return (alliedCreeps||[]).some(c=>c.alive!==false && distance(c,target)<=C.AI.structureWaveRange);
}

export function canFarmNeutral({hero,neutral,enemyDistance=Infinity,nextWaveIn=Infinity,combat=false}={}){
  if(!hero || !neutral || neutral.alive===false || combat) return false;
  if(Math.abs(neutral.y||0)>C.AI.jungleMaxOffset) return false;
  if(enemyDistance<C.AI.jungleSafeEnemyRange) return false;
  if(nextWaveIn<C.AI.jungleBeforeWaveSeconds) return false;
  return distance(hero,neutral)<=C.AI.jungleMaxOffset*2.2;
}


export function limitCursorDpsDamage(requestedDamage,recentHits,now,maxDps=28,windowSeconds=1){
  const active=(recentHits||[]).filter(hit=>now-hit.t<windowSeconds);
  const used=active.reduce((sum,hit)=>sum+Math.max(0,hit.damage||0),0);
  return {damage:Math.min(Math.max(0,requestedDamage),Math.max(0,maxDps-used)),recentHits:active};
}

export function nearestByDistance(origin,candidates){
  return (candidates||[]).filter(Boolean).slice().sort((a,b)=>distance(origin,a)-distance(origin,b))[0]||null;
}


export function getGachaPool(heroes,rarity,featuredKey,isFeatured){
  const matching=(heroes||[]).filter(hero=>hero.rarity===rarity&&hero.rarity!=="free");
  if(!featuredKey)return matching;
  if(isFeatured){
    const featured=matching.find(hero=>hero.key===featuredKey);
    return featured?[featured]:matching;
  }
  return matching.filter(hero=>hero.key!==featuredKey);
}
