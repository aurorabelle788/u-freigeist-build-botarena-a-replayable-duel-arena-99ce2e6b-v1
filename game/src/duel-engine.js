// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// Rules: 30 orders (size 1-5, ceiling 8-28), each bot starts a leg with 24
// capacity, cost is 3 points per capacity unit, a valid bid is an integer
// above cost and at or below the ceiling with enough capacity left, the
// lowest valid bid wins (equal bids go to Seat 1, the fixed seat priority),
// the winner spends the capacity and earns bid minus cost. The same order
// sequence is played twice with the seats swapped; higher total wins.
(function (global) {
  'use strict';

  var ORDERS_PER_LEG = 30;
  var START_CAPACITY = 24;
  var COST_PER_UNIT = 3;

  // --- deterministic randomness: FNV-1a seed hash + mulberry32 stream ---
  function hashSeedText(text) {
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function mulberry32(seedNumber) {
    var a = seedNumber >>> 0;
    return function nextRandom() {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // The 30 orders of a duel come only from the seed: same seed, same orders.
  function ordersFromSeed(seed) {
    var rng = mulberry32(hashSeedText('botarena-orders:' + String(seed)));
    var orders = [];
    for (var i = 0; i < ORDERS_PER_LEG; i++) {
      orders.push({
        index: i + 1,
        size: 1 + Math.floor(rng() * 5),        // 1..5 capacity units
        ceiling: 8 + Math.floor(rng() * 21),    // 8..28 points
      });
    }
    return orders;
  }

  function bidProblem(bid, size, ceiling, capacityLeft) {
    if (bid === null || bid === undefined) return 'passed';
    if (!Number.isInteger(bid)) return 'not a whole number';
    if (capacityLeft < size) return 'not enough capacity (' + capacityLeft + ' < ' + size + ')';
    if (bid <= COST_PER_UNIT * size) return 'at or below cost ' + COST_PER_UNIT * size;
    if (bid > ceiling) return 'above ceiling ' + ceiling;
    return null; // valid
  }

  // One leg: seat1Bot and seat2Bot bid on every order in sequence.
  // A bot only sees the order, the ceiling and its OWN remaining capacity.
  function playLeg(orders, seat1Bot, seat2Bot, seed, legNumber) {
    var seats = [
      { bot: seat1Bot, seat: 1, capacityLeft: START_CAPACITY, score: 0, won: 0 },
      { bot: seat2Bot, seat: 2, capacityLeft: START_CAPACITY, score: 0, won: 0 },
    ];
    var entries = [];
    orders.forEach(function (order, i) {
      var bids = seats.map(function (side) {
        var state = {
          orderIndex: i + 1,
          ordersLeft: ORDERS_PER_LEG - i,
          leg: legNumber,
          seat: side.seat,
          size: order.size,
          ceiling: order.ceiling,
          cost: COST_PER_UNIT * order.size,
          capacityLeft: side.capacityLeft,
          score: side.score,
          // Seeded per duel+leg+seat+order, so a random bot replays exactly.
          rng: mulberry32(hashSeedText(
            'botarena-bot:' + String(seed) + ':' + legNumber + ':' + side.seat + ':' + (i + 1))),
        };
        var bid = side.bot.bid(state);
        var problem = bidProblem(bid, order.size, order.ceiling, side.capacityLeft);
        return { botId: side.bot.id, seat: side.seat, bid: bid == null ? null : bid, problem: problem };
      });

      var valid = bids.filter(function (b) { return b.problem === null; });
      var winner = null;
      var reason;
      if (valid.length === 0) {
        reason = 'No valid bid — order goes to nobody.';
      } else if (valid.length === 1) {
        winner = valid[0];
        reason = 'Only valid bid wins.';
      } else if (valid[0].bid === valid[1].bid) {
        winner = valid[0]; // bids[0] is Seat 1: fixed seat priority
        reason = 'Equal bids ' + valid[0].bid + ' — Seat 1 priority decides.';
      } else {
        winner = valid[0].bid < valid[1].bid ? valid[0] : valid[1];
        reason = 'Lowest valid bid ' + winner.bid + ' beats ' +
          (winner === valid[0] ? valid[1].bid : valid[0].bid) + '.';
      }

      var profit = 0;
      if (winner) {
        var side = seats[winner.seat - 1];
        profit = winner.bid - COST_PER_UNIT * order.size;
        side.capacityLeft -= order.size;
        side.score += profit;
        side.won += 1;
      }
      entries.push({
        leg: legNumber,
        order: order.index,
        size: order.size,
        ceiling: order.ceiling,
        cost: COST_PER_UNIT * order.size,
        bids: bids,
        winnerBotId: winner ? winner.botId : null,
        winnerSeat: winner ? winner.seat : null,
        profit: profit,
        reason: reason,
        capacityAfter: { seat1: seats[0].capacityLeft, seat2: seats[1].capacityLeft },
        scoreAfter: { seat1: seats[0].score, seat2: seats[1].score },
      });
    });
    return { entries: entries, seats: seats };
  }

  // A full duel: the sequence twice, seats swapped, fresh 24 capacity a leg.
  function runDuel(botA, botB, seed) {
    var orders = ordersFromSeed(seed);
    var leg1 = playLeg(orders, botA, botB, seed, 1);
    var leg2 = playLeg(orders, botB, botA, seed, 2);
    var totalA = leg1.seats[0].score + leg2.seats[1].score;
    var totalB = leg1.seats[1].score + leg2.seats[0].score;
    var log = {
      app: 'BotArena',
      version: 1,
      seed: String(seed),
      botA: botA.id,
      botB: botB.id,
      rules: {
        ordersPerLeg: ORDERS_PER_LEG, startCapacity: START_CAPACITY,
        costPerUnit: COST_PER_UNIT, tieBreak: 'Seat 1 priority',
      },
      orders: orders,
      legs: [leg1.entries, leg2.entries],
      legScores: [
        { seat1: leg1.seats[0].score, seat2: leg1.seats[1].score },
        { seat1: leg2.seats[0].score, seat2: leg2.seats[1].score },
      ],
      totals: { botA: totalA, botB: totalB },
      winnerBotId: totalA === totalB ? null : (totalA > totalB ? botA.id : botB.id),
    };
    log.hash = duelLogHash(log);
    return log;
  }

  // Short hash of the canonical log (without the hash field itself).
  function duelLogHash(log) {
    var copy = {};
    Object.keys(log).forEach(function (k) { if (k !== 'hash') copy[k] = log[k]; });
    var text = JSON.stringify(copy);
    var h1 = hashSeedText(text);
    var h2 = hashSeedText(text.length + ':' + text);
    return ('0000000' + h1.toString(16)).slice(-8) + ('0000' + h2.toString(16)).slice(-4);
  }

  // --- duel log JSON export / import (Developer page) ---
  function exportDuelLogJson(log) {
    return JSON.stringify(log, null, 2);
  }

  function importDuelLogJson(text) {
    var log = JSON.parse(text);
    if (!log || log.app !== 'BotArena' || !Array.isArray(log.legs) || log.legs.length !== 2) {
      throw new Error('Not a BotArena duel log (needs app:"BotArena" and two legs).');
    }
    log.legs.forEach(function (leg) {
      if (!Array.isArray(leg) || leg.length !== ORDERS_PER_LEG) {
        throw new Error('Each leg must hold exactly ' + ORDERS_PER_LEG + ' orders.');
      }
    });
    var recomputed = duelLogHash(log);
    if (log.hash && log.hash !== recomputed) {
      throw new Error('Log hash mismatch: file says ' + log.hash + ', content hashes to ' + recomputed + '.');
    }
    log.hash = recomputed;
    return log;
  }

  global.BotArenaEngine = {
    ORDERS_PER_LEG: ORDERS_PER_LEG,
    START_CAPACITY: START_CAPACITY,
    COST_PER_UNIT: COST_PER_UNIT,
    ordersFromSeed: ordersFromSeed,
    runDuel: runDuel,
    duelLogHash: duelLogHash,
    exportDuelLogJson: exportDuelLogJson,
    importDuelLogJson: importDuelLogJson,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.BotArenaEngine;
})(typeof window !== 'undefined' ? window : globalThis);
