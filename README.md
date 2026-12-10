# Gira Letra
Jogo de palavras para 2 a 8 pessoas na mesma rede Wi-Fi. Um celular por pessoa e uma tela opcional para o tabuleiro. Inclui 36 categorias originais em português.

## Iniciar
Com Node.js 18 ou superior, execute `npm start`. O jogo usa apenas módulos do Node. Nos celulares, abra o endereço indicado no terminal. Na TV, abra o endereço terminado em /tv.

1. No primeiro celular, informe seu nome e toque em **Criar sala**.
2. Cada participante informa nome e código. Na TV, informe apenas o código.
3. O anfitrião inicia quando houver dois ou mais participantes. Fale a palavra, selecione a letra e confirme antes de o relógio zerar.
4. O grupo decide em voz alta se a resposta vale. Se ela for recusada, o jogador toca em **Sair da rodada** antes de confirmar. Letras acentuadas contam pela letra base.
5. O último participante leva a carta. Se acabarem as letras, entram outra categoria e mais uma carta em disputa. A prorrogação exige uma resposta extra por turno, em dez segundos. Na última jogada de cada roda basta preencher as letras restantes. Ao acumular três ou mais cartas, o jogador vence.

O servidor valida turno, tempo e disponibilidade das letras. O critério semântico é do grupo. As salas existem na memória enquanto o servidor está ligado. Recarregar a mesma aba recupera o controle.

## Verificação
Execute `npm test`. O teste usa a porta local 18391 e aguarda uma expiração real de dez segundos.

## Fly.io
Autentique-se com `fly auth login`, crie o aplicativo com `fly apps create giraletra` (se o nome estiver disponível) e execute `fly deploy --ha=false`. Mantenha apenas uma máquina, pois as salas ficam na memória. Parar a máquina apaga as salas. O nome em fly.toml deve corresponder ao aplicativo criado.

## Referências
- [Magnata Brasília](https://github.com/charlesmmorais/monopolio) para a dinâmica TV, celulares e salas.
- [Tapple, The Op Games](https://theop.games/products/tapple-fast-word-fun-for-the-whole-family) e [manual em português](https://jogosfantasticos.com.br/wp-content/uploads/2025/07/tapple_manual.pdf) para as regras de referência. Adaptação digital independente.
