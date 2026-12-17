// Lienzos originales compartidos por la mesa y la vista de respaldo.
export function surface(w,h=w){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d');
}
function random(seed){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
export function wood(){
  const a=surface(1536),r=random(72);
  for(let j=0;j<12;j++){
    const y=j*128;
    a.save();a.beginPath();a.rect(0,y,1536,128);a.clip();
    a.fillStyle=['#96522d','#874425','#a05e32','#8d4826','#9a5226'][j%5];a.fillRect(0,y,1536,128);
    const knot=r()*1500,cy=r()*128,f=30+r()*40;
    for(let i=0;i<310;i++){
      const yy=r()*155-15,x0=r()*2000-520;
      a.beginPath();a.lineWidth=r()*2+.3;
      a.strokeStyle=r()>.37?'rgba(44,13,3,'+r()*.26+')':'rgba(255,186,96,'+r()*.23+')';
      for(let x=x0;x<x0+510;x+=8){
        const d=(x-knot)/90,k=yy-cy;
        a.lineTo(x,y+yy+Math.sin(x/f+yy/37)*2+Math.sin(x/154)*4+k*1.4*Math.exp(-d*d-k*k/430)+r()*.9);
      }
      a.stroke();
    }
    for(let i=0;i<6;i++){
      a.beginPath();a.ellipse(knot,y+cy,7+i*8,2+i*2,.05,0,7);
      a.strokeStyle='#39150455';a.stroke();
    }
    a.fillStyle='#321308';a.fillRect(0,y,1536,3);
    a.fillStyle='#ffd28050';a.fillRect(0,y+3,1536,2);
    a.restore();
  }
  for(let i=0;i<34000;i++){
    a.fillStyle=r()>.5?'#13060320':'#ffdf9c1c';a.fillRect(r()*1536,r()*1536,r()*6,1.3);
  }
  a.strokeStyle='#ebbb7099';a.lineWidth=4;
  for(const radius of [701,712,748]){a.beginPath();a.arc(768,768,radius,0,7);a.stroke();}
  return a.canvas;
}
export function glow(a,x,y,r,col){
  const g=a.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'transparent');
  a.fillStyle=g;a.fillRect(x-r,y-r,r*2,r*2);
}
export function club(){
  const a=surface(1800,1050),r=random(445);
  a.fillStyle='#160f12';a.fillRect(0,0,1800,1050);
  for(let j=0;j<15;j++)for(let i=0;i<17;i++){
    a.fillStyle=['#331e19','#29191a','#281516','#352019'][Math.floor(r()*4)];
    a.fillRect(i*123-j%2*60,j*47,119,43);
  }
  for(let side=0;side<2;side++){
    const x=side*1330;
    a.fillStyle='#120d0c';a.fillRect(x,130,470,510);
    for(let j=0;j<3;j++){
      const y=282+j*155;
      glow(a,x+210,y-50,225,'#e57b254e');
      for(let i=0;i<10;i++){
        const xx=x+i*46+18,h=r()*61+34;
        a.fillStyle=['#402017','#182823','#56301c','#121a17'][Math.floor(r()*4)];
        a.fillRect(xx,y-h,31,h);a.fillRect(xx+9,y-h-33,12,34);
        a.fillStyle='#b28a4c';a.fillRect(xx+8,y-h-35,14,6);a.fillRect(xx+3,y-h*.67,25,18);
        a.fillStyle='#ffe8ab66';a.fillRect(xx+4,y-h+2,3,h-9);
      }
      a.fillStyle='#66351d';a.fillRect(x,y,480,15);
      a.fillStyle='#cd7136';a.fillRect(x,y,480,3);
    }
  }
  for(const x of [560,1240]){
    a.fillStyle='#120f0b';a.fillRect(x-66,238,132,195);a.strokeStyle='#b86b31';a.lineWidth=7;a.strokeRect(x-66,238,132,195);
    for(let i=0;i<3;i++){
      a.fillStyle=i===1?'#f6deac':'#609aaa';a.fillRect(x-50,254+i*53,100,53);
    }
    a.fillStyle='#ce8014';a.beginPath();a.arc(x,333,17,0,7);a.fill();
  }
  for(let i=0;i<17;i++){
    const x=i*112,y=35+126*Math.sin(Math.PI*i/16);
    a.strokeStyle='#110c08';a.lineWidth=7;a.beginPath();a.moveTo(x,y);a.lineTo(x+112,35+126*Math.sin(Math.PI*(i+1)/16));a.stroke();
    glow(a,x,y+13,76,'#ff992d9a');a.fillStyle='#ffdfa2';a.beginPath();a.arc(x,y+13,6,0,7);a.fill();
  }
  for(const x of [305,1495]){
    const y=200;
    glow(a,x,y,260,'#ffc76455');
    a.fillStyle='#0e1916';a.fillRect(x-4,0,8,y);
    a.beginPath();a.arc(x,y,76,Math.PI,2*Math.PI);a.fill();
    a.fillStyle='#fff1b9';a.beginPath();a.ellipse(x,y,73,10,0,0,7);a.fill();
    glow(a,x,y+11,97,'#ffb54fc9');
  }
  const blurred=surface(1800,1050);
  blurred.filter='blur(4px)';blurred.drawImage(a.canvas,0,0);
  return blurred.canvas;
}
export function card(n){
  const a=surface(160,236);
  a.fillStyle='#fff0cb';a.fillRect(0,0,160,236);a.strokeStyle='#824120';a.lineWidth=4;a.strokeRect(7,7,146,222);
  a.fillStyle='#882715';a.font='bold 33px Georgia';a.fillText(n,16,42);
  a.save();a.translate(160,236);a.rotate(Math.PI);a.fillText(n,16,42);a.restore();
  for(let i=0;i<n;i++){
    const x=80+(n>1?(i%2?25:-25):0),y=116+(n>2?((i>>1)-.5)*64:0);
    a.fillStyle='#d98b22';a.beginPath();a.arc(x,y,n===1?40:21,0,7);a.fill();a.stroke();
    a.fillStyle='#9e2f18';a.beginPath();a.arc(x,y,n===1?24:11,0,7);a.fill();
    a.fillStyle='#ffda6f';a.font='bold 22px Georgia';a.fillText('✦',x-9,y+7);
  }
  return a.canvas;
}
export const colors=['#ff6030','#4bc9ff'];
export const kind=i=>(i+Math.floor(i/4))%4;
export function progress(game,i,t){
  const open=game.s?.opened.find(o=>o.cup===i);
  const elapsed=t-(game.move?.time??-10);
  const p=game.reduced?1:open?(game.move?.cup===i?Math.min(1,elapsed/.9):1):0;
  const hide=game.reduced?0:Math.sin(Math.PI*Math.min(1,(t-(game.dropAt[i]??-1))/.48));
  const fall=game.reduced?1:Math.max(0,Math.min(1,(t-game.started-i*.042)/.56));
  const drop=fall<.72?2.1*(1-(fall/.72)**2):.14*Math.sin((fall-.72)*Math.PI/.28);
  const hover=game.hover===i&&!open;
  const lift=drop+(open?Math.sin(Math.PI*p)*1.1+Math.min(1,p*1.9)*.13:hide*.7+(hover?.095:0));
  return {open,p,hide,hover,lift,elapsed,tilt:open?Math.min(1,p*1.45):0};
}
