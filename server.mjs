import http from 'node:http';
import { readFileSync } from 'node:fs';
import { randomBytes, randomInt } from 'node:crypto';
import { networkInterfaces } from 'node:os';

const html = readFileSync(new URL('index.html', import.meta.url));
const rooms = new Map();
const categories = ['Frutas','Profissões','Animais','Cidades','Países','Esportes','Instrumentos musicais','Coisas da cozinha','Peças de roupa','Personagens de ficção','Coisas de escola','Comidas de festa','Nomes de pessoas','Objetos da sala','Coisas que têm na praia','Meios de transporte','Plantas','Marcas','Filmes','Palavras com três sílabas','Coisas de acampamento','Sabores de sorvete','Objetos que fazem barulho','Coisas de aeroporto','Presentes de aniversário','Objetos de madeira','Coisas que cabem no bolso','Coisas que têm rodas','Bichos que voam','Coisas de feira','Itens de viagem','Lugares da cidade','Objetos de metal','Coisas de jardim','Brinquedos','Coisas que flutuam'];
const letters = 'ABCDEFGHIJKLMNOPRSTV'; 
const fail = message => { throw new Error(message); };
const makePlayer = name => ({name, token:randomBytes(16).toString('hex'), score:0});
function draw(r) {
  if (!r.deck.length) r.deck = [...categories];
  r.category = r.deck.splice(randomInt(r.deck.length), 1)[0];
  r.used = "";
}
function startRound(r) {
  draw(r);
  r.level = 1;
  r.round++;
  r.active = r.players.map((_, i) => i);
  r.turn = (r.round-1) % r.players.length;
  r.used = '';
  r.phase = 'playing';
  r.deadline = Date.now() + 10000;
}
function advance(r, expired) {
  const index = r.active.indexOf(r.turn);
  if (expired) r.active.splice(index, 1);
  if (r.active.length === 1) {
    r.winners = [...r.active];
    for (const i of r.winners) r.players[i].score += r.level;
    r.phase = r.players[r.winners[0]].score >= 3 ? 'finished' : 'between';
    return;
  }
  if (r.used.length === letters.length) {draw(r); r.level++;}
  r.turn = r.active[(index + (expired ? 0 : 1)) % r.active.length];
  r.deadline = Date.now() + 10000;
}
setInterval(() => {
  for (const [code,r] of rooms) {
    if (Date.now()-r.seen>3600000) rooms.delete(code);
    else if (r.phase==='playing' && Date.now()>=r.deadline) advance(r,true);
  }
},150).unref();

const server=http.createServer(async(req,res)=>{
  try {
    const path=new URL(req.url,'http://localhost').pathname;
    if(req.method==='GET' && ['/','/tv'].includes(path)) {
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); return res.end(html);
    }
    if(req.method!=='POST'||path!=='/api') {res.writeHead(404);return res.end();}
    let raw='';
    for await(const part of req){raw+=part;if(raw.length>3000) fail('Pedido muito longo.');}
    const {action,code,token,name,letter,stamp}=JSON.parse(raw);
    let r=rooms.get(code), credential;
    if(action==='create'||action==='join'){
      const label=String(name||'').trim().slice(0,18);
      if(!label) fail('Digite seu nome.');
      if(action==='create'){
        let id;
        do {id=Array.from({length:4},()=>String.fromCharCode(65+randomInt(26))).join('');} while(rooms.has(id));
        r={code:id,players:[],phase:'lobby',round:0,deck:[],used:'',active:[]};rooms.set(id,r);
      }
      if(!r||r.phase!=='lobby'||r.players.length>=8) fail('Sala indisponível para entrada.');
      const p=makePlayer(label);r.players.push(p);credential=p.token;
    }
    if(!r) fail('Sala não encontrada.');
    r.seen=Date.now();
    const me=r.players.findIndex(p=>p.token===(credential||token));
    if(action==='start'){
      if(me!==0||r.players.length<2||!['lobby','between','finished'].includes(r.phase)||stamp!==r.phase+r.round) fail('Aguarde o anfitrião e pelo menos dois jogadores.');
      if(r.phase==='finished'){r.round=0;r.players.forEach(p=>p.score=0);}
      startRound(r);
    }
    if(action==='letter'||action==='pass'){
      if(r.phase!=='playing'||me!==r.turn||stamp!==r.deadline||Date.now()>=r.deadline) fail('Esse turno terminou.');
      if(action==='pass') advance(r,true);
      else {
        const required=Math.min(r.level,letters.length-r.used.length);
        if(typeof letter!=='string'||letter.length!==required||new Set(letter).size!==required||[...letter].some(ch=>!letters.includes(ch)||r.used.includes(ch))) fail('Seleção inválida.');
        r.used+=letter;advance(r,false);
      }
    }
    const {players,deck,seen,...publicState}=r;
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify({...publicState,players:players.map(({name,score})=>({name,score})),me,credential,letters,now:Date.now()}));
  }catch(e){res.writeHead(400);res.end(JSON.stringify({error:e.message}));}
});
const port=Number(process.env.PORT||3000);
server.listen(port,'0.0.0.0',()=>{
  console.log("Neste computador: http://localhost:"+port+" · TV: http://localhost:"+port+"/tv");
  let interfaces;
  try { interfaces=networkInterfaces(); } catch { console.log("Nos celulares, substitua localhost pelo IP Wi-Fi deste computador."); return; }
  for(const entries of Object.values(interfaces)) for(const a of entries||[]) if(a.family==='IPv4'&&!a.internal) console.log('Celulares: http://'+a.address+':'+port+'   TV: http://'+a.address+':'+port+'/tv');
});
