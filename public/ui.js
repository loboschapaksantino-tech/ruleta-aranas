export const $=id=>document.getElementById(id);
export const spider=i=>'<svg class="p'+i+'" viewBox="-50 -36 100 72" aria-hidden="true"><use href="#bicho"/></svg>';
export const buttons=Array.from({length:16},(_,i)=>{
  const el=document.createElement('button');
  el.className='cup';el.innerHTML='<span>'+(i+1)+'</span>';
  $('targets').append(el);
  return el;
});
let toastTime;
export function toast(text,ms=2300){
  clearTimeout(toastTime);
  $('toast').hidden=false;$('toast').textContent=text;
  toastTime=setTimeout(()=>$('toast').hidden=true,ms);
}
export function pop(reduced){
  if(reduced)return;
  $('flash').animate([{opacity:.95},{opacity:0}],{duration:410});
}
export function confetti(reduced){
  if(reduced)return;
  for(let i=0;i<72;i++){
    const el=document.createElement('div');
    el.className='paper';el.style.left=Math.random()*100+'vw';
    if(i%8===0){el.innerHTML=spider(i%3?1:0);el.style.width='29px';}
    else el.style.cssText+=';background:'+(i%2?'#fff6de':'#78d5ff')+';width:8px;height:17px';
    document.body.append(el);
    const a=el.animate([{transform:'rotate(0)'},{transform:'translate('+(Math.random()*28-14)+'vw,115vh) rotate(740deg)'}],
      {duration:1900+Math.random()*2000,delay:Math.random()*900});
    a.onfinish=()=>el.remove();
  }
}
const repeat3=fn=>Array.from({length:3},(_,i)=>fn(i)).join('');
export function display(s,chosen,locked,online,over){
  const active=!!s && s.phase!=='wait',end=active&&s.phase==='end'&&over;
  document.body.classList.toggle('play',active);
  $('menu').hidden=!!s;$('waiting').hidden=!s||active;
  $('targets').hidden=$('hud').hidden=!active||end;
  $('end').hidden=!end;$('exit').hidden=!s;
  const rival=s?.players[1-s.me];
  $('pause').hidden=!s||(online&&rival?.online!==false);
  $('pauseTitle').textContent=online?'Tu rival se desconectó, esperando…':'Se cortó la conexión…';
  if(!s)return;
  $('room').textContent=s.code;
  if(!active)return;
  const mine=s.players[s.me],hide=s.phase==='hide',myTurn=s.turn===s.me;
  if(end){
    $('summary').textContent='Mano '+s.round+' · '+s.opened.length+' de 16 tazas';
    $('outcome').textContent=s.winner===-1?'¡Empate!':s.winner===s.me?'¡Ganaste!':'¡Qué bajón! Ganó '+rival.name;
    $('score').textContent=s.players.map(p=>p.name+' · '+p.lives+' '+(p.lives===1?'vida':'vidas')).join('   /   ');
    $('again').disabled=mine.again;
    $('again').textContent=mine.again?'Esperando a tu rival…':rival.again?'Aceptar revancha':'Revancha';
    return;
  }
  $('stage').textContent='Sala '+s.code+' · Mano '+s.round;
  $('turn').textContent=hide?(mine.ready?'¡Joya! Ya escondiste':'Escondé tus arañas'):
    locked?'Levantando…':myTurn?'¡Te toca a vos!':'Le toca a '+s.players[s.turn].name;
  $('hint').textContent=hide?(mine.ready?'Tu rival está escondiendo…':chosen.size===4?'¡Dale que va!':chosen.size+' de 4 elegidas'):
    locked?'A ver qué sale…':myTurn?'Tocá una taza cerrada':s.opened.length+' de 16 abiertas';
  $('confirm').hidden=!hide||mine.ready;
  $('confirm').disabled=chosen.size!==4||!online||!rival.online;
  s.players.forEach((p,i)=>{
    const hand=$(i?'right':'left');
    const left=4-s.opened.filter(x=>x.owners.includes(i)).length;
    const count=hide?(p.ready?'4/4 listas':i===s.me?chosen.size+'/4 elegidas':'Eligiendo…'):
      left+(left===1?' oculta':' ocultas');
    if(!hand.children.length){
      hand.innerHTML='<strong><span></span><small></small></strong>'+repeat3(j=>'<em style="--r:'+((j-1)*10)+'deg"><svg viewBox="0 0 24 34"><use href="#copa"/></svg></em>');
    }
    hand.firstChild.className='p'+i+(!hide && !locked && i===s.turn?' active':'');
    hand.querySelector('span').textContent=(i===s.me?'Vos · ':'')+p.name;
    hand.querySelector('small').textContent=count;
    hand.querySelectorAll('em').forEach((card,j)=>card.classList.toggle('used',j>=p.lives));
    hand.setAttribute('aria-label',p.name+', '+p.lives+' vidas');
  });
  const sheet=s.players.map(p=>'<div><strong>'+p.name+'</strong><span>'+repeat3(j=>'<i class="'+(j>=p.lives?'lost':'')+'"></i>')+'</span></div>').join('');
  if($('sheet').innerHTML!==sheet) $('sheet').innerHTML=sheet;
  buttons.forEach((el,i)=>{
    const opened=s.opened.find(x=>x.cup===i);
    const owners=opened?opened.owners:chosen.has(i)?[s.me]:[];
    el.disabled=!!opened||locked||!online||!rival.online||(hide?mine.ready:!myTurn||s.phase!=='play');
    el.classList.toggle('open',!!opened);
    const label=el.firstChild;
    label.className=owners.length?'owner':'';
    label.innerHTML=owners.length?owners.map(spider).join(''):opened?'✓':i+1;
    el.setAttribute('aria-label','Taza '+(i+1)+(opened?', abierta':'')+
      owners.map(j=>', araña de '+s.players[j].name).join(''));
    el.setAttribute('aria-pressed',String(!opened && chosen.has(i)));
  });
}
