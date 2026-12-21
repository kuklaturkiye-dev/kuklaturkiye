/* King (Turkish trick-taking card game) rules engine.
   Standard 20 hands: each player chooses 2 trump (koz) games and 3 penalty (ceza) games;
   each of the 6 penalty games is played at most twice.
   House rules: in penalty games a player void in the led suit must discard a penalty card if held;
   in trump games a player void in the led suit must trump, and must beat the highest trump on the
   table when able (also when following a trump lead). */
(function (root) {
  "use strict";

  var SUITS = ["S", "H", "D", "C"];
  var SUIT_SYMBOL = { S: "♠", H: "♥", D: "♦", C: "♣" };
  var SUIT_NAME = { S: "Maça", H: "Kupa", D: "Karo", C: "Sinek" };
  var CEZA = ["el", "kupa", "erkek", "kiz", "rifki", "soniki"];
  var GAME_NAME = { el: "El Almaz", kupa: "Kupa Almaz", erkek: "Erkek Almaz", kiz: "Kız Almaz", rifki: "Rıfkı", soniki: "Son İki", koz: "Koz", king: "King" };
  var KING_NEED = 11;   // house rule: whoever says "King" picks trumps and must take at least 11 tricks
  function trumpGame(t) { return t === "koz" || t === "king"; }
  var GAME_HINT = {
    el: "Aldığınız her el −50",
    kupa: "Aldığınız her kupa −30",
    erkek: "Aldığınız her papaz ve vale −60",
    kiz: "Aldığınız her kız −100",
    rifki: "Kupa papazını (rıfkı) alan −320",
    soniki: "Son iki elin her biri −180",
    koz: "Aldığınız her el +50"
  };
  var HANDS_TOTAL = 20;
  var NO_KOZ_HANDS = 4; // house rule: no trump game in the first 4 hands

  function suit(c) { return c[0]; }
  function rank(c) { return +c.slice(1); }
  function rankLabel(r) { return r === 14 ? "A" : r === 13 ? "K" : r === 12 ? "Q" : r === 11 ? "J" : String(r); }

  function newDeck() {
    var d = [];
    SUITS.forEach(function (s) { for (var r = 2; r <= 14; r++) d.push(s + r); });
    return d;
  }

  function shuffle(arr, rnd) {
    rnd = rnd || Math.random;
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function sortHand(h) {
    var order = { S: 0, H: 1, C: 2, D: 3 };
    return h.slice().sort(function (a, b) {
      return order[suit(a)] - order[suit(b)] || rank(a) - rank(b);
    });
  }

  function newGame() {
    return {
      handIndex: -1,
      quotas: [0, 1, 2, 3].map(function () { return { koz: 2, ceza: 3 }; }),
      cezaCount: { el: 0, kupa: 0, erkek: 0, kiz: 0, rifki: 0, soniki: 0 },
      results: [],
      totals: [0, 0, 0, 0],
      hand: null,
      over: false
    };
  }

  function startHand(g, rnd) {
    g.handIndex += 1;
    var deck = shuffle(newDeck(), rnd);
    var hands = [0, 1, 2, 3].map(function (i) { return sortHand(deck.slice(i * 13, i * 13 + 13)); });
    // house rule: whoever holds the 2 of diamonds in the first deal chooses first; the turn then goes round
    if (g.handIndex === 0) {
      g.firstChooser = 0;
      for (var i = 0; i < 4; i++) if (hands[i].indexOf("D2") >= 0) g.firstChooser = i;
    } else if (g.firstChooser === undefined) g.firstChooser = 0;   // a game saved before this rule keeps its old order
    var chooser = (g.firstChooser + g.handIndex) % 4;
    g.hand = {
      chooser: chooser,
      game: null,
      hands: hands,
      trick: [],
      leader: chooser,
      turn: chooser,
      taken: [[], [], [], []],
      tricksWon: [0, 0, 0, 0],
      trickNo: 0,
      lastTwo: [],
      voids: [{}, {}, {}, {}],
      heartsBroken: false,
      trumpBroken: false,
      lastTrick: null,
      done: false,
      scores: null
    };
    return g;
  }

  function availableGames(g, seat) {
    var q = g.quotas[seat], out = [];
    if (q.ceza > 0) CEZA.forEach(function (t) { if (g.cezaCount[t] < 2) out.push({ type: t }); });
    if (q.koz > 0 && g.handIndex >= NO_KOZ_HANDS) SUITS.forEach(function (s) { out.push({ type: "koz", trump: s }); });
    return out;
  }

  /* House rule for Rıfkı: if a player's only heart is the ace or the king, the cards are dealt again
     and the game is chosen anew. */
  function rifkiBadSeat(hands) {
    for (var i = 0; i < 4; i++) {
      var hearts = hands[i].filter(function (c) { return suit(c) === "H"; });
      if (hearts.length === 1 && (hearts[0] === "H13" || hearts[0] === "H14")) return { seat: i, card: hearts[0] };
    }
    return null;
  }

  function chooseGame(g, seat, game, rnd) {
    var h = g.hand;
    if (!h || h.game) throw new Error("Şu an oyun seçilmiyor.");
    if (game.type === "king") {
      // "King": any player may declare it while the game is being chosen, whoever's turn it is to choose.
      // It uses no quota, the declarer leads, and it decides the whole game in this hand.
      if (SUITS.indexOf(game.trump) < 0) throw new Error("King için koz seçin.");
      h.game = { type: "king", trump: game.trump, by: seat };
      h.leader = seat; h.turn = seat;
      return g;
    }
    if (seat !== h.chooser) throw new Error("Oyunu seçme sırası sizde değil.");
    var ok = availableGames(g, seat).some(function (a) { return a.type === game.type && (a.type !== "koz" || a.trump === game.trump); });
    if (!ok) throw new Error("Bu oyun seçilemez.");
    h.game = game.type === "koz" ? { type: "koz", trump: game.trump } : { type: game.type };
    if (game.type === "koz") g.quotas[seat].koz -= 1;
    else { g.quotas[seat].ceza -= 1; g.cezaCount[game.type] += 1; }
    if (game.type === "rifki") {
      // a lone A♥ or K♥: the choice is cancelled (the chooser keeps the right), the cards are dealt
      // again, and the same player chooses a game anew
      var bad = rifkiBadSeat(h.hands);
      if (bad) {
        h.game = null;
        g.quotas[seat].ceza += 1; g.cezaCount.rifki -= 1;
        h.redeal = { count: (h.redeal ? h.redeal.count : 0) + 1, seat: bad.seat, card: bad.card };
        var deck = shuffle(newDeck(), rnd);
        h.hands = [0, 1, 2, 3].map(function (i) { return sortHand(deck.slice(i * 13, i * 13 + 13)); });
      }
    }
    return g;
  }

  function isPenaltyCard(type, c) {
    var s = suit(c), r = rank(c);
    if (type === "kupa") return s === "H";
    if (type === "erkek") return r === 11 || r === 13;
    if (type === "kiz") return r === 12;
    if (type === "rifki") return c === "H13";
    return false;
  }

  function highestTrump(trick, trump) {
    var m = 0;
    trick.forEach(function (p) { if (suit(p.card) === trump) m = Math.max(m, rank(p.card)); });
    return m;
  }

  function legalCards(g, seat) {
    var h = g.hand;
    if (!h || !h.game || h.done || h.turn !== seat) return [];
    var hand = h.hands[seat], type = h.game.type, trump = h.game.trump;
    if (h.trick.length === 0) {
      if (trumpGame(type) && !h.trumpBroken) {
        var nonTrump = hand.filter(function (c) { return suit(c) !== trump; });
        if (nonTrump.length) return nonTrump;
      }
      if ((type === "kupa" || type === "rifki") && !h.heartsBroken) {
        var nonHeart = hand.filter(function (c) { return suit(c) !== "H"; });
        if (nonHeart.length) return nonHeart;
      }
      return hand.slice();
    }
    var led = suit(h.trick[0].card);
    var follow = hand.filter(function (c) { return suit(c) === led; });
    if (follow.length) {
      if (trumpGame(type)) {
        // house rule: in trump games you must beat the trick when you can ("geçmek mecburi").
        // Once a trump has been played on a non-trump lead, a led-suit card cannot win, so any is fine.
        var trumped = led !== trump && highestTrump(h.trick, trump) > 0;
        if (!trumped) {
          var top = 0;
          h.trick.forEach(function (p) { if (suit(p.card) === led) top = Math.max(top, rank(p.card)); });
          var higher = follow.filter(function (c) { return rank(c) > top; });
          if (higher.length) return higher;
        }
      }
      // house rule (Erkek Almaz): once the ace or the queen of the led suit is on the trick, a player
      // holding a king or jack of that suit that would be beaten (eaten) there must play it.
      // A king under a queen is not forced: it would win the trick.
      if (type === "erkek" && h.trick.some(function (p) { return p.card === led + "14" || p.card === led + "12"; })) {
        var topLed = 0;
        h.trick.forEach(function (p) { if (suit(p.card) === led) topLed = Math.max(topLed, rank(p.card)); });
        var men = follow.filter(function (c) { return (rank(c) === 11 || rank(c) === 13) && rank(c) < topLed; });
        if (men.length) return men;
      }
      return follow;
    }
    if (trumpGame(type)) {
      var trumps = hand.filter(function (c) { return suit(c) === trump; });
      if (trumps.length) {
        var topT = highestTrump(h.trick, trump);
        var over = trumps.filter(function (c) { return rank(c) > topT; });
        return over.length ? over : trumps;
      }
      return hand.slice();
    }
    var pen = hand.filter(function (c) { return isPenaltyCard(type, c); });
    if (pen.length) return pen;
    // Rıfkı: with no K♥ in hand, a player void in the led suit must still discard a heart
    if (type === "rifki") {
      var hearts = hand.filter(function (c) { return suit(c) === "H"; });
      if (hearts.length) return hearts;
    }
    return hand.slice();
  }

  function trickWinner(trick, game) {
    var led = suit(trick[0].card);
    var best = trick[0];
    trick.forEach(function (p) {
      var c = p.card, b = best.card;
      if (trumpGame(game.type)) {
        var ct = suit(c) === game.trump, bt = suit(b) === game.trump;
        if (ct && !bt) { best = p; return; }
        if (ct && bt && rank(c) > rank(b)) { best = p; return; }
        if (!ct && !bt && suit(c) === led && rank(c) > rank(b)) { best = p; return; }
      } else if (suit(c) === led && rank(c) > rank(b)) best = p;
    });
    return best.seat;
  }

  function playCard(g, seat, card) {
    var h = g.hand;
    if (h.trick.length >= 4) throw new Error("El toplanıyor, bekleyin.");
    if (legalCards(g, seat).indexOf(card) < 0) throw new Error("Bu kart oynanamaz.");
    h.hands[seat] = h.hands[seat].filter(function (c) { return c !== card; });
    if (h.trick.length && suit(card) !== suit(h.trick[0].card)) {   // everyone saw this player is out of the led suit
      if (!h.voids) h.voids = [{}, {}, {}, {}];
      h.voids[seat][suit(h.trick[0].card)] = true;
    }
    h.trick.push({ seat: seat, card: card });
    if (suit(card) === "H") h.heartsBroken = true;
    if (trumpGame(h.game.type) && suit(card) === h.game.trump) h.trumpBroken = true;
    h.turn = h.trick.length < 4 ? (seat + 1) % 4 : -1;
    return g;
  }

  function penaltyLeft(g) {
    var h = g.hand, type = h.game.type, all = [];
    h.taken.forEach(function (t) { all = all.concat(t); });
    if (type === "kupa") return 13 - all.filter(function (c) { return suit(c) === "H"; }).length;
    if (type === "erkek") return 8 - all.filter(function (c) { return rank(c) === 11 || rank(c) === 13; }).length;
    if (type === "kiz") return 4 - all.filter(function (c) { return rank(c) === 12; }).length;
    if (type === "rifki") return all.indexOf("H13") >= 0 ? 0 : 1;
    return 13 - h.trickNo;
  }

  function scoreHand(g) {
    var h = g.hand, type = h.game.type;
    return [0, 1, 2, 3].map(function (s) {
      var t = h.taken[s];
      if (type === "koz") return 50 * h.tricksWon[s];
      if (type === "king") return 0;
      if (type === "el") return -50 * h.tricksWon[s];
      if (type === "kupa") return -30 * t.filter(function (c) { return suit(c) === "H"; }).length;
      if (type === "erkek") return -60 * t.filter(function (c) { return rank(c) === 11 || rank(c) === 13; }).length;
      if (type === "kiz") return -100 * t.filter(function (c) { return rank(c) === 12; }).length;
      if (type === "rifki") return t.indexOf("H13") >= 0 ? -320 : 0;
      if (type === "soniki") return -180 * h.lastTwo.filter(function (w) { return w === s; }).length;
      return 0;
    });
  }

  /* Collect a full trick. Returns the winner's seat. Ends the hand when no penalty is left. */
  function collectTrick(g) {
    var h = g.hand;
    if (h.trick.length !== 4) throw new Error("El tamamlanmadı.");
    var w = trickWinner(h.trick, h.game);
    h.trick.forEach(function (p) { h.taken[w].push(p.card); });
    h.tricksWon[w] += 1;
    h.trickNo += 1;
    if (h.trickNo >= 12) h.lastTwo.push(w);
    h.lastTrick = { cards: h.trick, winner: w };
    h.trick = [];
    h.leader = w;
    h.turn = w;
    if (h.game.type === "king") {
      var by = h.game.by, mine = h.tricksWon[by], theirs = h.trickNo - mine;
      if (mine >= KING_NEED || theirs > 13 - KING_NEED) {
        // decided: the declarer has 11, or the others have taken 3 and 11 is out of reach
        h.done = true; h.turn = -1;
        h.scores = [0, 0, 0, 0];
        g.king = { by: by, trump: h.game.trump, success: mine >= KING_NEED, tricks: mine, others: theirs, hand: g.handIndex };
        g.results.push({ index: g.handIndex, chooser: h.chooser, game: h.game, scores: h.scores.slice(), king: g.king });
        g.over = true;
      }
      return w;
    }
    if (h.trickNo >= 13 || penaltyLeft(g) <= 0) {
      h.done = true;
      h.turn = -1;
      h.scores = scoreHand(g);
      for (var i = 0; i < 4; i++) g.totals[i] += h.scores[i];
      g.results.push({ index: g.handIndex, chooser: h.chooser, game: h.game, scores: h.scores.slice() });
      if (g.handIndex >= HANDS_TOTAL - 1) g.over = true;
    }
    return w;
  }

  function gameLabel(game) {
    if (!game) return "";
    if (game.type === "king") return "👑 King · " + SUIT_NAME[game.trump] + " " + SUIT_SYMBOL[game.trump];
    return game.type === "koz" ? "Koz · " + SUIT_NAME[game.trump] + " " + SUIT_SYMBOL[game.trump] : GAME_NAME[game.type];
  }

  /* ---------- simple bot ---------- */
  function wouldWin(g, seat, card) {
    var h = g.hand;
    var t = h.trick.concat([{ seat: seat, card: card }]);
    return trickWinner(t, h.game) === seat;
  }

  function botPlayBasic(g, seat) {
    var h = g.hand, legal = legalCards(g, seat), type = h.game.type;
    if (!legal.length) return null;
    var byRank = function (a, b) { return rank(a) - rank(b); };
    var winning = legal.filter(function (c) { return wouldWin(g, seat, c); }).sort(byRank);
    var losing = legal.filter(function (c) { return !wouldWin(g, seat, c); }).sort(byRank);
    if (trumpGame(type)) {
      if (h.trick.length === 3 && winning.length) return winning[0];
      if (h.trick.length === 0) return legal.slice().sort(byRank)[legal.length - 1];
      if (winning.length && rank(winning[winning.length - 1]) >= 12) return winning[winning.length - 1];
      return losing.length ? losing[0] : winning[0];
    }
    // penalty games: dump dangerous cards safely, otherwise avoid winning
    var danger = function (c) { return isPenaltyCard(type, c) ? 100 : 0; };
    if (losing.length) {
      losing.sort(function (a, b) { return (danger(b) + rank(b)) - (danger(a) + rank(a)); });
      return losing[0];
    }
    // every legal card takes the trick: last to play sheds its highest safe card, others play low
    var safe = winning.filter(function (c) { return !isPenaltyCard(type, c); });
    if (h.trick.length === 3 && safe.length) return safe[safe.length - 1];
    winning.sort(function (a, b) { return (danger(a) + rank(a)) - (danger(b) + rank(b)); });
    return winning[0];
  }

  function botChooseBasic(g, seat) {
    var h = g.hand, hand = h.hands[seat], avail = availableGames(g, seat);
    var bestKoz = null, bestScore = -1;
    avail.filter(function (a) { return a.type === "koz"; }).forEach(function (a) {
      var cards = hand.filter(function (c) { return suit(c) === a.trump; });
      var sc = cards.length * 2 + cards.filter(function (c) { return rank(c) >= 12; }).length * 3;
      if (sc > bestScore) { bestScore = sc; bestKoz = a; }
    });
    var cezaOpts = avail.filter(function (a) { return a.type !== "koz"; });
    var quota = g.quotas[seat];
    var handsLeftForMe = Math.ceil((HANDS_TOTAL - Math.max(g.handIndex, NO_KOZ_HANDS)) / 4);
    var mustKoz = quota.koz > 0 && (quota.ceza === 0 || quota.koz >= handsLeftForMe);
    if (bestKoz && (mustKoz || bestScore >= 16)) return bestKoz;
    if (!cezaOpts.length) return bestKoz;
    var risk = function (t) {
      var high = hand.filter(function (c) { return rank(c) >= 11; }).length;
      if (t === "kupa") return hand.filter(function (c) { return suit(c) === "H" && rank(c) >= 10; }).length * 3;
      if (t === "erkek") return hand.filter(function (c) { return rank(c) === 11 || rank(c) === 13; }).length * 3;
      if (t === "kiz") return hand.filter(function (c) { return rank(c) === 12; }).length * 4;
      if (t === "rifki") return hand.indexOf("H13") >= 0 ? 8 : hand.indexOf("H14") >= 0 ? 3 : 0;
      if (t === "soniki") return high + 1;
      return high * 2;
    };
    cezaOpts.sort(function (a, b) { return risk(a.type) - risk(b.type); });
    return cezaOpts[0];
  }

  /* ---------- stronger bot ----------
     It looks only at what a real player can know: its own cards, the cards already played and who has
     shown to be out of a suit. For each card it could play it imagines many possible deals of the hidden
     cards, plays each one out to the end with the simple bot, and picks the card that does best on average. */
  var PLAY_SAMPLES = 40, CHOOSE_SAMPLES = 24;
  function cloneHand(h) {
    return {
      chooser: h.chooser, game: h.game, hands: h.hands.map(function (x) { return x.slice(); }),
      trick: h.trick.map(function (p) { return { seat: p.seat, card: p.card }; }), leader: h.leader, turn: h.turn,
      taken: h.taken.map(function (x) { return x.slice(); }), tricksWon: h.tricksWon.slice(), trickNo: h.trickNo,
      lastTwo: h.lastTwo.slice(), voids: [{}, {}, {}, {}], heartsBroken: h.heartsBroken, trumpBroken: h.trumpBroken,
      lastTrick: null, done: false, scores: null
    };
  }
  function simGame(g, h) {
    return { handIndex: g.handIndex, quotas: g.quotas, cezaCount: g.cezaCount, results: [], totals: [0, 0, 0, 0], hand: h, over: false, firstChooser: g.firstChooser };
  }
  // deal the cards I cannot see to the other players, keeping their hand sizes and known empty suits
  function sampleHands(g, seat, rnd) {
    var h = g.hand, seen = {};
    h.hands[seat].forEach(function (c) { seen[c] = 1; });
    h.taken.forEach(function (t) { t.forEach(function (c) { seen[c] = 1; }); });
    h.trick.forEach(function (p) { seen[p.card] = 1; });
    var unknown = newDeck().filter(function (c) { return !seen[c]; });
    var voids = h.voids || [{}, {}, {}, {}];
    for (var attempt = 0; attempt < 30; attempt++) {
      var pool = shuffle(unknown, rnd), hands = [[], [], [], []], ok = true;
      hands[seat] = h.hands[seat].slice();
      // hardest seats first: those with the most empty suits
      var others = [0, 1, 2, 3].filter(function (s) { return s !== seat; })
        .sort(function (a, b) { return Object.keys(voids[b]).length - Object.keys(voids[a]).length; });
      for (var k = 0; k < others.length && ok; k++) {
        var s = others[k], need = h.hands[s].length;
        for (var i = 0; i < pool.length && hands[s].length < need; i++) {
          if (!voids[s][suit(pool[i])]) { hands[s].push(pool[i]); pool.splice(i, 1); i--; }
        }
        if (hands[s].length < need) ok = false;
      }
      if (ok) return hands;
    }
    // could not honour every known empty suit: deal plainly
    var p2 = shuffle(unknown, rnd), out = [[], [], [], []];
    out[seat] = h.hands[seat].slice();
    [0, 1, 2, 3].forEach(function (s) { if (s !== seat) out[s] = p2.splice(0, h.hands[s].length); });
    return out;
  }
  function rollout(sg) {
    var h = sg.hand, guard = 0;
    while (!h.done && guard++ < 80) {
      if (h.trick.length === 4) { collectTrick(sg); continue; }
      playCard(sg, h.turn, botPlayBasic(sg, h.turn));
    }
    if (h.trick.length === 4 && !h.done) collectTrick(sg);
  }
  function valueFor(sg, seat) {
    var h = sg.hand;
    if (h.game.type === "king") {
      var by = h.game.by, ok = sg.king ? sg.king.success : h.tricksWon[by] >= KING_NEED;
      var v = (ok ? 1000 : -1000) + 10 * h.tricksWon[by];
      return seat === by ? v : -v;
    }
    return (h.scores || scoreHand(sg))[seat];
  }
  function botPlay(g, seat, rnd) {
    rnd = rnd || Math.random;
    var legal = legalCards(g, seat);
    if (legal.length <= 1) return legal[0] || null;
    var sum = legal.map(function () { return 0; });
    for (var n = 0; n < PLAY_SAMPLES; n++) {
      var hands = sampleHands(g, seat, rnd);
      legal.forEach(function (card, i) {
        var h2 = cloneHand(g.hand); h2.hands = hands.map(function (x) { return x.slice(); });
        var sg = simGame(g, h2);
        playCard(sg, seat, card);
        rollout(sg);
        sum[i] += valueFor(sg, seat);
      });
    }
    var best = 0;
    for (var i = 1; i < legal.length; i++) if (sum[i] > sum[best] + 1e-9) best = i;
    return legal[best];
  }
  // what each game is worth to an average player, so koz (points won) and cezas (points lost) can be compared
  var FAIR = { koz: 650 / 4, el: -650 / 4, kupa: -390 / 4, erkek: -480 / 4, kiz: -400 / 4, rifki: -320 / 4, soniki: -360 / 4 };
  function botChoose(g, seat, rnd) {
    rnd = rnd || Math.random;
    var h = g.hand, avail = availableGames(g, seat);
    if (avail.length <= 1) return avail[0] || botChooseBasic(g, seat);
    var quota = g.quotas[seat];
    var handsLeftForMe = Math.ceil((HANDS_TOTAL - Math.max(g.handIndex, NO_KOZ_HANDS)) / 4);
    var mustKoz = quota.koz > 0 && g.handIndex >= NO_KOZ_HANDS && (quota.ceza === 0 || quota.koz >= handsLeftForMe);
    var mustCeza = quota.ceza > 0 && (quota.koz === 0 || quota.ceza >= handsLeftForMe);
    var opts = avail.filter(function (a) { return mustKoz ? a.type === "koz" : mustCeza ? a.type !== "koz" : true; });
    if (!opts.length) opts = avail;
    var bestOpt = null, bestVal = -Infinity;
    opts.forEach(function (a) {
      var tot = 0;
      for (var n = 0; n < CHOOSE_SAMPLES; n++) {
        var hands = sampleHands(g, seat, rnd);
        var h2 = cloneHand(h); h2.hands = hands;
        h2.game = a.type === "koz" ? { type: "koz", trump: a.trump } : { type: a.type };
        var sg = simGame(g, h2);
        rollout(sg);
        tot += valueFor(sg, seat);
      }
      var v = tot / CHOOSE_SAMPLES - FAIR[a.type];
      if (v > bestVal) { bestVal = v; bestOpt = a; }
    });
    return bestOpt;
  }

  var api = {
    SUITS: SUITS, SUIT_SYMBOL: SUIT_SYMBOL, SUIT_NAME: SUIT_NAME, CEZA: CEZA, GAME_NAME: GAME_NAME, GAME_HINT: GAME_HINT,
    HANDS_TOTAL: HANDS_TOTAL, NO_KOZ_HANDS: NO_KOZ_HANDS, KING_NEED: KING_NEED, trumpGame: trumpGame, suit: suit, rank: rank, rankLabel: rankLabel, newDeck: newDeck, shuffle: shuffle,
    newGame: newGame, startHand: startHand, availableGames: availableGames, chooseGame: chooseGame,
    legalCards: legalCards, playCard: playCard, collectTrick: collectTrick, trickWinner: trickWinner,
    isPenaltyCard: isPenaltyCard, rifkiBadSeat: rifkiBadSeat, scoreHand: scoreHand, gameLabel: gameLabel, botPlay: botPlay, botChoose: botChoose, botPlayBasic: botPlayBasic, botChooseBasic: botChooseBasic
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.KingEngine = api;
})(this);
