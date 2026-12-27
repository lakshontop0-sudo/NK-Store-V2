// Original non-musical chest/party-popper sound. Requires an initial browser gesture.
let audio: AudioContext | undefined;
let lastPlay = -Infinity;
export async function unlockCelebrationAudio(): Promise<boolean> {
  try {
    if (!audio || audio.state === 'closed') audio = new AudioContext();
    if (audio.state === 'suspended') await audio.resume();
    return audio.state === 'running';
  } catch { return false; }
}
export function playCelebrationSound(): boolean {
  if (!audio || audio.state !== 'running') return false;
  try {
    const ctx = audio, t = ctx.currentTime + 0.025;
    if (t - lastPlay < .5) return true;
    lastPlay = t;
    // Short noise impacts evoke a chest latch, followed by paper poppers and airy sparkles.
    // No pitched melody or samples from existing works are used.
    const layers = [
      {delay:0, duration:.16, decay:29, filter:'lowpass', frequency:550, volume:.46},
      {delay:.11, duration:.12, decay:38, filter:'bandpass', frequency:1050, volume:.32},
      {delay:.29, duration:.40, decay:15, filter:'bandpass', frequency:2200, volume:.39},
      {delay:.43, duration:.32, decay:18, filter:'bandpass', frequency:3200, volume:.25},
      {delay:.52, duration:.42, decay:11, filter:'highpass', frequency:4400, volume:.13},
    ] as const;
    for (const layer of layers) {
      const length = Math.floor(ctx.sampleRate * layer.duration);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i=0; i<length; i++) {
        const sec=i/ctx.sampleRate;
        const attack=Math.min(1, sec/.003);
        samples[i]=(Math.random()*2-1)*attack*Math.exp(-sec*layer.decay);
      }
      const src=ctx.createBufferSource();src.buffer=buffer;
      const filter=ctx.createBiquadFilter();filter.type=layer.filter;filter.frequency.value=layer.frequency;filter.Q.value=.65;
      const gain=ctx.createGain();gain.gain.value=layer.volume;
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.onended=()=>{src.disconnect();filter.disconnect();gain.disconnect();};
      src.start(t+layer.delay);
    }
    return true;
  } catch { return false; }
}
