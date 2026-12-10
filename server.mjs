import http from 'node:http';
import QRCode from 'qrcode';
import { readFileSync } from 'node:fs';
import { randomBytes, randomInt } from 'node:crypto';
import { networkInterfaces } from 'node:os';

const html = readFileSync(new URL('index.html', import.meta.url));
const rooms = new Map();
const categories = ['Frutas','Profissões','Animais','Cidades','Países','Esportes','Instrumentos musicais','Coisas da cozinha','Peças de roupa','Personagens de ficção','Coisas de escola','Comidas de festa','Nomes de pessoas','Objetos da sala','Coisas que têm na praia','Meios de transporte','Plantas','Marcas','Filmes','Palavras com três sílabas','Coisas de acampamento','Sabores de sorvete','Objetos que fazem barulho','Coisas de aeroporto','Presentes de aniversário','Objetos de madeira','Coisas que cabem no bolso','Coisas que têm rodas','Bichos que voam','Coisas de feira','Itens de viagem','Lugares da cidade','Objetos de metal','Coisas de jardim','Brinquedos','Coisas que flutuam'];
const easy = ['Frutas','Animais','Cores','Brinquedos','Comidas','Roupas','Objetos da escola','Meios de transporte','Partes do corpo','Coisas da casa','Bebidas','Nomes de pessoas'];
const hard = ['Elementos químicos','Capitais','Autores','Termos de informática','Instrumentos científicos','Palavras com quatro sílabas','Conceitos de física','Invenções','Montanhas','Rios','Compositores','Termos de matemática'];
const extra = ['Flores','Árvores','Insetos','Peixes','Aves','Mamíferos','Répteis','Legumes','Verduras','Temperos','Doces','Sobremesas','Ferramentas','Eletrodomésticos','Jogos','Desenhos animados','Super-heróis','Músicas','Bandas','Cantores','Atores','Séries','Livros','Idiomas','Estados brasileiros','Bairros','Praias','Feriados','Sentimentos','Adjetivos','Verbos','Materiais','Tecidos','Calçados','Acessórios','Móveis','Utensílios','Objetos redondos','Objetos transparentes','Coisas geladas','Coisas quentes','Coisas pequenas','Coisas grandes','Coisas que brilham','Coisas que crescem','Coisas que voam','Coisas que rolam','Coisas de hospital','Coisas de escritório','Coisas de garagem','Coisas de banheiro','Coisas de supermercado','Coisas de cinema','Coisas de festa junina','Coisas de Natal','Coisas de Carnaval','Coisas de fazenda','Coisas de parque','Coisas de piscina','Coisas de biblioteca'];
const botWords = {
'Frutas':'abacaxi banana caju damasco figo goiaba jaca kiwi laranja manga nectarina pera romã tangerina uva',
'Animais':'anta baleia cachorro dromedário elefante foca gato hipopótamo iguana jacaré leão macaco onça pato rato sapo tatu urso vaca',
'Cores':'azul branco cinza dourado escarlate grená lilás marrom preto rosa verde',
'Profissões':'advogado bombeiro cozinheiro dentista engenheiro fotógrafo gari historiador jornalista lavrador médico nutricionista operador professor recepcionista soldador taxista veterinário',
'Países':'argentina brasil canadá dinamarca egito frança grécia honduras índia japão laos méxico noruega omã portugal romênia suíça turquia uruguai venezuela',
'Esportes':'atletismo basquete ciclismo esgrima futebol ginástica handebol judô karatê natação remo surfe tênis vôlei'
};
const letters = 'ABCDEFGHIJKLMNOPRSTV'; 
const fail = message => { throw new Error(message); };
const makePlayer = name => ({name, token:randomBytes(16).toString('hex'), score:0});
function draw(r) {
  if (!r.deck.length) r.deck = r.mode==='infantil' ? [...easy] : r.mode==='desafio' ? [...hard,...extra] : [...new Set([...categories,...extra,...easy])];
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
  r.lastBot = null;
  r.deadline = Date.now() + (r.mode==='infantil'?15000:r.mode==='desafio'?7000:10000);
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
  r.deadline = Date.now() + (r.mode==='infantil'?15000:r.mode==='desafio'?7000:10000);
}
setInterval(() => {
  for (const [code,r] of rooms) {
    if (Date.now()-r.seen>3600000) rooms.delete(code);
    else if (r.phase==='playing') {
      if(Date.now()>=r.deadline) advance(r,true);
      else if(r.players[r.turn]?.bot && Date.now()>=r.deadline-(r.mode==='infantil'?12000:r.mode==='desafio'?4000:7000)){
        const words=(botWords[r.category]||'').split(' ').filter(Boolean);
        const chosen=[]; const used=new Set(r.used);
        for(const word of words.sort(()=>randomInt(3)-1)){
          const c=word[0].normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toUpperCase();
          if(letters.includes(c)&&!used.has(c)){chosen.push({word,c});used.add(c);}
        }
        const need=Math.min(r.level,letters.length-r.used.length);
        if(chosen.length>=need){r.lastBot={name:r.players[r.turn].name,words:chosen.slice(0,need).map(x=>x.word)};r.used+=chosen.slice(0,need).map(x=>x.c).join('');advance(r,false);}
        else advance(r,true);
      }
    }
  }
},150).unref();

const server=http.createServer(async(req,res)=>{
  try {
    const path=new URL(req.url,'http://localhost').pathname;
    if(req.method==='GET' && path==='/qr'){
      const u=new URL(req.url,'http://localhost');const code=u.searchParams.get('sala')||'';
      if(!/^[A-Z]{4}$/.test(code)) fail('Código inválido.');
      const host=req.headers.host;const proto=req.headers['x-forwarded-proto']==='https'?'https':'http';
      const svg=await QRCode.toString(proto+'://'+host+'/?sala='+code,{type:'svg',margin:2});
      res.writeHead(200,{'Content-Type':'image/svg+xml'});return res.end(svg);
    }
    if(req.method==='GET' && ['/','/tv'].includes(path)) {
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); return res.end(html);
    }
    if(req.method!=='POST'||path!=='/api') {res.writeHead(404);return res.end();}
    let raw='';
    for await(const part of req){raw+=part;if(raw.length>3000) fail('Pedido muito longo.');}
    const {action,code,token,name,letter,stamp,mode}=JSON.parse(raw);
    let r=rooms.get(code), credential;
    if(action==='create'||action==='join'||action==='createTV'){
      const label=String(name||'').trim().slice(0,18);
      if(!label&&action!=='createTV') fail('Digite seu nome.');
      if(action==='create'||action==='createTV'){
        let id;
        do {id=Array.from({length:4},()=>String.fromCharCode(65+randomInt(26))).join('');} while(rooms.has(id));
        r={code:id,players:[],phase:'lobby',round:0,deck:[],used:'',active:[],mode:['classico','infantil','desafio'].includes(mode)?mode:'classico',tvToken:action==='createTV'?randomBytes(16).toString('hex'):null};rooms.set(id,r);
      }
      if(!r||r.phase!=='lobby'||r.players.length>=8) fail('Sala indisponível para entrada.');
      if(action==='createTV') credential=r.tvToken; else {const p=makePlayer(label);r.players.push(p);credential=p.token;}
    }
    if(!r) fail('Sala não encontrada.');
    r.seen=Date.now();
    const me=r.players.findIndex(p=>p.token===(credential||token));
    const host=me===0||Boolean(r.tvToken&&(credential||token)===r.tvToken);
    if(action==='bot'||action==='mode'){
      if(!host||r.phase!=='lobby') fail('Apenas o anfitrião pode configurar.');
      if(action==='bot'){if(r.players.length>=8)fail('Sala cheia.');r.players.push({...makePlayer('Robô '+(r.players.filter(p=>p.bot).length+1)),bot:true});}
      else if(['classico','infantil','desafio'].includes(mode)){r.mode=mode;r.deck=[];}
    }
    if(action==='start'){
      if(!host||r.players.length<2||!['lobby','between','finished'].includes(r.phase)||stamp!==r.phase+r.round) fail('Aguarde o anfitrião e pelo menos dois jogadores.');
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
    const {players,deck,seen,tvToken,...publicState}=r;
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify({...publicState,players:players.map(({name,score,bot})=>({name,score,bot:!!bot})),host,me,credential,letters,now:Date.now()}));
  }catch(e){res.writeHead(400);res.end(JSON.stringify({error:e.message}));}
});
const port=Number(process.env.PORT||3000);
server.listen(port,'0.0.0.0',()=>{
  console.log("Neste computador: http://localhost:"+port+" · TV: http://localhost:"+port+"/tv");
  let interfaces;
  try { interfaces=networkInterfaces(); } catch { console.log("Nos celulares, substitua localhost pelo IP Wi-Fi deste computador."); return; }
  for(const entries of Object.values(interfaces)) for(const a of entries||[]) if(a.family==='IPv4'&&!a.internal) console.log('Celulares: http://'+a.address+':'+port+'   TV: http://'+a.address+':'+port+'/tv');
});
