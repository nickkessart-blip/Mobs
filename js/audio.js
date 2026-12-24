let audioContext=null,currentScene="hub",currentTrack="",musicAudio=null,unlocked=false,muted=false;
const lastSfx=new Map();
const musicFiles={hub:"./assets/audio/music/music-menu.ogg",battle:"./assets/audio/music/music-battle.ogg"};
const allowedSfx=new Set(["arrow-release","button-click","coin-pickup","footstep-mud","heal","hit","level-up","portal-open","spell-cast","spell-impact","sword-swing","tower-destroy","tower-hit","unit-death"]);
function publishAudioState(){if(typeof window==="undefined")return;window.__ASCENSION_AUDIO__={unlocked,muted,scene:currentScene,track:currentTrack,playing:!!musicAudio&&!musicAudio.paused};}
function startMusic(){
 if(!unlocked||muted||typeof Audio==="undefined")return;
 const next=musicFiles[currentScene]||musicFiles.hub;
 if(currentTrack===next&&musicAudio&&!musicAudio.paused){publishAudioState();return;}
 if(musicAudio){musicAudio.pause();musicAudio.src="";musicAudio=null;}
 currentTrack=next;const player=new Audio(next);player.loop=true;player.preload="auto";player.volume=.22;musicAudio=player;
 const result=player.play();if(result&&typeof result.catch==="function")result.catch(()=>{if(musicAudio===player){currentTrack="";publishAudioState();}});
 publishAudioState();
}
export function installAudioUnlock(){
 if(typeof document==="undefined")return;
 const unlock=()=>{unlockAudio();document.removeEventListener("pointerdown",unlock,true);document.removeEventListener("keydown",unlock,true);};
 document.addEventListener("pointerdown",unlock,true);document.addEventListener("keydown",unlock,true);
}
export function unlockAudio(){unlocked=true;if(audioContext?.state==="suspended")audioContext.resume().catch(()=>{});startMusic();publishAudioState();}
export function setAudioScene(scene){currentScene=scene==="battle"?"battle":"hub";startMusic();publishAudioState();}
export function playSfx(name,volume=.42){
 if(!unlocked||muted||!allowedSfx.has(name)||typeof Audio==="undefined")return;
 const now=typeof performance!=="undefined"?performance.now():Date.now();if(now-(lastSfx.get(name)||0)<140)return;lastSfx.set(name,now);
 try{const player=new Audio("./assets/audio/sfx/sfx-"+name+".ogg");player.preload="none";player.volume=Math.max(0,Math.min(1,volume));const result=player.play();if(result&&typeof result.catch==="function")result.catch(()=>{});}catch(error){/* Optional game audio. */}
}
export function toggleMute(){muted=!muted;if(muted&&musicAudio)musicAudio.pause();else if(unlocked)startMusic();publishAudioState();return muted;}
export function playTone(frequency=440,duration=.08,wave="square",volume=.035){
 try{audioContext ||= new (window.AudioContext||window.webkitAudioContext)();if(audioContext.state==="suspended")audioContext.resume();const oscillator=audioContext.createOscillator(),gain=audioContext.createGain();oscillator.type=wave;oscillator.frequency.setValueAtTime(frequency,audioContext.currentTime);gain.gain.setValueAtTime(volume,audioContext.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+duration);oscillator.connect(gain).connect(audioContext.destination);oscillator.start();oscillator.stop(audioContext.currentTime+duration);}catch(error){/* Audio is optional. */}
}
