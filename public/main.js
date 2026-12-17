import {network,prefs} from './net.js';
import {$,buttons,display,toast,pop,confetti} from './ui.js';
import {sound,unlock,mute} from './audio.js';

const now=()=>performance.now()/1000;
const invite=new URLSearchParams(location.search).get('sala')?.toUpperCase();
const game={s:null,chosen:new Set(),hover:-1,dropAt:[],started:-10,move:null,endAt:0,
  reduced:prefs.get('reduce',matchMedia('(prefers-reduced-motion: reduce)').matches?'1':'0')==='1',
  low:prefs.get('low')==='1'};
let online=false,locked=false,pauseUntil=0,finishTimer,effectTimer,view;
let muted=prefs.get('mute')==='1';
let reveal=null;
function render(){
  const s=game.s;
  // Sincronizá la carta y la marca con el salto de la araña.
  if(reveal && s){
    const players=s.players.map((p,i)=>({...p,lives:reveal.players[i].lives}));
    display({...s,players,opened:reveal.opened},game.chosen,true,online,false);
  }else display(s,game.chosen,locked,online,!!game.endAt);
}
function setSound(){
  mute(muted);prefs.set('mute',+muted);
  $('waves').setAttribute('d',muted?'M16 9l6 6m0-6-6 6':'M16 8q4 4 0 8m3-11q7 7 0 14');
  $('mute').setAttribute('aria-label',muted?'Activar sonido':'Silenciar sonido');
}
setSound();
for(const event of ['pointerdown','keydown']) document.addEventListener(event,unlock,{passive:true});
$('mute').onclick=()=>{muted=!muted;setSound();};
$('gear').onclick=()=>$('options').showModal();
$('help').onclick=()=>$('rules').showModal();
document.querySelectorAll('.ok').forEach(b=>b.onclick=()=>b.closest('dialog').close());
function options(){
  game.low=$('low').checked;game.reduced=$('reduce').checked;
  document.body.classList.toggle('reduced',game.reduced);
  prefs.set('reduce',+game.reduced);prefs.set('low',+game.low);
  view?.resize();
}
$('low').checked=game.low;$('reduce').checked=game.reduced;
$('low').onchange=$('reduce').onchange=options;options();
function joinForm(on){
  $('join').hidden=!on;$('new').hidden=on;$('code').required=on;
  $('create').disabled=on;
}
$('nick').value=prefs.get('name');
$('code').oninput=()=>{$('code').value=$('code').value.toUpperCase().replace(/[^A-Z]/g,'');};
$('showJoin').onclick=()=>{joinForm(true);$('code').focus();};
$('back').onclick=()=>{joinForm(false);history.replaceState(null,'','/');};
if(/^[A-Z]{4}$/.test(invite)){$('code').value=invite;joinForm(true);}
$('home').onsubmit=e=>{
  e.preventDefault();
  const name=$('nick').value.trim(),code=$('code').value.toUpperCase();
  if(!name)return toast('Primero escribí tu apodo.');
  if(!$('join').hidden && code.length!==4)return toast('El código lleva cuatro letras.');
  prefs.set('name',name);
  if(!net.send($('join').hidden?'create':'join',{code,name})) toast('Todavía estamos conectando…');
};
$('copy').onclick=async()=>{
  const url=new URL(location.href);
  if(['localhost','127.0.0.1','[::1]'].includes(url.hostname)&&document.documentElement.dataset.lan)
    url.hostname=document.documentElement.dataset.lan;
  url.search='?sala='+game.s.code;
  try{await navigator.clipboard.writeText(url.href);toast('¡Link copiado!');}
  catch{
    const el=$('manual');el.hidden=false;el.value=url.href;el.select();
    if(document.execCommand?.('copy')){el.hidden=true;toast('¡Link copiado!');}
    else toast('Mantené apretado el enlace para copiarlo.');
  }
};
function action(type,extra={}){
  if(!online||!game.s)return;
  net.send(type,{round:game.s.round,step:game.s.opened.length,...extra});
}
$('again').onclick=()=>action('again');
$('confirm').onclick=()=>action('hide',{cups:[...game.chosen]});
document.querySelectorAll('.leave').forEach(el=>el.onclick=()=>{
  $('options').close();
  if(online)action('leave');
  net.forget();clearGame();
});
function clearGame(){
  document.querySelectorAll('.paper').forEach(el=>el.remove());
  clearTimeout(finishTimer);clearTimeout(effectTimer);
  Object.assign(game,{s:null,endAt:0,move:null,hover:-1,dropAt:[]});
  game.chosen.clear();locked=false;reveal=null;
  $('manual').hidden=true;joinForm(false);history.replaceState(null,'','/');render();
}
buttons.forEach((b,i)=>{
  const hover=()=>{if(!b.disabled)game.hover=i;};
  b.onpointerenter=b.onpointerdown=b.onfocus=hover;
  b.onblur=b.onpointerleave=b.onpointercancel=()=>{if(game.hover===i)game.hover=-1;};
  b.onclick=()=>{
    if(!game.s||b.disabled)return;
    game.hover=-1;
    if(game.s.phase==='hide'){
      if(game.chosen.has(i))game.chosen.delete(i);
      else if(game.chosen.size<4)game.chosen.add(i);
      else return toast('Ya elegiste cuatro. Tocá una para cambiarla.');
      game.dropAt[i]=now();setTimeout(()=>sound('toc'),game.reduced?0:400);render();
    }else action('open',{cup:i});
  };
});
function result(m,s){
  const you=s.me===m.by,bite=m.owners.includes(1-m.by);
  if(bite){
    sound('bite');if(you)pop(game.reduced);
    toast(you?'¡Qué julepe! Perdiste una vida.':'¡Picó la tuya! Tu rival perdió una vida.',1300);
  }else if(m.owners.length){
    sound('run');toast(you?'¡Se escapó la tuya!':'¡Se le escapó!',1200);
  }else{sound('empty');toast(you?'¡Zafaste! Estaba vacía.':'¡Vacía!',1050);}
}
function receive(m){
  if(m.type==='error')return toast(m.message);
  if(m.type==='taken'){clearGame();return toast('Tu partida se abrió en otra pestaña. Recargá para volver.',10000);}
  if(m.type==='closed'||m.type==='expired'){
    const had=!!game.s;clearGame();if(had||m.type==='expired')toast(m.reason||m.message);return;
  }
  if(m.type!=='state')return;
  const old=game.s;
  const fresh=!old||old.round!==m.round||old.code!==m.code||old.phase==='wait'&&m.phase!=='wait';
  if(fresh){
    reveal=null;
    document.querySelectorAll('.paper').forEach(el=>el.remove());
    Object.assign(game,{started:now(),dropAt:[],hover:-1,move:null,endAt:0});
    game.chosen.clear();clearTimeout(effectTimer);
  }
  game.s=m;
  if(m.mine.length)game.chosen=new Set(m.mine);
  const rival=m.players[1-m.me];
  pauseUntil=Date.now()+(rival?.wait||0);
  const newMove=!fresh && m.opened.length>old.opened.length;
  if(newMove){
    const last=m.opened.at(-1);
    game.move={...last,time:now()};game.hover=-1;
    reveal=old;
    clearTimeout(effectTimer);effectTimer=setTimeout(()=>{
      reveal=null;render();result(last,m);
    },game.reduced?0:510);
    setTimeout(()=>sound('toc'),840);
  }
  clearTimeout(finishTimer);
  locked=m.lock>0;
  function finish(){
    locked=false;
    if(m.phase==='end'&&!game.endAt){
      game.endAt=now();
      if(m.winner===m.me||m.winner===-1){sound('win');confetti(game.reduced);}
    }else if(m.phase==='play' && m.turn===m.me && rival.online)sound('turn');
    render();
  }
  if(locked) finishTimer=setTimeout(finish,m.lock+25);
  else finish();
  render();
}
const net=network(receive,(connected,text)=>{
  const changed=online!==connected;online=connected;
  $('status').classList.toggle('online',online);$('status').lastChild.textContent=text;
  if(changed)render();
},invite);
setInterval(()=>{
  if(!$('pause').hidden)$('seconds').textContent=online?'Le quedan '+Math.max(0,Math.ceil((pauseUntil-Date.now())/1000))+' s para volver.':'Intentando volver a la misma mano…';
},200);
render();

// Proyección común para mouse, toque y navegación por teclado.
function place(i,x,y,w,h){
  const a=buttons[i].style;
  a.left=Math.round(x)+'px';a.top=Math.round(y)+'px';
  a.width=Math.round(w)+'px';a.height=Math.round(h)+'px';
}
async function boot(){
  let canvas=$('world');
  if(document.documentElement.dataset.three==='true' && window.WebGL2RenderingContext && canvas.getContext('webgl2',{antialias:false,powerPreference:'high-performance'})){
    try{
      const scene=await import('./scene.js');
      view=scene.start(canvas,game,place);
      view.resize();view.draw(now());
      $('mode').textContent='Mesa 3D · Sombras y efectos en calidad alta.';
    }catch{view=null;}
  }
  if(!view){
    const alt=canvas.cloneNode();canvas.replaceWith(alt);
    view=(await import('./mesa.js')).start(alt,game,place);
    $('mode').textContent='Vista 2D de respaldo. Para 3D necesitás Three.js instalado y WebGL 2.';
  }
  view.resize();
  window.addEventListener('resize',()=>view.resize());
  let prev=0;
  function step(ms){
    if(ms-prev>=(game.low?32:15)){
      prev=ms;view.draw(ms*.001);
    }
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
boot();
