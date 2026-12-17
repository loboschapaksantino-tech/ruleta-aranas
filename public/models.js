import * as T from 'three';
import {surface,wood,colors,card,kind} from './arte.js';

export function group(parent,x=0,y=0,z=0){
  const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
}
export function mat(color,roughness=.42,metalness=.04){
  return new T.MeshStandardMaterial({color,roughness,metalness});
}
export function texture(canvas){
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}
export function mesh(parent,geo,material,x=0,y=0,z=0){
  const o=new T.Mesh(geo,material);parent.add(o);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;return o;
}
const sphere=new T.SphereGeometry(1,20,14);
const gold=mat(0xe7a54c,.27,.55),steel=mat(0xbbcaca,.23,.63),ivory=mat(0xfff3cb,.26);
const navy=mat(0x143348),dark=mat(0x261614),glass=mat(0x9ac5c5,.14,.3);
const bodyPaint=[mat(0x7e311c,.33),ivory,mat(0x2c8491,.28,.18),mat(0xf0a124,.22,.09)];
function oval(g,m,x,y,z,w,h=w,d=w){
  const o=mesh(g,sphere,m,x,y,z);o.scale.set(w,h,d);return o;
}
function ring(g,m,r,y,tube=.024){
  const o=mesh(g,new T.TorusGeometry(r,tube,7,36),m,0,y);o.rotation.x=Math.PI/2;return o;
}
function spin(g,m,profile){
  return mesh(g,new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),36),m);
}
function handle(g,m,x,y,w,h){
  const o=mesh(g,new T.TorusGeometry(1,.19,9,24),m,x,y);
  o.scale.set(w,h,w);
}
function disc(g,m,r,y,h=.025){
  return mesh(g,new T.CylinderGeometry(r,r,h,36),m,0,y);
}
// Las piezas cerradas se apoyan con la boca contra la madera.
export function cup(parent,i){
  const g=group(parent),k=kind(i),m=bodyPaint[k];
  const model=group(g);
  if(k===0){
    spin(model,m,[[.31,0],[.32,.09],[.43,.26],[.44,.42],[.36,.57],[.24,.62],[.23,.68],[0,.68]]);
    ring(model,steel,.322,.04,.041);ring(model,gold,.43,.27,.016);ring(model,gold,.425,.45,.016);
    disc(model,dark,.19,.681);
  }else if(k===1){
    spin(model,m,[[.39,0],[.38,.14],[.35,.32],[.26,.44],[.21,.47],[.2,.51],[0,.51]]);
    ring(model,navy,.39,.03);ring(model,gold,.36,.26,.014);ring(model,ivory,.19,.51,.025);
    handle(model,ivory,.397,.22,.16,.15);
  }else if(k===2){
    spin(model,m,[[.37,0],[.36,.09],[.355,.55],[.33,.62],[0,.62]]);
    ring(model,navy,.372,.03,.034);ring(model,ivory,.36,.14,.016);
    handle(model,m,.399,.32,.135,.212);disc(model,ivory,.155,.622,.009);
  }else{
    spin(model,m,[[.36,0],[.36,.15],[.31,.58],[.27,.84],[0,.84]]);
    ring(model,glass,.358,.04,.029);disc(model,glass,.279,.846,.065);
    ring(model,ivory,.347,.16,.045);ring(model,gold,.3,.59,.015);
    disc(model,gold,.157,.88,.01);
  }
  model.rotation.y=i%2===0?-.33:Math.PI+.33;
  return g;
}
function drink(g,x,z,scale){
  const o=group(g,x,0,z);o.scale.setScalar(scale);
  spin(o,bodyPaint[3],[[0,0],[.24,0],[.29,.1],[.34,.91],[.365,1.03],[0,1.03]]);
  ring(o,glass,.276,.065,.04);ring(o,glass,.368,1.06);
  oval(o,ivory,0,1.047,0,.365,.095,.365);
  for(let j=0;j<9;j++)oval(o,ivory,.28*Math.sin(j*2.4),1.075,.28*Math.cos(j*2.4),.09,.07,.09);
}
export function table(scene){
  const g=group(scene),planks=mat(0xffffff,.63);
  planks.map=texture(wood());
  disc(g,mat(0x4b2013),5.5,-.204,.38);
  const top=mesh(g,new T.CircleGeometry(5.49,120),planks,0,.001);top.rotation.x=-Math.PI/2;
  ring(g,gold,5.48,-.07,.032);ring(g,dark,5.47,-.32,.05);
  const b=group(g,-3.69,0,-1.58);
  const bottle=mat(0x383916,.18,.2);
  spin(b,bottle,[[0,0],[.33,0],[.39,.07],[.39,1.24],[.37,1.36],[.17,1.68],[.14,2.11],[.18,2.17],[.17,2.26],[0,2.26]]);
  ring(b,gold,.166,2.18);ring(b,ivory,.393,.5);ring(b,gold,.39,1.04);
  disc(b,mat(0x972513),.394,.78,.5);
  oval(b,ivory,.01,.79,.377,.21,.19,.036);oval(b,gold,.01,.79,.41,.11,.11,.016);
  drink(g,-3.48,-.36,1.08);drink(g,3.76,-1.04,1.12);
  const mate=group(g,3.55,0,1.29);
  spin(mate,bodyPaint[0],[[0,0],[.29,0],[.48,.19],[.5,.41],[.385,.7],[.414,.8],[0,.8]]);
  disc(mate,mat(0x636219),.38,.813);
  ring(mate,steel,.413,.81,.052);ring(mate,gold,.489,.37);
  const straw=mesh(mate,new T.CylinderGeometry(.034,.041,1.13,12),steel,.27,1.25);straw.rotation.z=-.36;
  oval(mate,steel,.465,1.768,0,.065,.1,.044);
  const cards=group(g,-3.55,0,1.7);cards.rotation.y=.36;
  mesh(cards,new T.BoxGeometry(.91,.22,1.33),ivory,0,.11);
  for(let i=0;i<3;i++){
    const c=mesh(cards,new T.PlaneGeometry(.91,1.33),new T.MeshStandardMaterial({map:texture(card(i===2?4:i+1))}),i*.13,.23+i*.01,0);
    c.rotation.order='YXZ';c.rotation.x=-Math.PI/2;c.rotation.y=-.25*i;
  }
  return g;
}
export function lamp(scene){
  const g=group(scene,0,4.7,-2.15);
  spin(g,mat(0x17413b,.3,.45),[[1.14,0],[1.16,.08],[.66,.44],[.38,.54],[.26,.78],[0,.78]]);
  ring(g,gold,1.155,.045,.039);
  disc(g,new T.MeshBasicMaterial({color:0xffe5ae}),1.13,-.005);
  oval(g,new T.MeshBasicMaterial({color:new T.Color(3,2,1)}),0,-.035,0,.34,.21,.34);
  mesh(g,new T.CylinderGeometry(.026,.026,6,8),dark,0,3.75);
  return g;
}
export function badge(scene,index){
  const g=group(scene,index?3.6:-3.6,1.08,-3.47),col=mat(colors[index],.37,.18);
  const base=disc(g,col,.82,0,.25);base.rotation.x=Math.PI/2;
  const border=ring(g,gold,.73,0,.035);border.rotation.x=0;border.position.z=.132;
  const a=surface(512),map=texture(a.canvas);
  const face=mesh(g,new T.PlaneGeometry(1.42,1.42),new T.MeshBasicMaterial({map,transparent:true}),0,0,.144);
  face.castShadow=false;
  let last=null;
  return {g,set(name){
    if(last===name)return;last=name;a.clearRect(0,0,512,512);
    a.fillStyle='#321710';a.textAlign='center';a.font='bold 142px Georgia';
    a.fillText('✦',256,232);a.font='bold 57px Georgia';a.fillText(name,256,329,404);
    map.needsUpdate=true;
  }};
}
const legGeometry=new T.CylinderGeometry(.024,.039,1,7);
const up=new T.Vector3(0,1,0);
export function spider(parent,index){
  const g=group(parent),shell=mat(colors[index],.19,.18),black=mat(0x1b1014,.22);
  oval(g,black,0,.23,-.12,.26,.235,.26);
  oval(g,shell,0,.27,-.145,.245,.224,.252);
  oval(g,black,0,.216,.185,.226,.191,.177);
  for(const side of [-1,1]){
    oval(g,ivory,.092*side,.267,.33,.079,.085,.04);
    oval(g,black,.092*side,.269,.369,.038,.053,.019);
  }
  const legs=Array.from({length:8},()=>[mesh(g,legGeometry,black),mesh(g,legGeometry,black)]);
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),d=new T.Vector3();
  function link(o,p,q){
    d.subVectors(q,p);o.scale.y=d.length();o.position.lerpVectors(p,q,.5);
    o.quaternion.setFromUnitVectors(up,d.normalize());
  }
  return {g,paint(i){shell.color.set(colors[i]);},walk(t){
    legs.forEach(([l,r],i)=>{
      const s=i<4?-1:1,z=i%4-1.5,f=t*19+i*2.9;
      a.set(s*.11,.19,z*.081);
      b.set(s*(.43-.045*Math.abs(z)),.36+.036*Math.cos(f),z*.235);
      c.set(s*(.64-.075*Math.abs(z)),.021+.12*Math.max(0,Math.sin(f)),z*.325+.068*Math.cos(f));
      link(l,a,b);link(r,b,c);
    });
  }};
}
