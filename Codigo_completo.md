```text
ruleta-arana/
├── package.json
├── server.js
├── public/
│   ├── index.html
│   ├── style.css
│   ├── main.js
│   ├── scene.js
│   ├── models.js
│   ├── arte.js
│   ├── mesa.js
│   ├── net.js
│   ├── ui.js
│   └── audio.js
├── test/
│   └── juego.test.js
└── README.md
```

# Ruleta de Arañas · Edición Argentina

Código completo, en el mismo orden del árbol. Al final están las instrucciones de instalación, conexión por WiFi y publicación en Render.

## package.json

```json
{
  "name": "ruleta-de-aranas",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": { "start": "node server.js", "test": "node --test" },
  "dependencies": { "three": "0.187.0", "ws": "8.23.2" }
}

```

## server.js

```js
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes, randomInt } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';

const base = fileURLToPath(new URL('.', import.meta.url));
const three = resolve(base,'node_modules/three');
const available = existsSync(resolve(three,'build/three.module.js'));
const types = { js:'text/javascript', html:'text/html', css:'text/css' };
const lan = Object.values(networkInterfaces()).flat().filter(n=>n.family==='IPv4' && !n.internal)
  .map(n=>n.address).filter(ip=>/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip));

async function serve(req,res){
  try {
    const url = new URL(req.url,'http://local');
    const path = url.pathname==='/' ? '/index.html' : url.pathname;
    const mime = types[path.split('.').pop()];
    const vendor = /^\/three\/(build|examples\/jsm)\/[\w./-]+\.js$/.test(path);
    if (!['GET','HEAD'].includes(req.method) || !mime ||
        !(vendor || /^\/[\w-]+\.(html|css|js)$/.test(path))) throw Error();
    const file = vendor ? resolve(three,path.slice(7)) : resolve(base,'public',path.slice(1));
    let content = await readFile(file);
    if(path==='/index.html'){
      const local = ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
      content=content.toString().replace('__THREE__',String(available))
        .replace('__LAN__',local ? lan[0]||'' : '');
    }
    res.writeHead(200,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-cache',
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
    res.end(content);
  } catch {res.writeHead(404); res.end('No encontrado');}
}

const valid = n=>Number.isInteger(n)&&n>=0&&n<16;
const send=(ws,data)=>{if(ws?.readyState===WebSocket.OPEN) ws.send(JSON.stringify(data));};
const nick = s=>typeof s==='string' ? s.normalize('NFC').replace(/[^\p{L}\p{N} _.-]/gu,'').trim().slice(0,14) : '';
function player(ws,name){
  return {ws,name,token:randomBytes(32).toString('hex'),hidden:[],lives:3,again:false,until:0};
}

export function createGame({grace=60000,delay=1650}={}){
  const rooms=new Map(), server=createServer(serve);
  const sockets=new WebSocketServer({server,path:'/ws',maxPayload:2048,perMessageDeflate:false});
  function code(){
    let key;
    do key=Array.from({length:4},()=>String.fromCharCode(65+randomInt(26))).join('');
    while(rooms.has(key));
    return key;
  }
  // Lista explícita de datos públicos. Las posiciones privadas nunca se difunden.
  function update(r){
    const players=r.ps.map(p=>({name:p.name,lives:p.lives,ready:p.hidden.length===4,
      online:!!p.ws,wait:Math.max(0,p.until-Date.now()),again:p.again}));
    r.ps.forEach((p,me)=>send(p.ws,{type:'state',code:r.code,me,players,mine:p.hidden,
      phase:r.phase,round:r.round,turn:r.turn,opened:r.opened,winner:r.winner,
      lock:Math.max(0,r.lock-Date.now())}));
  }
  function closeRoom(r,reason){
    if(!rooms.delete(r.code)) return;
    for(const p of r.ps){
      clearTimeout(p.timer);
      if(p.ws){p.ws.seat=null;send(p.ws,{type:'closed',reason});}
    }
  }
  function attach(ws,r,i){
    const p=r.ps[i];
    if(p.ws && p.ws!==ws){
      p.ws.seat=null;
      p.ws.close(4001,'Otra pestaña');
    }
    clearTimeout(p.timer);
    p.ws=ws; p.until=0; ws.seat={r,i};
    send(ws,{type:'session',code:r.code,token:p.token});
    update(r);
  }
  function handle(ws,m){
    const error=(message,type='error')=>send(ws,{type,message});
    if(!m || typeof m.type!=='string') return error('Pedido inválido.');
    if(m.type==='ping') return send(ws,{type:'pong'});
    if(!ws.seat){
      if(m.type==='resume'){
        const r=rooms.get(m.code),i=r?.ps.findIndex(p=>p.token===m.token);
        if(!r || i<0 || (r.ps[i].until && r.ps[i].until<=Date.now()))
          return error('Esa sesión ya venció. Creá otra sala.','expired');
        return attach(ws,r,i);
      }
      const name=nick(m.name);
      if(!name) return error('Escribí un apodo con letras o números.');
      if(m.type==='create'){
        if(rooms.size>=3000) return error('El club está lleno. Probá en un rato.');
        const r={code:code(),ps:[player(ws,name)],phase:'wait',turn:0,round:1,
          opened:[],winner:null,lock:0};
        rooms.set(r.code,r);
        return attach(ws,r,0);
      }
      if(m.type==='join'){
        const r=rooms.get(m.code);
        if(!r) return error('No encontramos esa sala. Revisá el código.');
        if(r.ps.length!==1) return error('Ya hay dos en esa mesa.');
        if(!r.ps[0].ws) return error('Esperá que vuelva quien creó la sala.');
        if(r.ps[0].name.toLowerCase()===name.toLowerCase()) return error('Ese apodo ya está en la mesa.');
        r.ps.push(player(ws,name)); r.phase='hide';
        return attach(ws,r,1);
      }
      return error('Primero entrá a una sala.');
    }

    const {r,i}=ws.seat,p=r.ps[i];
    if(m.type==='leave') return closeRoom(r,'Se cerró la mesa.');
    if(r.ps.length!==2 || r.ps.some(q=>!q.ws)) return error('Esperá a tu rival.');
    if(m.round!==r.round) return error('Esa mano ya terminó.');
    if(m.type==='hide'){
      if(r.phase!=='hide'||p.hidden.length) return error('Ya confirmaste tus arañas.');
      if(!Array.isArray(m.cups)||m.cups.length!==4||new Set(m.cups).size!==4||!m.cups.every(valid))
        return error('Elegí cuatro tazas distintas.');
      p.hidden=m.cups;
      if(r.ps.every(q=>q.hidden.length===4)) r.phase='play';
    } else if(m.type==='open'){
      if(r.phase!=='play'||i!==r.turn||m.step!==r.opened.length) return error('Esperá tu turno.');
      if(Date.now()<r.lock) return error('Todavía se está levantando la taza.');
      if(!valid(m.cup)||r.opened.some(x=>x.cup===m.cup)) return error('Elegí otra taza.');
      const owners=[0,1].filter(j=>r.ps[j].hidden.includes(m.cup));
      if(owners.includes(1-i)) p.lives--;
      r.opened.push({cup:m.cup,by:i,owners});
      r.lock=Date.now()+delay;
      if(!p.lives||r.opened.length===16){
        const d=r.ps[0].lives-r.ps[1].lives;
        r.phase='end'; r.winner=d===0 ? -1 : d>0 ? 0 : 1;
      } else r.turn=1-i;
    } else if(m.type==='again' && r.phase==='end'){
      p.again=true;
      if(r.ps.every(q=>q.again)){
        r.round++; r.phase='hide'; r.turn=(r.round-1)%2;
        r.opened=[]; r.winner=null; r.lock=0;
        r.ps.forEach(q=>Object.assign(q,{hidden:[],lives:3,again:false}));
      }
    } else return error('Esa jugada no vale.');
    update(r);
  }
  sockets.on('connection',ws=>{
    ws.alive=true;
    let count=0,start=Date.now();
    ws.on('error',()=>ws.terminate());
    ws.on('pong',()=>ws.alive=true);
    ws.on('message',(bytes,binary)=>{
      if(ws.readyState!==WebSocket.OPEN) return;
      if(Date.now()-start>=1000){count=0;start=Date.now();}
      if(++count>32 || binary) return ws.close(1008);
      let m;
      try {m=JSON.parse(bytes.toString());} catch {return send(ws,{type:'error',message:'Mensaje ilegible.'});}
      handle(ws,m);
    });
    ws.on('close',()=>{
      if(!ws.seat) return;
      const {r,i}=ws.seat,p=r.ps[i];
      if(p.ws!==ws) return;
      p.ws=null; p.until=Date.now()+grace;
      p.timer=setTimeout(()=>closeRoom(r,'Se acabó la espera. La mesa quedó libre.'),grace);
      p.timer.unref();
      update(r);
    });
  });
  const heartbeat=setInterval(()=>{
    for(const ws of sockets.clients){
      if(!ws.alive) ws.terminate();
      else if(ws.readyState===WebSocket.OPEN){ws.alive=false;ws.ping();}
    }
  },6500);
  heartbeat.unref();
  server.on('close',()=>clearInterval(heartbeat));
  return server;
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||3000);
  createGame().listen(port,'0.0.0.0',()=>{
    console.log('En esta PC → http://localhost:'+port);
    for(const ip of lan) console.log('Por WiFi → http://'+ip+':'+port);
    if(!available) console.log('Vista 2D activa. Instalá Three.js con npm install para habilitar 3D.');
  });
}

```

## public/index.html

```html
<!doctype html>
<html lang="es-AR" data-three="__THREE__" data-lan="__LAN__">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#150e0c">
<title>Ruleta de Arañas · Edición Argentina</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="/style.css">
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module" src="/main.js"></script>
</head>
<body>
<svg class="defs" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
<defs>
 <g id="bicho" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
  <path d="M-10-6 -26-18 -32-31 M-14-3 -35-7 -45-18 M-16 3 -36 6 -45 20 M-10 9 -25 17 -27 31 M10-6 26-18 32-31 M14-3 35-7 45-18 M16 3 36 6 45 20 M10 9 25 17 27 31" stroke-width="5.5" fill="none"/>
  <ellipse rx="19" ry="18" fill="currentColor"/>
  <g stroke="none" fill="#fff1c9"><ellipse cx="-7" cy="3" rx="5" ry="6"/><ellipse cx="6" cy="3" rx="5" ry="6"/></g>
  <g fill="#20100b" stroke="none"><circle cx="-6" cy="5" r="2.6"/><circle cx="7" cy="5" r="2.6"/></g>
 </g>
 <symbol id="copa" viewBox="0 0 24 34">
 <path fill="#efa82e" stroke="#792f1d" stroke-width="1.4" d="M4 4h16l-2 5c6 13-5 10-5 15v3l7 3H4l7-3v-3C11 19 0 22 6 9Z"/>
 <path stroke="#912a1f" stroke-width="2" d="M4 5h16M6 10h12M6 17h12M9 23h6M6 29h12"/><path fill="#267677" d="m12 10 3 4-3 4-3-4Z"/>
 </symbol>
</defs></svg>
<canvas id="world" aria-hidden="true"></canvas>
<div id="shade"></div>
<div id="targets" hidden aria-label="Tablero de tazas"></div>
<div id="flash"></div>
<header>
 <div id="status"><i></i><span>Conectando…</span></div>
 <button id="mute" class="round" aria-label="Silenciar sonido" title="Sonido"><svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z"/><path id="waves" d="M16 8q4 4 0 8m3-11q7 7 0 14"/></svg></button>
 <button id="gear" class="round" title="Opciones" aria-label="Opciones"><svg viewBox="0 0 24 24"><path d="M3 6h10m4 0h4M3 12h4m4 0h10M3 18h10m4 0h4"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="18" r="2"/></svg></button>
</header>
<main id="menu" class="center">
 <form id="home">
  <h1 aria-label="Ruleta de Arañas, Edición Argentina">
   <svg viewBox="0 -32 540 337" aria-hidden="true">
    <defs>
      <linearGradient id="ink" x2="0" y2="1"><stop stop-color="#fff7d2"/><stop offset=".53" stop-color="#ffe599"/><stop offset="1" stop-color="#ec9e39"/></linearGradient>
      <path id="curve" d="M20 238 Q270 186 520 238"/>
    </defs>
    <g transform="translate(0,-33)">
    <path d="M270-500V39" stroke="#ffd082" stroke-width="2"/>
    <g transform="translate(270,43)" class="mascot" color="#180d0e"><use href="#bicho"/></g>
    <path d="M67 101h67m272 0h67M93 108h41m272 0h41" stroke="#e2a654" stroke-width="2"/>
    <text x="270" y="116" text-anchor="middle" font-weight="900" font-size="38" letter-spacing="5" fill="#fff0c9" stroke="#2c1009" stroke-width="6" paint-order="stroke" textLength="246" lengthAdjust="spacingAndGlyphs">RULETA DE</text>
    </g>
    <g text-anchor="middle" font-weight="900">
     <g font-family="Impact, Haettenschweiler, Arial Black, sans-serif" font-size="119" stroke-linejoin="round" paint-order="stroke" stroke-width="13">
      <text fill="#912d16" stroke="#230e08" dy="8"><textPath href="#curve" startOffset="50%" textLength="487" lengthAdjust="spacingAndGlyphs">ARAÑAS</textPath></text>
      <text fill="url(#ink)" stroke="#32150c" stroke-width="8"><textPath href="#curve" startOffset="50%" textLength="487" lengthAdjust="spacingAndGlyphs">ARAÑAS</textPath></text>
     </g>
     <path fill="#42819a" stroke="#27100a" stroke-width="3" d="M69 244h402l-15 19 14 19-62-5H132l-62 5 14-19Z"/>
     <path fill="#90d3e5" stroke="#1f1714" stroke-width="3" d="M120 238Q270 214 420 238v47Q270 263 120 285Z"/>
     <path fill="#fff4da" d="M122 248Q270 226 418 248v26Q270 254 122 274Z"/>
     <path id="flag" fill="none" d="M123 268Q270 248 417 268"/>
     <text font-family="Georgia,serif" font-size="18" letter-spacing="2" fill="#301e17"><textPath href="#flag" startOffset="50%">EDICIÓN ARGENTINA</textPath></text>
    </g>
   </svg>
  </h1>
  <label class="field"><span>Tu apodo</span><input id="nick" required maxlength="14" autocomplete="nickname" placeholder="Escribí tu nombre"></label>
  <div id="new">
    <button class="btn red" id="create" type="submit"><b>＋</b>Crear sala</button>
    <button class="btn" type="button" id="showJoin"><b>↪</b>Unirme con código</button>
  </div>
  <div id="join" hidden>
    <input id="code" aria-label="Código de sala" placeholder="MATE" maxlength="4" autocapitalize="characters" autocomplete="off">
    <button class="btn red" type="submit">Entrar a la sala</button>
    <button class="link" type="button" id="back">← Volver</button>
  </div>
  <button class="link" type="button" id="help">¿Cómo se juega?</button>
 </form>
</main>
<section id="waiting" class="center" hidden><div class="panel">
 <small>Tu sala</small><h2 id="room"></h2><p>Pasale este código a tu rival.</p>
 <button class="btn red" id="copy">Copiar link de invitación</button>
 <input id="manual" readonly hidden aria-label="Enlace para copiar">
 <p class="waiting">Esperando a tu rival…</p>
 <button class="link leave">Salir de la sala</button>
</div></section>
<section id="hud" hidden>
 <div id="sheet"></div>
 <div id="call" aria-live="polite"><small id="stage"></small><strong id="turn"></strong></div>
 <div id="left" class="hand"></div><div id="right" class="hand"></div>
 <div id="bottom"><div id="hint"></div><button id="confirm" class="btn red">Esconder las cuatro</button></div>
</section>
<section id="end" class="center" hidden><div class="panel">
 <small id="summary"></small><h2 id="outcome"></h2><p id="score"></p>
 <button class="btn red" id="again">Revancha</button>
 <button class="link leave">Salir de la mesa</button>
</div></section>
<div id="pause" class="center" hidden><div class="panel"><h3 id="pauseTitle"></h3><p id="seconds"></p><button class="link leave">Salir de la mesa</button></div></div>
<dialog id="rules" class="panel">
 <small>Reglamento del club</small><h3>Cómo se juega</h3>
 <ol>
 <li>Cada uno arranca con tres vidas. Tocá cuatro tazas para esconder tus arañas. Podés cambiar de idea hasta confirmar.</li>
 <li>Por turno, levantá una taza cerrada. Si está vacía, ¡zafaste! Si sale una tuya, se escapa. Si sale una rival, perdés una vida.</li>
 <li>Si coinciden las dos, la tuya se escapa y la otra te pica una sola vez. Después siempre cambia el turno.</li>
 <li>Con cero vidas, perdés. Si se abren las 16, gana quien tenga más vidas. ¿Empate? ¡Hay revancha!</li>
 </ol>
 <button class="btn red ok">¡Dale que va!</button>
</dialog>
<dialog id="options" class="panel">
 <small>El club</small><h3>Opciones</h3>
 <label><input type="checkbox" id="low"> Calidad baja</label>
 <label><input type="checkbox" id="reduce"> Reducir movimiento</label>
 <p id="mode"></p>
 <button class="btn red ok">Listo</button>
 <button class="link leave" id="exit">Salir de la mesa</button>
</dialog>
<div id="toast" role="status" hidden></div>
</body></html>

```

## public/style.css

```css
*{box-sizing:border-box}
:root{color-scheme:dark;--cream:#fff1ce;--gold:#f8c16b;--red:#ff7448;--blue:#6ed9ff;--dark:#170e0a;--unit:min(1vw,1.45vh)}
body{margin:0;background:#140f0e;color:var(--cream);font:600 16px Georgia,serif;overflow:hidden;user-select:none}
[hidden],.defs{display:none!important}
button,input{font:inherit;color:inherit;touch-action:manipulation}
button{cursor:pointer;border:0;background:none;transition:filter .16s,transform .16s}
button:enabled:hover{filter:brightness(1.18)}
button:enabled:active{transform:translateY(2px)}
button:disabled{cursor:default;filter:saturate(.35);opacity:.75}
:focus-visible{outline:3px solid #9be8ff;outline-offset:3px}
#world,#shade,#targets,#flash,#hud,.center{position:fixed;inset:0;width:100%;height:100%}
#world{touch-action:none}
#shade,#flash,#hud{pointer-events:none}
#shade{background:radial-gradient(ellipse at center,#10040533 15%,#12060438 51%,#07040ab0 100%),linear-gradient(#13060641,#0a07071a 40%,#07040780)}
body.play #shade{background:radial-gradient(ellipse at center,transparent 54%,#08040777 100%)}
#flash{background:radial-gradient(transparent,#ff2a14);opacity:0}
header{position:fixed;left:max(14px,env(safe-area-inset-left));top:max(14px,env(safe-area-inset-top));display:flex;align-items:center;gap:8px;z-index:7}
.round,#status,#call,#hint,.hand strong{color:var(--cream);background:linear-gradient(#311d15f5,#180f0df7);box-shadow:inset 0 0 0 2px #1a0c0b,0 3px 10px #11050270;border:1px solid #c88c498c}
.round{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;padding:9px}
.round svg{width:100%;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
#status{padding:9px 13px;border-radius:32px;font:700 12px Arial;display:flex;align-items:center;gap:8px}
#status i{width:8px;height:8px;border-radius:50%;background:#f78657;box-shadow:0 0 7px currentColor}
#status.online i{background:#9fdb97;color:#81df87}
.center{display:grid;place-items:center;overflow:auto;padding:12px;animation:appear .36s ease-out both}
#home{text-align:center;width:min(328px,81vw,52dvh);margin:auto;position:relative;isolation:isolate}
#home:before{content:"";position:absolute;inset:4% -40% -12%;background:radial-gradient(ellipse,#130703ad 0%,#1709074d 48%,transparent 72%);z-index:-1}
h1{width:min(166%,99vw);margin:-3% 0 1.5% 50%;transform:translateX(-50%);filter:drop-shadow(0 6px 4px #10070499)}
h1 svg{display:block;width:100%;overflow:visible}
.mascot{filter:drop-shadow(0 0 2px #ffc069) drop-shadow(0 0 5px #f6b444);transform-origin:0 0;animation:sway 3s ease-in-out infinite alternate}
@keyframes sway{to{transform:translate(272px,47px) rotate(6deg)}}
.field,#code,#manual{display:flex;align-items:center;background:#100b09eb;border:1px solid #a97742;border-radius:9px;padding:0 15px;height:clamp(44px,7dvh,55px);margin:0 0 13px;box-shadow:0 3px 8px #13060173}
.field span{font:800 11px Arial;text-transform:uppercase;letter-spacing:1.2px;color:#f9ca84;white-space:nowrap;border-right:1px solid #926e45;padding:4px 12px 4px 0;margin-right:12px}
.field:focus-within{border-color:#ffdb97}
#nick{background:none;font:600 16px Arial;outline:none;border:0;width:100%;min-width:0}
#nick::placeholder{color:#dfceb78c;font-weight:400}
#code,#manual{width:100%;text-transform:uppercase;font:900 22px Arial;letter-spacing:8px;text-align:center}
#manual{font:400 15px Arial;letter-spacing:0;text-transform:none;user-select:text}
.btn{position:relative;display:block;width:100%;padding:0 8px;height:clamp(45px,7.7dvh,60px);border-radius:10px;border:1px solid #dca962;font-size:clamp(17px,2.65dvh,21px);font-weight:900;text-shadow:0 2px 1px #1c0807;background:linear-gradient(175deg,#225458,#123639 80%);box-shadow:inset 0 0 0 3px #13232288,inset 0 0 0 4px #ffe4aa42,0 4px #120908,0 6px 14px #12070399;margin:0 auto 13px}
.btn.red{background:linear-gradient(175deg,#cc4723,#922415 83%);border-color:#ffbf5e}
.btn b{font:700 26px Arial;position:absolute;left:6%;top:50%;transform:translateY(-50%);color:#ffdc93}
.link{display:block;margin:2px auto;padding:10px 15px;font-size:17px;text-shadow:0 2px 4px #000,0 0 9px #000;text-decoration:underline;text-underline-offset:4px;text-decoration-color:#e9b56290}
.panel{position:relative;width:min(395px,94vw);text-align:center;border:2px solid #dcaa63;border-radius:15px;background:repeating-linear-gradient(7deg,#ffffff03 0 1px,transparent 2px 5px),linear-gradient(135deg,#432218,#241512 70%,#362019);box-shadow:inset 0 0 0 5px #1c0b09,inset 0 0 0 6px #bc804d70,0 16px 64px #0b0405bb;padding:30px 24px 20px;color:var(--cream)}
dialog.panel{position:fixed;max-height:92dvh}
dialog::backdrop,#pause{background:#0b0607ad;backdrop-filter:blur(4px)}
#pause{z-index:6}
.panel label,.panel p,li{font:500 16px/1.45 Arial,sans-serif}
.panel label{text-align:left;display:flex;gap:12px;align-items:center;margin:16px 0;cursor:pointer}
.panel input[type=checkbox]{width:22px;height:22px;accent-color:#c24b28}
.panel ol{text-align:left;padding-left:21px}
li{margin-bottom:10px}
li::marker{color:var(--gold);font-weight:bold}
small{display:block;letter-spacing:2.2px;text-transform:uppercase;color:var(--gold);font:800 11px/1.5 Arial}
h2,h3{margin:10px auto;font-size:36px;line-height:1.05;text-shadow:0 3px #180808}
#room{font-size:60px;color:#ffcd75;letter-spacing:8px}
.waiting{color:#abdfeb}
#targets{touch-action:none}
.cup{position:absolute;transform:translate(-50%,-50%)!important;border-radius:45%;padding:0;-webkit-tap-highlight-color:transparent}
.cup:enabled:hover,.cup:enabled:focus-visible{background:radial-gradient(#fff2a21c,transparent 72%)}
.cup span{display:block;position:absolute;left:50%;bottom:0;transform:translate(-50%,28%);padding:2px 7px;font:bold 11px Arial;line-height:14px;color:#ffecbd;background:#20100de0;border:1px solid #b78448;border-radius:14px;box-shadow:0 2px 5px #150a05}
.cup.open span{opacity:.82}
.cup span.owner{display:flex;gap:2px;padding:2px 4px;background:#1c100c;border-color:#f7da97}
.owner svg{width:23px;height:17px}
.p0{color:var(--red)}.p1{color:var(--blue)}
#call,#bottom{position:absolute;left:50%;transform:translateX(-50%);text-align:center}
#call{top:max(12px,env(safe-area-inset-top));padding:9px 28px 11px;border-radius:13px;max-width:52vw}
#turn{font-size:clamp(18px,3.3vh,29px);display:block}
#sheet{position:absolute;top:15px;right:18px;transform:rotate(3deg);width:138px;color:#4d2b1e;background:repeating-linear-gradient(transparent 0 23px,#71342733 23px 24px),#eed9a6;padding:6px 10px 10px;box-shadow:0 4px 9px #0b050699;font:700 14px/24px Georgia}
#sheet div{display:flex;align-items:center;justify-content:space-between}
#sheet strong{max-width:76px;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
#sheet i{display:inline-block;width:3px;height:14px;background:#8a4d25;margin-left:6px;transform:rotate(7deg);box-shadow:0 -3px #a52a16;position:relative}
#sheet i.lost:after{content:"";position:absolute;left:-1px;top:-3px;height:19px;width:3px;background:#b43218;transform:rotate(42deg);animation:appear .4s}
.hand{position:absolute;bottom:max(-8px,env(safe-area-inset-bottom));width:clamp(105px,17vw,205px);text-align:center;filter:drop-shadow(0 4px 4px #100604)}
#left{left:1.4%}#right{right:1.4%}
.hand strong{display:block;font:bold clamp(13px,2vw,19px) Georgia;border-radius:9px;padding:6px 3px;margin-bottom:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hand small{font-size:11px;letter-spacing:.3px}
.hand .p0{color:var(--red)}.hand .p1{color:var(--blue)}
.hand strong span{display:block;text-overflow:ellipsis;overflow:hidden}
.hand strong.active{box-shadow:0 0 9px #ffd587;border-color:var(--gold)}
.hand em{display:inline-block;vertical-align:top;background:#f9e9bd;box-shadow:inset 0 0 0 3px #ffecc3,inset 0 0 0 4px #aa8034,0 0 3px #261209;border:1px solid #391d12;border-radius:6px;width:32%;aspect-ratio:.68;padding:5% 2% 0;margin:0 -2%;transform:rotate(var(--r));transform-origin:bottom center;transition:.45s}
.hand em.used{transform:translateY(22%) rotate(var(--r));filter:grayscale(1) brightness(.43)}
.hand svg{width:85%}
#bottom{bottom:max(17px,env(safe-area-inset-bottom));width:min(310px,51vw)}
#hint{border-radius:17px;font:700 15px/1.2 Arial;padding:7px 15px;margin:auto;width:fit-content}
#bottom .btn{pointer-events:auto;margin:9px auto 0}
#toast{position:fixed;z-index:9;bottom:23%;left:50%;transform:translateX(-50%);pointer-events:none;padding:11px 20px;background:#1c100eef;color:#ffe9aa;border:1px solid #e8bb70;border-radius:12px;box-shadow:0 5px 12px #19080880;text-align:center;font:700 17px/1.25 Arial;max-width:88vw;width:max-content}
#end{pointer-events:none;align-items:end;padding-bottom:6dvh}
#end .panel{pointer-events:auto}
.paper{position:fixed;pointer-events:none;z-index:5;top:-40px}
@keyframes appear{from{opacity:0;translate:0 7px}to{opacity:1;translate:0 0}}
.reduced *{animation:none!important;transition:none!important}
@media(max-width:900px) and (min-height:581px) and (orientation:landscape){
 #call{max-width:42vw;padding:8px 10px}
 #turn{font-size:19px}
 .hand{width:14vw}
}
@media(max-width:720px) and (orientation:portrait){
 header{top:max(9px,env(safe-area-inset-top));left:10px;gap:5px}
 .round{width:38px;height:38px;padding:8px}
 #sheet{right:9px;top:max(9px,env(safe-area-inset-top));width:120px;font-size:13px;padding:2px 8px}
 #sheet strong{max-width:69px}
 #call{top:calc(max(9px,env(safe-area-inset-top)) + 57px);max-width:95vw;width:max-content;padding:6px 17px}
 #turn{font-size:21px}
 #bottom{width:45vw}
 #hint{font-size:13px;padding:6px 10px}
 #bottom .btn{font-size:15px;height:46px}
 .hand{width:25vw;bottom:max(0px,env(safe-area-inset-bottom))}
 .hand small{font-size:10px}
 #home{width:min(82vw,320px)}
 .btn b{font-size:21px;left:5%}
}
@media(orientation:landscape) and (max-height:580px){
 #home{display:grid;width:min(85vw,760px);grid-template-columns:50% 46%;gap:0 4%;align-items:center}
 h1{width:100%;grid-row:1/5}
 .btn,.field,#code{height:42px;margin-bottom:8px;font-size:16px}
 .link{padding:6px 10px;font-size:15px}
 #home>.link{grid-column:2}
 header{gap:4px;left:6px;top:6px}
 .round{width:34px;height:34px;padding:7px}
 #status{padding:7px;font-size:10px}
 #sheet{top:7px;right:9px;width:110px;padding:1px 6px;font-size:12px}
 #sheet strong{max-width:60px}
 #call{padding:3px 10px;top:4px}
 #turn{font-size:16px}
 #stage{font-size:9px}
 #bottom{bottom:5px;width:54vw;display:flex;justify-content:center;align-items:center;gap:5px}
 #bottom .btn{margin:0;width:168px;font-size:14px;height:36px}
 #hint{font-size:12px;padding:5px 9px;margin:0}
 .hand{width:14vw;bottom:-12px}
 .hand strong{font-size:12px}
 .hand small{font-size:10px}
 .panel{padding:16px 21px 9px}
 .panel p{margin:9px 0}
 #end{padding-bottom:2vh}
}

```

## public/main.js

```js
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

```

## public/scene.js

```js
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

```

## public/models.js

```js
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

```

## public/arte.js

```js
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

```

## public/mesa.js

```js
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

```

## public/net.js

```js
export const prefs={
  get(key,otherwise=''){try{return localStorage.getItem('ar:'+key)??otherwise;}catch{return otherwise;}},
  set(key,value){try{localStorage.setItem('ar:'+key,value);}catch{}}
};

export function network(onMessage,status,invite){
  let ws,session,backoff=500,pingAt,aliveAt,retry,timer,stopped=false;
  try{session=JSON.parse(prefs.get('session','null'));}catch{}
  if(invite && session?.code!==invite) session=null;
  function save(value){session=value;prefs.set('session',JSON.stringify(value));}
  function send(type,data={}){
    if(ws?.readyState!==WebSocket.OPEN) return false;
    ws.send(JSON.stringify({type,...data}));
    return true;
  }
  function ping(){
    if(performance.now()-aliveAt>14500) return ws.close();
    pingAt=performance.now();send('ping');
  }
  function connect(){
    if(stopped) return;
    clearTimeout(retry);
    const socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws');
    ws=socket;
    socket.onopen=()=>{
      if(ws!==socket) return;
      backoff=500;aliveAt=performance.now();status(true,'En línea');
      if(session) send('resume',session);
      ping();timer=setInterval(ping,4500);
    };
    socket.onmessage=({data})=>{
      if(ws!==socket) return;
      const msg=JSON.parse(data);
      aliveAt=performance.now();
      if(msg.type==='pong') return status(true,Math.round(aliveAt-pingAt)+' ms');
      if(msg.type==='session') return save({token:msg.token,code:msg.code});
      if(['closed','expired'].includes(msg.type)) save(null);
      onMessage(msg);
    };
    socket.onclose=e=>{
      if(socket!==ws) return;
      clearInterval(timer);
      if(e.code===4001){
        stopped=true;status(false,'En otra pestaña');
        onMessage({type:'taken'});return;
      }
      status(false,'Reconectando…');
      retry=setTimeout(connect,backoff);backoff=Math.min(4000,backoff*1.6);
    };
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden||stopped) return;
    if(ws?.readyState===WebSocket.OPEN){aliveAt=performance.now();ping();}
    else if(ws?.readyState!==WebSocket.CONNECTING) connect();
  });
  connect();
  return {send,forget:()=>save(null)};
}

```

## public/ui.js

```js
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

```

## public/audio.js

```js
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

```

## test/juego.test.js

```js
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import WebSocket from 'ws';
import {createGame} from '../server.js';

async function table(t,options={}){
  const server=createGame({delay:0,...options});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const port=server.address().port,all=[];
  t.after(()=>{for(const w of all) w.terminate();server.close();});
  async function connect(){
    const w=new WebSocket('ws://127.0.0.1:'+port+'/ws');
    all.push(w);
    const queue=[],waiting=[];
    w.on('message',b=>{
      const m=JSON.parse(b);
      if(waiting.length) waiting.shift()(m); else queue.push(m);
    });
    await once(w,'open');
    const take=async(type='state')=>{
      let timer;
      const m=queue.shift()||await new Promise((ok,fail)=>{
        waiting.push(ok);timer=setTimeout(()=>fail(Error('Faltó '+type)),2500);
      });
      clearTimeout(timer);assert.equal(m.type,type);return m;
    };
    return {w,take,send:(type,x={})=>w.send(JSON.stringify({type,round:1,...x}))};
  }
  const a=await connect(),b=await connect();
  a.send('create',{name:'Sol'});
  const session=await a.take('session'),{code}=session;
  assert.match(code,/^[A-Z]{4}$/);
  assert.equal((await a.take()).phase,'wait');
  b.send('join',{name:'Nico',code});
  await b.take('session');
  const both=async()=>Promise.all([a.take(),b.take()]);
  await both();
  const hide=async(x,y)=>{
    a.send('hide',{cups:x});const pre=await both();
    b.send('hide',{cups:y});const post=await both();
    return {pre,post};
  };
  const open=async step=>{
    (step%2?b:a).send('open',{step,cup:step});
    return (await both())[0];
  };
  return {a,b,code,connect,both,session,hide,open,port};
}

test('Privacidad, cupo, turno, valores inválidos y taza compartida',async t=>{
  const {a,b,code,connect,hide,open}=await table(t);
  const c=await connect();
  c.send('join',{code,name:'Tercero'}); await c.take('error');
  c.send('resume',{code,token:'ajeno'});await c.take('expired');
  for(const cups of [[2,4,5],[1,1,2,3],[1,2,4,16],[0,1,2,'3'],null]){
    a.send('hide',{cups});await a.take('error');
  }
  const {pre,post}=await hide([0,3,5,7],[0,2,4,6]);
  assert.deepEqual(pre[1].mine,[]);assert.deepEqual(post[0].mine,[0,3,5,7]);
  assert.deepEqual(post[1].mine,[0,2,4,6]);
  assert.deepEqual(Object.keys(post[1].players[0]).sort(),['again','lives','name','online','ready','wait']);
  assert.ok(!JSON.stringify(post[1]).includes('[0,3,5,7]'));
  assert.equal(post[1].phase,'play');
  b.send('open',{cup:2,step:0});await b.take('error');
  a.send('open',{cup:0.1,step:0});await a.take('error');
  const s=await open(0);
  assert.deepEqual(s.opened[0].owners,[0,1]);assert.equal(s.players[0].lives,2);
  b.send('open',{step:1,cup:0});await b.take('error');
  assert.deepEqual((await open(1)).opened[1].owners,[]);
});

test('Tres picaduras terminan la mano. Revancha alternada sin reconectar',async t=>{
  const {a,b,both,hide,open}=await table(t);
  await hide([6,8,10,12],[0,2,4,7]);
  let s;
  for(let i=0;i<5;i++) s=await open(i);
  assert.equal(s.phase,'end');assert.equal(s.winner,1);assert.equal(s.players[0].lives,0);
  a.send('again');await both();b.send('again');
  const [r]=await both();
  assert.deepEqual([r.round,r.phase,r.turn,r.mine.length,r.opened.length,r.players[0].lives],[2,'hide',1,0,0,3]);
  a.send('hide',{cups:[0,1,2,3]});await a.take('error');
});

for(const tie of [true,false]) test('Dieciséis tazas y '+(tie?'empate':'victoria por vidas'),async t=>{
  const {hide,open}=await table(t);
  await hide([0,2,4,6],tie?[1,3,5,7]:[1,3,5,8]);
  let s;
  for(let i=0;i<16;i++) s=await open(i);
  assert.equal(s.phase,'end');assert.equal(s.winner,tie?-1:1);
});

test('Pausa, reingreso privado, estado intacto y vencimiento',async t=>{
  const {a,b,session,connect,hide,open}=await table(t,{grace:450});
  await hide([0,3,5,7],[0,2,4,6]);await open(0);
  a.w.close();const paused=await b.take();
  assert.equal(paused.players[0].online,false);
  b.send('open',{cup:1,step:1});await b.take('error');
  const c=await connect();
  c.send('resume',{code:session.code,token:session.token});
  await c.take('session');const s=await c.take();await b.take();
  assert.equal(s.turn,1);assert.deepEqual(s.mine,[0,3,5,7]);assert.equal(s.players[0].lives,2);
  c.w.close();await b.take();await b.take('closed');
});

test('Servidor estático y bloqueo de jugadas durante la animación',async t=>{
  const {port,hide,b,open}=await table(t,{delay:1650});
  for(const path of ['/','/net.js','/models.js','/style.css','/main.js','/scene.js','/audio.js','/ui.js']){
    const res=await fetch('http://127.0.0.1:'+port+path);assert.equal(res.status,200,path);
  }
  assert.equal((await fetch('http://127.0.0.1:'+port+'/server.js')).status,404);
  await hide([0,1,2,3],[8,9,10,11]);await open(0);
  b.send('open',{cup:1,step:1});await b.take('error');
});

```

## README.md

~~~~md
# Ruleta de Arañas · Edición Argentina

Juego original para dos personas. Cada una usa su navegador. Un solo servidor Node sirve los archivos de Three.js, el cliente y el WebSocket. Las ilustraciones, los modelos y el audio se generan en el dispositivo.

## 1. Arrancar en la PC

1. Instalá [Node.js LTS](https://nodejs.org/es/download) versión 22 o superior, con npm. Cerrá y volvé a abrir la terminal si acabás de instalarlo.
2. Descomprimí el ZIP. Entrá a la carpeta que contiene `server.js` y `package.json`.
3. En Windows, escribí `cmd` en la barra de dirección de esa carpeta y presioná Enter. En la consola, ejecutá

```bat
npm install && npm start
```

En PowerShell también podés ejecutar estos comandos por separado.

```powershell
npm.cmd install
npm.cmd start
```

4. Abrí [http://localhost:3000](http://localhost:3000). Mantené la consola abierta. Para detener el servidor presioná Ctrl+C. En los próximos arranques alcanza con `npm start`.
5. La instalación inicial necesita internet. Después, los dos navegadores reciben los recursos desde la PC. Abrir el archivo HTML con doble clic no inicia el servidor.

## 2. Jugar por la misma WiFi

- Conectá la PC y el celular a la misma red privada. Si Windows te pregunta por Node, permití la conexión en redes privadas de confianza.
- La consola imprime las direcciones de red con la etiqueta «Por WiFi». Abrí en el celular la que corresponda a tu conexión, por ejemplo `http://192.168.1.25:3000`. Para identificarla en Windows ejecutá `ipconfig` y mirá «Dirección IPv4» del adaptador WiFi o Ethernet que estés usando. En el teléfono, localhost apunta al teléfono.
- En la PC escribí tu apodo, tocá **Crear sala** y usá **Copiar link de invitación**. Si hay varias redes, revisá que la IP del enlace sea la correcta. También podés abrir la dirección en el segundo dispositivo, tocar **Unirme con código** e ingresar las cuatro letras.
- Si el navegador no permite copiar por HTTP, seleccioná el enlace que aparece en pantalla o pasá el código. Una red de invitados puede aislar los dispositivos. No hace falta abrir puertos en el router.
- Para probar con una sola computadora usá una ventana normal y otra de incógnito. Dos pestañas del mismo perfil comparten sesión. La más reciente puede tomar el lugar de la primera.

## 3. Jugar desde casas distintas con Render

1. Iniciá sesión en [GitHub](https://github.com/new). Creá un repositorio nuevo sin README automático. Puede ser privado.
2. En el repositorio elegí **uploading an existing file** o **Add file → Upload files**. Arrastrá los archivos `package.json`, `server.js`, `README.md` y las carpetas `public` y `test`. Si ya generaste `package-lock.json`, también podés incluirlo. Confirmá con **Commit changes**. Revisá que `package.json` esté en la raíz. Excluí el ZIP y la carpeta `node_modules`.
3. Entrá al [panel de Render](https://dashboard.render.com/), elegí **New → Web Service** y conectá GitHub. Otorgá acceso al repositorio del juego y elegilo.
4. Usá esta configuración.

| Campo | Valor |
| --- | --- |
| Name | Un nombre disponible, por ejemplo ruleta-aranas-club |
| Branch | main, o la rama que subiste |
| Language / Runtime | Node |
| Root Directory | Vacío si el paquete está en la raíz |
| Build Command | npm install |
| Start Command | npm start |
| Instance Type | Free |
| Health Check Path, si lo pide | / |

5. Seleccioná **Deploy Web Service** o **Create Web Service**. Esperá que el estado sea **Live**. Abrí la dirección HTTPS que te asignó Render. El servidor lee `process.env.PORT` y escucha en todas las interfaces. WebSocket usa el mismo dominio y puerto con WSS.
6. Creá una sala desde esa dirección y mandale a tu hermano el enlace que genera el juego. El parámetro `?sala=MATE` ilustra el formato. El código real cambia en cada sala. Los dos deben usar el mismo servicio.

El plan gratuito puede dormir tras 15 minutos sin tráfico entrante y tardar cerca de un minuto en despertar. Tiene límites de uso. Las salas están en memoria, por lo que un reinicio, una suspensión del servicio o un nuevo despliegue las elimina. Usá una sola instancia. Evitá desplegar cambios durante una partida.

Documentación de Render sobre [servicios web](https://render.com/docs/web-services), [WebSockets](https://render.com/docs/websocket) y [plan gratuito](https://render.com/docs/free).

## 4. Reglas y controles

- Cada uno elige cuatro tazas distintas y confirma. Tocá otra vez una marcada para deshacer la selección antes de confirmar. La otra persona solo ve si ya confirmaste. Tus marcas quedan visibles para vos.
- En la primera mano comienza quien crea la sala. En cada revancha se alterna el inicio.
- Una taza vacía pasa el turno. Tu araña se escapa. Una del rival te saca una vida. Si están ambas, la tuya se escapa y la rival te pica una vez. En los tres casos la taza queda abierta y el turno cambia.
- Cada persona tiene tres vidas. Con cero perdés. Al abrir las 16 tazas, gana quien tenga más vidas. Si tienen las mismas, empatan. Cuando ambos aceptan la revancha, la sala se reutiliza con posiciones y vidas nuevas.
- Usá toque, mouse o Tab y Enter. El sonido empieza con la primera interacción. El botón de parlante silencia todo. En **Opciones** podés reducir el movimiento, eliminar los flashes y activar la calidad baja. El modo bajo limita la frecuencia a unos 30 FPS, quita el posprocesado y desactiva las sombras dinámicas.
- El modo 3D requiere WebGL 2 y un navegador moderno con mapas de importación. Si no se inicializa, se activa automáticamente la vista ilustrada 2D. Ambos modos comparten reglas y servidor. Revisá **Opciones** para ver cuál está activo.
- Si el servidor detecta un corte, pausa la partida y guarda la plaza 60 segundos. Volvé desde el mismo navegador, perfil y dirección. La clave privada de reingreso queda en localStorage. No borres los datos del sitio. Solo se conservan las elecciones ya confirmadas. El botón **Salir de la mesa** la cierra para los dos.

## 5. Comprobar el proyecto

Ejecutá `npm test` después de instalar las dependencias. Las pruebas levantan servidores en puertos temporales y abren clientes WebSocket reales. Verifican que las posiciones privadas queden ocultas, el límite de ocupantes, los turnos, las selecciones inválidas, las dos arañas en una taza, la eliminación, las 16 aperturas, el empate, la revancha, la pausa, el reingreso y el vencimiento. El caso de vencimiento acorta la espera solo en la prueba.

Para comprobar el renderizado, abrí **Opciones** y buscá «Mesa 3D». Empezá una mano en dos dispositivos, girá el teléfono, levantá una taza y recargá una de las ventanas. Al reconectar deben coincidir las vidas y las tazas abiertas. Cada persona tiene que seguir viendo únicamente sus propias ubicaciones ocultas.

## 6. Organización técnica

- `server.js` controla las salas, el reloj de reconexión, los mensajes privados, el turno y las vidas. No acepta resultados declarados por el cliente.
- `public/main.js`, `net.js`, `ui.js` y `audio.js` coordinan la partida, la conexión, el tablero y WebAudio.
- `public/scene.js` y `models.js` crean la escena, los modelos y las animaciones. `arte.js` genera las texturas y la curva de movimiento. `mesa.js` implementa la alternativa 2D.
- `public/index.html` y `style.css` definen la interfaz. `test/juego.test.js` contiene las pruebas de integración.
- Se usa Three.js r187 con PCFShadowMap para sombras suaves, de acuerdo con la [guía de migración](https://github.com/mrdoob/three.js/wiki/Migration-Guide). Los módulos se sirven desde la instalación local de npm.

~~~~

