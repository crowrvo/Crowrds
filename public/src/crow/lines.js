// public/src/crow/lines.js
// Falas do corvo narrador: só dados + helpers puros (sem window/document/Vue).
// Placeholders: {nome} {vitima} {cor} {n}. Zoeira só sobre a jogada, nunca ofensiva.

export const LINES = {
  // ---- ciclo de partida ----
  welcome: [
    'Crá! Bem-vindo ao Crowrd!',
    'Opa, chegou carne nova no ninho.',
    'Eu sou o Corvo. Eu vejo tudo. Tudo.',
    'Cria uma sala aí, vamos ver quem chora.'
  ],
  join: [
    '{nome} entrou. Mais uma vítima!',
    'Crá! {nome} chegou na área.',
    '{nome} pousou no ninho. Coragem tem.',
    '{nome} entrou achando que ia ganhar. Fofo.'
  ],
  leave: [
    '{nome} fugiu. Amarelou!',
    '{nome} saiu. Já vai tarde.',
    'Tchau, {nome}. Crá! Vai fazer falta (não).',
    '{nome} saiu antes de perder. Esperto.'
  ],
  start: [
    'Cartas na mesa. Bora!',
    'Que comecem os jogos, crá!',
    'Boa sorte. Vão precisar.',
    'Que vença o menos pior!'
  ],
  myTurn: [
    'Sua vez!',
    'Anda, é contigo!',
    'Crá! Joga logo, tô com sono.',
    'Tua vez, campeão.'
  ],
  myTurnGood: [
    'Sua vez. Tem carta boa aí, hein? Usa direito.',
    'Olha o que você tem na mão. Não desperdiça!',
    'Sua vez, e com munição. Surpreenda-me.',
    'Carta boa na mão. Agora é só jogar bem.',
    'Vez sua, com artilharia. Bora destruir amizades.'
  ],
  play: [
    '{nome} jogou {carta}.',
    '{nome} mandou {carta}. Ousado!',
    'Olha só, {nome} e {carta}.',
    '{nome}: {carta}. Previsível.',
    '{carta}? {nome}, que plano genial. Será?'
  ],
  draw: [
    '{nome} comprou. Sem carta, sem glória.',
    '{nome} foi pescar.',
    '{nome} na pescaria de novo.',
    '{nome} comprou. A mão não ajudou, né?'
  ],
  drawMany: [
    '{nome} comprou {n} cartas. Ai!',
    '{nome} pescou {n}. Mão cheia!',
    'Crá! {nome} levou {n} cartas.',
    '{nome} agora segura {n} cartas a mais. Sorte!'
  ],
  debtTaken: [
    '{nome} levou {n} cartas pra casa. Presente!',
    '{nome} pagou a conta: {n} cartas. Sem desconto.',
    '{n} cartas pro {nome}! Alguém avisa a mão que vai lotar.',
    '{nome} recebeu {n} cartas. Que generosidade da mesa!',
    'Crá! {nome} ganhou {n} cartas. Quem não queria?'
  ],
  mercy: [
    'Misericórdia pro {nome}! Sortudo.',
    '{nome} se salvou. Corvo viu, corvo gostou.',
    'Milagre! {nome} escapou da dívida.',
    '{nome} driblou a dívida. Hoje o destino tá de bom humor.'
  ],

  // ---- cartas especiais (nome = quem jogou, vitima = quem sofre) ----
  skip: [
    'Senta e espera, {vitima}.',
    '{nome} pulou {vitima}. Vai tomar um café, {vitima}.',
    '{vitima} ficou chupando dedo. Obrigado, {nome}.',
    'Pulou! {vitima} nem viu a vez passar.',
    '{nome} cancelou a vez de {vitima}. Que cavalheiro.',
    'Próxima vez, {vitima}. Se tiver uma.'
  ],
  reverse: [
    '{nome} inverteu! Tá todo mundo tonto?',
    'Sentido trocado por {nome}. Boa sorte pra se achar.',
    'Voltando! {vitima} agora joga na sequência. Surpresa!',
    '{nome} girou a mesa. Quem vai chorar agora?',
    'Inverteu! O castigo mudou de endereço.',
    'Crá! {nome} bagunçou o coreto.'
  ],
  drawTwo: [
    '+2 pra {vitima}! Que carinho, {nome}.',
    '{nome} mandou +2 em {vitima}. Sem dó.',
    '{vitima} vai ganhar duas cartinhas. De nada.',
    'Toma +2, {vitima}! Foi ideia do {nome}.',
    'Duas cartas pra {vitima}. O {nome} tá inspirado.',
    '+2! {vitima}, segura essa mão.'
  ],
  drawFour: [
    '+4! {nome} descarregou a metralhadora em {vitima}.',
    'Quatro cartas pra {vitima}. {nome} não tem coração!',
    'CRÁ! +4 no {vitima}! O {nome} acordou violento.',
    '{vitima} tomou um +4. Respira, é só um jogo.',
    'Um +4! {nome} foi o vilão dessa história.',
    '{nome} mandou +4. {vitima} nunca mais será o mesmo.'
  ],
  wild: [
    '{nome} jogou um Coringa. Surpresa nenhuma.',
    'Coringa! O {nome} tá na ofensiva.',
    '{nome} tirou o Coringa da manga. Esperto!',
    'Coringa do {nome}. Agora quem manda é ele.',
    '{nome} jogou Coringa. Todo mundo, trema.'
  ],
  color: [
    'Agora é {cor}! {nome} mandou.',
    '{nome} quer {cor}. Mandão.',
    'Mudou pra {cor}, crá! Quem não tem sofre.',
    '{nome} escolheu {cor}. Quem tinha outra cor, chora.',
    '{cor}! {nome} decidiu e pronto.',
    'Troca de cor: {cor}. {nome} tá no controle.'
  ],
  chain: [
    'Combo de {n}! Alguém chama a polícia.',
    '{nome} soltou uma cadeia de {n}! Ninguém merece.',
    '{n} cartas de uma vez? {nome} tá se achando!',
    'Cadeia de {n}! {nome} quase rasgou a mão.',
    '{nome} empilhou {n} cartas. Isso é jogada ou desespero?',
    'Combo do {nome}: {n} cartas. Pode aplaudir.'
  ],
  debt4: [
    'Dívida em {n}! Alguém tá com a mão pesada.',
    '+{n} na mesa. {nome} empilhou com gosto.',
    '{nome} subiu a conta pra {n}. Nada de misericórdia.',
    'Já são +{n}. Isso tá virando crime de cartas.',
    '+{n}! Tá ficando interessante, crá!'
  ],
  debt6: [
    '+{n}!! {nome} não respeita limites!',
    'A dívida bateu {n}. Alguém vai chorar bonito.',
    '{n} cartas pendentes. O próximo vai precisar de uma sacola.',
    '+{n} e subindo. {nome}, você é um monstro. Gostei.',
    'Já são {n}! Trago pipoca, crá!'
  ],
  debt8: [
    '+{n}!!! Isso não é jogo, é execução!',
    '{n} CARTAS! Chamem uma ambulância pra mão do próximo!',
    'Dívida de {n}. Até o baralho tá com pena.',
    '+{n}! {nome} entrou pra história. Pelo lado errado.',
    '{n} na conta. Alguém liga pro advogado do próximo.'
  ],

  // ---- situação (anti-spam: 1 a cada ~6s) ----
  manyCards: [
    '{nome} tá montando uma coleção?',
    '{nome} com {n} cartas. Vai abrir uma loja?',
    '{n} cartas na mão do {nome}. Precisa de um leque maior.',
    '{nome} tá com {n} cartas. Isso é colecionismo ou estratégia?',
    'A mão do {nome} pesa {n} cartas. Vai com calma.'
  ],
  drawStreak: [
    '{nome} comprou de novo. Já virou hobby?',
    '{n} compras seguidas do {nome}. A pesca tá boa?',
    '{nome} só compra, não joga. Pagou o rodízio?',
    '{nome} tá fazendo a feira do baralho. {n} vezes!',
    'Carta nenhuma serve pro {nome}? {n} compras seguidas!'
  ],
  twoCards: [
    '{nome} tá com 2 cartas. A tensão sobe!',
    'Dois cartuchos pro {nome}. Alguém vai ter que fazer algo.',
    '{nome} quase lá: 2 cartas. Bora atrapalhar?',
    'Atenção: {nome} com 2 cartas. Cheiro de UNO no ar.',
    '{nome} tá chegando. 2 cartas. Prendam a respiração.'
  ],
  unoTaunt: [
    'UNO! Quem é mais rápido?',
    'Crá! Alguém grita UNO!',
    'Olho vivo! O desafio UNO vem aí.',
    'Reflexo, gente! UNO!'
  ],
  unoFalseStart: [
    'Ansioso, {nome}?',
    '{nome} queimou a largada. Calma, o corvo não vai fugir.',
    'Largou antes, {nome}! Respira, é só um botão.',
    '{nome} clicou antes da hora. Pressa de quê?',
    'Gatilho nervoso, {nome}. Ninguém mandou ainda.'
  ],
  unoSlow: [
    'Reflexo de tartaruga, {nome}.',
    '{nome} levou {n}ms. Dá tempo de fazer café.',
    '{n}ms, {nome}? Era UNO, não maratona.',
    '{nome} reagiu em {n}ms. A internet era discada?',
    'Devagar, quase parando, {nome}. {n}ms!'
  ],
  unoFast: [
    '{nome} reagiu em {n}ms. Quem é esse, o Flash?',
    'Que reflexo, {nome}! {n}ms. Treinou?',
    '{nome} foi tão rápido que o corvo nem piscou.',
    '{n}ms! {nome} nasceu pra apertar botão.',
    'Rápido no gatilho, {nome}. Respeito.'
  ],
  unoCaught: [
    'Pego no pulo! +2 pro {nome}.',
    '{nome} dormiu no ponto! +2.',
    'Crá! {nome} levou +2 cartas.',
    '{nome} esqueceu o UNO. Esquecimento caro: +2.',
    'UNO? {nome} nem viu. +2 pra aprender.'
  ],
  unoSafe: [
    '{nome} escapou!',
    '{nome} se safou. Por hoje.',
    'Ninguém pegou {nome}. Que sorte.',
    '{nome} saiu ileso. O corvo viu e não gostou.',
    '{nome} escapou do UNO. Olha o sorriso de culpado.'
  ],
  win: [
    '{nome} venceu! {vitima} ainda tá procurando o Coringa.',
    'Fim de papo: {nome} ganhou! {vitima}, quem sabe na próxima.',
    '{nome} limpou a mão. {vitima} limpou a dignidade.',
    '{nome} no topo! {vitima} segurou as cartas até o fim.',
    'Vitória do {nome}! {vitima} participou. Valeu o esforço.'
  ],
  youWin: [
    'Você ganhou! Eu sabia. Mentira.',
    'Crá! Campeão, hein! Os outros ficaram só olhando.',
    'Vitória sua! Já pode se gabar.',
    'Você venceu. {vitima} sentou e chorou, eu vi.',
    'Ganhou! Sortudo ou talentoso? Eu fico com a sorte.'
  ],

  // ---- demora (nome = quem está demorando) ----
  idle1: [
    '{nome} tá consultando os astros?',
    'Tique-taque... {nome}?',
    '{nome} tá pensando. Que raridade.',
    'Alguém avisa o {nome} que a vez dele chegou.',
    '{nome}, as cartas não vão se jogar sozinhas.'
  ],
  idle2: [
    'Vou tirar um cochilo, me acorda quando {nome} jogar.',
    '{nome} tá calculando a trajetória lunar das cartas?',
    'Já deu tempo de criar um ninho novo. E {nome} nada.',
    '{nome}, o baralho tá ficando velho.',
    'Tô vendo as penas crescerem esperando o {nome}.'
  ],
  idle3: [
    'Até a misericórdia desistiu de esperar {nome}.',
    '{nome} entrou em hibernação. Alguém cutuca.',
    'Meu cadáver vai jogar antes do {nome}.',
    'Daqui a pouco vira lenda: o dia que {nome} jogou.',
    '{nome} tá escrevendo um romance ou escolhendo carta?'
  ],
  idleLoop: [
    '{nome}... alô? Terra chamando.',
    'Ainda esperando o {nome}. Já fiz amizade com a mosca.',
    'O jogo continua, {nome}. Sem pressão. Só um pouquinho.',
    '{nome} viajou. Mandem cartão-postal.',
    'Passou o tempo. {nome} ainda tá no pensamento.'
  ],
  idleMe1: [
    'Tá esperando o quê?',
    'Sua vez, sabia?',
    'Vai pensar até quando? Joga!',
    'As cartas não mordem. Joga uma.'
  ],
  idleMe2: [
    'Tá consultando os astros, é?',
    'Já deu tempo de criar um ninho novo. Joga!',
    'Seu rosto de pensador tá lindo, mas joga.',
    'Vou tirar um cochilo. Me acorda quando você jogar.'
  ],
  idleMe3: [
    'Até a misericórdia desistiu de você.',
    'Você tá escrevendo um romance ou escolhendo carta?',
    'Daqui a pouco vira lenda: o dia que você jogou.',
    'Eu já pedi pizza. Joga logo!'
  ],
  idleMeLoop: [
    'Ei, você aí! Terra chamando!',
    'Ainda aí? A mesa toda tá olhando você.',
    'Tô quase te adotando. Joga!',
    'Viajou? Volte, a vez é sua!'
  ],
  colorIdle: [
    '{nome} não decide uma cor? Tem só quatro!',
    'Escolher cor não é cálculo, {nome}. Vai de qualquer uma.',
    '{nome} travou na escolha de cor. Vermelho é bonito, hein.',
    'Indecisão cromática do {nome}. Daltonismo de decisão?',
    '{nome}, azul, verde, amarelo ou vermelho. Não é tão difícil.'
  ],
  colorIdleMe: [
    'Escolhe uma cor! São só quatro.',
    'Indecisa(o)? Vai de vermelho e acabou.',
    'A cor não vai se escolher sozinha. Clica!',
    'Quatro cores, uma decisão. Você consegue.'
  ],

  // ---- clique no corvo ----
  poke: [
    'Crá!',
    'Tá olhando o quê?',
    'Me dá uma semente.',
    'Cuidado com as penas!',
    'Eu só observo. E julgo.',
    'Quer uma dica? Joga a carta certa.',
    'Se me clicar de novo eu cobro por clique.',
    'Já ganhou alguma hoje, ou só tá me cutucando?',
    'Corvo não é botão. Mas pode continuar.'
  ],
  pokeLeader: [
    '{nome} tá ganhando. Por enquanto.',
    '{nome} lidera com {n} cartas. Será que aguenta?',
    'Quem tá na frente? {nome}. Mas o corvo tá de olho.',
    '{nome} com {n} cartas. Muito bonito, até alguém jogar +4.'
  ],
  pokeLoser: [
    '{nome} tá com {n} cartas. Respeito pela coragem.',
    '{nome} lidera o ranking... de cartas na mão.',
    '{nome}, {n} cartas? Vai pelo menos tentar jogar uma.',
    'O lanterninha da mesa: {nome}, com {n} cartas.'
  ]
};

// Mínimo de variações por categoria (usado também nos testes).
const SPECIAL = ['skip', 'reverse', 'drawTwo', 'drawFour', 'wild', 'color', 'chain', 'debt4', 'debt6', 'debt8', 'debtTaken', 'myTurnGood'];
const SITUATION = ['manyCards', 'drawStreak', 'twoCards', 'unoFalseStart', 'unoSlow', 'unoFast', 'unoCaught', 'unoSafe',
  'win', 'youWin', 'idle1', 'idle2', 'idle3', 'idleLoop', 'colorIdle'];
export const MIN_VARIANTS = Object.freeze(Object.fromEntries(
  Object.keys(LINES).map((k) => [k, SPECIAL.includes(k) ? 5 : SITUATION.includes(k) ? 4 : 3])
));

export const MAX_LINE_LENGTH = 80;

export function interpolate(template, vars = {}) {
  const out = String(template).replace(/\{(\w+)\}/g, (_, k) => (vars[k] === undefined || vars[k] === null ? '' : String(vars[k])));
  // "você" interpolado no início de frase vira "Você".
  return out.replace(/(^|[.!?…]\s+)(\p{Ll})/gu, (_, pre, ch) => pre + ch.toUpperCase());
}

const lastIdx = new Map();

export function resetPick() {
  lastIdx.clear();
}

// Sorteia uma fala da categoria sem repetir a última dela; interpola variáveis.
export function pick(category, vars = {}, rng = Math.random) {
  const list = LINES[category];
  if (!list || !list.length) return '';
  let i = Math.floor(rng() * list.length) % list.length;
  const last = lastIdx.get(category);
  if (list.length > 1 && i === last) i = (i + 1) % list.length;
  lastIdx.set(category, i);
  return interpolate(list[i], vars);
}
