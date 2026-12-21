(function () {
  "use strict";
  var K = window.KingEngine;
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var LOCAL = params.has("yerel"); // in-browser test transport (BroadcastChannel)
  var PREFIX = "kuklaturkiye-king-";
  // developer testing only: ?sinyal=yerel uses a signalling server on this machine
  // more ways to find each other: several STUN servers plus PeerJS's free relay (TURN) on UDP and TCP
  var ICE = { iceServers: [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun2.l.google.com:19302"] },
    { urls: "stun:stun.cloudflare.com:3478" },
    { urls: ["turn:eu-0.turn.peerjs.com:3478", "turn:us-0.turn.peerjs.com:3478", "turn:eu-0.turn.peerjs.com:3478?transport=tcp"], username: "peerjs", credential: "peerjsp" }
  ], sdpSemantics: "unified-plan" };
  var PEER_OPTS = params.get("sinyal") === "yerel" ? { host: location.hostname, port: 9000, path: "/king", secure: false, debug: 0, config: ICE } : { debug: 0, config: ICE };
  // the signalling server can drop us for a moment (phone switching networks, server hiccup): quietly reconnect
  function keepSignalling(peer) {
    var iv = setInterval(function () {
      if (peer.destroyed) { clearInterval(iv); return; }
      if (peer.disconnected) { try { peer.reconnect(); } catch (e) { } }
    }, 4000);
  }
  var CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var code = (params.get("masa") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);

  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function randId(n, chars) { var s = ""; chars = chars || "abcdefghijklmnopqrstuvwxyz0123456789"; for (var i = 0; i < n; i++) s += chars[Math.floor(Math.random() * chars.length)]; return s; }
  var pid = (LOCAL ? null : store("king-pid")) || randId(12);
  if (!LOCAL) store("king-pid", pid);
  var myName = store("king-name") || "";

  /* ---------------- DOM helpers ---------------- */
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "text") e.textContent = attrs[k];
      else if (k === "cls") e.className = attrs[k];
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
  function show(id) { ["start", "lobby", "game"].forEach(function (s) { $(s).classList.toggle("hidden", s !== id); }); }
  var toastTimer;
  function toast(msg) { var t = $("toast"); t.textContent = msg; t.classList.remove("hidden"); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.add("hidden"); }, 3200); }
  function cardEl(c, extra) {
    var s = K.suit(c), r = K.rank(c), red = s === "H" || s === "D", sym = K.SUIT_SYMBOL[s], lab = K.rankLabel(r);
    var idx = function (cls) { return el("div", { cls: cls }, [lab, el("i", { text: sym })]); };
    var center = r >= 11 && r <= 13
      ? el("div", { cls: "court" }, [el("span", { cls: "crown", text: r === 13 ? "♚" : r === 12 ? "♛" : "♞" }), el("span", { cls: "cl", text: lab }), el("span", { cls: "cs", text: sym })])
      : el("div", { cls: "mid", text: sym });
    return el("div", { cls: "card" + (red ? " red" : "") + (extra ? " " + extra : ""), "data-card": c, "aria-label": K.SUIT_NAME[s] + " " + lab }, [idx("tl"), center, idx("br")]);
  }
  function fmt(n) { return (n > 0 ? "+" : "") + n; }
  function gameLabelEl(game) {
    if (!game) return el("span", { text: "" });
    if (game.type !== "koz" && game.type !== "king") return el("span", { text: K.GAME_NAME[game.type] });
    return el("span", {}, [(game.type === "king" ? "👑 King · " : "Koz · ") + K.SUIT_NAME[game.trump] + " ", el("span", { cls: game.trump === "H" || game.trump === "D" ? "suit-red" : "", text: K.SUIT_SYMBOL[game.trump] })]);
  }

  /* ---------------- transports ---------------- */
  // heartbeat: both ends ping every 3 s; a link silent for 12 s is treated as dead so the player
  // reconnects instead of sitting at a frozen table (only once the other end has shown it pings)
  var PING_MS = 3000, DEAD_MS = 12000;
  function wrapPeerConn(conn) {
    var h = { data: [], close: [] }, closed = false, lastRx = Date.now(), pings = false;
    conn.on("data", function (d) {
      lastRx = Date.now();
      if (d && d.t === "__ping") { pings = true; return; }
      h.data.forEach(function (f) { f(d); });
    });
    var iv = setInterval(function () {
      if (closed) { clearInterval(iv); return; }
      try { if (conn.open) conn.send({ t: "__ping" }); } catch (e) { }
      if (pings && Date.now() - lastRx > DEAD_MS) { try { conn.close(); } catch (e) { } fireClose(); }
    }, PING_MS);
    var fireClose = function () { if (closed) return; closed = true; clearInterval(iv); h.close.forEach(function (f) { f(); }); };
    conn.on("close", fireClose); conn.on("error", fireClose);
    try { conn.peerConnection && conn.peerConnection.addEventListener("iceconnectionstatechange", function () { if (conn.peerConnection.iceConnectionState === "failed") { try { conn.close(); } catch (e) { } fireClose(); } }); } catch (e) { }
    return { send: function (d) { try { conn.send(d); } catch (e) { } }, onData: function (f) { h.data.push(f); }, onClose: function (f) { h.close.push(f); }, close: function () { try { conn.close(); } catch (e) { } fireClose(); }, idle: function () { return Date.now() - lastRx; } };
  }

  function hostListen(onConn, onStatus) {
    if (LOCAL) {
      var ch = new BroadcastChannel("king-" + code), conns = {};
      ch.onmessage = function (e) {
        var m = e.data; if (!m || m.to !== "host") return;
        if (m.kind === "open") {
          var hd = { data: [], close: [] };
          conns[m.from] = hd;
          onConn({ send: function (d) { ch.postMessage({ to: m.from, data: d }); }, onData: function (f) { hd.data.push(f); }, onClose: function (f) { hd.close.push(f); }, close: function () { } });
          ch.postMessage({ to: m.from, kind: "ack" });
        } else if (m.kind === "data" && conns[m.from]) conns[m.from].data.forEach(function (f) { f(m.data); });
      };
      setTimeout(function () { onStatus("ok"); }, 0);
      return;
    }
    var peer;
    (function open() {
      peer = new Peer(PREFIX + code, PEER_OPTS);
      myPeer = peer;
      peer.on("call", onIncomingCall);
      peer.on("open", function () { onStatus("ok"); if (voice.on) voiceAnnounce(); });
      peer.on("connection", function (conn) { conn.on("open", function () { onConn(wrapPeerConn(conn)); }); });
      peer.on("disconnected", function () { onStatus("net"); });
      keepSignalling(peer);
      peer.on("error", function (err) {
        if (err.type === "unavailable-id") { onStatus("wait"); peer.destroy(); setTimeout(open, 4000); }
        else if (err.type === "browser-incompatible") onStatus("browser");
        else onStatus("net");
      });
    })();
  }

  function clientConnect(onOpen, onData, onClose) {
    if (LOCAL) {
      var ch = new BroadcastChannel("king-" + code), cid = randId(8);
      var api = { send: function (d) { ch.postMessage({ to: "host", from: cid, kind: "data", data: d }); }, close: function () { ch.close(); } };
      ch.onmessage = function (e) { var m = e.data; if (!m || m.to !== cid) return; if (m.kind === "ack") onOpen(api); else if (m.data) onData(m.data); };
      ch.postMessage({ to: "host", from: cid, kind: "open" });
      return api;
    }
    var peer = new Peer(PEER_OPTS), done = false;
    myPeer = peer;
    peer.on("call", onIncomingCall);
    var fail = function (why) { if (done) return; done = true; try { peer.destroy(); } catch (e) { } onClose(why); };
    var connected = false;
    peer.on("open", function () {
      if (connected || done) return;   // a signalling reconnect fires "open" again: keep the table link
      var conn = peer.connect(PREFIX + code, { reliable: true });
      var w = wrapPeerConn(conn);
      conn.on("open", function () { connected = true; onOpen(w); });
      w.onData(onData);
      w.onClose(function () { fail("closed"); });
      // a link that never opens (blocked network) is retried rather than waited on forever
      setTimeout(function () { if (!connected) fail("timeout"); }, 15000);
    });
    peer.on("error", function (err) {
      if (connected && (err.type === "network" || err.type === "server-error" || err.type === "socket-error" || err.type === "socket-closed" || err.type === "disconnected")) return;  // table link still up
      fail(err.type === "peer-unavailable" ? "nohost" : err.type);
    });
    peer.on("disconnected", function () { if (!connected) fail("net"); });
    keepSignalling(peer);
    return { close: function () { done = true; try { peer.destroy(); } catch (e) { } } };
  }

  /* ---------------- HOST ---------------- */
  var host = null; // {phase, players, g, conns, timers}

  function hostKey() { return "king-host-" + code; }
  function hostSave() {
    if (LOCAL) return;
    try { localStorage.setItem(hostKey(), JSON.stringify({ phase: host.phase, players: host.players, g: host.g, nextAt: host.nextAt })); } catch (e) { }
  }

  function startHost() {
    role = "host";
    rememberTable();
    host = { phase: "lobby", players: [{ pid: pid, name: myName, bot: false, connected: true }, null, null, null], g: null, conns: {}, timers: {}, nextAt: 0, net: "...", guests: {}, guestSeq: 100 };
    var saved = !LOCAL && store(hostKey());
    if (saved && saved !== "1") {
      try {
        var s = JSON.parse(saved);
        host.phase = s.phase; host.g = s.g; host.players = s.players;
        host.players.forEach(function (p, i) { if (p && i !== 0 && !p.bot) p.connected = false; });
        host.players[0].name = myName; host.players[0].connected = true;
        host.players.forEach(function (p) { if (p) p.voice = null; });
        if (host.phase === "handEnd") host.nextAt = Date.now() + 4000;
        if (host.phase === "play" && host.g && host.g.hand && host.g.hand.trick.length === 4) scheduleCollect();
      } catch (e) { }
    }
    store(hostKey(), JSON.stringify({ phase: host.phase, players: host.players, g: host.g }));
    hostListen(onHostConn, function (st) {
      host.net = st;
      var msg = { ok: "Masa açık", wait: "Masa yeniden açılıyor…", net: "Bağlantı sorunu, yeniden deneniyor…", browser: "Bu tarayıcı desteklenmiyor" }[st] || st;
      $("net").textContent = msg;
      $("lobby-note").textContent = st === "ok" ? noteText() : msg;
    });
    hostChanged();
  }

  function noteText() {
    var free = host.players.filter(function (p) { return !p; }).length;
    return free ? free + " boş koltuk. Arkadaşlarınız bağlantıyla katılabilir ya da boş koltuklara bot koyabilirsiniz." : "Masa dolu, oyunu başlatabilirsiniz.";
  }

  function seatOf(p) { for (var i = 0; i < 4; i++) if (host.players[i] && host.players[i].pid === p) return i; return -1; }

  function onHostConn(conn) {
    var cpid = null;
    conn.onData(function (m) {
      if (!m || typeof m !== "object") return;
      if (m.t === "hello") {
        cpid = String(m.pid || "").slice(0, 40);
        var name = String(m.name || "Oyuncu").slice(0, 16).trim() || "Oyuncu";
        var seat = seatOf(cpid);
        if (seat < 0 && host.phase === "lobby" && !m.spectate) { seat = host.players.indexOf(null); }
        if (seat < 0) {
          // no seat for this person: they watch the table as a guest
          if (Object.keys(host.guests).length >= 8 && !host.guests[cpid]) { conn.send({ t: "err", fatal: true, msg: "Masada yer yok." }); return; }
          var og = host.guests[cpid];
          if (og && og.conn !== conn) og.conn.close();
          if (!og) hostTreat(name);
          host.guests[cpid] = { key: og ? og.key : host.guestSeq++, name: name, conn: conn, voice: null, muted: false };
          hostChanged();
          return;
        }
        if (seat === 0) { conn.send({ t: "err", fatal: true, msg: "Bu masayı siz kurdunuz; bu sekmeyi kapatın." }); return; }
        var old = host.conns[cpid];
        host.conns[cpid] = conn;
        if (old && old !== conn) old.close();
        host.players[seat] = { pid: cpid, name: name, bot: false, connected: true, voice: null, muted: false };
        hostChanged();
        return;
      }
      var gst = host.guests[cpid];
      if (gst && gst.conn === conn) {
        if (m.t === "voice") { gst.voice = m.peerId ? String(m.peerId).slice(0, 80) : null; gst.muted = !!m.muted; hostChanged(); }
        if (m.t === "sit") hostSeatGuest(cpid, +m.seat);
        if (m.t === "watch") { var ws = +m.seat; if (!(ws >= 0 && ws <= 3)) ws = -1;
          host.watchLock = host.watchLock || {};
          var hi = host.g ? host.g.handIndex : -1, lo = host.watchLock[cpid], lk = lo && lo.hand === hi ? lo.seat : undefined;
          if (ws >= 0 && lk !== undefined && lk !== ws) { gst.conn.send({ t: "err", msg: "Yalnızca " + (host.players[lk] ? host.players[lk].name : "seçtiğiniz oyuncu") + " adlı oyuncunun elini görebilirsiniz." }); return; }
          if (ws >= 0) host.watchLock[cpid] = { seat: ws, hand: hi };
          gst.watch = ws; gst.conn.send(buildView(0, gst.key, gst.watch, cpid)); }
        if (m.t === "treat" && (!host.treat || Date.now() - host.treat.t > 30000)) { hostTreat(gst.name); hostChanged(); }
        return;
      }
      var s = seatOf(cpid);
      if (s < 0 || host.conns[cpid] !== conn) return;
      hostAction(s, m, conn);
    });
    conn.onClose(function () {
      if (cpid && host.guests[cpid] && host.guests[cpid].conn === conn) { delete host.guests[cpid]; hostChanged(); return; }
      if (!cpid || host.conns[cpid] !== conn) return;
      delete host.conns[cpid];
      var s = seatOf(cpid);
      if (s < 0) return;
      if (host.phase === "lobby") host.players[s] = null;
      else { host.players[s].connected = false; host.players[s].voice = null; }
      hostChanged();
    });
  }

  function hostAction(seat, m, conn) {
    var g = host.g;
    try {
      if (m.t === "hold") {
        // "Dur": a player who is not choosing stops the choice for a while to look at their cards and decide on King
        if (host.phase !== "play" || !g.hand || g.hand.game || seat === g.hand.chooser || holdActive()) return;
        host.holdUsed = host.holdUsed && host.holdUsed.hand === g.handIndex ? host.holdUsed : { hand: g.handIndex, seats: {} };
        if (host.holdUsed.seats[seat]) throw new Error("Bu elde Dur hakkınızı kullandınız.");
        host.holdUsed.seats[seat] = true;
        host.hold = { seat: seat, hand: g.handIndex, until: Date.now() + HOLD_MS };
      } else if (m.t === "release") {
        if (!host.hold || host.hold.seat !== seat) return;
        host.hold = null;
      } else if (m.t === "choose") {
        if (host.phase !== "play" || !g.hand || g.hand.game) return;
        if (holdActive() && m.game && m.game.type !== "king" && seat !== host.hold.seat)
          throw new Error((host.players[host.hold.seat] ? host.players[host.hold.seat].name : "Bir oyuncu") + " elini inceliyor, King diyebilir. Biraz bekleyin.");
        K.chooseGame(g, seat, m.game);
        host.hold = null;
      } else if (m.t === "voice") {
        host.players[seat].voice = m.peerId ? String(m.peerId).slice(0, 80) : null;
        host.players[seat].muted = !!m.muted;
      } else if (m.t === "play") {
        if (host.phase !== "play") return;
        K.playCard(g, seat, String(m.card));
        if (g.hand.trick.length === 4) scheduleCollect();
      } else return;
    } catch (e) {
      if (conn) conn.send({ t: "err", msg: e.message }); else toast(e.message);
      return;
    }
    hostChanged();
  }

  function scheduleCollect() {
    clearTimeout(host.timers.collect);
    host.timers.collect = setTimeout(function () {
      var g = host.g;
      if (!g || !g.hand || g.hand.trick.length !== 4) return;
      K.collectTrick(g);
      if (g.hand.done) {
        host.phase = g.over ? "over" : "handEnd";
        host.nextAt = Date.now() + (LOCAL ? 600 : 7000);
      }
      hostChanged();
    }, LOCAL ? 500 : 1400);
  }

  var HOLD_MS = 15000;
  function holdActive() {
    var g = host.g, hd = host.hold;
    return !!(hd && g && g.hand && !g.hand.game && hd.hand === g.handIndex && Date.now() < hd.until);
  }
  function hostChanged() {
    var g = host.g;
    clearTimeout(host.timers.bot);
    clearTimeout(host.timers.next);
    clearTimeout(host.timers.hold);
    if (host.hold && !holdActive()) host.hold = null;
    if (host.hold) host.timers.hold = setTimeout(function () { host.hold = null; hostChanged(); }, Math.max(0, host.hold.until - Date.now()) + 20);
    if (host.phase === "handEnd") {
      host.timers.next = setTimeout(function () {
        K.startHand(host.g); host.phase = "play"; hostChanged();
      }, Math.max(0, host.nextAt - Date.now()));
    }
    if (host.phase === "play" && g && g.hand && !g.hand.done) {
      var h = g.hand, delay = LOCAL ? 60 : 800;
      if (!h.game && host.players[h.chooser] && host.players[h.chooser].bot && !host.hold) {
        host.timers.bot = setTimeout(function () { hostAction(h.chooser, { t: "choose", game: K.botChoose(g, h.chooser) }); }, delay + 400);
      } else if (h.game && h.trick.length < 4 && h.turn >= 0 && host.players[h.turn] && host.players[h.turn].bot) {
        host.timers.bot = setTimeout(function () { hostAction(h.turn, { t: "play", card: K.botPlay(g, h.turn) }); }, delay);
      }
    }
    hostSave();
    for (var i = 1; i < 4; i++) {
      var p = host.players[i];
      if (p && !p.bot && host.conns[p.pid]) host.conns[p.pid].send(buildView(i));
    }
    Object.keys(host.guests).forEach(function (k) { var gs = host.guests[k]; gs.conn.send(buildView(0, gs.key, gs.watch, k)); });
    render(buildView(0));
  }

  function penaltySummary(h, seat) {
    if (!h || !h.game) return "";
    var t = h.taken[seat], type = h.game.type;
    if (type === "koz" || type === "el" || type === "king") return h.tricksWon[seat] + " el";
    if (type === "kupa") return t.filter(function (c) { return K.suit(c) === "H"; }).length + " kupa";
    if (type === "erkek") return t.filter(function (c) { var r = K.rank(c); return r === 11 || r === 13; }).length + " erkek";
    if (type === "kiz") return t.filter(function (c) { return K.rank(c) === 12; }).length + " kız";
    if (type === "rifki") return t.indexOf("H13") >= 0 ? "Rıfkı aldı" : h.tricksWon[seat] + " el";
    if (type === "soniki") return h.tricksWon[seat] + " el";
    return "";
  }

  function buildView(seat, guestKey, watch, gpid) {
    var g = host.g, h = g && g.hand, spectator = guestKey !== undefined;
    if (!(watch >= 0 && watch <= 3)) watch = -1;
    var wl = spectator && host.watchLock && host.watchLock[gpid], curHand = host.g ? host.g.handIndex : -1;
    if (wl && wl.hand !== curHand) { delete host.watchLock[gpid]; wl = null; watch = -1; if (host.guests[gpid]) host.guests[gpid].watch = -1; }   // a new hand: the yancı chooses again
    if (spectator && watch >= 0) seat = watch;   // the guest sits "behind" the player they watch
    var v = {
      t: "state", phase: host.phase, code: code, you: seat, isHost: seat === 0 && !spectator,
      spectator: spectator, watch: spectator ? watch : -1, watchLock: wl ? wl.seat : -1, me: spectator ? guestKey : seat,
      treat: host.treat && Date.now() - host.treat.t < 12000 ? { id: host.treat.id, name: host.treat.name } : null,
      guests: Object.keys(host.guests).map(function (k) { var x = host.guests[k]; return { key: x.key, name: x.name, voice: x.voice, muted: x.muted }; }),
      players: host.players.map(function (p) { return p && { name: p.name, bot: !!p.bot, connected: p.bot || !!p.connected, voice: p.voice || null, muted: !!p.muted }; }),
      free: [0, 1, 2, 3].map(function (i) { return seatFree(i); }),
      nextAt: host.nextAt, now: Date.now(),
      hold: holdActive() ? { seat: host.hold.seat, left: host.hold.until - Date.now() } : null,
      holdUsed: !!(host.holdUsed && host.g && host.holdUsed.hand === host.g.handIndex && host.holdUsed.seats[seat])
    };
    if (g) {
      v.king = g.king || null; v.handIndex = g.handIndex; v.totals = g.totals; v.results = g.results; v.quotas = g.quotas; v.cezaCount = g.cezaCount; if (!g.id) g.id = code + "-" + Date.now() + "-" + randId(3);
      v.over = g.over; v.gameId = g.id;
    }
    if (h) {
      v.chooser = h.chooser; v.game = h.game; v.trick = h.trick; v.turn = h.turn; v.trickNo = h.trickNo; v.tricksWon = h.tricksWon;
      v.hand = spectator && watch < 0 ? [] : h.hands[seat]; v.counts = h.hands.map(function (x) { return x.length; });
      v.summary = [0, 1, 2, 3].map(function (s) { return penaltySummary(h, s); });
      v.penCards = [0, 1, 2, 3].map(function (s) {
        if (!h.game || ["kupa", "erkek", "kiz", "rifki"].indexOf(h.game.type) < 0) return [];
        return h.taken[s].filter(function (c) { return K.isPenaltyCard(h.game.type, c); });
      });
      v.legal = host.phase === "play" && !spectator ? K.legalCards(g, seat) : [];
      v.available = host.phase === "play" && !spectator && !h.game && h.chooser === seat ? K.availableGames(g, seat) : [];
      v.handScores = h.scores;
      v.redeal = h.redeal || null;
    }
    return v;
  }

  function hostAddBot(seat) {
    if (host.players[seat]) return;
    var names = ["Bot Hacivat", "Bot Karagöz", "Bot İbiş", "Bot Çelebi"];
    host.players[seat] = { pid: "bot-" + seat + "-" + randId(4), name: names[seat], bot: true, connected: true };
    hostChanged();
  }
  function hostRemove(seat) {
    var p = host.players[seat]; if (!p || seat === 0) return;
    if (host.conns[p.pid]) { host.conns[p.pid].send({ t: "err", fatal: true, msg: "Masadan çıkarıldınız." }); host.conns[p.pid].close(); delete host.conns[p.pid]; }
    host.players[seat] = null; hostChanged();
  }
  function hostTreat(name) { host.treat = { id: randId(6), name: name, t: Date.now() }; }

  function seatFree(i) {
    var p = host.players[i];
    if (i === 0) return false;
    if (!p) return true;                  // empty seat (lobby)
    return !!p.bot || !p.connected;       // a bot, or a player who left the table
  }
  function hostSeatGuest(gpid, seat) {
    var gs = host.guests[gpid];
    if (!gs || !(seat >= 1 && seat <= 3) || !seatFree(seat)) { if (gs) gs.conn.send({ t: "err", msg: "Bu koltuk artık boş değil." }); return; }
    var old = host.players[seat];
    if (old && !old.bot && host.conns[old.pid]) { host.conns[old.pid].close(); delete host.conns[old.pid]; }
    host.players[seat] = { pid: gpid, name: gs.name, bot: false, connected: true, voice: gs.voice, muted: gs.muted };
    host.conns[gpid] = gs.conn;
    delete host.guests[gpid];
    hostChanged();
  }
  function hostBotFor(seat) {
    var p = host.players[seat]; if (!p || seat === 0) return;
    p.bot = true; hostChanged();
  }
  function hostStart() {
    if (host.players.some(function (p) { return !p; })) return;
    host.watchLock = {}; host.g = K.newGame(); host.g.id = code + "-" + Date.now() + "-" + randId(3); K.startHand(host.g); host.phase = "play"; hostChanged();
  }
  function hostNewGame() { host.g = K.newGame(); host.g.id = code + "-" + Date.now() + "-" + randId(3); K.startHand(host.g); host.phase = "play"; hostChanged(); }

  /* ---------------- RECORDS (who won how many games) ----------------
     Every device keeps the finished games it has seen. Devices swap their lists through the
     table's host, so friends who play together end up with the same records. */
  var REC_KEY = "king-records", REC_MAX = 300;
  function recLoad() { try { var a = JSON.parse(localStorage.getItem(REC_KEY) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function recClean(x) {
    if (!x || typeof x !== "object" || typeof x.id !== "string" || !Array.isArray(x.players) || x.players.length !== 4) return null;
    var ps = x.players.map(function (p) { return p && { name: String(p.name || "?").slice(0, 16), bot: !!p.bot, total: +p.total || 0 }; });
    if (ps.some(function (p) { return !p; })) return null;
    var out = { id: x.id.slice(0, 40), at: +x.at || 0, players: ps };
    if (x.king && x.king.by >= 0 && x.king.by <= 3) { out.king = { by: +x.king.by, success: !!x.king.success, tricks: +x.king.tricks || 0 }; out.guests = Array.isArray(x.guests) ? x.guests.slice(0, 20).map(function (n) { return String(n).slice(0, 16); }) : []; }
    return out;
  }
  function recMerge(list) {   // returns how many new games were added
    var cur = recLoad(), seen = {}, added = 0;
    cur.forEach(function (x) { seen[x.id] = 1; });
    (Array.isArray(list) ? list : []).slice(0, REC_MAX).forEach(function (x) { x = recClean(x); if (x && !seen[x.id]) { seen[x.id] = 1; cur.push(x); added++; } });
    if (added) {
      cur.sort(function (a, b) { return b.at - a.at; });
      try { localStorage.setItem(REC_KEY, JSON.stringify(cur.slice(0, REC_MAX))); } catch (e) { }
      if (overlayMode === "records") openOverlay("records");
    }
    return added;
  }
  function recWinners(x) {
    if (x.king) return x.king.success ? [x.players[x.king.by]] : x.players.filter(function (p, i) { return i !== x.king.by; });
    var best = Math.max.apply(null, x.players.map(function (p) { return p.total; })); return x.players.filter(function (p) { return p.total === best; }); }
  function recKey(n) { return String(n).trim().toLocaleLowerCase("tr"); }
  function recTable() {
    var games = recLoad(), stats = {};
    games.forEach(function (x) {
      var w = recWinners(x).map(function (p) { return recKey(p.name); });
      x.players.forEach(function (p) {
        if (p.bot) return;
        var k = recKey(p.name), st = stats[k] || (stats[k] = { name: p.name, played: 0, won: 0, lost: 0, pts: 0 });
        st.played++; st.pts += p.total; if (w.indexOf(k) >= 0) st.won++; else st.lost++;
      });
      // a successful King beats even the yancılar watching: they go down as a loss too
      if (x.king && x.king.success) (x.guests || []).forEach(function (n) {
        var k = recKey(n), st = stats[k] || (stats[k] = { name: n, played: 0, won: 0, lost: 0, pts: 0 });
        st.played++; st.lost++;
      });
    });
    return { games: games, rows: Object.keys(stats).map(function (k) { return stats[k]; }).sort(function (a, b) { return b.won - a.won || (b.won / b.played) - (a.won / a.played) || b.pts - a.pts; }) };
  }
  // Only the owner's device keeps records; it is unlocked once with the owner's private link.
  var OWNER_HASH = "01446bb16e85306b1078e36fe61db562e194d5e7dcc806917187815fae2fd715";
  var isOwner = store("king-owner") === OWNER_HASH;
  function sha256hex(t) { return crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }); }
  (function () {
    var k = params.get("sahip");
    if (!k || !window.crypto || !crypto.subtle) return;
    sha256hex(k).then(function (h) {
      if (h !== OWNER_HASH) return;
      store("king-owner", h); isOwner = true;
      try { var u = new URL(location.href); u.searchParams.delete("sahip"); history.replaceState(null, "", u.toString()); } catch (e) { }
      ownerUI(); toast("Kayıtlar bu cihazda açıldı. Yalnızca siz görebilirsiniz.");
    });
  })();
  // games finished before records existed: a host device may still hold its last finished game
  function recImportOld() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!/^king-host/.test(k)) continue;
        var st = JSON.parse(localStorage.getItem(k) || "null");
        if (!st || !st.g || !st.g.over || !st.players) continue;
        recMerge([{ id: st.g.id || ("eski-" + k + "-" + st.g.totals.join("_")), at: +st.at || 0, players: st.players.map(function (p, j) { return { name: p ? p.name : "Boş", bot: !p || !!p.bot, total: st.g.totals[j] }; }) }]);
      }
    } catch (e) { }
  }
  function ownerUI() { if (isOwner) recImportOld(); var b = $("btn-records"); if (b) b.classList.toggle("hidden", !isOwner); }
  // record a finished game this device saw (as host, player or yancı)
  function recordView(v) {
    if (!isOwner || !v || v.phase !== "over" || !v.over || !v.gameId || !v.totals) return;
    var rec = { id: v.gameId, at: Date.now(), players: v.players.map(function (p, i) { return { name: p ? p.name : "Boş", bot: !p || !!p.bot, total: v.totals[i] }; }) };
    if (v.king) { rec.king = { by: v.king.by, success: !!v.king.success, tricks: v.king.tricks }; rec.guests = (v.guests || []).map(function (x) { return String(x.name).slice(0, 16); }); }
    recMerge([rec]);
  }

  /* ---------------- CLIENT ---------------- */
  var role = null, client = null, lastView = null;
  function startClient(spectate) {
    role = "client";
    rememberTable();
    client = { conn: null, tries: 0, fatal: false, spectate: !!spectate };
    $("net").textContent = "Bağlanıyor…";
    connectLoop();
  }
  function connectLoop() {
    if (client.fatal) return;
    client.handle = clientConnect(function (conn) {
      client.conn = conn; client.tries = 0;
      conn.send({ t: "hello", pid: pid, name: myName, spectate: !!client.spectate });
      if (voice.on) voiceAnnounce();
      $("net").textContent = "Bağlı";
      $("start-status").textContent = "Bağlandı.";
    }, function (m) {
      if (m.t === "state") { lastView = m; render(m); }
      else if (m.t === "err") {
        if (m.fatal) { client.fatal = true; $("btn-watch").disabled = false; try { localStorage.removeItem("king-last"); } catch (e) { } try { if (voice.on) voiceLeave(); } catch (e) { } show("start"); $("start-status").textContent = m.msg; $("btn-join").disabled = false; }
        else toast(m.msg);
      }
    }, function (why) {
      client.conn = null;
      if (client.fatal) return;
      client.tries++;
      var msg = why === "nohost" ? "Masa bulunamadı. Masayı kuran kişinin sayfası açık olmalı. Yeniden deneniyor…"
        : why === "timeout" && client.tries >= 3 ? "Masaya ulaşılamıyor. İnternet bağlantınızı kontrol edin; Wi-Fi ile mobil veri arasında geçiş yapmayı deneyin. Yeniden deneniyor…"
        : "Bağlantı koptu, yeniden bağlanılıyor…";
      $("net").textContent = "Bağlantı yok";
      if (!lastView) $("start-status").textContent = msg; else toast(msg);
      setTimeout(connectLoop, Math.min(8000, 1500 + client.tries * 1000));
    });
  }
  function send(m) {
    if (role === "host") { if (m.t === "choose" || m.t === "play" || m.t === "voice" || m.t === "hold" || m.t === "release") hostAction(0, m); return; }
    if (client && client.conn) client.conn.send(m); else toast("Bağlantı yok, yeniden bağlanılıyor…");
  }

  /* ---------------- RENDER ---------------- */
  var nameOf = function (v, s) { var p = v.players[s]; return p ? p.name : "Boş"; };
  var relPos = function (v, s) { return ["b", "r", "t", "l"][(s - v.you + 4) % 4]; };

  function render(v) {
    try { recordView(v); } catch (e) { }
    lastView = v;
    if (v.phase === "lobby") { renderLobby(v); maybeTreat(v); if (overlayMode === "exit") renderOverlay(v); else $("overlay").classList.add("hidden"); return; }
    show("game");
    keepAwake(true);   // a locked screen pauses the page and drops the connection
    renderTable(v);
    renderOverlay(v);
    maybeSplash(v);
    try { maybeSfx(v); } catch (e) { }
    maybeTreat(v);
    maybeRedealNote(v);
    syncCalls(v);
    renderVoiceBar(v);
  }

  function renderLobby(v) {
    show("lobby");
    $("lobby-code").textContent = v.code;
    var link = location.origin + location.pathname + "?masa=" + v.code + (LOCAL ? "&yerel=1" : "");
    $("share-link").value = link;
    $("btn-wa").href = "https://wa.me/?text=" + encodeURIComponent("King oynayalım! Masaya katıl: " + link);
    $("lobby-share").classList.toggle("hidden", !v.isHost);
    var seats = clear($("lobby-seats"));
    v.players.forEach(function (p, i) {
      var kids = [];
      if (p) {
        kids.push(el("span", {}, [p.name + (i === v.you ? " (siz)" : ""), el("br"), el("small", { text: i === 0 ? "Masayı kuran" : p.bot ? "Bot" : "Oyuncu" })]));
        if (v.isHost && i !== 0) kids.push(el("button", { cls: "btn2", style: "padding:6px 10px;font-size:12px", text: "Çıkar", onclick: function () { hostRemove(i); } }));
      } else {
        kids.push(el("small", { text: "Boş koltuk" }));
        if (v.spectator) kids.push(el("button", { cls: "btn", style: "padding:6px 10px;font-size:12px", text: "Otur", onclick: function () { send({ t: "sit", seat: i }); } }));
        if (v.isHost) kids.push(el("button", { cls: "btn2", style: "padding:6px 10px;font-size:12px", text: "Bot ekle", onclick: function () { hostAddBot(i); } }));
      }
      seats.appendChild(el("div", { cls: "seat" + (p ? " filled" : "") }, kids));
    });
    if ((v.guests || []).length) seats.appendChild(el("div", { cls: "seat filled", style: "grid-column:1 / -1" }, [el("span", {}, ["Yancılar: " + v.guests.map(function (x) { return x.name; }).join(", "), el("br"), el("small", { text: "İzliyor" })])]));
    var full = v.players.every(function (p) { return p; });
    $("btn-start").classList.toggle("hidden", !v.isHost);
    $("btn-start").disabled = !full;
    if (v.isHost) { if (host.net === "ok") $("lobby-note").textContent = noteText(); }
    else if (v.spectator) $("lobby-note").textContent = "Yancı olarak katıldınız. Masayı izleyebilir, boşalan bir koltuğa oturabilirsiniz.";
    else $("lobby-note").textContent = full ? "Masa dolu. Kurucu oyunu başlatınca oyun açılacak." : "Diğer oyuncular bekleniyor…";
  }

  function penChips(v, s) {
    var cards = (v.penCards || [])[s] || [];
    if (!cards.length) return null;
    var order = { S: 0, H: 1, C: 2, D: 3 };
    cards = cards.slice().sort(function (x, y) { return K.rank(y) - K.rank(x) || order[K.suit(x)] - order[K.suit(y)]; });
    return el("div", { cls: "pens", title: "Yediği cezalı kartlar" }, cards.map(function (c) {
      var su = K.suit(c), red = su === "H" || su === "D";
      return el("span", { cls: "mini" + (red ? " red" : ""), text: K.rankLabel(K.rank(c)) + K.SUIT_SYMBOL[su] });
    }));
  }

  function plateFill(v, s) {
    var pos = relPos(v, s), node = clear($("plate-" + pos));
    var p = v.players[s] || { name: "Boş", connected: false };
    var total = (v.totals || [0, 0, 0, 0])[s];
    var name = s === v.you && !v.spectator ? "Siz" : p.name;
    node.appendChild(el("div", { cls: "pn" }, [(p.voice ? (p.muted ? "🔇 " : "🎙 ") : "") + name, el("b", { text: String(total) })]));
    var tags = [];
    if (p.bot) tags.push(el("span", { cls: "tag", text: "BOT" }));
    if (!p.connected) tags.push(el("span", { cls: "tag off", text: "Bağlantı yok" }));
    if (v.chooser === s) tags.push(el("span", { cls: "tag", text: "Seçen" }));
    if (tags.length) node.appendChild(el("div", { cls: "tags" }, tags));
    node.classList.toggle("turn", v.phase === "play" && !!v.game && v.turn === s && (v.trick || []).length < 4);
    // info next to the plate: what this player has taken, whose turn it is
    var info = clear($("info-" + pos));
    var isTurn = v.phase === "play" && ((v.game && v.turn === s && (v.trick || []).length < 4) || (!v.game && v.chooser === s));
    if (isTurn && pos !== "b") info.appendChild(el("div", { cls: "arrow" }));
    var sum = v.summary ? v.summary[s] : "";
    if (sum) info.appendChild(el("div", { cls: "cnt", text: sum }));
    var chips = penChips(v, s); if (chips) info.appendChild(chips);
    if (isTurn && pos === "b") info.appendChild(el("div", { cls: "arrow" }));
    if (v.spectator && v.phase !== "lobby" && v.players[s] && (v.watchLock < 0 || v.watchLock === s)) info.appendChild(el("button", { cls: v.watch === s ? "btn2" : "btn", style: "padding:7px 12px;font-size:13px;margin:2px", text: v.watch === s ? "Eli gizle" : "👁 Elini gör", onclick: function () { send({ t: "watch", seat: v.watch === s ? -1 : s }); } }));
    if (v.spectator && v.free && v.free[s]) info.appendChild(el("button", { cls: "btn", style: "padding:7px 12px;font-size:13px", text: "Buraya otur", onclick: function () { send({ t: "sit", seat: s }); } }));
    if (v.isHost && !p.connected && !p.bot && v.phase !== "lobby") info.appendChild(el("button", { cls: "btn2", style: "padding:5px 10px;font-size:12px;background:rgba(0,0,0,.4)", text: "Yerine bot oynasın", onclick: function () { hostBotFor(s); } }));
  }

  function sizeTable(v) {
    var W = window.innerWidth, H = window.innerHeight, narrow = W < 700;
    var n = (v.hand || []).length || 13;
    var rows = narrow && n > 7 ? 2 : 1;
    var perRow = Math.ceil(n / rows) || 1;
    var ov = narrow ? 0.30 : 0.42;                       // share of each card hidden under the next
    var avail = Math.min(W - 16, 1100);
    var cw = avail / (1 + (perRow - 1) * (1 - ov));
    cw = Math.max(52, Math.min(cw, narrow ? 104 : 118, H * (rows === 2 ? 0.125 : 0.16)));
    var ch = cw * 1.42;
    var railH = ch * (rows === 2 ? 1.5 : 1) + 30;
    var tw = Math.max(52, Math.min(narrow ? W * 0.2 : 104, H * 0.11));
    var g = $("game");
    g.style.setProperty("--cw", cw + "px");
    g.style.setProperty("--ov", ov);
    g.style.setProperty("--rail-h", railH + "px");
    g.style.setProperty("--tw", tw + "px");
    return { rows: rows, perRow: perRow };
  }

  function renderTable(v) {
    var layout = sizeTable(v);
    var gl = (v.guests || []).length;
    $("hand-no").textContent = "El " + (v.handIndex + 1) + "/" + K.HANDS_TOTAL;
    var yl = $("yancilar"); yl.classList.toggle("hidden", !gl);
    yl.textContent = gl ? "👀 Yancı: " + v.guests.map(function (x) { return x.name; }).join(", ") : "";
    var gn = clear($("game-name"));
    gn.appendChild(v.game ? gameLabelEl(v.game) : el("span", { text: "Oyun seçiliyor" }));
    if (v.handIndex === 0 && !v.game && v.phase === "play" && !firstNote[v.gameId]) {
      firstNote[v.gameId] = true;
      toast("♦2 " + (v.chooser === v.you && !v.spectator ? "sizde: ilk oyunu siz seçiyorsunuz." : nameOf(v, v.chooser) + " adlı oyuncuda: ilk oyunu o seçiyor."));
    }
    if (v.game && v.game.type === "king" && v.tricksWon) {
      var kb = v.game.by, km = v.tricksWon[kb], ko = v.tricksWon.reduce(function (a, b) { return a + b; }, 0) - km;
      gn.appendChild(el("small", { style: "display:block;font-size:12px;font-weight:600;color:#F2D58A", text: nameOf(v, kb) + ": " + km + "/" + K.KING_NEED + " el · diğerleri " + ko + "/" + (14 - K.KING_NEED) }));
    }
    for (var s = 0; s < 4; s++) plateFill(v, s);
    var myTurn = !v.spectator && v.phase === "play" && v.game && v.turn === v.you && (v.trick || []).length < 4;
    // trick
    var tr = clear($("trick"));
    var trick = v.trick || [];
    var winner = trick.length === 4 && v.game ? K.trickWinner(trick, v.game) : -1;
    trick.forEach(function (p) { tr.appendChild(cardEl(p.card, "pos-" + relPos(v, p.seat) + (p.seat === winner ? " win" : ""))); });
    if (!trick.length) {
      var msg = "";
      if (v.phase === "play" && !v.game) msg = v.chooser === v.you && !v.spectator ? "Oyunu seçin" : nameOf(v, v.chooser) + " oyunu seçiyor…";
      else if (v.phase === "play" && myTurn) msg = "Sıra sizde";
      tr.appendChild(el("div", { cls: "msg", text: msg }));
      // King can be declared by anyone while the game is being chosen, not only by the chooser
      if (v.phase === "play" && !v.game && !v.spectator && v.chooser !== v.you) {
        var kingBtn = el("button", { cls: "btn2", style: "background:linear-gradient(135deg,#7A1F12,#B23A26);color:#FFF4E0;border:2px solid #F2B544;font-weight:700", text: "👑 King de", onclick: function () { openOverlay("king"); } });
        var row = el("div", { style: "display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px" });
        if (v.hold && v.hold.seat === v.you) {
          row.appendChild(kingBtn);
          row.appendChild(el("button", { cls: "btn2", style: "font-weight:700", text: "▶ Devam (King demiyorum)", onclick: function () { send({ t: "release" }); } }));
          tr.appendChild(el("div", { cls: "msg", style: "font-size:14px" }, ["Oyun seçimini durdurdunuz. Elinize bakın: ", el("b", { cls: "hold-left" }), " sn"]));
        } else if (v.hold) {
          row.appendChild(kingBtn);
          tr.appendChild(el("div", { cls: "msg", style: "font-size:14px" }, ["✋ " + nameOf(v, v.hold.seat) + " elini inceliyor, King diyebilir… ", el("b", { cls: "hold-left" }), " sn"]));
        } else {
          if (!v.holdUsed) row.appendChild(el("button", { cls: "btn2", style: "font-weight:700;border:2px solid #F2B544", text: "✋ Dur", title: "Oyun seçimini durdur, elime bakıp King diyeyim mi karar vereyim", onclick: function () { send({ t: "hold" }); } }));
          row.appendChild(kingBtn);
        }
        tr.appendChild(row);
      }
    }
    // hand: one row, or two rows on phones
    var hand = clear($("hand"));
    hand.classList.toggle("myturn", !!myTurn);
    var legal = v.legal || [];
    var cards = v.hand || [];
    var rowsCards = layout.rows === 2 ? [cards.slice(0, layout.perRow), cards.slice(layout.perRow)] : [cards];
    if (v.spectator && v.watch >= 0) {
      hand.appendChild(el("div", { style: "color:#FFF4E0;text-align:center;font-size:14px;margin:2px 0 4px;text-shadow:0 1px 2px rgba(0,0,0,.6)" }, [
        el("b", { text: "👁 " + nameOf(v, v.watch) + " adlı oyuncunun elini izliyorsunuz" }), " ",
        el("button", { cls: "btn2", style: "padding:4px 10px;font-size:12px", text: "Gizle", onclick: function () { send({ t: "watch", seat: -1 }); } })
      ]));
    } else if (v.spectator) {
      hand.appendChild(el("div", { style: "margin-top:24px;color:#FFF4E0;text-align:center;font-size:17px;text-shadow:0 1px 2px rgba(0,0,0,.6)" }, [
        el("b", { text: "Yancı olarak izliyorsunuz" }), el("br"),
        el("span", { style: "font-size:14px", text: (v.watchLock >= 0 ? "\"👁 Elini gör\" ile yalnızca " + nameOf(v, v.watchLock) + " adlı oyuncunun kartlarını görebilirsiniz." : "Bir oyuncu seçip \"👁 Elini gör\" ile kartlarını görebilirsiniz. Seçiminiz bu el boyunca değişmez.") + " Bir oyuncu kalkarsa ya da bot oynuyorsa \"Buraya otur\" ile yerine geçebilirsiniz." })
      ]));
    }
    rowsCards.forEach(function (rc) {
      var row = el("div", { cls: "row" });
      rc.forEach(function (c) {
        var ok = myTurn && legal.indexOf(c) >= 0;
        var ce = cardEl(c, ok ? "legal" : (myTurn ? "dim" : ""));
        if (ok) ce.addEventListener("click", function () { send({ t: "play", card: c }); });
        row.appendChild(ce);
      });
      hand.appendChild(row);
    });
    autoPlay(v, myTurn, legal);
    if (v.hold) { holdEnd = Date.now() + v.hold.left; tickHold(); }
  }

  /* "Dur" countdown */
  var holdEnd = 0;
  function tickHold() {
    var left = Math.max(0, Math.ceil((holdEnd - Date.now()) / 1000));
    Array.prototype.forEach.call(document.querySelectorAll(".hold-left"), function (n) { n.textContent = String(left); });
  }
  setInterval(tickHold, 250);

  /* only one card can be played: it is played for you after a short moment */
  var auto = { key: null, timer: null };
  function autoPlay(v, myTurn, legal) {
    var key = myTurn && legal.length === 1 ? [v.gameId, v.handIndex, v.trickNo, (v.trick || []).length, legal[0]].join("|") : null;
    if (key === auto.key) return;
    clearTimeout(auto.timer); auto.key = key;
    if (!key) return;
    var card = legal[0];
    auto.timer = setTimeout(function () {
      if (auto.key !== key) return;
      send({ t: "play", card: card });
    }, 900);
    var m = document.querySelector("#trick .msg");
    if (m) m.textContent = "Tek seçeneğiniz var, otomatik atılıyor…";
  }

  var overlayMode = null, shownMode = null;
  function closeOverlay() { overlayMode = null; shownMode = null; $("overlay").classList.add("hidden"); if (lastView && lastView.phase !== "lobby") renderOverlay(lastView, true); }
  function openOverlay(mode) { overlayMode = mode; if (lastView) renderOverlay(lastView, true); else if (mode === "records") { shownMode = mode; $("overlay").classList.remove("hidden"); $("overlay").classList.remove("pass"); $("overlay").style.alignItems = "center"; renderRecords(clear($("overlay-panel"))); } else if (mode === "exit") exitTable(); }

  function renderRecords(panel) {
    var t = recTable();
    panel.style.maxHeight = "86vh"; panel.style.overflowY = "auto";
    panel.appendChild(el("h2", { text: "🏆 Kayıtlar" }));
    if (!t.games.length) {
      panel.appendChild(el("p", { cls: "muted", text: "Henüz kayıtlı oyun yok. Bu cihazın bulunduğu bir oyunda 20 el tamamlanınca sonuç buraya yazılır." }));
    } else {
      panel.appendChild(el("p", { cls: "muted", style: "margin-top:0", text: "Biten " + t.games.length + " oyun. Oyunu en yüksek puanla bitiren kazanmış, diğerleri kaybetmiş sayılır; eşitlikte hepsi kazanır. Botlar listede yer almaz." }));
      var head = el("tr", {}, ["#", "Oyuncu", "Oyun", "Kazandı", "Kaybetti", "Puan"].map(function (h) { return el("th", { text: h }); }));
      var rows = t.rows.map(function (st, i) {
        return el("tr", {}, [el("td", { text: String(i + 1) }), el("td", { text: st.name + (i === 0 && st.won ? " 🏆" : "") }), el("td", { text: String(st.played) }), el("td", { cls: "pos", text: String(st.won) }), el("td", { cls: "neg", text: String(st.lost) }), el("td", { cls: st.pts < 0 ? "neg" : "pos", text: fmt(st.pts) })]);
      });
      panel.appendChild(el("table", { cls: "scores recs" }, [head].concat(rows)));
      panel.appendChild(el("h3", { style: "margin:16px 0 6px", text: "Son oyunlar" }));
      panel.appendChild(el("div", { style: "display:flex;flex-direction:column;gap:8px" }, t.games.slice(0, 15).map(function (x) {
        var d = new Date(x.at), old = !x.at, w = recWinners(x).map(function (p) { return p.name; }).join(", ");
        var order = x.players.slice().sort(function (a, b) { return b.total - a.total; });
        return el("div", { style: "background:rgba(0,0,0,.18);border-radius:10px;padding:8px 10px;font-size:13px" }, [
          el("div", {}, [el("b", { text: (x.king ? (x.king.success ? "👑 King · " : "👑 King tutmadı · ") : "") + "🏆 " + w }), el("span", { cls: "muted", text: "  ·  " + (old ? "eski oyun, tarihi bilinmiyor" : d.toLocaleDateString("tr-TR") + " " + d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })) })]),
          el("div", { cls: "muted", text: order.map(function (p) { return p.name + " " + fmt(p.total); }).join(" · ") })
        ]);
      })));
    }
    panel.appendChild(el("p", { cls: "muted", style: "font-size:12px", text: "Bu kayıtlar yalnızca bu cihazda tutulur ve başka kimse göremez. Bu cihazın bulunduğu (oyuncu, masayı kuran ya da yancı olarak) her oyunun sonucu kaydedilir. İsimler aynı yazılırsa aynı kişi sayılır." }));
    panel.appendChild(el("button", { cls: "btn2", text: "Kapat", onclick: closeOverlay }));
  }

  var kingPick = false, firstNote = {};
  function scoreTable(v) {
    var head = el("tr", {}, [el("th", { text: "#" }), el("th", { text: "Oyun" })].concat(v.players.map(function (p) { return el("th", { text: p ? p.name : "-" }); })));
    var rows = (v.results || []).map(function (r) {
      return el("tr", {}, [el("td", { text: String(r.index + 1) }), el("td", {}, [gameLabelEl(r.game), el("br"), el("small", { cls: "muted", text: nameOf(v, r.chooser) })])].concat(r.scores.map(function (x) { return el("td", { cls: x < 0 ? "neg" : x > 0 ? "pos" : "", text: fmt(x) }); })));
    });
    var total = el("tr", { cls: "total" }, [el("td", { text: "" }), el("td", { text: "Toplam" })].concat((v.totals || [0, 0, 0, 0]).map(function (x) { return el("td", { text: fmt(x) }); })));
    return el("table", { cls: "scores" }, [head].concat(rows).concat([total]));
  }

  function renderOverlay(v, force) {
    // a menu the player opened is not redrawn by every move at the table (it would swallow taps)
    if (!force && overlayMode && overlayMode === shownMode) return;
    shownMode = overlayMode;
    var ov = $("overlay"), panel = clear($("overlay-panel"));
    var choosing = v.phase === "play" && v.available && v.available.length;
    var mode = overlayMode || (choosing ? "choose" : (v.phase === "handEnd" ? "handEnd" : v.phase === "over" ? "over" : null));
    if (!mode) { ov.classList.add("hidden"); return; }
    ov.classList.remove("hidden");
    ov.style.alignItems = mode === "choose" ? "flex-start" : "center";
    // while choosing, the table controls (⚙, mic) stay usable
    ov.classList.toggle("pass", mode === "choose");
    var closeBtn = overlayMode ? el("button", { cls: "btn2", text: "Kapat", onclick: closeOverlay }) : null;

    if (mode === "king") {
      if (v.phase !== "play" || v.game || v.spectator) { overlayMode = null; shownMode = null; ov.classList.add("hidden"); return; }
      panel.style.maxHeight = "58vh";
      panel.appendChild(el("h2", { text: "👑 King de" }));
      panel.appendChild(el("p", { style: "margin:4px 0 8px;color:#F7DFA8", text: "Oyunu seçme sırası sizde olmasa da King diyebilirsiniz. Kozu seçin; ilk eli siz açarsınız. En az " + K.KING_NEED + " el alırsanız oyunu bitirip herkesi yenersiniz, alamazsanız yalnız siz yenilirsiniz." }));
      panel.appendChild(el("div", { cls: "choices" }, K.SUITS.map(function (st) {
        return el("button", { cls: "choice koz", style: "border-color:#F2B544", onclick: function () { closeOverlay(); send({ t: "choose", game: { type: "king", trump: st } }); } },
          [el("span", {}, ["👑 " + K.SUIT_NAME[st] + " ", el("span", { cls: st === "H" || st === "D" ? "suit-red" : "", text: K.SUIT_SYMBOL[st] })]), el("small", { text: "King · koz " + K.SUIT_NAME[st] })]);
      }).concat([el("button", { cls: "btn2", text: "Vazgeç", onclick: closeOverlay })])));
      return;
    }
    if (mode === "choose") {
      var q = v.quotas[v.you];
      panel.appendChild(el("h2", { text: "Oyunu seçin" }));
      var held = v.hold && v.hold.seat !== v.you;
      if (held) panel.appendChild(el("p", { style: "background:rgba(0,0,0,.3);border:2px solid #F2B544;border-radius:10px;padding:8px 10px;color:#FFE3A0;font-weight:700", }, ["✋ " + nameOf(v, v.hold.seat) + " \"Dur\" dedi: elini inceliyor, King diyebilir. Bekleyin: ", el("b", { cls: "hold-left" }), " sn. Siz de King diyebilirsiniz."]));
      panel.appendChild(el("p", { cls: "muted", text: "Elinize bakıp seçin. Kalan hakkınız: " + q.koz + " koz, " + q.ceza + " ceza." }));
      var cez = v.available.filter(function (a) { return a.type !== "koz"; });
      var koz = v.available.filter(function (a) { return a.type === "koz"; });
      if (cez.length) {
        panel.appendChild(el("h3", { text: "Ceza", style: "font-size:18px" }));
        panel.appendChild(el("div", { cls: "choices" }, cez.map(function (a) {
          var used = v.cezaCount[a.type];
          return el("button", { cls: "choice", disabled: held || null, style: held ? "opacity:.45" : null, onclick: function () { send({ t: "choose", game: a }); } }, [K.GAME_NAME[a.type], el("small", { text: K.GAME_HINT[a.type] }), el("small", { text: (2 - used) + " hak kaldı" })]);
        })));
      }
      if (koz.length) {
        panel.appendChild(el("h3", { text: "Koz", style: "font-size:18px" }));
        panel.appendChild(el("div", { cls: "choices" }, koz.map(function (a) {
          return el("button", { cls: "choice koz", disabled: held || null, style: held ? "opacity:.45" : null, onclick: function () { send({ t: "choose", game: a }); } }, [el("span", {}, [K.SUIT_NAME[a.trump] + " ", el("span", { cls: a.trump === "H" || a.trump === "D" ? "suit-red" : "", text: K.SUIT_SYMBOL[a.trump] })]), el("small", { text: "Aldığınız her el +50" })]);
        })));
      }
      panel.appendChild(el("h3", { text: "👑 King", style: "font-size:18px" }));
      if (!kingPick) {
        panel.appendChild(el("button", { cls: "choice", style: "width:100%;background:linear-gradient(135deg,#7A1F12,#B23A26);color:#FFF4E0;border-color:#F2B544", onclick: function () { kingPick = true; renderOverlay(v, true); var pn = $("overlay-panel"); pn.scrollTop = pn.scrollHeight; } },
          ["👑 KING DE", el("small", { style: "color:#F7DFA8", text: "Kozu seçip en az " + K.KING_NEED + " el alın. Alırsanız oyunu bitirip herkesi yenersiniz, alamazsanız yalnız siz yenilirsiniz." })]));
      } else {
        panel.appendChild(el("p", { style: "margin:4px 0 8px;color:#F7DFA8", text: "King için kozu seçin. En az " + K.KING_NEED + " el almalısınız; oyun bu elde biter." }));
        panel.appendChild(el("div", { cls: "choices" }, K.SUITS.map(function (st) {
          return el("button", { cls: "choice koz", style: "border-color:#F2B544", onclick: function () { kingPick = false; send({ t: "choose", game: { type: "king", trump: st } }); } },
            [el("span", {}, ["👑 " + K.SUIT_NAME[st] + " ", el("span", { cls: st === "H" || st === "D" ? "suit-red" : "", text: K.SUIT_SYMBOL[st] })]), el("small", { text: "King · koz " + K.SUIT_NAME[st] })]);
        }).concat([el("button", { cls: "btn2", text: "Vazgeç", onclick: function () { kingPick = false; renderOverlay(v, true); } })])));
      }
      // keep the hand visible on small screens
      panel.style.maxHeight = "58vh";
      return;
    }
    panel.style.maxHeight = "";
    if (mode === "handEnd" || mode === "over") {
      var last = (v.results || [])[v.results.length - 1];
      if (mode === "over") {
        var order = [0, 1, 2, 3].sort(function (a, b) { return v.totals[b] - v.totals[a]; });
        panel.appendChild(el("h2", { text: v.king ? "👑 King!" : "Oyun bitti" }));
        if (v.king) {
          var kn = nameOf(v, v.king.by), others = [0, 1, 2, 3].filter(function (x) { return x !== v.king.by; }).map(function (x) { return nameOf(v, x); });
          var gl = (v.guests || []).map(function (x) { return x.name; });
          panel.appendChild(el("div", { style: "background:" + (v.king.success ? "linear-gradient(135deg,#7A1F12,#B23A26)" : "rgba(0,0,0,.25)") + ";border:2px solid #F2B544;border-radius:14px;padding:12px 14px;margin:4px 0 10px;line-height:1.5" },
            v.king.success ? [el("b", { style: "font-size:18px", text: kn + " King yaptı! " + v.king.tricks + " el aldı ve masadaki herkesi yendi." }), el("br"),
              el("span", { text: "Yenilenler: " + others.join(", ") + (gl.length ? " · yancılar da yenildi: " + gl.join(", ") : "") })]
            : [el("b", { style: "font-size:18px", text: kn + " King dedi ama yalnızca " + v.king.tricks + " el alabildi." }), el("br"),
              el("span", { text: "Yalnızca " + kn + " yenildi. " + others.join(", ") + " kazandı." })]));
        }
        if (!v.king) panel.appendChild(el("div", { cls: "handsum" }, [].concat.apply([], order.map(function (s, i) {
          return [el("span", { text: (i + 1) + ". " + nameOf(v, s) + (i === 0 ? " 🏆" : "") }), el("b", { cls: v.totals[s] < 0 ? "neg" : "pos", text: fmt(v.totals[s]) })];
        }))));
        panel.appendChild(scoreTable(v));
        if (isOwner) panel.appendChild(el("button", { cls: "btn2", text: "🏆 Kayıtlar", onclick: function () { openOverlay("records"); } }));
        if (v.isHost) panel.appendChild(el("button", { cls: "btn", text: "Yeni oyun", onclick: hostNewGame }));
        else panel.appendChild(el("p", { cls: "muted", text: "Masayı kuran yeni oyun başlatabilir." }));
        return;
      }
      panel.appendChild(el("h2", {}, ["El bitti: ", gameLabelEl(last && last.game)]));
      panel.appendChild(el("div", { cls: "handsum" }, [].concat.apply([], [0, 1, 2, 3].map(function (s) {
        var x = last ? last.scores[s] : 0;
        return [el("span", { text: nameOf(v, s) + (s === v.you && !v.spectator ? " (siz)" : "") }), el("b", { cls: x < 0 ? "neg" : x > 0 ? "pos" : "", text: fmt(x) + "  (toplam " + fmt(v.totals[s]) + ")" })];
      }))));
      var secs = Math.max(0, Math.round((v.nextAt - v.now) / 1000));
      panel.appendChild(el("p", { cls: "muted", text: "Sonraki el birkaç saniye içinde başlıyor (" + secs + " sn)." }));
      return;
    }
    if (mode === "scores") {
      panel.appendChild(el("h2", { text: "Puan tablosu" }));
      panel.appendChild(scoreTable(v));
      var rem = [];
      K.CEZA.forEach(function (c) { rem.push(K.GAME_NAME[c] + ": " + (2 - (v.cezaCount || {})[c]) + " kaldı"); });
      panel.appendChild(el("p", { cls: "muted", text: rem.join(" · ") }));
      panel.appendChild(el("p", { cls: "muted", text: "Kalan seçim hakları: " + v.players.map(function (p, i) { var q = (v.quotas || [])[i] || { koz: 0, ceza: 0 }; return (p ? p.name : "-") + " " + q.koz + " koz/" + q.ceza + " ceza"; }).join(" · ") }));
      panel.appendChild(closeBtn);
      return;
    }
    if (mode === "menu") {
      panel.appendChild(el("h2", { text: "Menü" }));
      var others = (v.players || []).filter(function (p, s) { return p && p.voice && s !== v.you; }).length;
      panel.appendChild(el("div", { cls: "menu-list" }, [
        el("button", { cls: voice.on ? "btn2" : "btn", text: voice.on ? "Sesli sohbetten ayrıl" : "🎙 Sesli sohbete katıl" + (others ? " (" + others + " kişi seste)" : ""), onclick: function () { closeOverlay(); if (voice.on) voiceLeave(); else voiceJoin(); } }),
        voice.on ? el("button", { cls: "btn2", text: voice.muted ? "🎙 Mikrofonu aç" : "🔇 Mikrofonu kapat", onclick: function () { voiceMute(); closeOverlay(); } }) : null,
        v.spectator ? el("button", { cls: "btn", text: "☕ Masaya çay, oralet ısmarla", onclick: function () { send({ t: "treat" }); closeOverlay(); } }) : null,
        el("button", { cls: "btn2", text: "Puan tablosu", onclick: function () { openOverlay("scores"); } }),
        el("button", { cls: "btn2", text: "Kurallar", onclick: function () { openOverlay("rules"); } }),
        isOwner ? el("button", { cls: "btn2", text: "🏆 Kayıtlar (yalnızca siz görürsünüz)", onclick: function () { openOverlay("records"); } }) : null,
        el("button", { cls: "btn-red", text: role === "host" ? "Masayı kapat ve çık" : "Masadan çık", onclick: function () { openOverlay("exit"); } }),
        el("button", { cls: "btn2", text: "Kapat", onclick: closeOverlay })
      ]));
      var gs = v.guests || [];
      panel.appendChild(el("p", { cls: "muted", text: gs.length ? "Yancılar (" + gs.length + "): " + gs.map(function (x) { return x.name; }).join(", ") : "Masada yancı yok." }));
      var net = $("net").textContent; if (net) panel.appendChild(el("p", { cls: "muted", text: "Bağlantı: " + net }));
      return;
    }
    if (mode === "exit") {
      panel.appendChild(el("h2", { text: "Masadan çıkılsın mı?" }));
      panel.appendChild(el("p", { cls: "muted", text: role === "host"
        ? "Masayı siz kurdunuz. Çıkarsanız masa kapanır ve oyun herkes için biter."
        : "Çıktıktan sonra aynı bağlantıyla yeniden katılabilirsiniz; oyun sürerken koltuğunuz sizi bekler." }));
      panel.appendChild(el("div", { style: "display:flex;gap:10px;flex-wrap:wrap" }, [
        el("button", { cls: "btn-red", text: role === "host" ? "Masayı kapat ve çık" : "Evet, çık", onclick: exitTable }),
        el("button", { cls: "btn2", text: "Vazgeç", onclick: closeOverlay })
      ]));
      return;
    }
    if (mode === "records") { if (isOwner) renderRecords(panel); else closeOverlay(); return; }
    if (mode === "rules") {
      panel.appendChild(el("h2", { text: "Kurallar" }));
      [
        "4 kişi, 52 kart, her ele 13'er kart. Toplam 20 el oynanır.",
        "İlk oyunu, ilk dağıtımda karo 2 (♦2) kimde çıkarsa o seçer; sonra seçim sırası sırayla bir sonraki oyuncuya geçer. Her elin sahibi elini gördükten sonra oyunu seçer. Her oyuncu 2 koz ve 3 ceza seçer; her ceza oyunu en fazla 2 kez oynanır. İlk 4 elde koz seçilemez.",
        "Cezalar: El Almaz (her el −50), Kupa Almaz (her kupa −30), Erkek Almaz (her papaz ve vale −60), Kız Almaz (her kız −100), Rıfkı (kupa papazı −320), Son İki (son iki elin her biri −180).",
        "Koz: Aldığınız her el +50. Koz açılmadan koz ile başlanamaz.",
        "Yerdeki renkten kartınız varsa onu atmak zorundasınız.",
        "Ceza ellerinde o renkten kartınız yoksa elinizdeki cezalı kartı (kupa, papaz/vale, kız ya da rıfkı) atmak zorundasınız. Kupa Almaz ve Rıfkı'da o renkten kartınız yoksa kupa atmak zorundasınız; Rıfkı'da kupa papazı elinizdeyse önce onu atarsınız. Bu iki oyunda kupa açılmadan kupa ile başlanamaz. Erkek Almaz'da yere o renkten bir as ya da kız atıldığında, elinizdeki o renkten papaz ya da vale o eli alamayacaksa (yenecekse) onu atmak zorundasınız: as atıldıysa papaz ya da vale, kız atıldıysa vale. Kızın üstüne papaz atmak zorunlu değildir.",
        "Koz ellerinde geçmek mecburidir: yerdeki renkten büyük kartınız varsa onu atmak zorundasınız. O renkten kartınız yoksa koz çakmak, yerdeki kozun üstüne çıkabiliyorsanız çıkmak zorundasınız.",
        "Rıfkı seçildiğinde bir oyuncunun elindeki tek kupa as ya da kupa papazsa kartlar yeniden dağıtılır ve oyun yeniden seçilir; Rıfkı hakkı harcanmış sayılmaz.",
        "👑 King: oyun seçilirken masadaki her oyuncu, seçme sırası kendisinde olsun olmasın, \"King de\" diyebilir. İlk eli King diyen açar. Seçme sırası sizde değilse \"✋ Dur\" ile seçimi en fazla 15 saniye durdurup elinize bakabilirsiniz (her elde bir kez). Kozu kendisi seçer ve en az 11 el almak zorundadır. Alırsa oyun o anda biter, o kazanır ve masadaki herkes yenilir; o sırada masada olan yancılar da yenilenler listesine yazılır. Alamazsa (diğerleri 3 el alınca) oyun yine biter ama yalnızca King diyen yenilir. King hak saymaz, ilk ellerde de denebilir.",
        "Yancılar oyun oynamaz; bir oyuncu seçip \"Elini gör\" ile onun kartlarını görebilirler; bu seçim el boyunca değişmez, her yeni elde yeniden seçilir.",
        "Cezalı kartların hepsi çıkınca el erken biter."
      ].forEach(function (t) { panel.appendChild(el("p", { cls: "muted", text: t })); });
      panel.appendChild(closeBtn);
    }
  }


  /* ---------------- VOICE CHAT (WebRTC audio, every player calls every other) ---------------- */
  var myPeer = null;
  var voice = { on: false, stream: null, muted: false, calls: {}, pending: {}, audio: {}, meters: {}, ctx: null, missing: {}, wake: null };
  // re-check the calls regularly so dropped links come back without anyone pressing anything
  setInterval(function () { if (voice.on && lastView && lastView.phase !== "lobby") syncCalls(lastView); }, 3000);
  // keep the phone screen awake while talking: a locked screen cuts the microphone
  function keepAwake(on) {
    try {
      if (on && navigator.wakeLock && !voice.wake) navigator.wakeLock.request("screen").then(function (w) { voice.wake = w; w.addEventListener("release", function () { voice.wake = null; }); }).catch(function () { });
      if (!on && voice.wake) { voice.wake.release(); voice.wake = null; }
    } catch (e) { }
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && role === "client" && client && client.conn && client.conn.idle && client.conn.idle() > 6000) {
      try { client.conn.close(); } catch (e) { }   // the phone slept: rejoin straight away
    }
    if (document.visibilityState === "visible" && lastView && lastView.phase !== "lobby") keepAwake(true);
    if (document.visibilityState === "visible" && voice.on) {
      keepAwake(true);
      try { voice.ctx && voice.ctx.resume && voice.ctx.resume(); } catch (e) { }
      Object.keys(voice.audio).forEach(function (k) { var p = voice.audio[k].play(); if (p && p.catch) p.catch(function () { }); });
      if (lastView) syncCalls(lastView);
    }
  });
  var voiceSupported = !LOCAL && window.isSecureContext && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  function voiceAnnounce() { send({ t: "voice", peerId: voice.on && myPeer ? myPeer.id : null, muted: voice.muted }); }

  function voiceJoin() {
    if (!voiceSupported) { toast(window.isSecureContext ? "Bu tarayıcı sesli sohbeti desteklemiyor." : "Sesli sohbet için sayfayı https:// ile açın."); return; }
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false }).then(function (stream) {
      voice.stream = stream; voice.on = true; voice.muted = false; keepAwake(true);
      try { voice.ctx = voice.ctx || new (window.AudioContext || window.webkitAudioContext)(); voice.ctx.resume && voice.ctx.resume(); } catch (e) { }
      meter("me", stream);
      voiceAnnounce();
      if (lastView) render(lastView);
      toast("Sesli sohbete katıldınız.");
    }).catch(function () { toast("Mikrofona izin verilmedi. Tarayıcı ayarlarından mikrofon iznini açın."); });
  }

  function voiceLeave() {
    Object.keys(voice.calls).forEach(endCall);
    Object.keys(voice.pending).forEach(function (k) { try { voice.pending[k].close(); } catch (e) { } });
    voice.pending = {};
    if (voice.stream) voice.stream.getTracks().forEach(function (t) { t.stop(); });
    voice.stream = null; voice.on = false; delete voice.meters.me; if (!lastView || lastView.phase === "lobby") keepAwake(false);
    voiceAnnounce();
    if (lastView) render(lastView);
  }

  function voiceMute() {
    voice.muted = !voice.muted;
    if (voice.stream) voice.stream.getAudioTracks().forEach(function (t) { t.enabled = !voice.muted; });
    voiceAnnounce();
    if (lastView) renderVoiceBar(lastView);
  }

  function myKey(v) { return v && v.me !== undefined ? v.me : v && v.you; }
  function tableVoiceIds(v) {
    var ids = {}, me = myKey(v);
    (v && v.players || []).forEach(function (p, s) { if (p && p.voice && s !== me) ids[p.voice] = s; });
    (v && v.guests || []).forEach(function (g) { if (g.voice && g.key !== me) ids[g.voice] = g.key; });
    return ids;
  }

  // Opus tuned for speech over weak mobile links: in-band FEC hides lost packets, mono, modest bitrate
  function sdpTransform(sdp) {
    var m = sdp.match(/a=rtpmap:(\d+) opus\/48000[^\r\n]*/i);
    if (!m) return sdp;
    var pt = m[1], extra = "useinbandfec=1;stereo=0;sprop-stereo=0;maxaveragebitrate=32000";
    var re = new RegExp("a=fmtp:" + pt + " ([^\r\n]*)");
    if (re.test(sdp)) return sdp.replace(re, function (all, params) {
      var kept = params.split(";").filter(function (p) { return !/^(useinbandfec|stereo|sprop-stereo|maxaveragebitrate)=/.test(p.trim()); });
      return "a=fmtp:" + pt + " " + kept.concat([extra]).join(";");
    });
    return sdp.replace(m[0], m[0] + "\r\na=fmtp:" + pt + " " + extra);
  }
  var CALL_OPTS = { sdpTransform: sdpTransform };

  // a slightly larger jitter buffer trades ~0.1 s of delay for audio that does not stutter
  function smoothReceivers(call) {
    try {
      call.peerConnection.getReceivers().forEach(function (r) {
        if (!r.track || r.track.kind !== "audio") return;
        try { r.jitterBufferTarget = 160; } catch (e) { }
        try { r.playoutDelayHint = 0.16; } catch (e) { }
      });
    } catch (e) { }
  }

  function setupCall(call, remoteId) {
    voice.calls[remoteId] = call;
    call.on("stream", function (rs) { smoothReceivers(call); attachAudio(remoteId, rs); });
    var gone = function () { if (voice.calls[remoteId] === call) { delete voice.calls[remoteId]; removeAudio(remoteId); } };
    call.on("close", gone); call.on("error", gone);
    // heal broken links: a failed connection is dropped and dialled again by syncCalls
    var watch = function () {
      var pc = call.peerConnection; if (!pc) return;
      pc.addEventListener("iceconnectionstatechange", function () {
        var st = pc.iceConnectionState;
        if (st === "failed") { try { call.close(); } catch (e) { } gone(); }
        else if (st === "disconnected") {
          setTimeout(function () { if (pc.iceConnectionState === "disconnected") { try { call.close(); } catch (e) { } gone(); } }, 5000);
        }
      });
    };
    if (call.peerConnection) watch(); else setTimeout(watch, 0);
    setTimeout(function () {
      var pc = call.peerConnection, st = pc && pc.iceConnectionState;
      if (voice.calls[remoteId] === call && st !== "connected" && st !== "completed") { try { call.close(); } catch (e) { } gone(); }
    }, 15000);
  }
  setInterval(function () { if (voice.on && lastView && lastView.phase !== "lobby") { try { syncCalls(lastView); } catch (e) { } } }, 4000);

  function onIncomingCall(call) {
    if (!voice.on) { try { call.close(); } catch (e) { } return; }
    if (tableVoiceIds(lastView)[call.peer] === undefined) {
      // the table update naming this caller may still be on its way: wait briefly
      voice.pending[call.peer] = call;
      setTimeout(function () { if (voice.pending[call.peer] === call) { delete voice.pending[call.peer]; try { call.close(); } catch (e) { } } }, 4000);
      return;
    }
    if (voice.calls[call.peer]) { try { voice.calls[call.peer].close(); } catch (e) { } }
    call.answer(voice.stream, CALL_OPTS);
    setupCall(call, call.peer);
  }

  function syncCalls(v) {
    var want = tableVoiceIds(v);
    Object.keys(voice.pending).forEach(function (id) {
      if (want[id] !== undefined && voice.on) { var c = voice.pending[id]; delete voice.pending[id]; onIncomingCall(c); }
    });
    if (!voice.on || !myPeer || !voice.stream) { Object.keys(voice.calls).forEach(endCall); return; }
    var now = Date.now();
    Object.keys(voice.calls).forEach(function (id) {
      if (want[id] !== undefined) { delete voice.missing[id]; return; }
      voice.missing[id] = voice.missing[id] || now;
      if (now - voice.missing[id] > 3000) { delete voice.missing[id]; endCall(id); }
    });
    Object.keys(want).forEach(function (id) {
      if (!voice.calls[id] && myKey(v) < want[id]) {
        try { var call = myPeer.call(id, voice.stream, CALL_OPTS); if (call) setupCall(call, id); } catch (e) { }
      }
    });
  }

  function endCall(id) {
    var c = voice.calls[id]; delete voice.calls[id];
    try { c && c.close(); } catch (e) { }
    removeAudio(id);
  }

  function attachAudio(id, stream) {
    var a = voice.audio[id];
    if (!a) { a = document.createElement("audio"); a.autoplay = true; a.setAttribute("playsinline", ""); $("audios").appendChild(a); voice.audio[id] = a; }
    a.srcObject = stream;
    var pl = a.play(); if (pl && pl.catch) pl.catch(function () { toast("Sesi duymak için ekrana bir kez dokunun."); document.addEventListener("click", function once() { a.play(); document.removeEventListener("click", once); }); });
    meter(id, stream);
  }
  function removeAudio(id) {
    var a = voice.audio[id]; if (a) { a.srcObject = null; a.remove(); delete voice.audio[id]; }
    delete voice.meters[id];
  }

  function meter(id, stream) {
    if (!voice.ctx) return;
    try {
      var src = voice.ctx.createMediaStreamSource(stream), an = voice.ctx.createAnalyser();
      an.fftSize = 512; src.connect(an);
      voice.meters[id] = { an: an, buf: new Uint8Array(an.fftSize) };
    } catch (e) { }
  }
  setInterval(function () {
    var v = lastView; if (!v || v.phase === "lobby") return;
    var speaking = {};
    Object.keys(voice.meters).forEach(function (id) {
      var m = voice.meters[id]; m.an.getByteTimeDomainData(m.buf);
      var peak = 0; for (var i = 0; i < m.buf.length; i++) peak = Math.max(peak, Math.abs(m.buf[i] - 128));
      if (peak > 14) speaking[id === "me" ? myKey(v) : tableVoiceIds(v)[id]] = true;
    });
    if (voice.muted) delete speaking[myKey(v)];
    for (var s = 0; s < 4; s++) { var node = $("plate-" + relPos(v, s)); if (node) node.classList.toggle("speaking", !!speaking[s]); }
  }, 150);

  function renderVoiceBar(v) {
    var m = $("btn-mute");
    m.classList.toggle("hidden", !voice.on);
    m.textContent = voice.muted ? "🔇" : "🎙";
    m.classList.toggle("muted", voice.muted);
    m.title = voice.muted ? "Mikrofon kapalı" : "Mikrofon açık";
  }


  /* ---------------- "El Almaz" photo: shown to everyone for 3 seconds when that game is chosen ---------------- */
  var splashDone = {};
  var SPLASH = { el: { title: "EL ALMAZ", label: "El Almaz", img: "el-almaz.jpg" }, kiz: { title: "KIZ ALMAZ", label: "Kız Almaz", img: "kiz-almaz.jpg" }, erkek: { title: "ERKEK ALMAZ", label: "Erkek Almaz", img: "erkek-almaz.jpg" }, rifki: { title: "RIFKI", label: "Rıfkı", img: "rifki.jpg" } };
  /* ---------------- Rıfkı goes to someone: a springy "dooooing" ---------------- */
  var sfx = { ctx: null };
  function sfxCtx() {
    try { sfx.ctx = sfx.ctx || new (window.AudioContext || window.webkitAudioContext)(); if (sfx.ctx.state === "suspended") sfx.ctx.resume(); } catch (e) { }
    return sfx.ctx;
  }
  // browsers only allow sound after a tap, so the audio is unlocked on the first touch
  document.addEventListener("pointerdown", function () { sfxCtx(); }, { passive: true });
  function playDoing() {
    var c = sfxCtx(); if (!c) return;
    var t = c.currentTime, dur = 1.5;
    var out = c.createGain(); out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    out.gain.exponentialRampToValueAtTime(0.18, t + 0.5);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    out.connect(c.destination);
    // the spring: a low twang whose pitch rises and wobbles, the wobble dying away
    var lfo = c.createOscillator(), lfoGain = c.createGain();
    lfo.frequency.setValueAtTime(14, t); lfo.frequency.linearRampToValueAtTime(7, t + dur);
    lfoGain.gain.setValueAtTime(45, t); lfoGain.gain.exponentialRampToValueAtTime(2, t + dur);
    lfo.connect(lfoGain);
    [["triangle", 1, 0.9], ["sine", 2, 0.35]].forEach(function (o) {
      var osc = c.createOscillator(), g = c.createGain();
      osc.type = o[0];
      osc.frequency.setValueAtTime(90 * o[1], t);
      osc.frequency.exponentialRampToValueAtTime(260 * o[1], t + 0.35);
      osc.frequency.exponentialRampToValueAtTime(200 * o[1], t + dur);
      lfoGain.connect(osc.frequency);
      g.gain.value = o[2]; osc.connect(g); g.connect(out);
      osc.start(t); osc.stop(t + dur + 0.05);
    });
    lfo.start(t); lfo.stop(t + dur + 0.05);
  }
  // small building blocks for the other penalty sounds
  function env(c, t, peak, attack, dur) {
    var g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + Math.max(attack, dur * 0.55));   // hold, then fade
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(c.destination); return g;
  }
  function tone(c, type, t, dur, freqs, peak, attack, filterHz) {   // freqs: [[time offset, Hz], ...]
    var o = c.createOscillator(), g = env(c, t, peak, attack || 0.01, dur);
    o.type = type;
    freqs.forEach(function (f, i) { if (i === 0) o.frequency.setValueAtTime(f[1], t + f[0]); else o.frequency.exponentialRampToValueAtTime(f[1], t + f[0]); });
    if (filterHz) { var fl = c.createBiquadFilter(); fl.type = "lowpass"; fl.Q.value = 6; filterHz(fl.frequency, t); o.connect(fl); fl.connect(g); } else o.connect(g);
    o.start(t); o.stop(t + dur + 0.05);
  }
  var SFX = {
    // El Almaz: a short wooden "tok"
    el: function (c, t) { tone(c, "sine", t, 0.22, [[0, 420], [0.18, 90]], 0.5, 0.004); tone(c, "triangle", t, 0.08, [[0, 1200], [0.07, 600]], 0.15, 0.002); },
    // Kupa Almaz: a "wa-wah" through a sweeping filter
    kupa: function (c, t) {
      [0, 0.28].forEach(function (d, i) {
        tone(c, "sawtooth", t + d, 0.32, [[0, i ? 196 : 220], [0.3, i ? 175 : 208]], 0.4, 0.02, function (f, t0) { f.setValueAtTime(300, t0 + d); f.exponentialRampToValueAtTime(2200, t0 + d + 0.12); f.exponentialRampToValueAtTime(400, t0 + d + 0.3); });
      });
    },
    // Erkek Almaz: two fat tuba "pom pom"s
    erkek: function (c, t) {
      [[0, 98], [0.22, 73]].forEach(function (n) { tone(c, "sawtooth", t + n[0], 0.26, [[0, n[1]], [0.24, n[1] * 0.94]], 0.5, 0.015, function (f, t0) { f.setValueAtTime(260, t0); f.linearRampToValueAtTime(700, t0 + n[0] + 0.05); f.linearRampToValueAtTime(250, t0 + n[0] + 0.25); }); });
    },
    // Kız Almaz: a slide whistle, "fiyuuu"
    kiz: function (c, t) { tone(c, "sine", t, 0.75, [[0, 700], [0.28, 1900], [0.72, 950]], 0.35, 0.03); tone(c, "sine", t, 0.75, [[0, 1400], [0.28, 3800], [0.72, 1900]], 0.04, 0.03); },
    // Son İki: the sad trombone, "wah wah wah waaah"
    soniki: function (c, t, last) {
      var notes = last ? [[0, 233, 0.3], [0.32, 220, 0.3], [0.64, 208, 0.3], [0.96, 196, 1.0]] : [[0, 233, 0.3], [0.32, 220, 0.45]];
      notes.forEach(function (n, i) {
        var end = n[2], freqs = [[0, n[1]], [end, n[1] * 0.985]];
        tone(c, "sawtooth", t + n[0], end, freqs, 0.4, 0.03, function (f, t0) { f.setValueAtTime(350, t0 + n[0]); f.exponentialRampToValueAtTime(1400, t0 + n[0] + 0.1); f.exponentialRampToValueAtTime(500, t0 + n[0] + end); });
      });
    }
  };
  var sfxDone = {};
  function maybeSfx(v) {
    if (!v.game || !v.trick || v.trick.length !== 4) return;
    var type = v.game.type, cards = v.trick.map(function (p) { return p.card; });
    var key = v.code + ":" + v.handIndex + ":" + v.trickNo;
    if (sfxDone[key]) return;
    var c;
    if (type === "rifki") { if (cards.indexOf("H13") < 0) return; sfxDone[key] = true; playDoing(); return; }
    if (type === "el") { sfxDone[key] = true; c = sfxCtx(); if (c) SFX.el(c, c.currentTime); return; }
    if (type === "soniki") { if (v.trickNo < 11) return; sfxDone[key] = true; c = sfxCtx(); if (c) SFX.soniki(c, c.currentTime, v.trickNo >= 12); return; }
    if (!SFX[type] || !cards.some(function (x) { return K.isPenaltyCard(type, x); })) return;
    sfxDone[key] = true; c = sfxCtx(); if (c) SFX[type](c, c.currentTime);
  }

  function maybeSplash(v) {
    if (v.game && v.game.type === "kupa" && v.phase === "play") return maybeDancer(v);
    if (v.game && v.game.type === "king" && v.phase === "play") {
      var kk = v.code + ":" + v.handIndex + ":king";
      if (splashDone[kk] || (v.trick || []).length || v.trickNo) { splashDone[kk] = true; return; }
      splashDone[kk] = true;
      var ks = $("splash");
      ks.querySelector(".splash-t").textContent = "👑 KING!";
      ks.querySelector("img").style.display = "none";
      var sub = ks.querySelector(".splash-s");
      sub.textContent = (v.game.by === v.you && !v.spectator ? "Siz" : nameOf(v, v.game.by)) + " King dedi · Koz " + K.SUIT_NAME[v.game.trump] + " " + K.SUIT_SYMBOL[v.game.trump] + " · en az " + K.KING_NEED + " el";
      sub.classList.remove("hidden");
      ks.setAttribute("aria-label", "King");
      ks.classList.remove("hidden");
      clearTimeout(ks._t);
      ks._t = setTimeout(function () { ks.classList.add("hidden"); }, 3500);
      return;
    }
    var st = v.game && SPLASH[v.game.type];
    if (!st || v.phase !== "play") return;
    var key = v.code + ":" + v.handIndex;
    if (splashDone[key]) return;
    splashDone[key] = true;
    if ((v.trick || []).length || v.trickNo) return; // joined mid-hand: no splash
    var s = $("splash");
    s.querySelector(".splash-t").textContent = st.title; s.querySelector("img").src = st.img; s.querySelector("img").style.display = ""; s.querySelector(".splash-s").classList.add("hidden"); s.setAttribute("aria-label", st.label);
    s.classList.remove("hidden");
    clearTimeout(s._t);
    s._t = setTimeout(function () { s.classList.add("hidden"); }, 3000);
  }


  /* ---------------- treats from a yancı: tea in tulip glasses, oralet, bananas, pink drinks ---------------- */
  // every treat is served in an ince belli (tulip) tea glass on a saucer; only the colour changes
  function tulipGlass(fill, steam) {
    return '<svg viewBox="0 0 64 80" width="100%" height="100%">' +
      '<ellipse cx="32" cy="72" rx="24" ry="6" fill="#E9E2D0" stroke="#B9AE95"/><ellipse cx="32" cy="70" rx="11" ry="3" fill="#CFC6AE"/>' +
      '<path d="M19 12 Q17 30 25 40 Q29 46 25 56 Q22 64 26 68 L38 68 Q42 64 39 56 Q35 46 39 40 Q47 30 45 12 Z" fill="rgba(255,255,255,.35)" stroke="#E8E8E8" stroke-width="1.5"/>' +
      '<path d="M20.5 20 Q19.5 31 26 39.5 Q30 46 26 55.5 Q23.5 63 27 67 L37 67 Q40.5 63 38 55.5 Q34 46 38 39.5 Q44.5 31 43.5 20 Z" fill="' + fill + '"/>' +
      '<path d="M22 22 Q22 30 26 35" stroke="rgba(255,255,255,.5)" stroke-width="2" fill="none"/>' +
      (steam ? '<path d="M27 8 q-3 -4 0 -7 M35 8 q3 -4 0 -7" stroke="rgba(255,255,255,.7)" stroke-width="1.6" fill="none"/>' : "") +
      '</svg>';
  }
  var TREAT_SVG = { cay: tulipGlass("#B3261E", true), oralet: tulipGlass("#F28C1B", false), muz: tulipGlass("#F2DA62", false), pembe: tulipGlass("#FF6FA8", false) };
  var TREAT_NAMES = { cay: "çay", oralet: "oralet", muz: "muzlu içecek", pembe: "pembe içecek" };
  var treatSeen = {};
  function treatEl(kind, size) {
    var d = document.createElement("div");
    d.className = "treat-item";
    d.style.width = size + "px"; d.style.height = (size * 1.25) + "px";
    d.innerHTML = TREAT_SVG[kind]; // fixed markup written here, never data from other viewers
    d.title = TREAT_NAMES[kind];
    return d;
  }
  function maybeTreat(v) {
    if (!v.treat || treatSeen[v.treat.id]) return;
    treatSeen[v.treat.id] = true;
    var layer = $("treats"); clear(layer);
    var kinds = ["cay", "oralet", "muz", "pembe"];
    var msg = "☕ " + v.treat.name + " ikram etti";
    if (v.phase === "lobby") { toast(msg); return; }
    // a small line at the table's edge; the glasses slip quietly from there to each player
    var note = $("treat-note");
    note.textContent = msg; note.classList.remove("hidden");
    clearTimeout(note._t); note._t = setTimeout(function () { note.classList.add("hidden"); }, 9000);
    layer.classList.remove("hidden");
    var src = $("glabel").getBoundingClientRect();
    var offset = Math.floor(Math.random() * 4);
    var W = window.innerWidth, H = window.innerHeight;
    for (var s = 0; s < 4; s++) {
      var pos = relPos(v, s), target = $("info-" + pos) || $("plate-" + pos);
      var r = target.getBoundingClientRect();
      var size = Math.max(30, Math.min(46, W * 0.095));
      var tx = pos === "l" ? r.left + 4 : pos === "r" ? r.right - size - 4 : pos === "t" ? r.left + r.width / 2 - 70 - size : r.left + r.width / 2 + 70;
      var ty = pos === "t" ? r.bottom + 6 : pos === "b" ? r.top - size * 1.25 - 6 : r.bottom + 6;
      tx = Math.max(6, Math.min(W - size - 6, tx)); ty = Math.max(6, Math.min(H - size * 1.3 - 6, ty));
      var it = treatEl(kinds[(s + offset) % 4], size);
      it.style.left = Math.min(W - size - 6, src.right - size) + "px"; it.style.top = src.bottom + "px"; it.style.opacity = "0";
      layer.appendChild(it);
      (function (it, tx, ty, d) { setTimeout(function () { it.style.opacity = "1"; it.style.left = tx + "px"; it.style.top = ty + "px"; it.classList.add("landed"); }, 300 + d * 450); })(it, tx, ty, s);
    }
    setTimeout(function () { layer.classList.add("fade"); }, 11000);
    setTimeout(function () { layer.classList.add("hidden"); layer.classList.remove("fade"); clear(layer); }, 12000);
  }


  /* ---------------- "Kupa Almaz": a dancer takes the floor for 2 seconds ---------------- */
  var dancerDone = {};
  function maybeDancer(v) {
    var key = v.code + ":" + v.handIndex;
    if (dancerDone[key]) return;
    dancerDone[key] = true;
    if ((v.trick || []).length || v.trickNo) return;
    var d = $("dancer");
    $("dancer-who").textContent = v.chooser === v.you && !v.spectator ? "Seçen: Siz" : "Seçen: " + nameOf(v, v.chooser);
    d.classList.remove("hidden");
    clearTimeout(d._t);
    d._t = setTimeout(function () { d.classList.add("hidden"); }, 2000);
  }

  var redealSeen = {};
  function maybeRedealNote(v) {
    if (!v.redeal) return;
    var key = v.code + ":" + v.handIndex + ":" + v.redeal.count;
    if (redealSeen[key]) return;
    redealSeen[key] = true;
    var who = v.redeal.seat === v.you && !v.spectator ? "Sizin" : nameOf(v, v.redeal.seat) + " adlı oyuncunun";
    toast(who + " elinde tek " + (v.redeal.card === "H14" ? "kupa as" : "kupa papaz") + " vardı. Kartlar yeniden dağıtıldı, " + (v.chooser === v.you && !v.spectator ? "oyunu yeniden seçin." : nameOf(v, v.chooser) + " oyunu yeniden seçiyor."));
  }

  /* ---------------- LEAVE THE TABLE ---------------- */
  function exitTable() {
    try { if (voice.on) voiceLeave(); } catch (e) { }
    try { localStorage.removeItem("king-last"); } catch (e) { }
    if (role === "host" && host) {
      Object.keys(host.conns).forEach(function (k) { host.conns[k].send({ t: "err", fatal: true, msg: "Masayı kuran kişi masayı kapattı." }); });
      try { localStorage.removeItem(hostKey()); } catch (e) { }
      Object.keys(host.timers).forEach(function (k) { clearTimeout(host.timers[k]); });
      setTimeout(function () { try { myPeer && myPeer.destroy(); } catch (e) { } location.href = location.pathname + (LOCAL ? "?yerel=1" : ""); }, 400);
      return;
    }
    if (client) { client.fatal = true; try { client.handle && client.handle.close(); } catch (e) { } }
    location.href = location.pathname + (LOCAL ? "?yerel=1" : "");
  }

  /* ---------------- START ---------------- */
  function rememberTable() { if (!LOCAL) store("king-last", JSON.stringify({ code: code, t: Date.now() })); }
  function boot() {
    $("name").value = myName;
    if (!code) {
      try {
        var last = JSON.parse(store("king-last") || "null");
        if (last && last.code && Date.now() - last.t < 24 * 3600 * 1000) {
          var b = $("btn-last");
          b.textContent = "Son masaya dön (" + last.code + ")";
          b.classList.remove("hidden");
          b.addEventListener("click", function () { location.search = "?masa=" + last.code; });
        }
      } catch (e) { }
    }
    var iAmHost = code && !LOCAL ? !!store(hostKey()) : false;
    if (code && !iAmHost) {
      $("start-host").classList.add("hidden");
      $("start-join").classList.remove("hidden");
      $("join-code").textContent = code;
    }
    if (code && iAmHost && myName) { startHost(); return; }
    show("start");
  }
  function needName() {
    var n = $("name").value.trim().slice(0, 16);
    if (!n) { $("start-status").textContent = "Lütfen adınızı yazın."; $("name").focus(); return null; }
    myName = n; store("king-name", n); return n;
  }
  $("btn-create").addEventListener("click", function () {
    if (!needName()) return;
    if (typeof Peer === "undefined" && !LOCAL) { $("start-status").textContent = "Bağlantı kütüphanesi yüklenemedi. Sayfayı yenileyin."; return; }
    code = randId(5, CODE_CHARS);
    store(hostKey(), "1");
    history.replaceState(null, "", "?masa=" + code + (LOCAL ? "&yerel=1" : ""));
    startHost();
  });
  $("btn-join").addEventListener("click", function () {
    if (!needName()) return;
    $("btn-join").disabled = true; $("btn-watch").disabled = true;
    $("start-status").textContent = "Masaya bağlanılıyor…";
    startClient(false);
  });
  $("btn-watch").addEventListener("click", function () {
    if (!needName()) return;
    $("btn-join").disabled = true; $("btn-watch").disabled = true;
    $("start-status").textContent = "Masaya yancı olarak bağlanılıyor…";
    startClient(true);
  });
  $("btn-start").addEventListener("click", hostStart);
  $("btn-copy").addEventListener("click", function () {
    var i = $("share-link"); i.select();
    (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(function () { toast("Bağlantı kopyalandı"); }, function () { document.execCommand && document.execCommand("copy"); toast("Bağlantı kopyalandı"); });
  });
  $("btn-scores").addEventListener("click", function () { openOverlay("scores"); });
  $("btn-voice").addEventListener("click", function () { if (voice.on) voiceLeave(); else voiceJoin(); });
  $("btn-mute").addEventListener("click", voiceMute);
  $("btn-exit").addEventListener("click", function () { openOverlay("exit"); });
  $("btn-menu").addEventListener("click", function () { openOverlay("menu"); });
  $("splash").addEventListener("click", function () { $("splash").classList.add("hidden"); });
  $("dancer").addEventListener("click", function () { $("dancer").classList.add("hidden"); });
  $("btn-exit-lobby").addEventListener("click", function () { openOverlay("exit"); });
  $("btn-rules").addEventListener("click", function () { openOverlay("rules"); });
  $("btn-records").addEventListener("click", function () { openOverlay("records"); });
  ownerUI();
  $("overlay").addEventListener("click", function (e) { if (e.target === $("overlay") && overlayMode) closeOverlay(); });
  window.addEventListener("resize", function () { if (lastView && lastView.phase !== "lobby") renderTable(lastView); });
  setInterval(function () { if (lastView && lastView.phase === "handEnd" && !overlayMode) { lastView.now += 1000; renderOverlay(lastView); } }, 1000);
  /* ---------------- install as an app ---------------- */
  var deferredPrompt = null;
  var standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if ("serviceWorker" in navigator && window.isSecureContext && !LOCAL) {
    navigator.serviceWorker.register("sw.js").catch(function () { });
  }
  if (!standalone) {
    $("install-box").classList.remove("hidden");
    window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferredPrompt = e; });
    $("btn-install").addEventListener("click", function () {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(function () { deferredPrompt = null; });
        return;
      }
      $(isIOS ? "install-ios" : "install-other").classList.remove("hidden");
    });
    window.addEventListener("appinstalled", function () { $("install-box").classList.add("hidden"); toast("King telefonunuza yüklendi."); });
  }
  boot();
})();
