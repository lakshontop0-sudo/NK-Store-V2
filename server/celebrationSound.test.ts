import test from 'node:test';
import assert from 'node:assert/strict';
import { unlockCelebrationAudio, playCelebrationSound } from '../src/lib/celebrationSound.ts';

test('celebration creates non-silent noise layers after unlock and supports replay', async () => {
  const scheduled: {time:number; data:Float32Array}[] = [];
  class FakeAudioContext {
    state='suspended';
    currentTime=0;
    sampleRate=44100;
    destination={};
    async resume(){this.state='running';}
    createBuffer(_channels:number,length:number,_rate:number){
      const samples=new Float32Array(length);
      return {getChannelData:()=>samples};
    }
    createBufferSource(){
      const s={buffer:undefined as undefined|{getChannelData:()=>Float32Array},onended:null as null|(()=>void),connect:(v:unknown)=>v,disconnect:()=>{},start:(time:number)=>{scheduled.push({time,data:s.buffer!.getChannelData()});}};
      return s;
    }
    createBiquadFilter(){return {type:'',frequency:{value:0},Q:{value:0},connect:(v:unknown)=>v,disconnect:()=>{}};}
    createGain(){return {gain:{value:0},connect:(v:unknown)=>v,disconnect:()=>{}};}
  }
  const previous=globalThis.AudioContext;
  let context:FakeAudioContext;
  // Use a test double, not a claim of actual speaker playback.
  const replacement=class extends FakeAudioContext { constructor(){super();context=this;} };
  Object.defineProperty(globalThis,'AudioContext',{value:replacement,writable:true,configurable:true});
  try{
    assert.equal(playCelebrationSound(),false);
    assert.equal(await unlockCelebrationAudio(),true);
    assert.equal(playCelebrationSound(),true);
    assert.equal(scheduled.length,5);
    for(const {data} of scheduled){
      assert(data.length>1000);
      const rms=Math.sqrt(data.reduce((sum,value)=>sum+value*value,0)/data.length);
      assert(Number.isFinite(rms)&&rms>.01&&rms<1);
    }
    assert(scheduled.every((s,i)=>i===0||s.time>scheduled[i-1].time));
    assert.equal(playCelebrationSound(),true);
    assert.equal(scheduled.length,5,'avoid accidental overlapping bursts');
    context!.currentTime=1.5;
    assert.equal(playCelebrationSound(),true);
    assert.equal(scheduled.length,10);
  }finally{Object.defineProperty(globalThis,'AudioContext',{value:previous,writable:true,configurable:true});}
});
