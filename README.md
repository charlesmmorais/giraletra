# 🎡 Gira Letra

Jogo de palavras para 2 a 8 pessoas. **A TV é o tabuleiro** e **cada celular é um controle**. Sai uma categoria, todo mundo vê a roda de letras, e na sua vez você fala uma palavra, trava a inicial e passa a vez antes de o relógio zerar.

## Como rodar

Precisa do [Node.js](https://nodejs.org) 18 ou mais novo.

```bash
npm install
npm start
```

O terminal mostra os endereços, por exemplo:

```
TV e celulares:  http://192.168.0.10:3000
```

1. **Na TV ou no computador**, abra o endereço principal (ex.: `giraletra.fly.dev`). Telas grandes sem toque viram tabuleiro automaticamente, a menos que já exista uma TV aberta por perto. Aparecem uma sala nova, um QR code e o código de 4 letras.
2. **Nos celulares**, escaneie o QR code (ou abra o endereço e digite o código). Quem já está na mesma rede da TV recebe o atalho **📺 TV encontrada aqui perto**.
3. O primeiro celular a entrar vira o **anfitrião 👑**. Ele escolhe o modo, adiciona **robôs 🤖** se quiser e inicia a partida.
4. Sem TV? Um celular pode tocar em **✨ Criar sala** e convidar os outros com **📤 Convidar**.

Na TV, clique uma vez (ou aperte OK no controle remoto) para liberar o som. Para forçar um modo, use `/tv` (tabuleiro) ou `/?controle` (controle; fica lembrado no aparelho). Teclas: **M** som, **N** narrador, **F** tela cheia, **Enter** inicia ou continua quando a sala foi criada pela TV.

## Regras

- Na sua vez, fale uma palavra da categoria, toque na inicial e trave a letra antes de o tempo acabar. Letras acentuadas contam pela letra base (Índia → I).
- A roda tem 20 letras: sem K, Q, W, X, Y e Z, que quase não iniciam palavras em português.
- Tempo esgotado ou **Sair** eliminam você da rodada. O último que restar ganha a carta.
- **Prorrogação:** se a roda ficar cheia, entra uma nova categoria e cada turno passa a exigir uma resposta a mais, com iniciais diferentes. A carta da rodada passa a valer mais. Quando sobram menos letras que o exigido, basta usar as restantes.
- **Contestação:** depois de cada jogada, os outros jogadores têm 6 segundos para tocar em **👎 Não vale**. Se a maioria contestar, a letra volta para a roda e o autor sai da rodada.
- Vence quem juntar **3 cartas**. No fim aparecem prêmios como ⚡ dedo mais rápido, 📚 vocabulário de ouro e 🧊 sangue-frio.

| Modo | Tempo | Categorias |
|---|---|---|
| Clássico | 10 s | 44 categorias do dia a dia |
| Infantil | 15 s | 24 categorias fáceis |
| Desafio | 7 s | 14 categorias difíceis (elementos químicos, capitais, escritores...) |

## Destaques da v0.3

- **Tempo real com Socket.IO**: as telas mudam na hora, sem consultas repetidas ao servidor. O relógio é sincronizado com o servidor.
- **Resposta por voz** 🎙️: no celular, fale a palavra; o jogo reconhece, escolhe a inicial e mostra a palavra na TV. Também dá para digitar ou só tocar na letra. A voz exige HTTPS (no Fly.io funciona; na rede local o botão de microfone não aparece).
- **Robôs com vocabulário real**: 58 categorias e cerca de 1.400 palavras. Eles evitam repetir palavras, demoram mais quando a roda está cheia e erram de vez em quando conforme o modo. A TV fala as palavras deles.
- **Trilha da carta** na TV, com as palavras ditas, quem disse e o selo ✓ quando a palavra está no dicionário do jogo.
- **Narrador** com voz sintetizada, efeitos sonoros sintetizados, confete, reações com emoji 😂🔥😱👏🤔😈 que sobem na TV e vibração no celular quando chega a sua vez.
- **Anfitrião resiliente**: se o celular do anfitrião desconectar por 12 s, a coroa passa para outra pessoa. Quem recarregar a página volta para a mesma vaga.
- **QR code com o IP da rede** mesmo quando a TV abriu `localhost`. Para publicar com outro domínio, defina `PUBLIC_URL`.
- Cabeçalhos de segurança (CSP restritiva), limite de criação de salas por IP e nomes sem HTML.

## Publicar no Fly.io

```bash
fly auth login
fly apps create giraletra
fly deploy --ha=false
```

Use sempre `--ha=false`: as salas ficam na memória de uma única máquina. A região padrão é `gru` (São Paulo). A máquina desliga sozinha quando ninguém está conectado e volta no próximo acesso; salas antigas se perdem, mas partidas em andamento não, pois as telas conectadas mantêm a máquina ligada.

## Estrutura

```
server.mjs          HTTP + Socket.IO, salas, QR code e descoberta da TV
src/game.mjs        regras do jogo (sem rede nem interface)
src/bot.mjs         estratégia dos robôs
src/words.mjs       categorias e vocabulário
public/tv.*         tabuleiro da TV
public/index.html   controle do celular (+ phone.js)
public/common.js    som, narrador, confete, relógio sincronizado
public/style.css    visual das duas telas
test/               regras, 500 partidas simuladas e teste ponta a ponta
```

`npm test` roda tudo em poucos segundos (o teste ponta a ponta usa a porta 18391).

## Referências

- [Magnata Brasília](https://github.com/charlesmmorais/monopolio): mesma arquitetura de TV, celulares e salas.
- Mecânica inspirada em jogos de "categoria + letra" com cronômetro. Gira Letra é uma criação independente, com nome, visual e categorias próprios.
