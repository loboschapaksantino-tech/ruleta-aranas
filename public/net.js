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
