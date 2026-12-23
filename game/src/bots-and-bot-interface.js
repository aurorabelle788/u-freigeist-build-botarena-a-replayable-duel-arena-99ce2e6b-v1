// BotArena bot interface + the built-in deterministic reference bots.
//
// A bot is a plain object:  { id, name, tagline, bid(state) }
// bid(state) returns one hidden integer bid, or null to pass. The state a
// bot may see (and nothing else — never the opponent's bid or capacity):
//   state.orderIndex   1..30 within the leg
//   state.ordersLeft   orders remaining including this one
//   state.leg          1 or 2 (seats swap for leg 2)
//   state.seat         1 or 2 (Seat 1 wins equal bids)
//   state.size         capacity units this order needs (1..5)
//   state.ceiling      most points this order pays (8..28)
//   state.cost         3 * size; a valid bid is > cost and <= ceiling
//   state.capacityLeft your own capacity left (starts each leg at 24)
//   state.score        your own score so far this leg
//   state.rng()        seeded random in [0,1): same seed, same stream
// To add a bot: write bid(state), register it with defineBot(...) below and
// push it into BUILT_IN_BOTS — Arena, Replay, Leaderboard and Compare pick
// it up automatically. Keep it deterministic: use state.rng, never Math.random.
(function (global) {
  'use strict';

  function defineBot(id, name, tagline, color, bid) {
    return { id: id, name: name, tagline: tagline, color: color, bid: bid };
  }

  function clampBid(state, wanted) {
    if (state.capacityLeft < state.size) return null;
    var bid = Math.max(state.cost + 1, Math.min(state.ceiling, Math.round(wanted)));
    return bid > state.cost && bid <= state.ceiling ? bid : null;
  }

  // Sprint: volume hunter — always a low flat bid, cost + 3.
  var sprintBot = defineBot('sprint', 'Sprint', 'Volume: bids cost + 3, wins often, earns thin', '#38e1c6',
    function bidSprint(state) { return clampBid(state, state.cost + 3); });

  // Marge: margin hunter — asks near the ceiling, passes thin orders.
  var margeBot = defineBot('marge', 'Marge', 'Margin: bids high, passes thin orders', '#ffb454',
    function bidMarge(state) {
      var headroom = state.ceiling - state.cost;
      if (headroom < 4) return null;
      return clampBid(state, state.cost + headroom * 0.72);
    });

  // Taktik: adaptive — prices by capacity scarcity vs orders left.
  function makeTaktikBot(id, name, tagline, priceScale, skipPressure, skipProfitPerUnit) {
    return defineBot(id, name, tagline, '#7aa8ff', function bidTaktik(state) {
      if (state.capacityLeft < state.size) return null;
      var headroom = state.ceiling - state.cost;
      if (headroom < 1) return null;
      // Expected remaining demand if we bid on everything: ~3 units/order.
      var pressure = state.capacityLeft / Math.max(1, state.ordersLeft * 3);
      // pressure >= 1: capacity to spare -> bid low. Scarce -> charge more,
      // and skip low profit-per-unit orders to save room for rich ones.
      if (pressure < skipPressure && headroom / state.size < skipProfitPerUnit) return null;
      var fraction = (pressure >= 1 ? 0.12 : pressure >= 0.6 ? 0.34 : 0.58) * priceScale;
      return clampBid(state, state.cost + Math.max(1, headroom * fraction));
    });
  }
  var taktikBot = makeTaktikBot('taktik', 'Taktik', 'Adaptive: prices by capacity vs orders left', 1.15, 0.5, 2.6);
  // Two versions of the same bot for the version-comparison screen: v2 charges
  // more when capacity is scarce and skips thin orders v1 wasted room on.
  var taktikV1Bot = makeTaktikBot('taktik-v1', 'Taktik v1', 'Adaptive, underprices (older version)', 0.75, 0.4, 2.0);
  var taktikV2Bot = makeTaktikBot('taktik-v2', 'Taktik v2', 'Adaptive, scarcity pricing (newer version)', 1.55, 0.6, 3.0);

  // Zufall-fix: seeded pseudo-random — same seed, same bids, every replay.
  var zufallBot = defineBot('zufall-fix', 'Zufall-fix', 'Seeded random: reproducible chaos', '#ff6b9d',
    function bidZufallFix(state) {
      if (state.capacityLeft < state.size || state.ceiling <= state.cost) return null;
      if (state.rng() < 0.12) return null;
      var span = state.ceiling - state.cost;
      return state.cost + 1 + Math.floor(state.rng() * span);
    });

  // Sniper: only rich orders, and steals them cheap.
  var sniperBot = defineBot('sniper', 'Sniper', 'Only rich orders, taken cheap', '#c792ff',
    function bidSniper(state) {
      if (state.ceiling - state.cost < 8) return null;
      return clampBid(state, state.cost + 2);
    });

  // Vault: hoards capacity for small, high-ceiling orders.
  var vaultBot = defineBot('vault', 'Vault', 'Hoards capacity for small rich orders', '#9be15d',
    function bidVault(state) {
      var headroom = state.ceiling - state.cost;
      if (state.size <= 2 && headroom >= 5) return clampBid(state, state.cost + 1);
      if (state.ordersLeft <= 6 && headroom >= 2) return clampBid(state, state.cost + 2);
      if (headroom >= 11) return clampBid(state, state.cost + 3);
      return null;
    });

  var BUILT_IN_BOTS = [sprintBot, margeBot, taktikBot, zufallBot, sniperBot, vaultBot];
  var ALL_BOTS = BUILT_IN_BOTS.concat([taktikV1Bot, taktikV2Bot]);

  function botById(id) {
    for (var i = 0; i < ALL_BOTS.length; i++) if (ALL_BOTS[i].id === id) return ALL_BOTS[i];
    return null;
  }

  global.BotArenaBots = {
    defineBot: defineBot,
    BUILT_IN_BOTS: BUILT_IN_BOTS,
    ALL_BOTS: ALL_BOTS,
    botById: botById,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.BotArenaBots;
})(typeof window !== 'undefined' ? window : globalThis);
