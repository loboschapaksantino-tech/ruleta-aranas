import {surface,wood,club,glow,card,kind,colors,progress} from './arte.js';

// Proyección ilustrada para navegadores sin WebGL 2.
export function start(canvas,game,place){
  const a=canvas.getContext('2d'),grain=wood(),bar=club(),cards=[card(1),card(2),card(4)];
  let w,h,bg,size,cx,cy,sy,layout;
  function ellipse(x,y,rx,ry,color,stroke,line=1){
    a.beginPath();a.ellipse(x,y,rx,ry,0,0,Math.PI*2);
    if(color){a.fillStyle=color;a.fill();}
    if(stroke){a.lineWidth=line;a.strokeStyle=stroke;a.stroke();}
  }
  function path(d,fill,line,width=2){
    const p=new Path2D(d);
    if(fill){a.fillStyle=fill;a.fill(p);}
    if(line){a.strokeStyle=line;a.lineWidth=width;a.stroke(p);}
  }
  function stripe(cols,r=40){
    const g=a.createLinearGradient(-r,0,r,0);cols.forEach((c,i)=>g.addColorStop(i/(cols.length-1),c));return g;
  }
  function vessel(x,y,scale,k,tilt=0){
    a.save();a.translate(x,y);a.scale(scale,scale);a.rotate(-tilt);
    const metal=stripe(['#493832','#edc486','#fff9c9','#a6724a','#4f3635']);
    const paints=[['#3b130e','#9f4c28','#c87536','#7d2f16','#2f0c0a'],['#806043','#ebcd98','#fff5da','#fff3ce','#a58561'],['#133332','#28747b','#5ab9b5','#2c818b','#102d3c'],['#65280b','#e87b13','#ffcb48','#f28b12','#85460e']];
    const paint=stripe(paints[k]);
    const dark='#301714';
    if(k===1||k===2){
      path('M24-38 Q62-59 51-23 Q45-10 29-13',null,dark,12);
      path('M24-38 Q62-59 51-23 Q45-10 29-13',null,k===2?'#358b90':'#efd8ae',7);
    }
    if(k===0){
      path('M-30 1 C-31-13 -53-33 -24-54 Q0-69 24-54 C53-33 31-13 30 1 Q0 25 -30 1',paint,dark);
      ellipse(0,-51,25,14,metal);ellipse(0,-51,20,10,'#5b2819');
      path('M-37-28Q0-2 37-28M-31-10Q0 13 31-10',null,'#edae51',2.5);
    }else{
      const height=[0,41,58,72][k];
      const r=[0,23,30,24][k];
      path('M-34 0Q-33 -19 '+(-r)+' '+(-height)+'H'+r+'Q33-19 34 0Q0 28-34 0',paint,dark);
      path('M-33-4Q0 21 33-4',null,k===3?'#ffe8aa':'#262338',4);
      ellipse(0,-height,r,r*.48,k===2?'#50a9ac':k===3?'#f3be63':'#f8e5bc',dark);
      ellipse(0,-height,r*.78,r*.35,null,k===2?'#f2db9c':k===3?'#ffecbb':'#a07042',2.7);
      if(k===3)path('M-30-16Q0 4 31-16',null,'#fff1be',7);
    }
    path('M-23 -27l2 9',null,'#ffffff80',3);
    a.restore();
  }
  function bug(x,y,k,scale,t){
    a.save();a.translate(x,y);a.scale(scale,scale);a.lineCap='round';
    for(let j=0;j<8;j++){
      const side=j<4?-1:1,z=j%4-1.5;
      path('M0 0L'+side*(33-Math.abs(z)*6)+' '+(z*13-8)+'L'+side*(47-Math.abs(z)*5)+' '+(z*18+4+Math.cos(t*19+j*3)*5),null,'#1a0e0e',5);
    }
    ellipse(0,-8,22,20,colors[k],'#24100c',5);ellipse(0,4,19,16,'#1a1010');
    for(const sign of [-1,1]){
      ellipse(7*sign,4,6,7,'#fff6d7');ellipse(7*sign+1,6,3,4,'#211114');
    }
    a.restore();
  }
  function still(play){
    const ratio=Math.max(w/bar.width,h/bar.height);
    a.drawImage(bar,(w-bar.width*ratio)/2,0,bar.width*ratio,bar.height*ratio);
    const R=play?size*3.72:Math.max(w*.61,h*.76),Y=play?cy:h*.94,flat=play?sy:.62;
    ellipse(cx,Y+23,R,R*flat,'#30130e','#180b08',7);
    a.save();ellipse(cx,Y,R,R*flat,'#613818');a.clip();
    a.drawImage(grain,cx-R,Y-R*flat,R*2,R*flat*2);
    const g=a.createRadialGradient(cx,Y-R*.08,0,cx,Y,R);
    g.addColorStop(0,'#ffc4494f');g.addColorStop(.52,'#68280320');g.addColorStop(1,'#110810aa');
    a.fillStyle=g;a.fillRect(0,0,w,h);a.restore();
    if(!play){
      glow(a,cx,h*.33,h*.66,'#ffc35855');
      const unit=Math.min(w/920,h/600);
      a.save();a.translate(w*.18,h*.67);a.scale(unit,unit);
      ellipse(0,0,75,24,'#1d080993');
      path('M-34 0V-124Q-34-145-15-165L-11-229H11L15-165Q34-145 34-124V0Q0 23-34 0',stripe(['#100e0b','#494518','#776320','#302610','#151009']),'#150a09',4);
      path('M-35-102Q0-88 35-102V-35Q0-21-35-35Z','#881d11','#e9b363',3);
      ellipse(0,-64,24,26,'#edcd8a','#69250e',3);
      path('M-14-220h28M-15-175h30',null,'#c09a47',6);
      path('M-22-128v21M-21-27v20',null,'#fff6ac77',4);
      a.restore();
      vessel(.255*w,h*.73,unit*1.19,3);
      a.save();a.translate(.2*w,.82*h);a.rotate(-.28);
      cards.forEach((c,j)=>{a.rotate(.31);a.drawImage(c,-38*unit,-60*unit,95*unit,136*unit);});
      a.restore();
      vessel(.83*w,h*.68,unit*1.4,0);
      path('M'+.83*w+' '+(.68*h-unit*74)+'l'+(unit*45)+' '+(-unit*122),null,'#f4d499',6*unit);
      vessel(.765*w,h*.57,unit*.85,3);
    }
    if(play&&w>h*1.13){
      for(let i=0;i<2;i++){
        const x=cx+(i?1:-1)*Math.min(w*.38,size*2.94),y=h*.34;
        ellipse(x,y,size*.49,size*.49,colors[i],'#e6af59',4);
        ellipse(x,y,size*.424,size*.424,null,'#321713',2);
        a.fillStyle='#291414';a.textAlign='center';a.font='bold '+size*.32+'px Georgia';a.fillText('✦',x,y);
        a.font='bold '+size*.15+'px Georgia';a.fillText(game.s.players[i].name,x,y+size*.19,size*.72);
        vessel(x,h*.68,size*.008,i?0:3);
      }
    }
    bg=surface(canvas.width,canvas.height);bg.drawImage(canvas,0,0);
  }
  function resize(){
    w=innerWidth;h=innerHeight;
    const ratio=game.low?1:Math.min(devicePixelRatio,2);
    canvas.width=w*ratio;canvas.height=h*ratio;a.scale(ratio,ratio);
    cx=w/2;cy=h*.515;sy=w<h?.95:.8;
    size=Math.min(w/4.42,(h-(h<550?95:w<h?245:194))/(sy*4.2));
    size=Math.max(36,size);layout=null;
  }
  function draw(t){
    const {s,chosen,reduced,move}=game,play=s&&s.phase!=='wait',time=reduced?0:t;
    const key=play?s.code+s.round:'menu';
    if(layout!==key){layout=key;still(play);}
    a.drawImage(bg.canvas,0,0,w,h);
    if(!play){
      if(w>650)bug(w*.78,h*.81,0,Math.min(w/810,h/480),time*.24);
      return;
    }
    const cell=i=>{
      const row=Math.floor(i/4)-1.5,z=1+row*.04;
      return [cx+(i%4-1.5)*size*z,cy+row*size*sy+size*.22,z*size/132];
    };
    for(let i=0;i<16;i++){
      const [x,y,d]=cell(i),p=progress(game,i,t);
      const mark=p.open?.owners[0]??(chosen.has(i)?s.me:null);
      place(i,x,y-size*.2,size*.94,size*sy*.94);
      ellipse(x,y+3,46*d,24*d,'#240e09a8',p.hover?'#ffe79c':mark!==null?colors[mark]:null,4);
      if(p.hide>.18)bug(x,y-6*d,s.me,d*.56,time);
      vessel(x-p.tilt*d*24,y-p.lift*60*d,d*(p.hover?1.1:1)*(1-p.tilt*.34),kind(i),p.tilt*1.15);
    }
    if(move&&!reduced){
      const f=(t-move.time-.25)/1.13;
      if(f>0&&f<1){
        const [x,y,d]=cell(move.cup);
        for(const k of move.owners){
          if(k===move.by)bug(x+(x>cx?w:-w)*f*f,y+10*Math.sin(f*10),k,d*.69,time);
          else bug(x+(cx-x)*f,y+(cy-y)*f,k,d*(.58+3*Math.sin(f*Math.PI))*(1-f**5),time);
        }
        if(!move.owners.length)for(let j=0;j<13;j++)ellipse(x+Math.cos(j*7)*f*size*.42,y-f*(j%5+1)*d*14,3*(1-f),3*(1-f),'#ffe1a999');
      }
    }
  }
  return {resize,draw};
}
