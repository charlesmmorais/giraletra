// Categorias e vocabulário. O vocabulário alimenta os robôs e o selo "✓ no dicionário".
// modes: k = infantil, c = clássico, d = desafio.
const RAW = [
  ['Frutas', 'kc', 'abacaxi abacate acerola banana caju cereja damasco figo framboesa goiaba graviola jabuticaba jaca kiwi laranja limão maçã mamão manga maracujá melancia morango nectarina pera pitanga romã tangerina tamarindo uva umbu'],
  ['Animais', 'kc', 'abelha anta baleia cachorro cavalo dromedário elefante ema foca formiga gato girafa hipopótamo iguana jacaré jabuti leão lobo macaco morcego onça ovelha pato porco raposa rato sapo tatu tigre urso urubu vaca veado'],
  ['Cores', 'k', 'amarelo azul bege branco cinza dourado esmeralda fúcsia grená índigo jade lilás laranja marrom magenta ocre prata preto rosa roxo salmão turquesa verde vinho violeta'],
  ['Profissões', 'kc', 'advogado arquiteto bombeiro carteiro cozinheiro dentista eletricista enfermeiro farmacêutico garçom geólogo historiador intérprete jardineiro jornalista lavrador médico motorista nutricionista oculista padeiro pedreiro professor recepcionista sapateiro soldador taxista técnico urbanista veterinário'],
  ['Países', 'c', 'alemanha angola argentina bolívia brasil canadá chile dinamarca egito equador espanha frança grécia guatemala haiti holanda índia irlanda itália japão jamaica líbano marrocos méxico nigéria noruega omã paraguai peru portugal rússia senegal suíça tailândia turquia uruguai ucrânia venezuela vietnã'],
  ['Esportes', 'c', 'atletismo badminton basquete beisebol boxe canoagem ciclismo críquete esgrima escalada futebol futsal ginástica golfe handebol hipismo judô jiu-jítsu karatê luta maratona natação polo remo rúgbi skate surfe tênis triatlo vôlei'],
  ['Cidades brasileiras', 'c', 'aracaju belém brasília campinas curitiba diamantina florianópolis fortaleza goiânia ilhéus itabuna joão_pessoa juiz_de_fora londrina maceió manaus natal niterói olinda ouro_preto palmas petrópolis recife salvador santos teresina uberlândia uberaba vitória'],
  ['Instrumentos musicais', 'c', 'acordeão agogô bandolim bateria berimbau cavaquinho clarinete contrabaixo cuíca flauta gaita guitarra harpa oboé órgão pandeiro piano reco-reco sanfona saxofone tamborim triângulo trompete tuba ukulele violão violino viola'],
  ['Coisas da cozinha', 'kc', 'avental batedeira bule caneca colher concha descascador escumadeira faca frigideira fogão garfo geladeira jarra liquidificador leiteira micro-ondas panela peneira prato ralador rolo saleiro talher tábua travessa'],
  ['Peças de roupa', 'kc', 'bermuda blusa boné calça camisa casaco colete cueca gravata jaqueta luva macacão meia moletom pijama regata saia short sobretudo suéter terno vestido uniforme'],
  ['Personagens de ficção', 'c', 'aladim branca_de_neve cinderela drácula emília frankenstein gepeto hércules iracema lobo_mau narizinho peter_pan pinóquio rapunzel saci tarzan visconde chapeuzinho_vermelho alice mogli joão_e_maria'],
  ['Coisas de escola', 'kc', 'apagador apontador borracha caderno caneta carteira cola compasso diário estojo fichário giz globo lápis livro lousa mochila pátio quadro régua sala tesoura uniforme'],
  ['Comidas de festa', 'kc', 'bolo brigadeiro beijinho cajuzinho coxinha canapé docinho empada esfirra gelatina hambúrguer jujuba mousse olho_de_sogra pastel pipoca pudim quindim refrigerante risole salgadinho sanduíche torta trufa'],
  ['Nomes de pessoas', 'kc', 'ana bruno carla daniel eduardo fernanda gabriel helena isabela júlia joão lucas mariana nina otávio paulo rafael sofia tiago úrsula vitória'],
  ['Coisas de praia', 'kc', 'areia barraca biquíni boia caranguejo concha coqueiro duna esteira guarda-sol jangada mar onda prancha protetor rede sereia sol toalha óculos vento vendedor'],
  ['Meios de transporte', 'kc', 'avião balsa barco bicicleta caminhão carro canoa carroça dirigível foguete helicóptero iate jet_ski lancha metrô moto navio ônibus patinete submarino táxi trem trator van veleiro'],
  ['Plantas', 'c', 'alecrim babosa bambu cacto cravo dente-de-leão erva-doce eucalipto girassol hera ipê jasmim lavanda manjericão musgo orquídea palmeira pinheiro rosa samambaia trevo urtiga violeta'],
  ['Coisas de cinema', 'c', 'bilheteria cadeira câmera diretor elenco estreia filme ingresso legenda lanterninha pipoca poltrona projetor roteiro sala tela trailer ator atriz vilão'],
  ['Palavras com três sílabas', 'cd', 'amigo banana cadeira dentista escola fivela garrafa janela laranja menino navio óculos panela sapato tomate veludo cavalo boneca gaveta macaco hábito idade urubu'],
  ['Coisas de acampamento', 'c', 'barraca bússola cantil corda estaca fogueira fósforo garrafa lanterna mapa mochila marmita isqueiro panela repelente saco_de_dormir toalha violão apito'],
  ['Sabores de sorvete', 'kc', 'abacaxi baunilha banana chocolate coco creme flocos goiaba limão leite manga maracujá menta morango napolitano pistache passas tapioca uva doce_de_leite'],
  ['Objetos que fazem barulho', 'kc', 'apito alarme buzina campainha chocalho despertador sino sirene tambor telefone trombeta pandeiro liquidificador martelo bateria gongo'],
  ['Coisas de aeroporto', 'c', 'avião bagagem balcão comissário esteira guichê hangar imigração mala pista passaporte piloto radar torre terminal vistoria cartão_de_embarque lounge'],
  ['Presentes de aniversário', 'kc', 'anel bola boneca carrinho chocolate colar diário flores jogo livro perfume pulseira quebra-cabeça relógio skate tênis urso_de_pelúcia vale-presente'],
  ['Coisas que cabem no bolso', 'c', 'anel bala bilhete caneta celular chave chiclete dinheiro elástico fone grampo isqueiro lenço moeda nota pente recibo tíquete'],
  ['Brinquedos', 'k', 'amarelinha bola boneca bambolê carrinho corda dominó escorregador gangorra ioiô jogo_da_velha massinha peteca pião pipa quebra-cabeça robô skate trem urso velotrol'],
  ['Bichos que voam', 'kc', 'abelha águia andorinha arara beija-flor besouro borboleta coruja falcão gavião garça joaninha libélula morcego mosca mosquito papagaio periquito pombo tucano urubu vespa'],
  ['Coisas de feira', 'c', 'abóbora alface banca barraca caldo_de_cana cebola cenoura couve feirante fruta garapa hortelã jiló laranja melão milho ovo pastel quiabo repolho sacola tomate uva'],
  ['Coisas de jardim', 'c', 'adubo árvore balanço banco cerca enxada flor formiga grama jardineiro joaninha mangueira minhoca muda pá regador rosa semente terra tesoura vaso'],
  ['Partes do corpo', 'k', 'barriga boca braço cabelo cotovelo dedo dente estômago fígado garganta joelho língua mão nariz olho orelha ombro pé perna pescoço queixo rim tornozelo umbigo unha'],
  ['Bebidas', 'k', 'água café caipirinha chá chocolate_quente guaraná iogurte limonada leite mate refrigerante suco tereré vitamina'],
  ['Coisas da casa', 'k', 'armário abajur banheira cadeira cama cortina estante espelho fogão geladeira janela lâmpada mesa porta quadro relógio sofá tapete travesseiro ventilador'],
  ['Elementos químicos', 'd', 'alumínio argônio arsênio bário boro bromo cálcio carbono cobre enxofre ferro flúor gálio hélio hidrogênio iodo irídio lítio magnésio mercúrio neônio níquel ouro oxigênio prata platina potássio rádio sódio silício titânio tungstênio urânio vanádio'],
  ['Capitais do mundo', 'd', 'amsterdã atenas bangcoc berlim bogotá buenos_aires cairo caracas dublin estocolmo havana helsinque jacarta lima lisboa londres madri moscou nairóbi oslo ottawa paris pequim quito roma santiago tóquio teerã viena varsóvia'],
  ['Escritores brasileiros', 'd', 'adélia_prado ariano_suassuna aluísio_azevedo bernardo_guimarães cecília_meireles clarice_lispector carlos_drummond érico_veríssimo euclides_da_cunha fernando_sabino ferreira_gullar graciliano_ramos guimarães_rosa hilda_hilst jorge_amado josé_de_alencar lima_barreto lygia_fagundes_telles machado_de_assis monteiro_lobato manuel_bandeira nélida_piñon olavo_bilac rachel_de_queiroz raul_pompeia rubem_braga vinicius_de_moraes'],
  ['Termos de informática', 'd', 'algoritmo backup bit byte cache cookie compilador dados download firewall hardware hacker internet linux login memória mouse navegador nuvem objeto pixel processador rede roteador servidor senha software teclado upload usuário vírus'],
  ['Conceitos de física', 'd', 'aceleração átomo atrito calor campo densidade elétron energia entropia força frequência gravidade inércia joule luz massa momento nêutron onda óptica potência pressão quântica radiação som temperatura trabalho vácuo velocidade'],
  ['Invenções', 'd', 'avião bússola câmera computador dinamite elevador fósforo geladeira guarda-chuva helicóptero imprensa internet lâmpada motor óculos papel penicilina rádio relógio roda satélite telefone televisão vacina máquina_de_escrever'],
  ['Rios', 'd', 'amazonas araguaia danúbio douro eufrates ganges hudson iguaçu jari jordão loire madeira mississippi nilo negro orinoco paraná pinheiros reno sena são_francisco tâmisa tietê tocantins uruguai volga'],
  ['Termos de matemática', 'd', 'ângulo área binômio cálculo cateto círculo cubo decimal derivada divisão equação expoente fração função geometria hipotenusa inteiro integral juros limite logaritmo matriz número ordem paralela perímetro potência raiz reta soma tangente teorema unidade vetor'],
  ['Mitologia', 'd', 'afrodite apolo atena baco cupido diana eros hades hera hermes ísis júpiter loki marte netuno odin osíris poseidon rá saturno thor tupã vênus iara boitatá curupira'],
  ['Ferramentas', 'c', 'alicate broca chave_de_fenda cinzel enxada esmerilhadeira furadeira grampeador lixa martelo nível parafusadeira pá picareta plaina régua serrote serra trena torquês'],
  ['Doces brasileiros', 'c', 'beijinho brigadeiro canjica cocada curau goiabada maria-mole paçoca pamonha pé_de_moleque pudim quindim rapadura sagu suspiro olho_de_sogra mungunzá arroz-doce bolo_de_rolo doce_de_leite'],
  ['Legumes e verduras', 'c', 'abobrinha alface agrião batata berinjela beterraba brócolis cebola cenoura chuchu couve espinafre ervilha inhame jiló mandioca maxixe nabo pepino pimentão quiabo rabanete repolho rúcula tomate vagem'],
  ['Coisas que têm rodas', 'kc', 'avião bicicleta carrinho carro caminhão carroça ônibus patins patinete moto mala skate trator trem van velotrol cadeira_de_rodas'],
  ['Sentimentos', 'cd', 'alegria amor angústia ansiedade carinho ciúme compaixão desejo esperança euforia felicidade gratidão inveja ira medo nostalgia orgulho paixão raiva saudade solidão ternura tristeza vergonha'],
  ['Verbos', 'cd', 'andar beber cantar correr dançar dormir escrever falar ganhar gritar herdar imaginar jogar lavar ler mentir nadar olhar pular rir saltar tocar usar vender viajar'],
  ['Adjetivos', 'cd', 'alegre bonito calmo corajoso divertido educado feliz gentil honesto inteligente jovem leal lindo místico nervoso orgulhoso paciente rápido simpático teimoso útil valente'],
  ['Estados brasileiros', 'c', 'acre alagoas amapá amazonas bahia ceará espírito_santo goiás maranhão mato_grosso minas_gerais pará paraíba paraná pernambuco piauí rio_de_janeiro rondônia roraima santa_catarina são_paulo sergipe tocantins'],
  ['Coisas de Natal', 'kc', 'anjo árvore bola estrela enfeite guirlanda luzes manjedoura meia neve panetone papai_noel peru presente rena sino trenó vela ceia'],
  ['Coisas de festa junina', 'kc', 'bandeirinha balão canjica caipira chapéu_de_palha correio_elegante fogueira forró milho pamonha pescaria pé_de_moleque pipoca quadrilha quentão sanfona'],
  ['Coisas de hospital', 'c', 'ambulância bisturi curativo enfermeira estetoscópio gaze injeção leito maca médico oxigênio pomada remédio seringa soro termômetro uti vacina'],
  ['Comidas brasileiras', 'kc', 'acarajé arroz baião_de_dois bobó cuscuz coxinha empadão farofa feijoada galinhada mandioca moqueca pão_de_queijo pamonha pastel pirão quibebe tacacá tapioca tutu vatapá'],
  ['Coisas que brilham', 'c', 'anel cristal diamante estrela espelho farol fogo glitter joia lâmpada lanterna lua neon ouro prata purpurina relâmpago sol vaga-lume vela'],
  ['Peixes', 'c', 'agulha atum bacalhau badejo baiacu cação dourado enguia garoupa jundiá lambari linguado merluza namorado pacu pescada pintado piranha robalo salmão sardinha tilápia truta tucunaré'],
  ['Coisas de supermercado', 'kc', 'arroz açúcar biscoito café carrinho caixa detergente farinha feijão iogurte leite macarrão manteiga óleo pão queijo sabão sabonete sal tomate vassoura'],
  ['Idiomas', 'cd', 'alemão árabe basco catalão chinês coreano dinamarquês espanhol francês grego guarani hebraico holandês húngaro inglês italiano japonês latim mandarim norueguês polonês português romeno russo sueco tupi turco ucraniano vietnamita'],
  ['Coisas de escritório', 'c', 'agenda arquivo calculadora caneta cadeira carimbo clipe computador envelope etiqueta grampeador impressora lixeira mesa monitor papel pasta planilha relatório tesoura telefone'],
];

// Palavras separadas por espaço; "_" une expressões (ex.: pão_de_queijo).
const parse = text => text.split(/\s+/).filter(Boolean).map(w => w.replace(/_/g, " "));

export const normalize = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const initialOf = s => (normalize(s).toUpperCase().match(/[A-Z]/) || [''])[0];

export const CATEGORIES = RAW.map(([name, modes, text]) => ({ name, modes, words: parse(text) }));
const INDEX = new Map(CATEGORIES.map(c => [c.name, new Set(c.words.map(normalize))]));

export function wordsFor(category) {
  return CATEGORIES.find(c => c.name === category)?.words || [];
}

// Aceita plural simples e variações de acento/caixa.
export function isKnown(category, word) {
  const set = INDEX.get(category);
  if (!set) return false;
  const w = normalize(word);
  return set.has(w) || set.has(w.replace(/s$/, '')) || set.has(w.replace(/es$/, '')) || set.has(w.replace(/oes$/, 'ao')) || set.has(w.replace(/aes$/, 'ao'));
}
