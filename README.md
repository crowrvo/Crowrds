# Crowrd — Cards & Corvo (multiplayer P2P estilo UNO)

Crowrd é um jogo de cartas multiplayer para até 8 jogadores, 100% estático: não há
servidor de jogo. Quem cria a sala vira o **Host**, e o Host roda no
navegador de quem criou. Os demais entram por link de convite e se conectam
ao Host via **WebRTC** (PeerJS).

- **Hospedagem:** GitHub Pages (arquivos estáticos em `public/`).
- **Multiplayer:** P2P via WebRTC. A sinalização (troca de conexão inicial)
  usa o servidor público do PeerJS; depois disso, o tráfego é direto entre
  os navegadores.
- **Frontend:** Vue 3 vendorizado (build "global", sem etapa de compilação).
- **Motor de jogo:** JavaScript puro, sem DOM e sem rede (`public/engine/*`),
  coberto por testes automatizados (`node --test`).

## Como rodar localmente

```bash
npm run dev
```

Isso sobe um servidor estático de `public/` (via `npx serve`). Abra o
endereço exibido no terminal, clique em **"Criar sala"** e compartilhe o
link de convite (`?room=CODIGO`) com os demais jogadores.

## Como publicar (GitHub Pages)

1. Crie um repositório no GitHub e envie o código para a branch `main`.
2. Em **Settings → Pages → Source**, escolha **GitHub Actions**.
3. A cada push na `main`, o workflow `.github/workflows/pages.yml` roda
   `node --test` e, se passar, publica a pasta `public/`.

## Como jogar

- **Host:** abre o site, clica em **"Criar sala"** e envia o link de convite
  exibido no lobby.
- **Convidados:** abrem o link (`?room=CODIGO`), informam o nome e entram.
  O código também pode ser digitado manualmente na tela inicial.
- Ao iniciar a partida, a sala fica ativa enquanto a aba do Host estiver
  aberta.

### Desafio UNO

Quando um jogador fica com 1 carta, abre-se o **Desafio UNO**: a tela mostra
"Aguarde…" e, após um atraso aleatório, aparece um alvo na tela.

- Toque no alvo o mais rápido possível para ficar **seguro**.
- Tocar **antes** do alvo aparecer, ou **fora** dele depois que aparece,
  queima sua resposta (não pune, só desclassifica).
- O mais rápido vence. Se o jogador com 1 carta for o mais lento, compra
  2 cartas.
- Empate favorece quem tem 1 carta.
- Quem não responde a tempo não é punido.

## Rodar os testes

```bash
npm test
```

Cobre: validação central de jogadas (`canPlayCard`), acúmulo de +2/+4,
Compra da Misericórdia, jogada em cadeia por número, turnos/direção,
limite de 8 jogadores, privacidade das mãos adversárias, condição de
vitória e o Desafio UNO.

## Arquitetura

```
public/
  index.html                  # shell estático, monta a app Vue em #app
  engine/                     # motor de jogo puro (sem DOM, sem rede)
    Card.js Deck.js Player.js GameState.js
    CardValidator.js RuleEngine.js TurnManager.js
    ActionResolver.js GameEngine.js UnoChallenge.js
  shared/MessageProtocol.js   # contrato de mensagens Cliente <-> Host
  src/
    host/HostRoom.js          # autoridade da sala/partida (roda no Host)
    network/
      Client.js               # sessão, reconexão e envio de mensagens
      transports.js           # PeerJS (WebRTC) e loopback local do Host
    composables/useGame.js    # estado reativo (espelha o Host)
    cardHelpers.js            # funções puras de apresentação de carta
    components/               # StartScreen, LobbyScreen, GameScreen,
                              # VictoryScreen, CardView, OpponentCard,
                              # ColorPickerModal, ToastList
    App.js / main.js          # composição e montagem da app
  vendor/                     # Vue e PeerJS vendorizados (sem CDN)
  styles/                     # main / lobby / game / cards
tests/                        # node --test (motor, HostRoom, transports)
.github/workflows/pages.yml   # testes + deploy no GitHub Pages
```

### Por que o Host roda no navegador?

Para publicar em hospedagem estática, não há servidor próprio. O Host é o
navegador de quem cria a sala: `HostRoom` recebe as conexões WebRTC,
valida todas as ações e envia a cada jogador apenas o estado visível para
ele (a mão dos adversários nunca sai do Host). A regra de autoridade não
muda: todas as regras continuam em `public/engine/*`, executadas no Host.
O cliente só espelha o estado reativamente (`useGame.js`) e envia intenções
(`PLAY_CARD`, `DRAW_CARD`, etc.). O cliente também valida jogadas apenas
para destacar cartas jogáveis; o Host sempre revalida.

## Limitações conhecidas

- **Host encerra a sala:** se a aba do Host for fechada ou recarregada, a
  partida termina para todos (os convidados recebem aviso de saída do Host).
  Não há migração de Host.
- **Redes restritivas:** conexões WebRTC dependem de NAT traversal (STUN).
  Redes com NAT simétrico, firewalls corporativos ou 4G com CGNAT podem
  falhar sem um servidor TURN, que não está configurado.
- **Sinalização pública:** a conexão inicial usa o servidor público do
  PeerJS, que pode ficar indisponível.
- **Tempo de reação:** o tempo do Desafio UNO é medido no cliente e
  declarado ao Host; aceito como trade-off do modelo P2P.
- **Penalidade por não declarar UNO:** o desafio substitui a declaração
  manual; não há botão de UNO.

## Jogadores e baralhos

A sala aceita de 2 a 8 jogadores. O número de baralhos de 108 cartas é
`ceil(jogadores / 4)`: 1 a 4 jogadores usam 1 baralho; 5 a 8 usam 2 baralhos
(216 cartas, com ids únicos). As constantes (`MAX_PLAYERS`, `PLAYERS_PER_DECK`)
ficam em `public/shared/MessageProtocol.js`.
