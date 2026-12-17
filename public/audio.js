// Todos los sonidos nacen de osciladores y un búfer de ruido corto.
let ctx,bus,noise,muted=false,beat=0;
function tone(f,d,v,wave='sine',end=f,offset=0){
  if(!ctx||muted) return;
  const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+offset;
  o.type=wave;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+d);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.009);
  g.gain.exponentialRampToValueAtTime(.0001,t+d);
  o.connect(g).connect(bus);o.start(t);o.stop(t+d+.01);
}
function air(hz,d,v,loop=false){
  const s=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),g=ctx.createGain();
  s.buffer=noise;s.loop=loop;
  filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=.8;
  g.gain.value=v;s.connect(filter).connect(g).connect(bus);s.start();
  if(!loop){g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+d);s.stop(ctx.currentTime+d);}
}
export function mute(flag){
  muted=flag;
  if(bus) bus.gain.setTargetAtTime(muted?0:.65,ctx.currentTime,.025);
}
export function unlock(){
  if(ctx){if(ctx.state==='suspended') ctx.resume().catch(()=>{});return;}
  if(!window.AudioContext) return;
  ctx=new AudioContext();bus=ctx.createGain();bus.connect(ctx.destination);bus.gain.value=muted?0:.65;
  noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
  const x=noise.getChannelData(0);
  for(let i=0;i<x.length;i++) x[i]=Math.random()*2-1;
  air(280,0,.047,true);air(860,0,.012,true);
  const chords=[[45,52,60,64],[41,48,57,60],[40,47,56,62],[45,52,60,64]];
  const hz=n=>440*2**((n-69)/12);
  setInterval(()=>{
    if(muted||ctx.state!=='running'||document.hidden) return;
    const chord=chords[Math.floor(beat/12)%4],i=beat%6;
    tone(hz(chord[[0,2,3,1,2,3][i]]),.55,i===0?.057:.028,'triangle');
    if(!i) tone(hz(chord[3]+(beat%12?0:12)),1.1,.012,'sawtooth');
    if(beat%24===10) tone(1218,.25,.018);
    beat++;
  },245);
}
export function sound(which){
  if(!ctx||muted) return;
  if(which==='toc'){
    tone(250,.12,.28,'triangle',90);tone(860,.09,.09);air(750,.08,.18);
  }else if(which==='bite'){
    air(2500,.49,.35);tone(930,.24,.14,'sawtooth',95);tone(142,.48,.29,'triangle',35);
  }else if(which==='turn'){
    tone(659,.32,.14);tone(988,.55,.11,'sine',988,.09);
  }else if(which==='empty') air(990,.34,.25);
  else if(which==='run') for(let i=0;i<7;i++) tone(200+i*55,.06,.06,'triangle',100,i*.052);
  else if(which==='win') [392,494,587,784,988].forEach((f,i)=>tone(f,.68,.13,'triangle',f,i*.12));
}
