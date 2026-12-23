// BotArena screens, all driven by the real duel engine (duel-engine.js):
// Arena live duel, Replay from seed, Leaderboard round-robin, version
// comparison, and the Developer page with duel-log JSON export / import.
(function () {
  'use strict';
  var E = window.BotArenaEngine;
  var B = window.BotArenaBots;
  var params = new URLSearchParams(window.location.search);

  function el(id) { return document.getElementById(id); }
  function botOptions(selectedId, bots) {
    return (bots || B.ALL_BOTS).map(function (b) {
      return '<option value="' + b.id + '"' + (b.id === selectedId ? ' selected' : '') + '>' + b.name + '</option>';
    }).join('');
  }
  function pips(left, color) {
    var out = '';
    for (var i = 0; i < E.START_CAPACITY; i++) {
      out += '<span class="pip' + (i < left ? ' on' : '') + '" style="color:' + color + '"></span>';
    }
    return out;
  }

  // Flatten a duel log into 60 steps with running totals per bot.
  function flattenDuel(log) {
    var steps = [];
    var total = { A: 0, B: 0 };
    log.legs.forEach(function (leg, legIdx) {
      leg.forEach(function (entry) {
        var aIsSeat1 = legIdx === 0;
        var bidA = entry.bids[aIsSeat1 ? 0 : 1];
        var bidB = entry.bids[aIsSeat1 ? 1 : 0];
        if (entry.winnerBotId === log.botA) total.A += entry.profit;
        if (entry.winnerBotId === log.botB) total.B += entry.profit;
        steps.push({
          entry: entry, bidA: bidA, bidB: bidB,
          capA: aIsSeat1 ? entry.capacityAfter.seat1 : entry.capacityAfter.seat2,
          capB: aIsSeat1 ? entry.capacityAfter.seat2 : entry.capacityAfter.seat1,
          totalA: total.A, totalB: total.B,
        });
      });
    });
    return steps;
  }

  function seedHashStrip(log, huge) {
    return '<div class="seedhash' + (huge ? ' huge' : '') + '">' +
      '<span><span class="k">SEED&nbsp;&nbsp;</span><span class="v">' + log.seed + '</span></span>' +
      '<span><span class="k">DUEL-LOG HASH&nbsp;&nbsp;</span><span class="v">#' + log.hash + '</span></span>' +
      '<span class="k">SAME SEED + BOTS = SAME LOG</span></div>';
  }

  function orderStrip(log, steps, step) {
    var cells = steps.map(function (s, i) {
      var bot = s.entry.winnerBotId ? B.botById(s.entry.winnerBotId) : null;
      var cls = 'cell' + (i >= step ? ' future' : '') + (i === step - 1 ? ' now' : '');
      var bg = i < step && bot ? ' style="background:' + bot.color + '"' : '';
      return '<span class="' + cls + '"' + bg + ' title="Leg ' + s.entry.leg + ' order ' + s.entry.order + '">' +
        (i % 30 + 1) + '</span>';
    }).join('');
    return '<div class="strip">' + cells + '</div>';
  }

  function botCard(bot, seat, score, capacity, bidInfo, entry) {
    var bid = bidInfo ? bidInfo.bid : null;
    var pct = bid === null ? 0 : Math.round(100 * bid / entry.ceiling);
    var costPct = Math.round(100 * entry.cost / entry.ceiling);
    var note = !bidInfo ? 'waiting for first order'
      : bid === null ? 'passed' + (bidInfo.problem && bidInfo.problem !== 'passed' ? ' (' + bidInfo.problem + ')' : '')
      : bidInfo.problem ? 'invalid: ' + bidInfo.problem
      : 'valid · profit if won: ' + (bid - entry.cost);
    return '<div class="panel botcard" style="border-top-color:' + bot.color + '">' +
      '<div class="name" style="color:' + bot.color + '">' + bot.name + ' <span class="seat">SEAT ' + seat + '</span></div>' +
      '<div class="tag">' + bot.tagline + '</div>' +
      '<div class="scorelabel">TOTAL SCORE</div><div class="bigscore">' + score + '</div>' +
      '<div class="scorelabel">CAPACITY LEFT ' + capacity + ' / ' + E.START_CAPACITY + '</div>' +
      '<div class="pips">' + pips(capacity, bot.color) + '</div>' +
      '<div class="bidrow"><span class="scorelabel">SEALED BID</span><div class="bidnum" style="color:' + bot.color + '">' +
      (bid === null ? 'PASS' : bid) + '</div>' +
      '<div class="bidbar" style="color:' + bot.color + '"><div class="bidfill" style="width:' + pct + '%"></div>' +
      '<div class="costmark" style="left:' + costPct + '%" title="cost"></div></div>' +
      '<div class="bidnote">' + note + ' · red = cost ' + entry.cost + ', end = ceiling ' + entry.ceiling + '</div></div></div>';
  }

  function orderCard(log, stepInfo, step) {
    var entry = stepInfo.entry;
    var winner = entry.winnerBotId ? B.botById(entry.winnerBotId) : null;
    var sizePips = '';
    for (var i = 0; i < entry.size; i++) sizePips += '<span class="pip"></span>';
    return '<div class="panel ordercard">' +
      '<div class="ono">DELIVERY ORDER</div>' +
      '<div class="leg">Leg ' + entry.leg + ' of 2 · Order ' + entry.order + ' / 30' +
      (entry.leg === 2 ? ' · seats swapped' : '') + '</div>' +
      '<div class="orderfacts">' +
      '<div class="fact"><div class="fv">' + entry.size + '</div><div class="fk">CAPACITY NEEDED</div><div class="sizepips">' + sizePips + '</div></div>' +
      '<div class="fact"><div class="fv">' + entry.ceiling + '</div><div class="fk">PRICE CEILING</div></div>' +
      '<div class="fact"><div class="fv">' + entry.cost + '</div><div class="fk">COST (3 / UNIT)</div></div></div>' +
      '<div class="winner' + (winner ? '' : ' none') + '">' +
      (winner ? 'Winner: ' + winner.name + ' · +' + entry.profit + ' pts' : 'No winner — nobody earns') + '</div>' +
      '<div class="reason">' + entry.reason + '</div>' +
      '<div class="reason">Step ' + step + ' / 60 · running total ' +
      B.botById(log.botA).name + ' ' + stepInfo.totalA + ' — ' + stepInfo.totalB + ' ' + B.botById(log.botB).name + '</div></div>';
  }

  function scoreChart(log, steps, step) {
    var botA = B.botById(log.botA), botB = B.botById(log.botB);
    var max = Math.max(10, log.totals.botA, log.totals.botB);
    function line(key, color) {
      var pts = steps.slice(0, step).map(function (s, i) {
        return (i / 59 * 1160 + 20) + ',' + (118 - s[key] / max * 104);
      }).join(' ');
      return pts ? '<polyline points="' + pts + '" fill="none" stroke="' + color + '" stroke-width="3.5"/>' : '';
    }
    return '<svg viewBox="0 0 1200 132" width="100%" height="68" role="img" aria-label="score chart">' +
      '<line x1="20" y1="118" x2="1180" y2="118" stroke="#2c3a5e" stroke-width="2"/>' +
      '<line x1="600" y1="8" x2="600" y2="118" stroke="#2c3a5e" stroke-dasharray="5 5"/>' +
      '<text x="606" y="22" fill="#93a3c4" font-size="15" font-weight="700">LEG 2 · SEATS SWAPPED</text>' +
      line('totalA', botA.color) + line('totalB', botB.color) +
      '<text x="24" y="22" fill="' + botA.color + '" font-size="16" font-weight="800">' + botA.name + ' ' + (step ? steps[step - 1].totalA : 0) + '</text>' +
      '<text x="1040" y="22" fill="' + botB.color + '" font-size="16" font-weight="800">' + botB.name + ' ' + (step ? steps[step - 1].totalB : 0) + '</text></svg>';
  }

  var RULES_STRIP = '<div class="rules"><b>Rules:</b> 30 orders per leg · size 1–5 · ceiling 8–28 · ' +
    'each bot starts a leg with <b>24 capacity</b> · cost <b>3 / unit</b> · valid bid = whole number, ' +
    '<b>above cost, at or below ceiling</b>, enough capacity · <b>lowest valid bid wins</b> · equal bids → ' +
    '<b>Seat 1 priority</b> · winner spends capacity, earns <b>bid − cost</b> · sequence played twice, ' +
    '<b>seats swapped</b> · higher total wins, equal totals draw.</div>';

  // ---------------- Arena / live duel ----------------
  var arena = { log: null, steps: [], step: 0, timer: null };
  function renderArenaScreen() {
    var aId = el('arena-a') ? el('arena-a').value : (params.get('a') || 'taktik');
    var bId = el('arena-b') ? el('arena-b').value : (params.get('b') || 'marge');
    var seed = el('arena-seed') ? el('arena-seed').value : (params.get('seed') || 'arena-14');
    if (!arena.log || arena.log.botA !== aId || arena.log.botB !== bId || arena.log.seed !== String(seed)) {
      arena.log = E.runDuel(B.botById(aId), B.botById(bId), seed);
      arena.steps = flattenDuel(arena.log);
      arena.step = Math.min(60, parseInt(params.get('step') || '0', 10) || 0);
    }
    var log = arena.log, step = arena.step;
    var cur = step > 0 ? arena.steps[step - 1] : arena.steps[0];
    var botA = B.botById(log.botA), botB = B.botById(log.botB);
    var leg = cur.entry.leg;
    el('screen-arena').innerHTML =
      '<div class="controls">' +
      '<label>Bot A<select id="arena-a">' + botOptions(log.botA) + '</select></label>' +
      '<label>Bot B<select id="arena-b">' + botOptions(log.botB) + '</select></label>' +
      '<label>Seed<input type="text" id="arena-seed" value="' + log.seed + '" size="12"></label>' +
      '<button class="btn primary" id="arena-new">New duel</button>' +
      '<button class="btn" id="arena-back">◀ Step back</button>' +
      '<button class="btn primary" id="arena-play">' + (arena.timer ? 'Pause' : 'Play ▶') + '</button>' +
      '<button class="btn" id="arena-fwd">Step forward ▶</button>' +
      '<span style="font-size:17px;font-weight:800">Leg ' + leg + ' · Order ' + cur.entry.order + '/30 · step ' + step + '/60</span></div>' +
      seedHashStrip(log, false) +
      '<div class="duelgrid">' +
      botCard(botA, leg === 1 ? 1 : 2, step ? cur.totalA : 0, step ? cur.capA : 24, step ? cur.bidA : null, cur.entry) +
      orderCard(log, cur, step) +
      botCard(botB, leg === 1 ? 2 : 1, step ? cur.totalB : 0, step ? cur.capB : 24, step ? cur.bidB : null, cur.entry) +
      '</div>' + orderStrip(log, arena.steps, step) +
      '<div class="panel" style="margin-top:12px;padding:8px 14px">' + scoreChart(log, arena.steps, step) + '</div>' +
      RULES_STRIP;
    el('arena-new').onclick = function () { stopArena(); arena.log = null; params.delete('step'); renderArenaScreen(); };
    el('arena-a').onchange = el('arena-b').onchange = function () { stopArena(); arena.log = null; arena.step = 0; renderArenaScreen(); };
    el('arena-back').onclick = function () { stopArena(); arena.step = Math.max(0, arena.step - 1); renderArenaScreen(); };
    el('arena-fwd').onclick = function () { stopArena(); arena.step = Math.min(60, arena.step + 1); renderArenaScreen(); };
    el('arena-play').onclick = function () {
      if (arena.timer) { stopArena(); renderArenaScreen(); return; }
      if (arena.step >= 60) arena.step = 0;
      arena.timer = setInterval(function () {
        arena.step = Math.min(60, arena.step + 1);
        if (arena.step >= 60) stopArena();
        renderArenaScreen();
      }, 650);
      renderArenaScreen();
    };
  }
  function stopArena() { if (arena.timer) { clearInterval(arena.timer); arena.timer = null; } }

  // ---------------- Replay from seed ----------------
  var replay = { log: null, steps: [], step: 18 };
  function renderReplayScreen() {
    if (!replay.log) {
      replay.log = E.runDuel(B.botById(params.get('a') || 'taktik'), B.botById(params.get('b') || 'marge'),
        params.get('seed') || 'arena-14');
      replay.steps = flattenDuel(replay.log);
      replay.step = Math.min(60, Math.max(1, parseInt(params.get('rstep') || '14', 10) || 14));
    }
    var log = replay.log, step = replay.step, cur = replay.steps[step - 1];
    var botA = B.botById(log.botA), botB = B.botById(log.botB);
    var entry = cur.entry;
    function bidText(info) {
      return info.bid === null ? 'passed' : 'bid ' + info.bid + (info.problem ? ' (invalid: ' + info.problem + ')' : ' (valid)');
    }
    var why = '<b>' + botA.name + '</b> ' + bidText(cur.bidA) + ' · <b>' + botB.name + '</b> ' + bidText(cur.bidB) +
      ' · order needs ' + entry.size + ' capacity, ceiling ' + entry.ceiling + ', cost ' + entry.cost + '.<br>' +
      '<b>Why:</b> ' + entry.reason +
      (entry.winnerBotId ? ' Winner earns ' + entry.profit + ' pts and spends ' + entry.size + ' capacity.' : ' No capacity spent.') +
      '<br>Capacity after: ' + botA.name + ' ' + cur.capA + ' · ' + botB.name + ' ' + cur.capB +
      ' — running total ' + cur.totalA + ' : ' + cur.totalB + '.';
    var rows = replay.steps.slice(Math.max(0, step - 6), step).map(function (s, i) {
      var w = s.entry.winnerBotId ? B.botById(s.entry.winnerBotId).name : 'nobody';
      return '<tr><td>L' + s.entry.leg + ' #' + s.entry.order + '</td><td>' + s.entry.size + 'u · ceil ' + s.entry.ceiling + '</td>' +
        '<td>' + (s.bidA.bid === null ? 'pass' : s.bidA.bid) + '</td>' +
        '<td>' + (s.bidB.bid === null ? 'pass' : s.bidB.bid) + '</td>' +
        '<td>' + w + (s.entry.profit ? ' +' + s.entry.profit : '') + '</td><td>' + s.totalA + ' : ' + s.totalB + '</td></tr>';
    }).join('');
    el('screen-replay').innerHTML =
      '<h2 class="screen-title">Replay — reopen any duel from its seed</h2>' +
      '<div class="sub">Same seed + same two bots always rebuilds the identical log. Step through every order and read why it was won or lost.</div>' +
      '<div class="controls">' +
      '<label>Bot A<select id="replay-a">' + botOptions(log.botA) + '</select></label>' +
      '<label>Bot B<select id="replay-b">' + botOptions(log.botB) + '</select></label>' +
      '<label>Seed<input type="text" id="replay-seed" value="' + log.seed + '" size="12"></label>' +
      '<button class="btn primary" id="replay-load">Load replay</button>' +
      '<button class="btn" id="replay-back">◀ Back</button>' +
      '<button class="btn" id="replay-fwd">Forward ▶</button>' +
      '<span style="font-size:17px;font-weight:800">Leg ' + entry.leg + ' · Order ' + entry.order + '/30 · step ' + step + '/60</span></div>' +
      seedHashStrip(log, true) +
      '<div class="controls" style="margin-bottom:12px"><input type="range" id="replay-slider" min="1" max="60" value="' + step + '"></div>' +
      '<div class="cols"><div class="panel"><div class="why">' + why + '</div>' + orderStrip(log, replay.steps, step) + '</div>' +
      '<div class="panel"><table class="logtable"><tr><th>Order</th><th>Task</th><th>' + botA.name + '</th><th>' + botB.name + '</th><th>Winner</th><th>Total</th></tr>' + rows + '</table>' +
      '<div class="reason">Final: ' + botA.name + ' ' + log.totals.botA + ' — ' + log.totals.botB + ' ' + botB.name +
      (log.winnerBotId ? ' · ' + B.botById(log.winnerBotId).name + ' wins the duel' : ' · draw') + '</div></div></div>' +
      '<div class="panel" style="margin-top:12px;padding:8px 14px">' + scoreChart(log, replay.steps, step) + '</div>' + RULES_STRIP;
    el('replay-load').onclick = function () {
      replay.log = E.runDuel(B.botById(el('replay-a').value), B.botById(el('replay-b').value), el('replay-seed').value);
      replay.steps = flattenDuel(replay.log); replay.step = 1; renderReplayScreen();
    };
    el('replay-back').onclick = function () { replay.step = Math.max(1, replay.step - 1); renderReplayScreen(); };
    el('replay-fwd').onclick = function () { replay.step = Math.min(60, replay.step + 1); renderReplayScreen(); };
    el('replay-slider').oninput = function () { replay.step = parseInt(this.value, 10); renderReplayScreen(); };
  }

  // ---------------- Leaderboard round-robin ----------------
  function computeLeaderboard() {
    var table = {};
    B.BUILT_IN_BOTS.forEach(function (b) { table[b.id] = { bot: b, w: 0, d: 0, l: 0, pts: 0, score: 0, played: 0 }; });
    for (var i = 0; i < B.BUILT_IN_BOTS.length; i++) {
      for (var j = i + 1; j < B.BUILT_IN_BOTS.length; j++) {
        var a = B.BUILT_IN_BOTS[i], b = B.BUILT_IN_BOTS[j];
        for (var s = 1; s <= 6; s++) {
          // Both seat orders: A starts in Seat 1, then B starts in Seat 1.
          [[a, b], [b, a]].forEach(function (pair) {
            var log = E.runDuel(pair[0], pair[1], 'league-' + s);
            var first = table[pair[0].id], second = table[pair[1].id];
            first.score += log.totals.botA; second.score += log.totals.botB;
            first.played++; second.played++;
            if (log.totals.botA > log.totals.botB) { first.w++; second.l++; first.pts += 3; }
            else if (log.totals.botA < log.totals.botB) { second.w++; first.l++; second.pts += 3; }
            else { first.d++; second.d++; first.pts++; second.pts++; }
          });
        }
      }
    }
    return Object.keys(table).map(function (k) { return table[k]; })
      .sort(function (x, y) { return y.pts - x.pts || y.score - x.score; });
  }
  function renderLeaderboardScreen() {
    var rows = computeLeaderboard();
    var maxPts = rows[0].pts;
    var body = rows.map(function (r, i) {
      return '<tr><td>' + (i + 1) + '</td><td><span class="dot" style="background:' + r.bot.color + '"></span>' + r.bot.name + '</td>' +
        '<td>' + r.w + '</td><td>' + r.d + '</td><td>' + r.l + '</td><td style="font-size:21px;font-weight:900">' + r.pts + '</td>' +
        '<td><div class="ptsbar"><div class="ptsfill" style="width:' + Math.round(100 * r.pts / maxPts) + '%"></div></div></td>' +
        '<td>' + (r.score / r.played).toFixed(1) + '</td><td>' + r.score + '</td></tr>';
    }).join('');
    var roster = B.BUILT_IN_BOTS.map(function (b) {
      return '<div><span class="rn" style="color:' + b.color + '">' + b.name + '</span><div class="rt">' + b.tagline + '</div></div>';
    }).join('');
    el('screen-leaderboard').innerHTML =
      '<h2 class="screen-title">Leaderboard — round-robin of all built-in bots</h2>' +
      '<div class="sub">Every pair plays <b>both seat orders</b> on 6 fixed seeds (league-1 … league-6): 12 duels per pair, ' +
      '180 duels in all, each duel two legs with seats swapped. Win = 3 pts, draw = 1, loss = 0. ' +
      'Cheap volume burns capacity early — margin and adaptive pricing top the table.</div>' +
      '<div class="cols"><div class="panel"><table><tr><th>#</th><th>Bot</th><th>W</th><th>D</th><th>L</th><th>Pts</th><th></th><th>Avg score</th><th>Total</th></tr>' +
      body + '</table></div>' +
      '<div class="panel roster"><div class="scorelabel">BUILT-IN BOTS (ALL DETERMINISTIC)</div>' + roster + '</div></div>' +
      RULES_STRIP;
  }

  // ---------------- Version comparison ----------------
  function compareVersions(xId, yId, opponentIds, seedBase) {
    var perOpponent = [], changedByOpp = [], totalX = 0, totalY = 0;
    opponentIds.forEach(function (oppId) {
      var opp = B.botById(oppId), sx = 0, sy = 0, changed = [];
      for (var s = 1; s <= 3; s++) {
        var seed = seedBase + '-' + s;
        var logX = E.runDuel(B.botById(xId), opp, seed);
        var logY = E.runDuel(B.botById(yId), opp, seed);
        sx += logX.totals.botA; sy += logY.totals.botA;
        var flatX = flattenDuel(logX), flatY = flattenDuel(logY);
        flatX.forEach(function (fx, i) {
          var fy = flatY[i];
          var xWon = fx.entry.winnerBotId === xId, yWon = fy.entry.winnerBotId === yId;
          if ((xWon !== yWon || fx.entry.profit !== fy.entry.profit) && changed.length < 60) {
            changed.push({ opp: opp.name, seed: seed, leg: fx.entry.leg, order: fx.entry.order,
              size: fx.entry.size, ceiling: fx.entry.ceiling,
              xText: xWon ? 'won +' + fx.entry.profit : 'lost/passed',
              yText: yWon ? 'won +' + fy.entry.profit : 'lost/passed' });
          }
        });
      }
      perOpponent.push({ opp: opp, x: sx / 3, y: sy / 3 });
      changedByOpp.push(changed);
      totalX += sx; totalY += sy;
    });
    var interleaved = [];
    for (var k = 0; interleaved.length < 60; k++) {
      var added = false;
      changedByOpp.forEach(function (list) { if (list[k]) { interleaved.push(list[k]); added = true; } });
      if (!added) break;
    }
    return { perOpponent: perOpponent, changed: interleaved, totalX: totalX / 9, totalY: totalY / 9 };
  }
  function renderVersionComparison() {
    var xId = el('cmp-x') ? el('cmp-x').value : 'taktik-v1';
    var yId = el('cmp-y') ? el('cmp-y').value : 'taktik-v2';
    var opps = ['cmp-o1', 'cmp-o2', 'cmp-o3'].map(function (id, i) {
      return el(id) ? el(id).value : ['sprint', 'marge', 'sniper'][i];
    });
    var seedBase = el('cmp-seed') ? el('cmp-seed').value : 'compare';
    var result = compareVersions(xId, yId, opps, seedBase);
    var xBot = B.botById(xId), yBot = B.botById(yId);
    var diff = result.totalY - result.totalX;
    var rows = result.perOpponent.map(function (r) {
      var d = r.y - r.x;
      return '<tr><td><span class="dot" style="background:' + r.opp.color + '"></span>' + r.opp.name + '</td>' +
        '<td>' + r.x.toFixed(1) + '</td><td>' + r.y.toFixed(1) + '</td>' +
        '<td class="' + (d >= 0 ? 'diff-pos' : 'diff-neg') + '">' + (d >= 0 ? '+' : '') + d.toFixed(1) + '</td></tr>';
    }).join('');
    var changedList = result.changed.slice(0, 7).map(function (c) {
      return '<li>vs ' + c.opp + ' · seed ' + c.seed + ' · leg ' + c.leg + ' order ' + c.order +
        ' (size ' + c.size + ', ceiling ' + c.ceiling + '): ' + xBot.name + ' ' + c.xText +
        ' → ' + yBot.name + ' ' + c.yText + '</li>';
    }).join('');
    el('screen-compare').innerHTML =
      '<h2 class="screen-title">Version comparison — same opponents, same seeds</h2>' +
      '<div class="sub">Version X and version Y each face the same three opponents on the same seeds (' +
      seedBase + '-1 … ' + seedBase + '-3), so every point of difference is the version change, not luck.</div>' +
      '<div class="controls">' +
      '<label>Version X<select id="cmp-x">' + botOptions(xId) + '</select></label>' +
      '<label>Version Y<select id="cmp-y">' + botOptions(yId) + '</select></label>' +
      '<label>Opponent 1<select id="cmp-o1">' + botOptions(opps[0]) + '</select></label>' +
      '<label>Opponent 2<select id="cmp-o2">' + botOptions(opps[1]) + '</select></label>' +
      '<label>Opponent 3<select id="cmp-o3">' + botOptions(opps[2]) + '</select></label>' +
      '<label>Seed base<input type="text" id="cmp-seed" value="' + seedBase + '" size="10"></label>' +
      '<button class="btn primary" id="cmp-run">Run comparison</button></div>' +
      '<div class="winner" style="margin:14px 0">' + yBot.name + ' vs ' + xBot.name + ': ' +
      '<span class="' + (diff >= 0 ? 'diff-pos' : 'diff-neg') + '">' + (diff >= 0 ? '+' : '') + diff.toFixed(1) +
      ' pts</span> average total (' + result.totalX.toFixed(1) + ' → ' + result.totalY.toFixed(1) + ')</div>' +
      '<div class="cols"><div class="panel"><table><tr><th>Opponent</th><th>' + xBot.name + ' avg</th><th>' + yBot.name + ' avg</th><th>Difference</th></tr>' +
      rows + '</table></div>' +
      '<div class="panel"><div class="scorelabel">ORDERS WHERE THE RESULT CHANGED (' + result.changed.length + ')</div>' +
      '<ul class="changed">' + changedList + '</ul></div></div>' +
      '<div class="panel devstrip"><span style="font-weight:900;font-size:17px">Developer:</span>' +
      '<code>bid(state) → integer | null</code><span>size · ceiling · cost · capacityLeft · ordersLeft · seat · rng()</span>' +
      '<button class="btn" id="cmp-dev">Bot interface + JSON export / import →</button></div>';
    el('cmp-run').onclick = renderVersionComparison;
    el('cmp-dev').onclick = function () { showScreen('developer'); };
  }

  // ---------------- Developer page ----------------
  function renderDeveloperPage() {
    if (!arena.log) renderArenaScreen();
    el('screen-developer').innerHTML =
      '<h2 class="screen-title">Developer — write a bot, move duel logs as JSON</h2>' +
      '<div class="sub">A bot is a JavaScript function that receives the visible state and returns a bid or pass. ' +
      'It never sees the opponent\'s bid or capacity. Keep it deterministic: use <code>state.rng()</code>, never Math.random.</div>' +
      '<div class="cols"><div>' +
      '<pre>const myBot = defineBot(\'my-bot\', \'MyBot\', \'tagline\', \'#ffffff\',\n' +
      '  function bid(state) {\n' +
      '    // state: orderIndex, ordersLeft, leg, seat,\n' +
      '    // size, ceiling, cost, capacityLeft, score, rng()\n' +
      '    if (state.capacityLeft &lt; state.size) return null; // pass\n' +
      '    return state.cost + 2; // valid if &lt;= state.ceiling\n' +
      '  });\n' +
      '// then push myBot into BUILT_IN_BOTS\n' +
      '// in src/bots-and-bot-interface.js — every\n' +
      '// screen picks it up automatically.</pre>' +
      '<div class="panel" style="margin-top:12px"><div class="scorelabel">ADD A BOT IN 3 STEPS</div>' +
      '<div class="changed">1. Write <code>bid(state)</code> — return a whole number above cost and at or below the ceiling, or null to pass.<br>' +
      '2. Register it with <code>defineBot(id, name, tagline, color, bid)</code> and add it to <code>BUILT_IN_BOTS</code>.<br>' +
      '3. Reload: Arena, Replay, Leaderboard and Compare include it; check it on the Leaderboard, then A/B it in Compare.</div></div></div>' +
      '<div><div class="panel"><div class="scorelabel">EXPORT DUEL LOG (JSON)</div>' +
      '<textarea id="dev-export" readonly>' + E.exportDuelLogJson(arena.log).replace(/</g, '&lt;') + '</textarea>' +
      '<button class="btn primary" id="dev-download" style="margin-top:8px">Download duel-log.json</button></div>' +
      '<div class="panel" style="margin-top:12px"><div class="scorelabel">IMPORT DUEL LOG (JSON)</div>' +
      '<textarea id="dev-import" placeholder="Paste a BotArena duel log JSON here — its hash is verified before it opens in Replay."></textarea>' +
      '<button class="btn primary" id="dev-load" style="margin-top:8px">Import &amp; open in Replay</button>' +
      '<div class="msg" id="dev-msg"></div></div></div></div>';
    el('dev-download').onclick = function () {
      var blob = new Blob([E.exportDuelLogJson(arena.log)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'botarena-duel-' + arena.log.seed + '-' + arena.log.hash + '.json';
      a.click();
      URL.revokeObjectURL(a.href);
    };
    el('dev-load').onclick = function () {
      try {
        replay.log = E.importDuelLogJson(el('dev-import').value);
        replay.steps = flattenDuel(replay.log);
        replay.step = 1;
        showScreen('replay');
      } catch (err) {
        el('dev-msg').textContent = 'Import failed: ' + err.message;
      }
    };
  }

  // ---------------- tabs / boot ----------------
  var renderers = {
    arena: renderArenaScreen, replay: renderReplayScreen,
    leaderboard: renderLeaderboardScreen, compare: renderVersionComparison,
    developer: renderDeveloperPage,
  };
  function showScreen(name) {
    stopArena();
    Object.keys(renderers).forEach(function (key) {
      el('screen-' + key).classList.toggle('active', key === name);
    });
    Array.prototype.forEach.call(el('tabs').children, function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-screen') === name);
    });
    renderers[name]();
  }
  Array.prototype.forEach.call(el('tabs').children, function (btn) {
    btn.onclick = function () { showScreen(btn.getAttribute('data-screen')); };
  });
  showScreen(params.get('shot') || params.get('screen') || 'arena');
})();
