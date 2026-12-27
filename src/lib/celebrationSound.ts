// Original non-musical party-popper sound. Browsers require a user gesture to enable audio.
let audio:AudioContext|undefined;
export async function unlockCelebrationAudio():Promise<boolean>{
  try{audio??=new AudioContext();if(audio.state==='suspended')await audio.resume();return audio.state==='running';}catch{return false;}
}
export function playCelebrationSound():boolean{
  if(!audio||audio.state!=='running')return false;
  const ctx=audio,t=ctx.currentTime+0.025;
  // Three short, filtered noise bursts with a low impact and sparkling tail.
  for(const [delay,level] of [[0,.25],[.19,.16],[.34,.11]]){
    const length=Math.floor(ctx.sampleRate*.36),buffer=ctx.createBuffer(1,length,ctx.sampleRate),samples=buffer.getChannelData(0);
    for(let i=0;i<length;i++){const f=i/ctx.sampleRate;samples[i]=(Math.random()*2-1)*Math.exp(-f*17);}
    const src=ctx.createBufferSource();src.buffer=buffer;const filter=ctx.createBiquadFilter();filter.type='bandpass';filter.frequency.value=1800;filter.Q.value=.6;
    const gain=ctx.createGain();gain.gain.value=level;src.connect(filter).connect(gain).connect(ctx.destination);src.start(t+delay);
  }
  return true;
}
