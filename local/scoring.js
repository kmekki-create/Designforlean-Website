/* The Trustee Leader assessment — pure scoring, dates, files. No DOM. */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.TLA = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var CONFIG = {
    EPS: 1e-9,
    BAR: 4.5,
    SCHEMA_VERSION: 1,
    CONTENT_VERSION: "1.0",
    KIND_ASSESSMENT: "trustee-leader-assessment/assessment",
    KIND_SETUP: "trustee-leader-assessment/setup",
    KIND_RESPONSE: "trustee-leader-assessment/response",
    KIND_SUMMARY: "trustee-leader-assessment/summary",
    MIN_RATERS: 3,
    BLIND_GAP: 1,
    MAJOR_GAP: 2,
    PRIORITY_SELF_MAX: 2,
    PRIORITY_TEAM_MIN: 4,
    LIVE_RAW: 4,
    MAX_BLIND: 5,
    MAX_HIDDEN: 4,
    MAX_SNAPSHOTS: 3,
    MAX_STRENGTHS: 3,
    MAX_GAPS: 3,
    MAX_NAMES: 3,
    TOP_TEN_MIN: 5,
    TEAM_NEED_OF_6: 4,
    TEAM_NEED_OF_7: 5,
    SCALE_MIN: 1,
    SCALE_MAX: 5,
    INDEX_KEY: "tla.v1.index",
    CURRENT_KEY: "tla.v1.current",
    ASSESSMENT_PREFIX: "tla.v1.assessment.",
    RATER_PREFIX: "tla.v1.rater.",
    RETAKE_MONTHS_MIN: 6,
    RETAKE_MONTHS_MAX: 12,
    CHECKIN_DAYS: [30, 60, 90]
  };

  function trunc2(x) {
    return (Math.floor(x * 100 + CONFIG.EPS) / 100).toFixed(2);
  }

  function meets(x, threshold) {
    return x >= threshold - CONFIG.EPS;
  }

  function pad2(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function localISODate(d) {
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function todayISO() {
    return localISODate(new Date());
  }

  function parseISODate(iso) {
    if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    var y = Number(iso.slice(0, 4));
    var m = Number(iso.slice(5, 7));
    var d = Number(iso.slice(8, 10));
    var dt = new Date(y, m - 1, d, 12, 0, 0, 0);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return dt;
  }

  function isISODate(iso) {
    return parseISODate(iso) !== null;
  }

  function addDays(iso, n) {
    var dt = parseISODate(iso);
    if (!dt) return "";
    return localISODate(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n, 12, 0, 0, 0));
  }

  function addMonths(iso, n) {
    var dt = parseISODate(iso);
    if (!dt) return "";
    var total = dt.getMonth() + n;
    var ty = dt.getFullYear() + Math.floor(total / 12);
    var tm = ((total % 12) + 12) % 12;
    var dim = new Date(ty, tm + 1, 0, 12, 0, 0, 0).getDate();
    var day = Math.min(dt.getDate(), dim);
    return localISODate(new Date(ty, tm, day, 12, 0, 0, 0));
  }

  function fullMonths(fromIso, toIso) {
    if (!isISODate(fromIso) || !isISODate(toIso) || toIso < fromIso) return 0;
    var n = 0;
    while (n < 2400 && addMonths(fromIso, n + 1) <= toIso) n += 1;
    return n;
  }

  function randomId() {
    var arr = new Uint8Array(16);
    var c = typeof globalThis !== "undefined" ? globalThis.crypto : null;
    if (c && c.getRandomValues) c.getRandomValues(arr);
    else require("crypto").randomFillSync(arr);
    var s = "";
    for (var i = 0; i < arr.length; i += 1) {
      var hex = arr[i].toString(16);
      s += hex.length < 2 ? "0" + hex : hex;
    }
    return s;
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isHexId(value) {
    return typeof value === "string" && /^[0-9a-fA-F]{32}$/.test(value);
  }

  function isScale(value) {
    return typeof value === "number" && Number.isInteger(value) &&
      value >= CONFIG.SCALE_MIN && value <= CONFIG.SCALE_MAX;
  }

  function asString(value, max) {
    if (typeof value !== "string") return "";
    return value.slice(0, max || 2000);
  }

  function indexContent(content) {
    var items = Object.create(null);
    content.part_a.items.forEach(function (item) { items[item.id] = item; });
    var essentials = content.part_b.essentials.slice();
    essentials.forEach(function (item) {
      items[item.id] = {
        id: item.id,
        reverse: false,
        self: item.label,
        rater: item.rater_question || item.label,
        level: null,
        table52: null,
        essential: item
      };
    });
    var attributes = content.part_b.attributes.slice();
    attributes.forEach(function (item) { items[item.id] = item; });
    var warnings = content.part_b.warnings.slice();
    warnings.forEach(function (item) { items[item.id] = item; });
    var levels = Object.create(null);
    content.part_a.levels.forEach(function (level) { levels[level.level] = level; });
    var orderA = content.part_a.display_order_A.slice();
    var orderW = content.part_a.display_order_W.slice();
    var partAIds = orderA.concat(orderW);
    var quickIds = partAIds.concat(essentials.map(function (item) { return item.id; }));
    var pairs = content.merges && Array.isArray(content.merges.pairs) ? content.merges.pairs.slice() : [];
    var pairById = Object.create(null);
    var pairByFill = Object.create(null);
    pairs.forEach(function (pair) {
      pairById[pair.asked_as] = pair;
      pairById[pair.fills] = pair;
      pairByFill[pair.fills] = pair;
    });
    var separateAttributes = attributes.filter(function (item) { return item.asked_separately !== false; });
    var askedIds = quickIds.concat(separateAttributes.map(function (item) { return item.id; }), warnings.map(function (item) { return item.id; }));
    var fullIds = quickIds.concat(attributes.map(function (item) { return item.id; }), warnings.map(function (item) { return item.id; }));
    var allow = Object.create(null);
    fullIds.forEach(function (id) { allow[id] = true; });
    var quickSet = Object.create(null);
    quickIds.forEach(function (id) { quickSet[id] = true; });
    var awByTable = Object.create(null);
    warnings.forEach(function (item) { awByTable[item.table52] = item; });
    return {
      content: content,
      items: items,
      levels: levels,
      orderA: orderA,
      orderW: orderW,
      partAIds: partAIds,
      essentials: essentials,
      attributes: attributes,
      warnings: warnings,
      clusters: content.part_b.clusters.slice(),
      quickIds: quickIds,
      fullIds: fullIds,
      askedIds: askedIds,
      pairs: pairs,
      pairById: pairById,
      pairByFill: pairByFill,
      allow: allow,
      quickSet: quickSet,
      awByTable: awByTable
    };
  }

  function effective(item, raw) {
    if (raw == null || raw === "DK") return null;
    return item && item.reverse ? (CONFIG.SCALE_MAX + CONFIG.SCALE_MIN) - raw : raw;
  }

  function levelNeed(mode, count) {
    if (mode === "self") return count;
    return count === 7 ? CONFIG.TEAM_NEED_OF_7 : CONFIG.TEAM_NEED_OF_6;
  }

  function scoreLevels(stat, mode, idx) {
    var established = 0;
    var blocked = false;
    var status = {};
    var avg = {};
    var scoredCount = {};
    var liveIds = {};
    for (var L = 1; L <= 5; L += 1) {
      var ids = idx.levels[L].item_ids;
      var m = ids.length;
      var scored = [];
      var live = [];
      for (var i = 0; i < ids.length; i += 1) {
        var id = ids[i];
        var cell = stat[id];
        var item = idx.items[id];
        if (cell && cell.mean != null) {
          scored.push(id);
          if (item.reverse && meets(cell.mean, CONFIG.LIVE_RAW)) live.push(id);
        }
      }
      var need = levelNeed(mode, m);
      scoredCount[L] = { n: scored.length, m: m, need: need };
      liveIds[L] = live;
      if (scored.length < need) {
        status[L] = "unscored";
        avg[L] = null;
        blocked = true;
      } else {
        var sum = 0;
        for (var j = 0; j < scored.length; j += 1) {
          sum += effective(idx.items[scored[j]], stat[scored[j]].mean);
        }
        avg[L] = sum / scored.length;
        if (meets(avg[L], CONFIG.BAR)) {
          if (blocked) status[L] = "blocked";
          else if (live.length) {
            status[L] = "established_with_warning";
            established = L;
          } else {
            status[L] = "established";
            established = L;
          }
        } else {
          status[L] = "not_established";
          blocked = true;
        }
      }
    }
    return { established: established, status: status, avg: avg, scoredCount: scoredCount, liveIds: liveIds };
  }

  function statFromAnswers(ids, answers, idx) {
    var stat = Object.create(null);
    ids.forEach(function (id) {
      var value = answers ? answers[id] : undefined;
      if (isScale(value)) stat[id] = { mean: value, n: 1 };
      else stat[id] = { mean: null, n: 0 };
    });
    return stat;
  }

  function statFromSummary(ids, summary) {
    var stat = Object.create(null);
    ids.forEach(function (id) {
      var cell = summary && summary.items ? summary.items[id] : null;
      if (cell && isScaleCount(cell) && cell.n >= CONFIG.MIN_RATERS) {
        stat[id] = { mean: cell.sum / cell.n, n: cell.n, sum: cell.sum };
      } else {
        stat[id] = { mean: null, n: cell && isScaleCount(cell) ? cell.n : 0, sum: cell && isScaleCount(cell) ? cell.sum : 0 };
      }
    });
    return stat;
  }

  function isScaleCount(cell) {
    return cell && typeof cell.n === "number" && Number.isInteger(cell.n) &&
      typeof cell.sum === "number" && Number.isInteger(cell.sum);
  }

  function missingPartA(answers, idx) {
    return idx.partAIds.filter(function (id) { return !isScale(answers && answers[id]); });
  }

  function partANumber(id, idx) {
    var a = idx.orderA.indexOf(id);
    if (a >= 0) return String(a + 1);
    return id;
  }

  function liveWarnings(stat, idx) {
    var list = [];
    idx.orderW.forEach(function (id) {
      var cell = stat[id];
      var item = idx.items[id];
      if (cell && cell.mean != null && meets(cell.mean, CONFIG.LIVE_RAW)) {
        list.push({
          id: id,
          level: item.level,
          raw: cell.mean,
          statement: item.self,
          item: item
        });
      }
    });
    return list;
  }

  function sortLive(list) {
    return list.slice().sort(function (a, b) {
      if (Math.abs(a.raw - b.raw) > CONFIG.EPS) return b.raw - a.raw;
      if (a.level !== b.level) return a.level - b.level;
      if (a.id < b.id) return -1;
      if (a.id > b.id) return 1;
      return 0;
    });
  }

  function warningOnOrBelow(live, established) {
    if (established < 1) return false;
    for (var i = 0; i < live.length; i += 1) {
      if (live[i].level <= established) return true;
    }
    return false;
  }

  function headlines(scored, live, idx, voice) {
    var lines = [];
    var N = scored.established;
    if (N >= 1) {
      var name = idx.levels[N].name;
      var line = voice === "team"
        ? "Your team's view: Level " + N + ", " + name
        : "Your established level: Level " + N + ", " + name;
      if (warningOnOrBelow(live, N)) line += " (established, with a warning)";
      lines.push(line);
      if (N < 5) {
        lines.push("Next: Level " + (N + 1) + ", " + idx.levels[N + 1].name + ".");
        if (scored.status[N + 1] === "unscored") {
          lines.push("Level " + (N + 1) + " could not be scored: not enough answers.");
        }
      } else {
        lines.push("Level 5 is preparation, not achievement. Its questions ask whether you are ready to hand the trust on.");
      }
    } else if (scored.status[1] === "unscored") {
      var c = scored.scoredCount[1];
      lines.push("Not enough answers to score Level 1 (" + c.n + " of " + c.m + " items scored; " + c.need + " needed).");
    } else {
      lines.push("You are working toward Level 1, which is where every leader begins.");
    }
    return lines;
  }

  function firstBlockingLevel(scored) {
    for (var L = 1; L <= 5; L += 1) {
      var s = scored.status[L];
      if (s !== "established" && s !== "established_with_warning") return L;
    }
    return null;
  }

  function blockedNote(scored) {
    var k = firstBlockingLevel(scored);
    var j = null;
    for (var L = 1; L <= 5; L += 1) {
      if (scored.status[L] === "blocked") { j = L; break; }
    }
    if (j == null || k == null) return "";
    return "A high Level " + j + " average sitting on an unestablished Level " + k + " is not Level " + j + ". It means Level " + k + " is where the work is.";
  }

  function barText(scored, level) {
    var s = scored.status[level];
    var c = scored.scoredCount[level];
    if (s === "established") return "Established";
    if (s === "established_with_warning") return "Established, with a warning";
    if (s === "not_established") {
      return "Not yet. Average " + trunc2(scored.avg[level]) + "; a level is established at 4.50 or higher.";
    }
    if (s === "blocked") {
      return "Not counted yet: Level " + firstBlockingLevel(scored) + " is not established.";
    }
    return "Not enough answers to score this level (" + c.n + " of " + c.m + " items scored; " + c.need + " needed).";
  }

  function basedOnText(scored, level) {
    var c = scored.scoredCount[level];
    if (scored.status[level] === "unscored") return "";
    if (c.n < c.m) return "based on " + c.n + " of " + c.m + " items";
    return "";
  }

  function scaleWord(raw, scale) {
    if (raw == null) return "";
    for (var i = 0; i < scale.length; i += 1) {
      if (Math.abs(raw - scale[i].value) <= CONFIG.EPS) return scale[i].label;
    }
    return trunc2(raw);
  }

  function strengthsAndGaps(stat, idx) {
    var rows = [];
    idx.orderA.forEach(function (id, index) {
      var cell = stat[id];
      if (!cell || cell.mean == null) return;
      rows.push({
        id: id,
        display: index + 1,
        eff: effective(idx.items[id], cell.mean),
        statement: idx.items[id].self,
        raw: cell.mean
      });
    });
    function tie(a, b) {
      if (Math.abs(a.eff - b.eff) <= CONFIG.EPS) return a.display - b.display;
      return 0;
    }
    var strengths = rows.filter(function (row) { return meets(row.eff, CONFIG.BAR); })
      .sort(function (a, b) {
        var t = tie(a, b);
        if (t) return t;
        return b.eff - a.eff;
      })
      .slice(0, CONFIG.MAX_STRENGTHS);
    var gaps = rows.filter(function (row) { return !meets(row.eff, CONFIG.BAR); })
      .sort(function (a, b) {
        var t = tie(a, b);
        if (t) return t;
        return a.eff - b.eff;
      })
      .slice(0, CONFIG.MAX_GAPS);
    return { strengths: strengths, gaps: gaps };
  }

  function gapLabel(entry) {
    if (entry.priority) return "Priority blind spot";
    if (meets(entry.gap, CONFIG.MAJOR_GAP)) return "Major blind spot (2 or more points)";
    if (meets(entry.gap, CONFIG.BLIND_GAP)) return "Blind spot worth discussing (1 point or more)";
    return "Hidden strength";
  }

  function analyzeGaps(selfStat, teamStat, idx) {
    var ids = idx.partAIds.concat(idx.essentials.map(function (item) { return item.id; }));
    var blind = [];
    var hidden = [];
    ids.forEach(function (id) {
      var selfCell = selfStat[id];
      var teamCell = teamStat[id];
      if (!selfCell || !teamCell || selfCell.mean == null || teamCell.mean == null) return;
      var item = idx.items[id];
      var gap = effective(item, selfCell.mean) - effective(item, teamCell.mean);
      var priority = !!(item.reverse && selfCell.mean <= CONFIG.PRIORITY_SELF_MAX + CONFIG.EPS && meets(teamCell.mean, CONFIG.PRIORITY_TEAM_MIN));
      var entry = {
        id: id,
        gap: gap,
        abs: Math.abs(gap),
        priority: priority,
        selfRaw: selfCell.mean,
        teamRaw: teamCell.mean,
        level: item.level,
        statement: item.self
      };
      if (meets(gap, CONFIG.BLIND_GAP)) blind.push(entry);
      else if (gap <= -CONFIG.BLIND_GAP + CONFIG.EPS) hidden.push(entry);
    });
    function byAbsThenId(a, b) {
      if (Math.abs(a.abs - b.abs) > CONFIG.EPS) return b.abs - a.abs;
      if (a.id < b.id) return -1;
      if (a.id > b.id) return 1;
      return 0;
    }
    blind.sort(function (a, b) {
      if (a.priority !== b.priority) return a.priority ? -1 : 1;
      return byAbsThenId(a, b);
    });
    hidden.sort(byAbsThenId);
    return {
      blind: blind.slice(0, CONFIG.MAX_BLIND),
      hidden: hidden.slice(0, CONFIG.MAX_HIDDEN)
    };
  }

  function ratedValue(answers, id) {
    var value = answers ? answers[id] : undefined;
    return isScale(value) ? value : null;
  }

  function attributeValue(answers, id, idx) {
    var pair = idx.pairById[id];
    if (pair) {
      var fromPartA = ratedValue(answers, pair.asked_as);
      if (fromPartA != null) return fromPartA;
      return ratedValue(answers, pair.fills);
    }
    return ratedValue(answers, id);
  }

  function syncMerged(answers, idx) {
    if (!answers) return answers;
    idx.pairs.forEach(function (pair) {
      var asked = answers[pair.asked_as];
      var fills = answers[pair.fills];
      var askedOk = isScale(asked);
      var fillsOk = isScale(fills);
      if (askedOk && fillsOk && asked !== fills) return;
      if (askedOk && !fillsOk) answers[pair.fills] = asked;
      else if (fillsOk && !askedOk) answers[pair.asked_as] = fills;
    });
    return answers;
  }

  function setAnswer(answers, id, value, idx) {
    var pair = idx.pairById[id];
    if (!isScale(value)) {
      delete answers[id];
      if (pair) {
        delete answers[pair.asked_as];
        delete answers[pair.fills];
      }
      return answers;
    }
    if (pair) {
      answers[pair.asked_as] = value;
      answers[pair.fills] = value;
    } else {
      answers[id] = value;
    }
    return answers;
  }

  function mergedConflict(answers, idx) {
    if (!answers) return null;
    for (var i = 0; i < idx.pairs.length; i += 1) {
      var pair = idx.pairs[i];
      var asked = answers[pair.asked_as];
      var fills = answers[pair.fills];
      if (isScale(asked) && isScale(fills) && asked !== fills) {
        return pair.asked_as + " and " + pair.fills + " are a merged pair and must have the same rating.";
      }
    }
    return null;
  }

  function toCsv(answers, idx) {
    var mirrored = syncMerged(copyAnswers(answers, idx), idx);
    var lines = ["id,value,maps_to"];
    function row(id) {
      if (!isScale(mirrored[id])) return;
      var pair = idx.pairById[id];
      var maps = pair ? pair.maps_to.join("|") : "";
      lines.push(id + "," + mirrored[id] + "," + maps);
    }
    idx.partAIds.forEach(row);
    idx.essentials.forEach(function (item) { row(item.id); });
    idx.attributes.forEach(function (item) { row(item.id); });
    idx.warnings.forEach(function (item) { row(item.id); });
    return lines.join("\r\n") + "\r\n";
  }

  function profile(answers, teamStat, idx) {
    var essentials = idx.essentials.map(function (item) {
      var teamCell = teamStat ? teamStat[item.id] : null;
      return {
        id: item.id,
        label: item.label,
        names: item.names,
        red_flag: item.red_flag,
        self: ratedValue(answers, item.id),
        team: teamCell && teamCell.mean != null ? teamCell.mean : null
      };
    });
    var essentialsSorted = essentials.slice().sort(function (a, b) {
      var av = a.self == null ? 99 : a.self;
      var bv = b.self == null ? 99 : b.self;
      if (av !== bv) return av - bv;
      if (a.id < b.id) return -1;
      if (a.id > b.id) return 1;
      return 0;
    });
    var clusters = idx.clusters.map(function (cluster) {
      var attrs = idx.attributes.filter(function (item) { return item.cluster === cluster.id; });
      var vals = [];
      attrs.forEach(function (item) {
        var value = attributeValue(answers, item.id, idx);
        if (value != null) vals.push(value);
      });
      var need = Math.ceil(attrs.length / 2);
      var avg = vals.length >= need ? vals.reduce(function (sum, value) { return sum + value; }, 0) / vals.length : null;
      return {
        id: cluster.id,
        name: cluster.name,
        description: cluster.description,
        size: attrs.length,
        rated: vals.length,
        need: need,
        avg: avg
      };
    });
    var topAttrs = idx.attributes.filter(function (item) { return item.top_ten; });
    var topVals = [];
    topAttrs.forEach(function (item) {
      var value = attributeValue(answers, item.id, idx);
      if (value != null) topVals.push(value);
    });
    var topTen = topVals.length >= CONFIG.TOP_TEN_MIN
      ? topVals.reduce(function (sum, value) { return sum + value; }, 0) / topVals.length
      : null;
    var ratedAttrs = [];
    idx.attributes.forEach(function (item) {
      var value = attributeValue(answers, item.id, idx);
      if (value != null) ratedAttrs.push({ id: item.id, n: item.n, name: item.name, label: item.label, value: value });
    });
    var lowest = ratedAttrs.slice().sort(function (a, b) { return a.value - b.value || a.n - b.n; }).slice(0, 5);
    var highest = ratedAttrs.slice().sort(function (a, b) { return b.value - a.value || a.n - b.n; }).slice(0, 5);
    var audit = idx.warnings.map(function (item) {
      var raw = ratedValue(answers, item.id);
      return {
        id: item.id,
        name: item.name,
        prompt: item.prompt,
        human_share: item.human_share,
        raw: raw,
        live: raw != null && meets(raw, CONFIG.LIVE_RAW)
      };
    });
    return {
      essentials: essentials,
      essentialsSorted: essentialsSorted,
      clusters: clusters,
      topTen: topTen,
      topTenRated: topVals.length,
      lowest: lowest,
      highest: highest,
      warnings: audit,
      anyEssential: essentials.some(function (item) { return item.self != null || item.team != null; }),
      anyAttribute: ratedAttrs.length > 0,
      anyAudit: audit.some(function (item) { return item.raw != null; })
    };
  }

  function humanShareFor(item, idx) {
    if (!item || !item.table52 || !item.table52.length) return null;
    var row = idx.awByTable[item.table52[0]];
    return row ? row.human_share : null;
  }

  function betterFocus(cand, best) {
    if (!best) return true;
    if (cand.eff < best.eff - CONFIG.EPS) return true;
    if (best.eff < cand.eff - CONFIG.EPS) return false;
    if (best.item.reverse && !cand.item.reverse) return true;
    return false;
  }

  function buildPlan(stat, answers, idx) {
    var scored = scoreLevels(stat, stat.__mode || "self", idx);
    var live = sortLive(liveWarnings(stat, idx));
    var target = Math.min(scored.established + 1, 5);
    var focuses = [];
    if (live.length) {
      var first = live[0];
      focuses.push({
        type: "STOP",
        itemId: first.id,
        statement: first.statement,
        why: "Live warning sign to work on first (Level " + first.level + ").",
        humanShare: humanShareFor(first.item, idx),
        remedy: first.item.remedy || null,
        level: first.level,
        raw: first.raw
      });
    }
    var ids = idx.levels[target].item_ids;
    var best = null;
    var skip = focuses.length ? focuses[0].itemId : "";
    for (var i = 0; i < ids.length; i += 1) {
      var id = ids[i];
      if (id === skip) continue;
      var cell = stat[id];
      if (!cell || cell.mean == null) continue;
      var eff = effective(idx.items[id], cell.mean);
      if (meets(eff, CONFIG.SCALE_MAX)) continue;
      var cand = { id: id, eff: eff, item: idx.items[id] };
      if (betterFocus(cand, best)) best = cand;
    }
    if (best) {
      var isStop = !!best.item.reverse;
      var avg = scored.avg[target];
      var why = "Lowest-scoring behavior on Level " + target;
      if (avg != null) why += " (average " + trunc2(avg) + " so far).";
      else why += ".";
      focuses.push({
        type: isStop ? "STOP" : "PRACTICE",
        itemId: best.id,
        statement: best.item.self,
        why: why,
        humanShare: isStop ? humanShareFor(best.item, idx) : null,
        remedy: isStop ? (best.item.remedy || null) : null,
        level: best.item.level,
        raw: stat[best.id].mean,
        eff: best.eff
      });
    }
    var namesBlock = namesFocus(target, answers, focuses, idx);
    if (namesBlock) focuses.push(namesBlock);
    var used = Object.create(null);
    focuses.forEach(function (focus) {
      if (focus.itemId) used[focus.itemId] = true;
    });
    var also = live.filter(function (item) { return !used[item.id]; });
    return {
      established: scored.established,
      target: target,
      scored: scored,
      live: live,
      focuses: focuses,
      also: also,
      reflections: idx.levels[target].reflection.slice()
    };
  }

  function namesFocus(target, answers, focuses, idx) {
    var level = idx.levels[target];
    var practice = null;
    for (var p = 0; p < focuses.length; p += 1) {
      if (focuses[p].type === "PRACTICE" || (p > 0 && focuses[p].statement)) practice = focuses[p];
    }
    var practiceStatement = "";
    for (var q = 0; q < focuses.length; q += 1) {
      if (focuses[q].type === "PRACTICE") practiceStatement = focuses[q].statement;
    }
    var rated = [];
    var any = false;
    level.names.forEach(function (name) {
      var id = "N" + name.attr;
      var value = attributeValue(answers, id, idx);
      if (value != null) any = true;
      if (value != null && value < CONFIG.SCALE_MAX) {
        rated.push({ label: name.label, attr: name.attr, id: id, value: value, item_ids: name.item_ids.slice() });
      }
    });
    if (!any) {
      return {
        type: "NAMES",
        mode: "unrated",
        why: "No Part B rating yet for the Names on Level " + target + ".",
        labels: level.names.map(function (name) { return name.label; }),
        groups: []
      };
    }
    rated.sort(function (a, b) { return a.value - b.value || a.attr - b.attr; });
    var top = rated.slice(0, CONFIG.MAX_NAMES);
    if (!top.length) return null;
    var groups = [];
    top.forEach(function (name) {
      var key = name.item_ids.join("|");
      var found = null;
      for (var i = 0; i < groups.length; i += 1) {
        if (groups[i].key === key) found = groups[i];
      }
      if (found) found.names.push(name);
      else groups.push({ key: key, names: [name], item_ids: name.item_ids.slice() });
    });
    var practiceStep = 0;
    for (var s = 0; s < focuses.length; s += 1) {
      if (focuses[s].statement === practiceStatement && practiceStatement) practiceStep = s + 1;
    }
    return {
      type: "NAMES",
      mode: "rated",
      why: "Lowest-rated Names on Level " + target + ".",
      labels: [],
      groups: groups.map(function (group) {
        var statements = group.item_ids.map(function (id) { return idx.items[id] ? idx.items[id].self : ""; }).filter(Boolean);
        var draftLine = false;
        if (!statements.length) {
          group.names.forEach(function (name) {
            var attr = idx.items[name.id];
            if (attr && attr.plan_behavior_self) {
              statements.push(attr.plan_behavior_self);
              draftLine = true;
            }
          });
        }
        var same = statements.length === 1 && statements[0] === practiceStatement && practiceStatement !== "";
        return {
          labels: group.names.map(function (name) { return name.label; }),
          names: group.names,
          statements: statements,
          sameAs: same ? practiceStep : 0,
          empty: statements.length === 0,
          draft: draftLine
        };
      })
    };
  }

  function baseSelfAnswers(idx) {
    var answers = Object.create(null);
    idx.orderA.forEach(function (id) { answers[id] = 5; });
    idx.orderW.forEach(function (id) { answers[id] = 1; });
    return answers;
  }

  function copyAnswers(answers, idx) {
    var allow = idx.allow;
    var out = Object.create(null);
    if (!answers || typeof answers !== "object") return out;
    Object.keys(answers).forEach(function (id) {
      if (!allow[id]) return;
      if (isScale(answers[id])) out[id] = answers[id];
    });
    return syncMerged(out, idx);
  }

  function normalizePlan(plan) {
    var src = plan && typeof plan === "object" ? plan : {};
    var edits = Object.create(null);
    if (src.behaviorEdits && typeof src.behaviorEdits === "object") {
      Object.keys(src.behaviorEdits).forEach(function (id) {
        if (typeof src.behaviorEdits[id] === "string") edits[id] = src.behaviorEdits[id].slice(0, 2000);
      });
    }
    function checkin(node) {
      if (typeof node === "string") return { did: node.slice(0, 2000), notice: "" };
      var srcNode = node && typeof node === "object" ? node : {};
      return { did: asString(srcNode.did), notice: asString(srcNode.notice) };
    }
    var checkins = src.checkins && typeof src.checkins === "object" ? src.checkins : {};
    var rerate = Object.create(null);
    if (src.rerate && typeof src.rerate === "object") {
      Object.keys(src.rerate).forEach(function (id) {
        if (isScale(src.rerate[id])) rerate[id] = src.rerate[id];
      });
    }
    function scaleMap(map) {
      var out = Object.create(null);
      if (!map || typeof map !== "object") return out;
      Object.keys(map).forEach(function (id) {
        if (isScale(map[id])) out[id] = map[id];
      });
      return out;
    }
    var lastRerate = null;
    if (src.lastRerate && typeof src.lastRerate === "object" && isISODate(src.lastRerate.date)) {
      lastRerate = {
        date: src.lastRerate.date,
        before: scaleMap(src.lastRerate.before),
        after: scaleMap(src.lastRerate.after)
      };
    }
    return {
      behaviorEdits: edits,
      commitments: asString(src.commitments, 4000),
      mentor: asString(src.mentor, 500),
      checkins: {
        d30: checkin(checkins.d30),
        d60: checkin(checkins.d60),
        d90: checkin(checkins.d90)
      },
      chosen: asString(src.chosen, 80),
      rerate: rerate,
      lastRerate: lastRerate
    };
  }

  function normalizeSnapshots(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    list.forEach(function (snap) {
      if (!snap || typeof snap !== "object") return;
      if (!isISODate(snap.date)) return;
      if (typeof snap.level !== "number" || !Number.isInteger(snap.level) || snap.level < 0 || snap.level > 5) return;
      var avgs = {};
      for (var L = 1; L <= 5; L += 1) {
        var value = snap.avgs ? snap.avgs[L] : null;
        if (value == null && snap.avgs) value = snap.avgs[String(L)];
        avgs[L] = typeof value === "number" && isFinite(value) ? value : null;
      }
      var answers = Object.create(null);
      if (snap.answers && typeof snap.answers === "object") {
        Object.keys(snap.answers).forEach(function (id) {
          if (isScale(snap.answers[id])) answers[id] = snap.answers[id];
        });
      }
      out.push({ date: snap.date, level: snap.level, avgs: avgs, answers: answers });
    });
    return out.slice(-CONFIG.MAX_SNAPSHOTS);
  }

  function summaryShape(raw, idx) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, message: "This file could not be read." };
    if (raw.kind !== CONFIG.KIND_SUMMARY) return { ok: false, message: "This file is not the right kind of file." };
    if (typeof raw.schemaVersion !== "number" || raw.schemaVersion > CONFIG.SCHEMA_VERSION || raw.schemaVersion < 1) {
      return { ok: false, message: "This file uses a newer format than this page understands." };
    }
    if (!isHexId(raw.assessmentId)) return { ok: false, message: "This file does not have a valid assessment id." };
    if (typeof raw.raterCount !== "number" || !Number.isInteger(raw.raterCount) || raw.raterCount < CONFIG.MIN_RATERS) {
      return { ok: false, message: "A team summary needs at least 3 raters." };
    }
    if (!raw.items || typeof raw.items !== "object" || Array.isArray(raw.items)) {
      return { ok: false, message: "A count in this summary is not valid." };
    }
    var items = Object.create(null);
    var keys = Object.keys(raw.items);
    for (var i = 0; i < keys.length; i += 1) {
      if (!idx.quickSet[keys[i]] && !idx.pairByFill[keys[i]]) return { ok: false, message: "This file contains an unknown item." };
    }
    function readCell(cell) {
      if (!cell || typeof cell.n !== "number" || !Number.isInteger(cell.n) || typeof cell.sum !== "number" || !Number.isInteger(cell.sum)) return null;
      if (cell.n < 0 || cell.n > raw.raterCount || cell.sum < cell.n || cell.sum > CONFIG.SCALE_MAX * cell.n) return null;
      return { n: cell.n, sum: cell.sum };
    }
    for (var q = 0; q < idx.quickIds.length; q += 1) {
      var id = idx.quickIds[q];
      var cell = readCell(raw.items[id]);
      if (!cell) return { ok: false, message: "A count in this summary is not valid." };
      items[id] = cell;
    }
    for (var p = 0; p < idx.pairs.length; p += 1) {
      var pair = idx.pairs[p];
      var asked = items[pair.asked_as];
      var filled = raw.items[pair.fills] ? readCell(raw.items[pair.fills]) : null;
      if (raw.items[pair.fills] && !filled) return { ok: false, message: "A count in this summary is not valid." };
      if (filled && asked && (filled.n !== asked.n || filled.sum !== asked.sum)) {
        return { ok: false, message: pair.asked_as + " and " + pair.fills + " are a merged pair and must have the same rating." };
      }
      items[pair.fills] = { n: asked.n, sum: asked.sum };
    }
    return {
      ok: true,
      data: {
        kind: CONFIG.KIND_SUMMARY,
        schemaVersion: CONFIG.SCHEMA_VERSION,
        contentVersion: asString(raw.contentVersion, 20) || CONFIG.CONTENT_VERSION,
        assessmentId: raw.assessmentId.toLowerCase(),
        raterCount: raw.raterCount,
        items: items
      }
    };
  }

  function normalize(raw, idx) {
    var src = raw && typeof raw === "object" ? raw : {};
    var team = null;
    if (src.team_summary && typeof src.team_summary === "object") {
      var checked = summaryShape(src.team_summary, idx);
      if (checked.ok && checked.data.assessmentId === String(src.assessmentId || "").toLowerCase()) team = checked.data;
    }
    var date = isISODate(src.date) ? src.date : todayISO();
    var length = src.length === "full" ? "full" : "quick";
    return {
      kind: CONFIG.KIND_ASSESSMENT,
      schemaVersion: CONFIG.SCHEMA_VERSION,
      contentVersion: typeof src.contentVersion === "string" && src.contentVersion ? src.contentVersion.slice(0, 20) : (idx.content.contentVersion || CONFIG.CONTENT_VERSION),
      assessmentId: String(src.assessmentId || "").toLowerCase(),
      leader: {
        name: asString(src.leader && src.leader.name, 200),
        role: asString(src.leader && src.leader.role, 200),
        org: asString(src.leader && src.leader.org, 200)
      },
      team: asString(src.team, 200),
      date: date,
      length: length,
      answers: copyAnswers(src.answers, idx),
      team_summary: team,
      snapshots: normalizeSnapshots(src.snapshots),
      plan: normalizePlan(src.plan),
      updatedAt: typeof src.updatedAt === "string" && src.updatedAt ? src.updatedAt.slice(0, 40) : new Date().toISOString()
    };
  }

  function reject(message) {
    return { ok: false, message: message };
  }

  function checkHeader(raw, allowMissingSchema) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return reject("This file could not be read.");
    if (raw.schemaVersion == null && allowMissingSchema) {
      /* older partial files: normalize fills schemaVersion */
    } else if (typeof raw.schemaVersion !== "number" || raw.schemaVersion > CONFIG.SCHEMA_VERSION || raw.schemaVersion < 1) {
      return reject("This file uses a newer format than this page understands.");
    }
    if (!isHexId(raw.assessmentId)) return reject("This file does not have a valid assessment id.");
    return null;
  }

  function validate(file, expectedKind, idx, opts) {
    var raw = file;
    if (typeof file === "string") {
      try { raw = JSON.parse(file); }
      catch (err) { return reject("This file could not be read as JSON."); }
    }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return reject("This file could not be read as JSON.");
    if (raw.kind !== expectedKind) return reject("This file is not the right kind of file.");
    var header = checkHeader(raw, expectedKind === CONFIG.KIND_ASSESSMENT);
    if (header) return header;
    if (expectedKind === CONFIG.KIND_SUMMARY) {
      var summary = summaryShape(raw, idx);
      if (!summary.ok) return summary;
      if (opts && opts.assessmentId && summary.data.assessmentId !== String(opts.assessmentId).toLowerCase()) {
        return reject("This summary belongs to a different assessment.");
      }
      return summary;
    }
    if (expectedKind === CONFIG.KIND_SETUP) {
      if (!isISODate(raw.date)) return reject("A date in this file is not valid.");
      if (raw.length !== "quick") return reject("This file is not a rater setup.");
      if (!raw.leader || typeof raw.leader !== "object" || typeof raw.leader.name !== "string" || !raw.leader.name.trim()) {
        return reject("This setup file is missing the leader's name.");
      }
      if (typeof raw.team !== "string") return reject("This setup file is missing the team.");
      if (raw.answers) return reject("This file is not the right kind of file.");
      return {
        ok: true,
        data: {
          kind: CONFIG.KIND_SETUP,
          schemaVersion: CONFIG.SCHEMA_VERSION,
          contentVersion: asString(raw.contentVersion, 20) || CONFIG.CONTENT_VERSION,
          assessmentId: raw.assessmentId.toLowerCase(),
          leader: { name: asString(raw.leader.name, 200) },
          team: asString(raw.team, 200),
          date: raw.date,
          length: "quick"
        }
      };
    }
    if (expectedKind === CONFIG.KIND_RESPONSE) {
      if (!isHexId(raw.raterId)) return reject("This file does not have a valid assessment id.");
      if (!isISODate(raw.submittedOn)) return reject("A date in this file is not valid.");
      if (!raw.answers || typeof raw.answers !== "object" || Array.isArray(raw.answers)) {
        return reject("This response is missing answers.");
      }
      var keys = Object.keys(raw.answers);
      for (var i = 0; i < keys.length; i += 1) {
        if (!idx.quickSet[keys[i]]) return reject("This file contains an unknown item.");
        var value = raw.answers[keys[i]];
        if (!(isScale(value) || value === "DK")) return reject("A rating in this file is outside the scale.");
      }
      var answers = Object.create(null);
      for (var q = 0; q < idx.quickIds.length; q += 1) {
        var id = idx.quickIds[q];
        if (!(isScale(raw.answers[id]) || raw.answers[id] === "DK")) return reject("This response is missing answers.");
        answers[id] = raw.answers[id];
      }
      return {
        ok: true,
        data: {
          kind: CONFIG.KIND_RESPONSE,
          schemaVersion: CONFIG.SCHEMA_VERSION,
          contentVersion: asString(raw.contentVersion, 20) || CONFIG.CONTENT_VERSION,
          assessmentId: raw.assessmentId.toLowerCase(),
          raterId: raw.raterId.toLowerCase(),
          submittedOn: raw.submittedOn,
          answers: answers
        }
      };
    }
    if (expectedKind === CONFIG.KIND_ASSESSMENT) {
      if (raw.date != null && raw.date !== "" && !isISODate(raw.date)) return reject("A date in this file is not valid.");
      if (raw.length != null && raw.length !== "quick" && raw.length !== "full") return reject("The assessment length is not valid.");
      if (raw.leader != null && (typeof raw.leader !== "object" || Array.isArray(raw.leader))) return reject("This file could not be read.");
      if (raw.answers != null) {
        if (typeof raw.answers !== "object" || Array.isArray(raw.answers)) return reject("A rating in this file is outside the scale.");
        var answerIds = Object.keys(raw.answers);
        for (var a = 0; a < answerIds.length; a += 1) {
          if (!idx.allow[answerIds[a]]) return reject("This file contains an unknown item.");
          if (!isScale(raw.answers[answerIds[a]])) return reject("A rating in this file is outside the scale.");
        }
        var conflict = mergedConflict(raw.answers, idx);
        if (conflict) return reject(conflict);
      }
      if (raw.team_summary != null) {
        var teamCheck = summaryShape(raw.team_summary, idx);
        if (!teamCheck.ok) return teamCheck;
        if (teamCheck.data.assessmentId !== raw.assessmentId.toLowerCase()) {
          return reject("This summary belongs to a different assessment.");
        }
      }
      return { ok: true, data: normalize(raw, idx) };
    }
    return reject("This file is not the right kind of file.");
  }

  function classifyResponses(setupId, parsedFiles, idx) {
    var seen = Object.create(null);
    var accepted = [];
    var rows = [];
    parsedFiles.forEach(function (file) {
      if (!file || file.error) {
        rows.push({ status: "invalid file" });
        return;
      }
      var result = validate(file.data, CONFIG.KIND_RESPONSE, idx);
      if (!result.ok) {
        rows.push({ status: "invalid file" });
        return;
      }
      if (result.data.assessmentId !== String(setupId || "").toLowerCase()) {
        rows.push({ status: "wrong assessment" });
        return;
      }
      if (seen[result.data.raterId]) {
        rows.push({ status: "duplicate ignored" });
        return;
      }
      seen[result.data.raterId] = true;
      accepted.push(result.data);
      rows.push({ status: "accepted" });
    });
    return { accepted: accepted, rows: rows };
  }

  function buildSummary(assessmentId, responses, idx, contentVersion) {
    var items = Object.create(null);
    idx.quickIds.forEach(function (id) {
      var n = 0;
      var sum = 0;
      responses.forEach(function (response) {
        var value = response.answers[id];
        if (isScale(value)) {
          n += 1;
          sum += value;
        }
      });
      items[id] = { n: n, sum: sum };
    });
    idx.pairs.forEach(function (pair) {
      var cell = items[pair.asked_as];
      if (cell) items[pair.fills] = { n: cell.n, sum: cell.sum };
    });
    return {
      kind: CONFIG.KIND_SUMMARY,
      schemaVersion: CONFIG.SCHEMA_VERSION,
      contentVersion: contentVersion || CONFIG.CONTENT_VERSION,
      assessmentId: String(assessmentId).toLowerCase(),
      raterCount: responses.length,
      items: items
    };
  }

  function teamReady(summary) {
    return !!(summary && typeof summary.raterCount === "number" && summary.raterCount >= CONFIG.MIN_RATERS && summary.items);
  }

  function ratedAnswers(answers, idx, allowDK) {
    var out = Object.create(null);
    if (!answers || typeof answers !== "object") return out;
    Object.keys(answers).forEach(function (id) {
      if (!idx.allow[id]) return;
      if (isScale(answers[id])) out[id] = answers[id];
      else if (allowDK && answers[id] === "DK" && idx.quickSet[id]) out[id] = "DK";
    });
    return out;
  }

  function summaryCounts(summary, idx) {
    if (!summary || typeof summary !== "object" || !summary.items) return null;
    if (typeof summary.raterCount !== "number" || !Number.isInteger(summary.raterCount) || summary.raterCount < CONFIG.MIN_RATERS) return null;
    var items = Object.create(null);
    for (var i = 0; i < idx.quickIds.length; i += 1) {
      var id = idx.quickIds[i];
      var cell = summary.items[id];
      if (!cell || typeof cell.n !== "number" || !Number.isInteger(cell.n) || typeof cell.sum !== "number" || !Number.isInteger(cell.sum)) return null;
      items[id] = { n: cell.n, sum: cell.sum };
    }
    idx.pairs.forEach(function (pair) {
      if (items[pair.asked_as]) items[pair.fills] = { n: items[pair.asked_as].n, sum: items[pair.asked_as].sum };
    });
    return { raterCount: summary.raterCount, items: items };
  }

  function trainingRecord(source, raw, idx) {
    if (!raw || typeof raw !== "object") return null;
    if (source !== "leader" && source !== "rater" && source !== "team") return null;
    var code = String(raw.assessmentId || "").toLowerCase();
    if (!isHexId(code)) return null;
    var record = {
      kind: "training",
      source: source,
      schemaVersion: CONFIG.SCHEMA_VERSION,
      contentVersion: asString(raw.contentVersion, 20) || (idx.content && idx.content.contentVersion) || CONFIG.CONTENT_VERSION,
      code: code
    };
    if (source === "leader") {
      record.date = isISODate(raw.date) ? raw.date : "";
      record.length = raw.length === "full" ? "full" : "quick";
      record.answers = copyAnswers(raw.answers, idx);
      var counts = summaryCounts(raw.team_summary, idx);
      if (counts) record.teamSummary = counts;
      var history = normalizeSnapshots(raw.snapshots).map(function (snap) {
        return { date: snap.date, level: snap.level, answers: copyAnswers(snap.answers, idx) };
      });
      if (history.length) record.history = history;
    } else if (source === "rater") {
      var person = String(raw.raterId || "").toLowerCase();
      if (!isHexId(person)) return null;
      record.personCode = person;
      record.date = isISODate(raw.submittedOn) ? raw.submittedOn : "";
      record.answers = ratedAnswers(raw.answers, idx, true);
    } else {
      var team = summaryCounts(raw, idx);
      if (!team) return null;
      record.raterCount = team.raterCount;
      record.items = team.items;
    }
    return record;
  }

  function viewBundle(answers, summary, idx) {
    var selfStat = statFromAnswers(idx.partAIds.concat(idx.essentials.map(function (item) { return item.id; })), answers, idx);
    var selfScored = scoreLevels(selfStat, "self", idx);
    var selfLive = liveWarnings(selfStat, idx);
    var team = null;
    if (teamReady(summary)) {
      var teamStat = statFromSummary(idx.quickIds, summary);
      var teamScored = scoreLevels(teamStat, "team", idx);
      var teamLive = liveWarnings(teamStat, idx);
      team = {
        stat: teamStat,
        scored: teamScored,
        live: teamLive,
        headlines: headlines(teamScored, teamLive, idx, "team"),
        gaps: analyzeGaps(selfStat, teamStat, idx),
        strengths: strengthsAndGaps(teamStat, idx),
        raterCount: summary.raterCount
      };
    }
    var basisStat = team ? team.stat : selfStat;
    var basisMode = team ? "team" : "self";
    var planStat = Object.create(null);
    Object.keys(basisStat).forEach(function (id) { planStat[id] = basisStat[id]; });
    planStat.__mode = basisMode;
    return {
      selfStat: selfStat,
      selfScored: selfScored,
      selfLive: selfLive,
      selfHeadlines: headlines(selfScored, selfLive, idx, "self"),
      selfStrengths: strengthsAndGaps(selfStat, idx),
      team: team,
      plan: buildPlan(planStat, answers, idx),
      profile: profile(answers, team ? team.stat : null, idx),
      basis: basisMode
    };
  }

  function counts(idx) {
    var clusterCounts = {};
    idx.clusters.forEach(function (cluster) {
      clusterCounts[cluster.id] = idx.attributes.filter(function (item) { return item.cluster === cluster.id; }).length;
    });
    var levelCounts = {};
    for (var L = 1; L <= 5; L += 1) levelCounts[L] = idx.levels[L].item_ids.length;
    return {
      partA: idx.partAIds.length,
      behaviors: idx.orderA.length,
      warnings: idx.orderW.length,
      essentials: idx.essentials.length,
      attributes: idx.attributes.length,
      table52: idx.warnings.length,
      quick: idx.quickIds.length,
      full: idx.askedIds.length,
      clusters: clusterCounts,
      levels: levelCounts
    };
  }

  return {
    CONFIG: CONFIG,
    trunc2: trunc2,
    meets: meets,
    localISODate: localISODate,
    todayISO: todayISO,
    parseISODate: parseISODate,
    isISODate: isISODate,
    addDays: addDays,
    addMonths: addMonths,
    fullMonths: fullMonths,
    randomId: randomId,
    escapeHtml: escapeHtml,
    indexContent: indexContent,
    effective: effective,
    scoreLevels: scoreLevels,
    statFromAnswers: statFromAnswers,
    statFromSummary: statFromSummary,
    missingPartA: missingPartA,
    partANumber: partANumber,
    liveWarnings: liveWarnings,
    headlines: headlines,
    blockedNote: blockedNote,
    barText: barText,
    basedOnText: basedOnText,
    scaleWord: scaleWord,
    strengthsAndGaps: strengthsAndGaps,
    analyzeGaps: analyzeGaps,
    gapLabel: gapLabel,
    profile: profile,
    attributeValue: attributeValue,
    setAnswer: setAnswer,
    syncMerged: syncMerged,
    toCsv: toCsv,
    buildPlan: buildPlan,
    baseSelfAnswers: baseSelfAnswers,
    normalize: normalize,
    validate: validate,
    classifyResponses: classifyResponses,
    buildSummary: buildSummary,
    teamReady: teamReady,
    trainingRecord: trainingRecord,
    viewBundle: viewBundle,
    counts: counts,
    isScale: isScale
  };
});
