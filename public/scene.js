import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {table,lamp,badge,spider,cup,group,mesh,texture} from './models.js';
import {progress,colors,club,surface,glow} from './arte.js';

const clamp=x=>Math.min(1,Math.max(0,x));
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const X=i=>(i%4-1.5)*1.48,Z=i=>(Math.floor(i/4)-1.5)*1.48;
export function start(canvas,game,place){
  const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',alpha:false});
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.19;
  // Desde r182, PCFShadowMap ya filtra sombras suaves.
  renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1,.05,55);
  scene.background=texture(club());
  scene.backgroundIntensity=.74;
  const ceiling=lamp(scene);
  table(scene);
  const key=new T.SpotLight(0xffdc9f,148,19,1.015,.62,2);
  key.position.set(-.8,6,.2);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.0003;key.shadow.normalBias=.015;key.shadow.radius=3;
  key.shadow.camera.near=.5;key.shadow.camera.far=16;
  scene.add(key,key.target,new T.HemisphereLight(0xb9d6ff,0x975335,.52));
  const back=new T.DirectionalLight(0x94cffa,1.1);back.position.set(2,2,-4);scene.add(back);
  const fill=new T.PointLight(0xff773b,22,12);fill.position.set(-4,3,1);scene.add(fill);
  const chips=[badge(scene,0),badge(scene,1)];
  const shadowCanvas=surface(128);glow(shadowCanvas,64,64,64,'#100303ef');
  const shadowMap=texture(shadowCanvas.canvas);
  const sm=new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false});
  const haloGeo=new T.RingGeometry(.51,.555,40);
  const halos=[...colors,'#ffdf79'].map(color=>new T.MeshBasicMaterial({color,side:T.DoubleSide}));
  const tiles=Array.from({length:16},(_,i)=>{
    const base=group(scene,X(i),0,Z(i)),v=cup(base,i);
    const shade=mesh(base,new T.PlaneGeometry(1.55,1.5),sm,0,.015,0);
    const ring=mesh(base,haloGeo,halos[2],0,.027,0);
    shade.rotation.x=ring.rotation.x=-Math.PI/2;shade.castShadow=ring.castShadow=false;
    return {base,v,ring};
  });
  const critters=[spider(scene,0),spider(scene,1)];
  const little=Array.from({length:4},()=>spider(scene,0));
  const specks=new Float32Array(150*3);
  for(let i=0;i<150;i++)specks.set([Math.random()*7-3.5,Math.random()*4.5,Math.random()*6-3],i*3);
  function particles(arr,size,alpha){
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(arr,3));
    const p=new T.Points(geo,new T.PointsMaterial({size,color:0xffdfaf,transparent:true,opacity:alpha,depthWrite:false}));
    p.frustumCulled=false;scene.add(p);return p;
  }
  const dust=particles(specks,.022,.35),puff=particles(new Float32Array(72),.042,.7);
  let composer,grade;
  function effects(){
    composer=new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene,camera));
    composer.addPass(new UnrealBloomPass(new T.Vector2(512,512),.27,.51,1.01));
    grade=new ShaderPass({
      uniforms:{tDiffuse:{value:null},time:{value:0}},
      vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`uniform sampler2D tDiffuse;uniform float time; varying vec2 vUv;
        void main(){
          vec3 c=texture2D(tDiffuse,vUv).rgb;
          float noise=fract(sin(dot(vUv+fract(time),vec2(12.9898,78.233)))*43758.5453)-.5;
          vec2 d=vUv-.5;
          c*=vec3(1.055,1.,.955)*(1.-.57*smoothstep(.075,.49,dot(d,d)));
          gl_FragColor=vec4(max(vec3(0.),c+noise*.014),1.);
        }`
    });
    composer.addPass(grade);composer.addPass(new OutputPass());
  }
  let w,h;
  function resize(){
    w=innerWidth;h=innerHeight;
    camera.aspect=w/h;
    renderer.setPixelRatio(game.low?1:Math.min(devicePixelRatio,2));
    renderer.setSize(w,h,false);renderer.shadowMap.enabled=!game.low;
    if(!game.low&&!composer)effects();
    if(composer){
      composer.setPixelRatio(game.low?.5:Math.min(devicePixelRatio,2,1550/Math.max(w,h)));
      composer.setSize(w,h);
    }
    const bg=scene.background,ratio=(w/h)/(1800/1050);
    bg.repeat.set(Math.min(1,ratio),Math.min(1,1/ratio));bg.offset.set((1-bg.repeat.x)/2,0);
  }
  const target=new T.Vector3(),pt=new T.Vector3(),tmp=new T.Vector3();
  function draw(t){
    const {s,reduced,move,chosen}=game,play=!!s&&s.phase!=='wait',time=reduced?0:t;
    const age=t-game.started,elapsed=move?t-move.time:10;
    const intro=play&&!reduced?1-smooth(age/1.25):0;
    const fin=game.endAt && s.winner>=0?(reduced?1:smooth((t-game.endAt)/1.3)):0;
    const hit=move?.owners.includes(1-move.by)&&move.by===s?.me;
    const shake=!reduced&&hit?.092*Math.max(0,1-Math.abs(elapsed-.58)*5):0;
    const follow=play&&move&&!reduced?.075*Math.sin(Math.PI*clamp(elapsed/1.65)):0;
    if(play){
      const portrait=h>w;
      const y=portrait?10.4:8.85;
      camera.position.set(.03*Math.sin(time*.73),y+intro*2+.025*Math.sin(time*1.5),portrait?6.6:7.85);
      target.set(follow*X(move?.cup||0),.13,.5+follow*Z(move?.cup||0));
      // El borde más cercano exige más ancho por la perspectiva.
      const tan=Math.max(3.13/(camera.aspect*9.8),.298/(h<560?.72:.77));
      camera.fov=2*Math.atan(tan)*180/Math.PI;
      if(fin){
        const winner=chips[s.winner].g.position;
        tmp.copy(winner).add(new T.Vector3(s.winner?-1:1,1.45,4.3));
        camera.position.lerp(tmp,fin);target.lerp(tmp.copy(winner).add(new T.Vector3(0,-.85,0)),fin);
        camera.fov=T.MathUtils.lerp(camera.fov,43,fin);
      }
    }else{
      camera.position.set(.12*Math.sin(time*.31),3.42+.04*Math.sin(time),8.62);
      target.set(0,1.17,0);camera.fov=w<h?57:46;
    }
    camera.position.x+=shake*Math.sin(113*t);camera.position.y+=shake*Math.sin(t*89);
    camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    ceiling.rotation.z=.041*Math.sin(time*1.6);
    ceiling.position.y=play?6.5:4.39;
    ceiling.visible=!play;
    key.position.x=-.58+.2*Math.sin(time*1.6);
    chips.forEach((c,i)=>{
      c.set(s?.players[i]?.name||(i?'Visitante':'Local'));
      c.g.lookAt(camera.position);
      c.g.position.y=1.04+.048*Math.sin(time*2+i*2);
    });
    critters.forEach(({g})=>g.visible=false);
    little.forEach(({g})=>g.visible=false);
    let small=0;
    for(let i=0;i<16;i++){
      const {base,v,ring}=tiles[i],p=progress(game,i,t);
      const {open,tilt,hover,lift,hide}=p;
      const show=play&&(hover||chosen.has(i)||open?.owners.length);
      ring.visible=!!show;
      ring.material=halos[open?.owners[0]??(chosen.has(i)?s.me:2)];
      v.position.set(-tilt*.24,play?lift:0,0);v.rotation.z=play?tilt*1.11+hide*.13:0;
      v.scale.setScalar(1-tilt*.27+(hover?.075:0));
      base.visible=play||i%4===0||i%4===3;
      if(!play)continue;
      if(hide>.1 && small<4){
        const a=little[small++];a.paint(s.me);a.g.visible=true;a.g.position.set(X(i),.025,Z(i)+.4*(1-hide));
        a.g.scale.setScalar(.46);a.walk(time);
      }
      if(!fin){
        pt.set(X(i),.32,Z(i)).project(camera);
        const x=(pt.x+1)*w/2,y=(1-pt.y)*h/2;
        const width=(tmp.set(X(i)+1.33,.32,Z(i)).project(camera).x-pt.x)*w/2;
        place(i,x,y,width,width*(w<h?.81:.68));
      }
    }
    if(!play){
      const a=critters[0];a.g.visible=true;a.g.position.set(1.87,.06,3.53);
      a.g.scale.setScalar(1.3);a.g.rotation.set(.12,-.5,0);a.walk(time*.24);
    }else if(move&&!reduced&&elapsed>.28&&elapsed<1.45){
      const f=clamp((elapsed-.28)/1.17);
      for(const j of move.owners){
        const a=critters[j];a.g.visible=true;a.walk(time);
        a.g.position.set(X(move.cup),.04,Z(move.cup));a.g.scale.setScalar(.72);
        if(j===move.by){
          const sign=X(move.cup)<0?-1:1;
          a.g.position.x+=sign*6.3*f*f;
          a.g.position.z+=Math.sin(f*10)*.23;
          a.g.rotation.set(0,sign*1.56,0);
          a.g.scale.multiplyScalar(1-smooth((f-.74)*4));
        }else{
          const leap=Math.sin(Math.PI*smooth(Math.min(1,f*1.52)));
          a.g.position.lerp(camera.position,leap*(hit?.91:.42));
          a.g.position.y+=.29*leap;
          a.g.lookAt(camera.position);
          a.g.scale.setScalar(.62*(1-smooth((f-.61)*3)));
        }
      }
    }
    dust.rotation.y=time*.04;dust.position.y=.14*Math.sin(time*.43);
    dust.visible=!game.low;
    puff.visible=!!move&&!reduced&&elapsed>.29&&elapsed<.99&&!move.owners.length;
    if(puff.visible){
      const f=(elapsed-.29)/.7,xyz=puff.geometry.attributes.position;
      for(let j=0;j<xyz.count;j++)xyz.setXYZ(j,X(move.cup)+Math.sin(j*4)*f*.64,.06+f*(j%7)*.09,Z(move.cup)+Math.cos(j*4)*f*.64);
      xyz.needsUpdate=true;puff.material.opacity=.86*(1-f);
    }
    if(game.low)renderer.render(scene,camera);
    else{grade.uniforms.time.value=time;composer.render();}
  }
  return {resize,draw};
}
