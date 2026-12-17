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
