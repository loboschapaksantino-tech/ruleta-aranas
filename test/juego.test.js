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
