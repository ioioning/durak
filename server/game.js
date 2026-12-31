const SUITS = ['hearts', 'diamonds', 'clubs', 'spades'];
const SUIT_SYMBOLS = { hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠' };
const RANKS_24 = [9, 10, 11, 12, 13, 14];
const RANKS_36 = [6, 7, 8, 9, 10, 11, 12, 13, 14];
const RANKS_52 = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const RANK_LABELS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

function rankLabel(r) { return RANK_LABELS[r] || String(r); }
function cardId(suit, rank) { return `${suit}_${rank}`; }
function parseCardId(id) {
  const [suit, rankStr] = String(id).split('_');
  return { suit, rank: Number(rankStr) };
}

function ranksForDeck(size) {
  if (size === 24) return RANKS_24;
  if (size === 52) return RANKS_52;
  return RANKS_36;
}

function buildDeck(size) {
  const ranks = ranksForDeck(size);
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of ranks) {
      deck.push({ id: cardId(suit, rank), suit, rank, label: rankLabel(rank) });
    }
  }
  return deck;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function sortHand(hand, trumpSuit) {
  const suitOrder = { clubs: 0, diamonds: 1, hearts: 2, spades: 3 };
  // keep trump last group
  return hand.slice().sort((a, b) => {
    const at = a.suit === trumpSuit ? 1 : 0;
    const bt = b.suit === trumpSuit ? 1 : 0;
    if (at !== bt) return at - bt;
    if (a.suit !== b.suit) return (suitOrder[a.suit] ?? 0) - (suitOrder[b.suit] ?? 0);
    return a.rank - b.rank;
  });
}

function canBeat(attackCard, defendCard, trumpSuit) {
  if (!attackCard || !defendCard) return false;
  if (defendCard.suit === attackCard.suit) return defendCard.rank > attackCard.rank;
  if (defendCard.suit === trumpSuit && attackCard.suit !== trumpSuit) return true;
  return false;
}

class DurakGame {
  constructor({ mode = 'podkidnoy', deckSize = 36, players = [], settings = {} }) {
    this.mode = mode; // podkidnoy | perevodnoy
    this.deckSize = [24, 36, 52].includes(Number(deckSize)) ? Number(deckSize) : 36;
    this.settings = {
      allowTransfer: mode === 'perevodnoy',
      maxPlayers: settings.maxPlayers || players.length,
      throwInLimit: settings.throwInLimit || 'standard', // standard = defender hand size (up to 6)
      ...settings,
    };
    // players: [{id, name, avatar, avatarFrame}]
    this.players = players.map(p => ({ ...p, cards: [], out: false, saidPass: false }));
    this.deck = [];
    this.trumpCard = null;
    this.trumpSuit = null;
    this.discardPile = [];
    this.table = []; // [{attack: card, defend: card|null}]
    this.attackerIndex = 0;
    this.defenderIndex = 0;
    this.phase = 'waiting'; // waiting, playing, finished
    this.winnerIds = [];
    this.loserId = null;
    this.turnDeadline = null;
    this.lastAction = null;
    this.roundStartDefenderCards = 0;
    this.maxAttacksThisRound = 6;
    this.drawOrder = []; // computed per round
    this.log = [];
    this.finished = false;
  }

  start() {
    if (this.players.length < 2) throw new Error('Недостаточно игроков.');
    this.deck = shuffle(buildDeck(this.deckSize));
    // deal 6 cards to each
    for (let r = 0; r < 6; r++) {
      for (const p of this.players) {
        if (this.deck.length) p.cards.push(this.deck.pop());
      }
    }
    // trump is bottom card (remaining top of deck in our representation)
    // We'll treat deck as stack: pop() draws. Place trump at bottom (index 0) and reveal it.
    if (this.deck.length > 0) {
      this.trumpCard = this.deck[0]; // bottom
      this.trumpSuit = this.trumpCard.suit;
      // keep it at bottom; draws come from end (pop)
    } else {
      // edge case: all cards dealt (e.g. 6 players * 6 = 36)
      // pick last dealt card as trump indicator
      const last = this.players[this.players.length - 1].cards[0];
      this.trumpCard = last;
      this.trumpSuit = last.suit;
    }
    for (const p of this.players) p.cards = sortHand(p.cards, this.trumpSuit);

    this.attackerIndex = this.findFirstAttacker();
    this.defenderIndex = this.nextActiveIndex(this.attackerIndex);
    this.roundStartDefenderCards = this.players[this.defenderIndex].cards.length;
    this.maxAttacksThisRound = Math.min(6, this.roundStartDefenderCards);
    this.phase = 'playing';
    this.log.push({ type: 'start', trumpSuit: this.trumpSuit });
    this.syncSaidPass();
    return this;
  }

  findFirstAttacker() {
    // lowest trump
    let bestIdx = 0;
    let bestRank = Infinity;
    let foundTrump = false;
    this.players.forEach((p, idx) => {
      for (const c of p.cards) {
        if (c.suit === this.trumpSuit) {
          if (!foundTrump || c.rank < bestRank) {
            foundTrump = true;
            bestRank = c.rank;
            bestIdx = idx;
          }
        }
      }
    });
    if (foundTrump) return bestIdx;
    // fallback: lowest card overall
    let best = Infinity;
    this.players.forEach((p, idx) => {
      for (const c of p.cards) {
        const v = c.rank;
        if (v < best) { best = v; bestIdx = idx; }
      }
    });
    return bestIdx;
  }

  activePlayerIndices() {
    // players still in game (have cards or deck not empty) - but "out" when no cards and deck empty
    return this.players.map((p, i) => ({ p, i })).filter(x => !x.p.out).map(x => x.i);
  }

  nextActiveIndex(from, { skip = -1 } = {}) {
    const n = this.players.length;
    for (let step = 1; step <= n; step++) {
      const idx = (from + step) % n;
      if (idx === skip) continue;
      if (!this.players[idx].out) return idx;
    }
    return from;
  }

  getPlayerIndex(playerId) {
    return this.players.findIndex(p => p.id === playerId);
  }

  playerById(playerId) {
    return this.players.find(p => p.id === playerId) || null;
  }

  currentAttacker() { return this.players[this.attackerIndex]; }
  currentDefender() { return this.players[this.defenderIndex]; }

  tableRanks() {
    const ranks = new Set();
    for (const pair of this.table) {
      if (pair.attack) ranks.add(pair.attack.rank);
      if (pair.defend) ranks.add(pair.defend.rank);
    }
    return ranks;
  }

  undefendedPairs() {
    return this.table.filter(p => p.attack && !p.defend);
  }

  allDefended() {
    return this.table.length > 0 && this.undefendedPairs().length === 0;
  }

  canThrowInBy(playerIndex) {
    // any active non-defender can throw in if rules allow
    if (playerIndex === this.defenderIndex) return false;
    const p = this.players[playerIndex];
    if (!p || p.out) return false;
    return true;
  }

  isAttackerTurn(playerIndex) {
    // primary attacker or others can throw in; we model throw-in as same action
    return this.canThrowInBy(playerIndex);
  }

  syncSaidPass() {
    for (const p of this.players) p.saidPass = false;
  }

  // ---- Actions ----

  playAttack(playerId, cardIdToPlay) {
    this.ensurePlaying();
    const pIdx = this.getPlayerIndex(playerId);
    if (pIdx < 0) return { ok: false, error: 'Игрок не найден.' };
    if (pIdx === this.defenderIndex) return { ok: false, error: 'Защищающийся не может подкидывать.' };
    const player = this.players[pIdx];
    if (player.out) return { ok: false, error: 'Вы уже вышли из игры.' };

    const card = player.cards.find(c => c.id === cardIdToPlay);
    if (!card) return { ok: false, error: 'У вас нет такой карты.' };

    // first attack of round must be by current attacker
    if (this.table.length === 0 && pIdx !== this.attackerIndex) {
      return { ok: false, error: 'Первый ход делает атакующий.' };
    }

    // limit: cannot place more attack cards than defender has cards total available to defend
    const attackCount = this.table.length;
    if (attackCount >= this.maxAttacksThisRound) {
      return { ok: false, error: 'Нельзя подкинуть больше карт.' };
    }
    // defender must have enough cards to cover this new one too
    const undefended = this.undefendedPairs().length;
    const defenderCards = this.currentDefender().cards.length;
    // new attack would add 1 more undefended; defender must be able to defend all undefended including this
    if (undefended + 1 > defenderCards) {
      return { ok: false, error: 'У защищающегося не хватит карт для защиты.' };
    }

    // rank rule: if table not empty, rank must match one on table
    if (this.table.length > 0) {
      const ranks = this.tableRanks();
      if (!ranks.has(card.rank)) {
        return { ok: false, error: 'Можно подкинуть только карту ранга, который уже есть на столе.' };
      }
    }

    // perform
    player.cards = player.cards.filter(c => c.id !== card.id);
    this.table.push({ attack: card, defend: null });
    player.saidPass = false;
    // reset passes of other attackers because new card appeared
    for (const p of this.players) {
      if (p.id !== player.id && this.getPlayerIndex(p.id) !== this.defenderIndex) p.saidPass = false;
    }
    // when first card played, cap max attacks to defender hand size at round start (already set) but also never above 6
    this.log.push({ type: 'attack', playerId, card: card.id });
    this.lastAction = { type: 'attack', playerId, cardId: card.id };
    this.checkWinConditions();
    return { ok: true };
  }

  playDefend(playerId, attackCardId, defendCardId) {
    this.ensurePlaying();
    const pIdx = this.getPlayerIndex(playerId);
    if (pIdx < 0) return { ok: false, error: 'Игрок не найден.' };
    if (pIdx !== this.defenderIndex) return { ok: false, error: 'Сейчас защищаетесь не вы.' };
    const player = this.players[pIdx];
    const defendCard = player.cards.find(c => c.id === defendCardId);
    if (!defendCard) return { ok: false, error: 'У вас нет такой карты.' };
    const pair = this.table.find(p => p.attack.id === attackCardId && !p.defend);
    if (!pair) return { ok: false, error: 'Эту карту не нужно или нельзя покрыть.' };
    if (!canBeat(pair.attack, defendCard, this.trumpSuit)) {
      return { ok: false, error: 'Эта карта не бьёт атакующую.' };
    }
    // perform
    player.cards = player.cards.filter(c => c.id !== defendCard.id);
    pair.defend = defendCard;
    this.log.push({ type: 'defend', playerId, attack: attackCardId, defend: defendCard.id });
    this.lastAction = { type: 'defend', playerId, attackCardId, defendCardId };
    this.checkWinConditions();
    return { ok: true };
  }

  playTransfer(playerId, cardIdToPlay) {
    this.ensurePlaying();
    if (this.mode !== 'perevodnoy') return { ok: false, error: 'Перевод недоступен в этом режиме.' };
    const pIdx = this.getPlayerIndex(playerId);
    if (pIdx < 0) return { ok: false, error: 'Игрок не найден.' };
    if (pIdx !== this.defenderIndex) return { ok: false, error: 'Перевести может только защищающийся.' };
    const player = this.players[pIdx];
    const card = player.cards.find(c => c.id === cardIdToPlay);
    if (!card) return { ok: false, error: 'У вас нет такой карты.' };
    if (this.table.length === 0) return { ok: false, error: 'Нечего переводить.' };
    // cannot transfer if any card already defended
    if (this.table.some(p => p.defend)) return { ok: false, error: 'Нельзя переводить после начала защиты.' };
    // all attack cards on table must be same rank as the transfer card? In classic perevodnoy,
    // you can transfer by placing a card of same rank as the attacking card(s). All table cards must share rank compatibility.
    // Simpler and correct: card rank must match ranks on table (all attacks have same rank or ranks present)
    const ranks = this.tableRanks();
    if (!ranks.has(card.rank)) {
      // Also allow if table has single rank and we play same rank - covered by ranks.has
      return { ok: false, error: 'Для перевода нужна карта того же достоинства.' };
    }
    // target is next active player after defender
    const targetIndex = this.nextActiveIndex(this.defenderIndex, { skip: this.attackerIndex });
    if (targetIndex === this.attackerIndex || targetIndex === this.defenderIndex) {
      // in 2 player game transfer bounces back - allowed in some variants but handle carefully
      // For 2 players: transfer means the other player becomes defender of both cards; but there is no other player.
      // Common rule: in 2p transfer is allowed and roles swap.
    }
    const target = this.players[targetIndex];
    // target must be able to accept: attackCount+1 <= target.cards.length and <= 6
    const newAttackCount = this.table.length + 1;
    if (newAttackCount > 6) return { ok: false, error: 'Нельзя перевести: слишком много карт.' };
    if (newAttackCount > target.cards.length) return { ok: false, error: 'У следующего игрока не хватает карт для защиты.' };

    // perform transfer
    player.cards = player.cards.filter(c => c.id !== card.id);
    this.table.push({ attack: card, defend: null });
    this.log.push({ type: 'transfer', playerId, card: card.id, toPlayerId: target.id });
    this.lastAction = { type: 'transfer', playerId, cardId: card.id, toPlayerId: target.id };

    // defender becomes the one who transferred in terms of attack contribution; new defender is target
    // attacker remains the original attacker (the one who initiated the attack wave) in classic rules,
    // but practically the player before new defender is the attacker.
    this.attackerIndex = pIdx;
    this.defenderIndex = targetIndex;
    this.roundStartDefenderCards = target.cards.length;
    this.maxAttacksThisRound = Math.min(6, target.cards.length);
    this.syncSaidPass();
    this.checkWinConditions();
    return { ok: true, transferred: true };
  }

  takeCards(playerId) {
    this.ensurePlaying();
    const pIdx = this.getPlayerIndex(playerId);
    if (pIdx < 0) return { ok: false, error: 'Игрок не найден.' };
    if (pIdx !== this.defenderIndex) return { ok: false, error: 'Брать карты может только защищающийся.' };
    if (this.table.length === 0) return { ok: false, error: 'На столе нет карт.' };
    // defender takes all table cards
    const defender = this.players[pIdx];
    for (const pair of this.table) {
      if (pair.attack) defender.cards.push(pair.attack);
      if (pair.defend) defender.cards.push(pair.defend);
    }
    defender.cards = sortHand(defender.cards, this.trumpSuit);
    this.table = [];
    this.log.push({ type: 'take', playerId });
    this.lastAction = { type: 'take', playerId };

    // After take: attackers draw, defender draws, defender skips attack turn (next attacker is after defender)
    this.refillHandsAfterRound({ defenderTook: true });
    this.clearOutPlayers();
    if (this.checkGameEnd()) return { ok: true };

    // next attacker is player after defender
    const nextAttacker = this.nextActiveIndex(this.defenderIndex);
    this.attackerIndex = nextAttacker;
    this.defenderIndex = this.nextActiveIndex(this.attackerIndex);
    this.roundStartDefenderCards = this.players[this.defenderIndex]?.cards.length || 0;
    this.maxAttacksThisRound = Math.min(6, this.roundStartDefenderCards);
    this.syncSaidPass();
    return { ok: true };
  }

  passTurn(playerId) {
    // attacker (or thrower) says "pass"/"bito" - meaning they don't want to throw more
    this.ensurePlaying();
    const pIdx = this.getPlayerIndex(playerId);
    if (pIdx < 0) return { ok: false, error: 'Игрок не найден.' };
    if (pIdx === this.defenderIndex) return { ok: false, error: 'Защищающийся не может пасовать здесь.' };
    if (this.table.length === 0) return { ok: false, error: 'Нечего завершать.' };

    // if there are undefended cards, attackers can't force bito
    if (!this.allDefended()) return { ok: false, error: 'Сначала должны быть отбиты все карты.' };

    this.players[pIdx].saidPass = true;
    this.log.push({ type: 'pass', playerId });
    this.lastAction = { type: 'pass', playerId };

    // if all attackers passed, round ends successfully
    if (this.allAttackersPassed()) {
      return this.endRoundSuccess();
    }
    return { ok: true, waitingForOthers: true };
  }

  allAttackersPassed() {
    for (let i = 0; i < this.players.length; i++) {
      if (i === this.defenderIndex) continue;
      const p = this.players[i];
      if (p.out) continue;
      // only players who can throw in matter; but keep simple: all non-defender active players must pass
      if (!p.saidPass) return false;
    }
    return true;
  }

  // Defender can also say "take"? No, take is explicit. Defender can do nothing.
  // When all defended and all attackers passed -> discard.

  endRoundSuccess() {
    // move table to discard
    for (const pair of this.table) {
      if (pair.attack) this.discardPile.push(pair.attack);
      if (pair.defend) this.discardPile.push(pair.defend);
    }
    this.table = [];
    this.log.push({ type: 'round_success' });
    this.lastAction = { type: 'round_success' };

    const prevDefender = this.defenderIndex;
    this.refillHandsAfterRound({ defenderTook: false });
    this.clearOutPlayers();
    if (this.checkGameEnd()) return { ok: true };

    // defender becomes next attacker
    // but if defender is out (emptied hand), next active after them attacks
    let nextAttacker = prevDefender;
    if (this.players[nextAttacker].out) nextAttacker = this.nextActiveIndex(prevDefender);
    this.attackerIndex = nextAttacker;
    this.defenderIndex = this.nextActiveIndex(this.attackerIndex);
    this.roundStartDefenderCards = this.players[this.defenderIndex]?.cards.length || 0;
    this.maxAttacksThisRound = Math.min(6, this.roundStartDefenderCards);
    this.syncSaidPass();
    return { ok: true };
  }

  refillHandsAfterRound({ defenderTook }) {
    // draw order: attacker first, then other attackers in turn order, defender last
    const order = [];
    const n = this.players.length;
    // start from attackerIndex, go around, include everyone except defender, then defender
    for (let step = 0; step < n; step++) {
      const idx = (this.attackerIndex + step) % n;
      if (idx === this.defenderIndex) continue;
      if (!order.includes(idx)) order.push(idx);
    }
    if (!order.includes(this.defenderIndex)) order.push(this.defenderIndex);

    for (const idx of order) {
      const p = this.players[idx];
      while (p.cards.length < 6 && this.deck.length > 0) {
        // draw from end; trump card is at index 0 so it will be last
        p.cards.push(this.deck.pop());
      }
      p.cards = sortHand(p.cards, this.trumpSuit);
    }
  }

  clearOutPlayers() {
    // players with no cards and deck empty are out
    if (this.deck.length > 0) return;
    for (const p of this.players) {
      if (!p.out && p.cards.length === 0) {
        p.out = true;
        if (!this.winnerIds.includes(p.id)) this.winnerIds.push(p.id);
      }
    }
  }

  checkWinConditions() {
    // during play (e.g. defender defended with last cards) we don't end until round resolves,
    // but we can mark outs when deck empty.
    if (this.deck.length === 0) this.clearOutPlayers();
  }

  checkGameEnd() {
    const active = this.players.filter(p => !p.out);
    if (active.length <= 1) {
      this.phase = 'finished';
      this.finished = true;
      if (active.length === 1) {
        this.loserId = active[0].id;
        // loser is not in winnerIds
      } else {
        // everyone out (draw) - last round cleared everyone
        this.loserId = null;
      }
      // make sure winners list contains everyone who isn't loser
      for (const p of this.players) {
        if (p.id !== this.loserId && !this.winnerIds.includes(p.id)) this.winnerIds.push(p.id);
      }
      return true;
    }
    // also if deck empty and some players already out, game continues among active
    return false;
  }

  ensurePlaying() {
    if (this.phase !== 'playing' || this.finished) throw new Error('Игра не активна.');
  }

  // ---- Views / serialization ----

  getPublicState() {
    return {
      mode: this.mode,
      deckSize: this.deckSize,
      phase: this.phase,
      trumpCard: this.trumpCard,
      trumpSuit: this.trumpSuit,
      deckCount: this.deck.length,
      discardCount: this.discardPile.length,
      table: this.table.map(pair => ({
        attack: pair.attack,
        defend: pair.defend,
      })),
      attackerIndex: this.attackerIndex,
      defenderIndex: this.defenderIndex,
      attackerId: this.players[this.attackerIndex]?.id || null,
      defenderId: this.players[this.defenderIndex]?.id || null,
      players: this.players.map(p => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar || '',
        avatarFrame: p.avatarFrame || 'default',
        cardsCount: p.cards.length,
        out: p.out,
        saidPass: p.saidPass,
      })),
      winnerIds: this.winnerIds,
      loserId: this.loserId,
      maxAttacksThisRound: this.maxAttacksThisRound,
      canPass: this.table.length > 0 && this.allDefended(),
      lastAction: this.lastAction,
    };
  }

  getStateForPlayer(playerId) {
    const pub = this.getPublicState();
    const me = this.playerById(playerId);
    return {
      ...pub,
      myCards: me ? sortHand(me.cards, this.trumpSuit) : [],
      myId: playerId,
    };
  }

  // Helpers for UI: which cards can defender use on an attack
  legalDefensesFor(playerId, attackCardId) {
    const pIdx = this.getPlayerIndex(playerId);
    if (pIdx !== this.defenderIndex) return [];
    const pair = this.table.find(p => p.attack.id === attackCardId && !p.defend);
    if (!pair) return [];
    const player = this.players[pIdx];
    return player.cards.filter(c => canBeat(pair.attack, c, this.trumpSuit)).map(c => c.id);
  }

  legalAttacksFor(playerId) {
    const pIdx = this.getPlayerIndex(playerId);
    if (pIdx < 0 || pIdx === this.defenderIndex) return [];
    const player = this.players[pIdx];
    if (player.out) return [];
    if (this.table.length === 0) {
      if (pIdx !== this.attackerIndex) return [];
      return player.cards.map(c => c.id);
    }
    const ranks = this.tableRanks();
    const attackCount = this.table.length;
    if (attackCount >= this.maxAttacksThisRound) return [];
    const undefended = this.undefendedPairs().length;
    const defenderCards = this.currentDefender().cards.length;
    if (undefended + 1 > defenderCards) return [];
    return player.cards.filter(c => ranks.has(c.rank)).map(c => c.id);
  }

  legalTransfersFor(playerId) {
    if (this.mode !== 'perevodnoy') return [];
    const pIdx = this.getPlayerIndex(playerId);
    if (pIdx !== this.defenderIndex) return [];
    if (this.table.length === 0) return [];
    if (this.table.some(p => p.defend)) return [];
    const ranks = this.tableRanks();
    const targetIndex = this.nextActiveIndex(this.defenderIndex, { skip: this.attackerIndex });
    const target = this.players[targetIndex];
    const newAttackCount = this.table.length + 1;
    if (newAttackCount > 6 || newAttackCount > target.cards.length) return [];
    const player = this.players[pIdx];
    return player.cards.filter(c => ranks.has(c.rank)).map(c => c.id);
  }
}

module.exports = { DurakGame, canBeat, sortHand, buildDeck, SUITS, SUIT_SYMBOLS, rankLabel };
