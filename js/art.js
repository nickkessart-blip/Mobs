export const HERO_ART_ORDER=Object.freeze(["guard","spear","archer","healer","bomber","viy","volkh","sirin","mara","rusalka","leshiy","morozko","zhar","vedma","kościej","bereginya","zmey","perun","alkonost","chernobog","domovoi","poludnica","upyr","zorya","strannik"]);
const HERO_ART_INDEX=new Map(HERO_ART_ORDER.map((key,index)=>[key,index]));
export const ITEM_ICON_FRAME=Object.freeze({blade:15,mail:6,boots:4,tome:22,amulet:18,fang:24});
export const ABILITY_VFX_FRAME=Object.freeze({shield:7,pierce:14,volley:15,heal:5,bomb:10,ward:12,bleed:3,drain:13,frost:8,poison:9,summon:5,execute:10,dash:2,mark:11,taunt:7,retreat:4,bless:5,mine:11,echo:13,silence:6,lifesteal:14});
export function heroArtFrame(key){return HERO_ART_INDEX.has(key)?HERO_ART_INDEX.get(key):-1;}
export function atlasBackgroundPosition(frame,columns,rows){const col=frame%columns,row=Math.floor(frame/columns),x=columns>1?col/(columns-1)*100:0,y=rows>1?row/(rows-1)*100:0;return x.toFixed(3)+"% "+y.toFixed(3)+"%";}
