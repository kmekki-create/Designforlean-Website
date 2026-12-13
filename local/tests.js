"use strict";

var assert = require("assert");
var fs = require("fs");
var path = require("path");
var child = require("child_process");
var TLA = require("./scoring.js");
var content = require("./content.json");
var idx = TLA.indexContent(content);

var failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log("ok  " + name);
  } catch (err) {
    failed += 1;
    console.error("FAIL " + name);
    console.error(err && err.stack ? err.stack : err);
  }
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function base() {
  return TLA.baseSelfAnswers(idx);
}

function selfView(answers) {
  var stat = TLA.statFromAnswers(idx.partAIds, answers, idx);
  var scored = TLA.scoreLevels(stat, "self", idx);
  var live = TLA.liveWarnings(stat, idx);
  return {
    stat: stat,
    scored: scored,
    live: live,
    headlines: TLA.headlines(scored, live, idx, "self")
  };
}

function avgText(scored) {
  var parts = [];
  for (var L = 1; L <= 5; L += 1) {
    var shown = scored.avg[L] == null ? "null" : TLA.trunc2(scored.avg[L]);
    parts.push("L" + L + " " + scored.status[L] + " " + shown);
  }
  return parts.join(" | ");
}

function summaryFromLists(id, lists) {
  var responses = lists.map(function (answers) {
    return { answers: answers };
  });
  return TLA.buildSummary(id, responses, idx, content.contentVersion);
}

function raterBase(overrides, dks) {
  var answers = base();
  idx.essentials.forEach(function (item) { answers[item.id] = 5; });
  Object.keys(overrides || {}).forEach(function (key) { answers[key] = overrides[key]; });
  (dks || []).forEach(function (key) { answers[key] = "DK"; });
  return answers;
}

if (process.argv.indexOf("--tz-child") !== -1) {
  var evening = new Date("2026-12-05T03:30:00.000Z");
  if (TLA.localISODate(evening) !== "2026-12-04") {
    console.error("expected 2026-12-04, got " + TLA.localISODate(evening));
    process.exit(1);
  }
  process.exit(0);
}

check("counts", function () {
  var c = TLA.counts(idx);
  assert.strictEqual(c.partA, 33);
  assert.strictEqual(c.behaviors, 24);
  assert.strictEqual(c.warnings, 9);
  assert.strictEqual(c.essentials, 7);
  assert.strictEqual(c.attributes, 74);
  assert.strictEqual(c.table52, 10);
  assert.strictEqual(c.quick, 40);
  assert.strictEqual(c.full, 124);
  assert.strictEqual(content.contentVersion, "2.0");
  assert.strictEqual(idx.askedIds.indexOf("N8"), -1);
  assert.strictEqual(idx.askedIds.filter(function (id) { return id === "A16"; }).length, 1);
  assert.ok(idx.askedIds.indexOf("N29") !== -1);
  assert.deepStrictEqual(c.levels, { 1: 7, 2: 6, 3: 8, 4: 6, 5: 6 });
  assert.deepStrictEqual(c.clusters, { 1: 6, 2: 12, 3: 10, 4: 14, 5: 14, 6: 9, 7: 9 });
});

check("display order alternates levels", function () {
  var prev = 0;
  idx.orderA.concat(idx.orderW).forEach(function (id) {
    var level = idx.items[id].level;
    assert.notStrictEqual(level, prev, id);
    prev = level;
  });
});

check("reverse scoring", function () {
  var warning = idx.items.W1;
  var plain = idx.items.A1;
  [1, 2, 3, 4, 5].forEach(function (value) {
    assert.strictEqual(TLA.effective(warning, value), 6 - value);
    assert.strictEqual(TLA.effective(plain, value), value);
  });
});

check("T9 truncation", function () {
  assert.strictEqual(TLA.trunc2(9 / 2), "4.50");
  assert.strictEqual(TLA.trunc2(449 / 100), "4.49");
  assert.strictEqual(TLA.trunc2(44999 / 10000), "4.49");
  assert.strictEqual(TLA.trunc2(31 / 7), "4.42");
  assert.strictEqual(TLA.trunc2(26 / 6), "4.33");
  assert.strictEqual(TLA.trunc2(15 / 7), "2.14");
});

check("EPS agrees with exact fractions", function () {
  function exactMeets(num, den, threshold) {
    return num * 1000000 >= Math.round(threshold * 1000000) * den;
  }
  function exactTrunc(num, den) {
    var q = (BigInt(num) * 100n) / BigInt(den);
    var body = q.toString().padStart(3, "0");
    return body.slice(0, -2) + "." + body.slice(-2);
  }
  var rng = 1;
  function next() {
    rng = (rng * 1664525 + 1013904223) % 4294967296;
    return rng;
  }
  for (var i = 0; i < 5000; i += 1) {
    var den = (next() % 42) + 1;
    var num = next() % (5 * den + 1);
    var value = num / den;
    assert.strictEqual(TLA.trunc2(value), exactTrunc(num, den), num + "/" + den);
    assert.strictEqual(TLA.meets(value, TLA.CONFIG.BAR), value >= TLA.CONFIG.BAR - TLA.CONFIG.EPS);
    var exact = num / den >= 4.5;
    var big = BigInt(num) * 2n >= 9n * BigInt(den);
    assert.strictEqual(TLA.meets(value, 4.5), big, num + "/" + den);
    assert.strictEqual(exact, big || Math.abs(value - 4.5) < 1e-12);
  }
});

check("T1 all 5s", function () {
  var view = selfView(base());
  assert.strictEqual(avgText(view.scored), "L1 established 5.00 | L2 established 5.00 | L3 established 5.00 | L4 established 5.00 | L5 established 5.00");
  assert.strictEqual(view.scored.established, 5);
  assert.strictEqual(view.live.length, 0);
  assert.strictEqual(view.headlines[0], "Your established level: Level 5, Returning the Trust");
});

check("T2 all 1s", function () {
  var answers = {};
  idx.partAIds.forEach(function (id) { answers[id] = 1; });
  var view = selfView(answers);
  assert.strictEqual(view.scored.established, 0);
  assert.strictEqual(view.scored.status[1], "not_established");
  assert.strictEqual(TLA.trunc2(view.scored.avg[1]), "2.71");
  assert.strictEqual(TLA.trunc2(view.scored.avg[2]), "2.33");
  assert.strictEqual(TLA.trunc2(view.scored.avg[3]), "2.00");
  assert.strictEqual(TLA.trunc2(view.scored.avg[4]), "1.66");
  assert.strictEqual(TLA.trunc2(view.scored.avg[5]), "1.66");
  assert.strictEqual(view.scored.status[4], "not_established");
  assert.strictEqual(view.live.length, 0);
  assert.strictEqual(view.headlines[0], "You are working toward Level 1, which is where every leader begins.");
});

check("T3 exactly 4.5", function () {
  var answers = base();
  answers.W3 = 5;
  var view = selfView(answers);
  assert.strictEqual(view.scored.status[3], "established_with_warning");
  assert.strictEqual(TLA.trunc2(view.scored.avg[3]), "4.50");
  assert.strictEqual(view.scored.status[1], "established");
  assert.strictEqual(TLA.trunc2(view.scored.avg[1]), "5.00");
  assert.strictEqual(view.scored.status[2], "established");
  assert.strictEqual(TLA.trunc2(view.scored.avg[2]), "5.00");
  assert.strictEqual(view.scored.status[4], "established");
  assert.strictEqual(view.scored.status[5], "established");
  assert.strictEqual(view.scored.established, 5);
  assert.deepStrictEqual(view.live.map(function (item) { return item.id; }), ["W3"]);
  assert.strictEqual(view.headlines[0], "Your established level: Level 5, Returning the Trust (established, with a warning)");
  var often = base();
  often.W1 = 4;
  var level1 = selfView(often);
  assert.strictEqual(TLA.trunc2(level1.scored.avg[1]), "4.57");
  var stat = view.stat;
  stat.__mode = "self";
  var plan = TLA.buildPlan(stat, answers, idx);
  assert.strictEqual(plan.focuses[0].type, "STOP");
  assert.strictEqual(plan.focuses[0].itemId, "W3");
});

check("T4 single Always blocks", function () {
  var answers = base();
  answers.W1 = 5;
  var view = selfView(answers);
  assert.strictEqual(view.scored.status[1], "not_established");
  assert.strictEqual(TLA.trunc2(view.scored.avg[1]), "4.42");
  assert.strictEqual(view.scored.status[2], "blocked");
  assert.strictEqual(TLA.trunc2(view.scored.avg[2]), "5.00");
  assert.strictEqual(view.scored.status[5], "blocked");
  assert.strictEqual(view.scored.established, 0);
  assert.strictEqual(view.live[0].id, "W1");
  assert.strictEqual(view.live[0].raw, 5);
  assert.strictEqual(view.headlines[0], "You are working toward Level 1, which is where every leader begins.");
  assert.strictEqual(TLA.blockedNote(view.scored), "A high Level 2 average sitting on an unestablished Level 1 is not Level 2. It means Level 1 is where the work is.");
});

check("T4b truncation", function () {
  var answers = base();
  answers.W1 = 5;
  var view = selfView(answers);
  assert.strictEqual(view.scored.status[1], "not_established");
  assert.strictEqual(TLA.trunc2(view.scored.avg[1]), "4.42");
  assert.notStrictEqual(TLA.trunc2(view.scored.avg[1]), "4.43");
  assert.strictEqual(view.scored.status[2], "blocked");
  assert.strictEqual(view.scored.status[3], "blocked");
  assert.strictEqual(view.scored.status[4], "blocked");
  assert.strictEqual(view.scored.status[5], "blocked");
  assert.strictEqual(view.scored.established, 0);
  assert.strictEqual(view.headlines[0], "You are working toward Level 1, which is where every leader begins.");
});

check("T4c Often on the 8-item level", function () {
  var answers = base();
  answers.W3 = 4;
  var view = selfView(answers);
  assert.strictEqual(view.scored.status[3], "established_with_warning");
  assert.strictEqual(TLA.trunc2(view.scored.avg[3]), "4.62");
  assert.strictEqual(view.scored.established, 5);
  assert.strictEqual(view.live[0].id, "W3");
});

check("T5a team minimum met", function () {
  var id = "a".repeat(32);
  var one = raterBase({}, ["A5", "A10"]);
  var summary = summaryFromLists(id, [one, clone(one), clone(one)]);
  var stat = TLA.statFromSummary(idx.partAIds, summary);
  var scored = TLA.scoreLevels(stat, "team", idx);
  assert.strictEqual(scored.status[1], "established");
  assert.strictEqual(TLA.trunc2(scored.avg[1]), "5.00");
  assert.strictEqual(scored.scoredCount[1].n, 5);
  assert.strictEqual(TLA.basedOnText(scored, 1), "based on 5 of 7 items");
  assert.strictEqual(scored.established, 5);
  assert.strictEqual(scored.scoredCount[3].n, 8);
});

check("T5b team minimum missed", function () {
  var id = "b".repeat(32);
  var one = raterBase({}, ["A5", "A10", "A20"]);
  var summary = summaryFromLists(id, [one, clone(one), clone(one)]);
  var stat = TLA.statFromSummary(idx.partAIds, summary);
  var scored = TLA.scoreLevels(stat, "team", idx);
  var live = TLA.liveWarnings(stat, idx);
  assert.strictEqual(scored.status[1], "unscored");
  assert.strictEqual(scored.scoredCount[1].n, 4);
  assert.strictEqual(scored.status[2], "blocked");
  assert.strictEqual(TLA.trunc2(scored.avg[2]), "5.00");
  assert.strictEqual(scored.established, 0);
  assert.strictEqual(TLA.headlines(scored, live, idx, "team")[0], "Not enough answers to score Level 1 (4 of 7 items scored; 5 needed).");
});

check("T5c level 3 needs 6 of 8", function () {
  var id = "c".repeat(32);
  var run1 = raterBase({}, ["A1", "A6"]);
  var s1 = TLA.statFromSummary(idx.partAIds, summaryFromLists(id, [run1, clone(run1), clone(run1)]));
  var scored1 = TLA.scoreLevels(s1, "team", idx);
  assert.strictEqual(scored1.status[3], "established");
  assert.strictEqual(scored1.scoredCount[3].n, 6);
  var run2 = raterBase({}, ["A1", "A6", "W3"]);
  var s2 = TLA.statFromSummary(idx.partAIds, summaryFromLists(id, [run2, clone(run2), clone(run2)]));
  var scored2 = TLA.scoreLevels(s2, "team", idx);
  assert.strictEqual(scored2.status[3], "unscored");
  assert.strictEqual(scored2.scoredCount[3].n, 5);
  assert.strictEqual(scored2.status[1], "established");
  assert.strictEqual(scored2.status[2], "established");
  assert.strictEqual(scored2.established, 2);
  var lines = TLA.headlines(scored2, [], idx, "team");
  assert.strictEqual(lines[1], "Next: Level 3, Strong and Just.");
  assert.strictEqual(lines[2], "Level 3 could not be scored: not enough answers.");
});

check("T5d item needs 3 raters", function () {
  var id = "d".repeat(32);
  var full = raterBase();
  var partial = raterBase({}, ["A5"]);
  var summary = summaryFromLists(id, [full, clone(full), partial]);
  assert.strictEqual(summary.items.A5.n, 2);
  var stat = TLA.statFromSummary(idx.partAIds, summary);
  assert.strictEqual(stat.A5.mean, null);
  var scored = TLA.scoreLevels(stat, "team", idx);
  assert.strictEqual(scored.scoredCount[1].n, 6);
  assert.strictEqual(scored.status[1], "established");
  assert.strictEqual(TLA.trunc2(scored.avg[1]), "5.00");
});

check("T6 two raters and hand-edited summary", function () {
  var id = "e".repeat(32);
  var files = [raterBase(), raterBase()].map(function (answers, index) {
    return {
      data: {
        kind: TLA.CONFIG.KIND_RESPONSE,
        schemaVersion: 1,
        contentVersion: "1.0",
        assessmentId: id,
        raterId: (index === 0 ? "ab" : "cd").repeat(16),
        submittedOn: "2026-12-04",
        answers: answers
      }
    };
  });
  var classified = TLA.classifyResponses(id, files, idx);
  assert.strictEqual(classified.accepted.length, 2);
  assert.ok(classified.accepted.length < TLA.CONFIG.MIN_RATERS);
  var message = "Only " + classified.accepted.length + " rater(s) so far. Fewer than three raters cannot stay anonymous, so team results are not shown.";
  assert.strictEqual(message, "Only 2 rater(s) so far. Fewer than three raters cannot stay anonymous, so team results are not shown.");
  var bad = TLA.buildSummary(id, classified.accepted, idx, "1.0");
  var validated = TLA.validate(bad, TLA.CONFIG.KIND_SUMMARY, idx);
  assert.strictEqual(validated.ok, false);
  assert.strictEqual(validated.message, "A team summary needs at least 3 raters.");
  assert.strictEqual(TLA.teamReady(bad), false);
});

check("duplicate response counts once", function () {
  var id = "f".repeat(32);
  var answers = raterBase();
  var file = {
    data: {
      kind: TLA.CONFIG.KIND_RESPONSE,
      schemaVersion: 1,
      contentVersion: "1.0",
      assessmentId: id,
      raterId: "12".repeat(16),
      submittedOn: "2026-12-04",
      answers: answers
    }
  };
  var classified = TLA.classifyResponses(id, [file, clone(file)], idx);
  assert.strictEqual(classified.accepted.length, 1);
  assert.deepStrictEqual(classified.rows.map(function (row) { return row.status; }), ["accepted", "duplicate ignored"]);
});

check("T7 blind spots on warnings", function () {
  var self = base();
  self.W2 = 1;
  self.W7 = 2;
  var teamAnswers = base();
  idx.essentials.forEach(function (item) { teamAnswers[item.id] = 5; });
  var lists = [
    Object.assign({}, teamAnswers, { W2: 4, W7: 3, A1: 3 }),
    Object.assign({}, teamAnswers, { W2: 4, W7: 3, A1: 3 }),
    Object.assign({}, teamAnswers, { W2: 5, W7: 3, A1: 3 })
  ];
  var id = "7".repeat(32);
  var summary = summaryFromLists(id, lists);
  var selfStat = TLA.statFromAnswers(idx.partAIds, self, idx);
  var teamStat = TLA.statFromSummary(idx.partAIds, summary);
  assert.ok(Math.abs(teamStat.W2.mean - (13 / 3)) < 1e-9);
  var gaps = TLA.analyzeGaps(selfStat, teamStat, idx);
  assert.deepStrictEqual(gaps.blind.map(function (item) { return item.id; }), ["W2", "A1", "W7"]);
  assert.strictEqual(gaps.blind[0].priority, true);
  assert.strictEqual(TLA.gapLabel(gaps.blind[0]), "Priority blind spot");
  assert.strictEqual(TLA.trunc2(gaps.blind[0].gap), "3.33");
  assert.strictEqual(TLA.gapLabel(gaps.blind[1]), "Major blind spot (2 or more points)");
  assert.strictEqual(gaps.blind[1].gap, 2);
  assert.strictEqual(TLA.gapLabel(gaps.blind[2]), "Blind spot worth discussing (1 point or more)");
  assert.strictEqual(gaps.blind[2].gap, 1);
  var teamScored = TLA.scoreLevels(teamStat, "team", idx);
  var teamLive = TLA.liveWarnings(teamStat, idx);
  assert.strictEqual(teamScored.status[1], "established");
  assert.strictEqual(teamScored.status[2], "not_established");
  assert.strictEqual(TLA.trunc2(teamScored.avg[2]), "4.11");
  assert.strictEqual(teamScored.status[3], "blocked");
  assert.strictEqual(TLA.trunc2(teamScored.avg[3]), "4.75");
  assert.strictEqual(teamScored.status[4], "blocked");
  assert.strictEqual(teamScored.established, 1);
  assert.deepStrictEqual(teamLive.map(function (item) { return item.id; }), ["W2"]);
  var selfScored = TLA.scoreLevels(selfStat, "self", idx);
  assert.strictEqual(selfScored.established, 5);
});

check("T8 gap boundaries", function () {
  var self = base();
  var teamAnswers = base();
  idx.essentials.forEach(function (item) { teamAnswers[item.id] = 5; });
  var one = Object.assign({}, teamAnswers, { A1: 3, A2: 4 });
  var summary = summaryFromLists("8".repeat(32), [one, clone(one), clone(one)]);
  var gaps = TLA.analyzeGaps(TLA.statFromAnswers(idx.partAIds, self, idx), TLA.statFromSummary(idx.partAIds, summary), idx);
  assert.deepStrictEqual(gaps.blind.map(function (item) { return item.id + ":" + TLA.gapLabel(item); }), [
    "A1:Major blind spot (2 or more points)",
    "A2:Blind spot worth discussing (1 point or more)"
  ]);
});

check("T10 dates", function () {
  assert.strictEqual(TLA.addMonths("2026-08-31", 6), "2027-02-28");
  assert.strictEqual(TLA.addMonths("2026-12-31", 2), "2027-02-28");
  assert.strictEqual(TLA.addMonths("2028-01-31", 1), "2028-02-29");
  assert.strictEqual(TLA.addMonths("2026-12-04", 6), "2027-06-04");
  assert.strictEqual(TLA.addMonths("2026-12-04", 12), "2027-12-04");
  assert.strictEqual(TLA.addDays("2026-12-04", 30), "2027-01-03");
  assert.strictEqual(TLA.addDays("2026-12-04", 60), "2027-02-02");
  assert.strictEqual(TLA.addDays("2026-12-04", 90), "2027-03-04");
  var localEvening = new Date(2026, 11, 4, 22, 30, 0);
  assert.strictEqual(TLA.localISODate(localEvening), "2026-12-04");
  var out = child.execFileSync(process.execPath, [__filename, "--tz-child"], {
    env: Object.assign({}, process.env, { TZ: "America/New_York" }),
    encoding: "utf8"
  });
  assert.strictEqual(out, "");
});

check("T11 plan", function () {
  var answers = base();
  answers.A8 = 4;
  answers.A13 = 3;
  answers.W7 = 2;
  answers.W6 = 4;
  answers.N3 = 5;
  answers.N10 = 3;
  answers.N11 = 4;
  answers.N31 = 5;
  answers.N29 = 2;
  answers.N30 = 4;
  var view = selfView(answers);
  assert.strictEqual(view.scored.status[1], "established_with_warning");
  assert.strictEqual(TLA.trunc2(view.scored.avg[1]), "4.57");
  assert.strictEqual(view.scored.status[2], "not_established");
  assert.strictEqual(TLA.trunc2(view.scored.avg[2]), "4.33");
  assert.strictEqual(view.scored.status[3], "blocked");
  assert.strictEqual(view.scored.established, 1);
  var stat = TLA.statFromAnswers(idx.partAIds, answers, idx);
  stat.__mode = "self";
  var plan = TLA.buildPlan(stat, answers, idx);
  assert.strictEqual(plan.target, 2);
  assert.strictEqual(plan.focuses[0].type, "STOP");
  assert.strictEqual(plan.focuses[0].itemId, "W6");
  assert.strictEqual(plan.focuses[0].statement, "I use my title to end a discussion (\"because I said so\") instead of giving reasons.");
  assert.strictEqual(plan.focuses[0].humanShare, null);
  assert.strictEqual(plan.focuses[1].type, "PRACTICE");
  assert.strictEqual(plan.focuses[1].itemId, "A13");
  assert.strictEqual(plan.focuses[1].statement, "When someone on my team is struggling, I notice, and I adjust what I ask of them.");
  assert.strictEqual(plan.focuses[1].why, "Lowest-scoring behavior on Level 2 (average 4.33 so far).");
  assert.strictEqual(plan.focuses[2].type, "NAMES");
  assert.strictEqual(plan.focuses[2].groups.length, 2);
  assert.deepStrictEqual(plan.focuses[2].groups[0].labels, ["Al-Wadud"]);
  assert.strictEqual(plan.focuses[2].groups[0].names[0].id, "N29");
  assert.strictEqual(plan.focuses[2].groups[0].names[0].value, 2);
  assert.ok(plan.focuses[2].groups[0].statements[0].indexOf("I want for each person") === 0);
  assert.deepStrictEqual(plan.focuses[2].groups[1].labels, ["Ar-Rahman", "Ar-Rahim"]);
  assert.strictEqual(plan.focuses[2].groups[1].sameAs, 2);
  assert.strictEqual(plan.focuses[2].groups[1].statements[0], plan.focuses[1].statement);
  assert.strictEqual(plan.also.length, 0);
});

check("normalize fills defaults", function () {
  var id = "ab".repeat(16);
  var filled = TLA.normalize({ kind: TLA.CONFIG.KIND_ASSESSMENT, assessmentId: id }, idx);
  assert.strictEqual(filled.kind, TLA.CONFIG.KIND_ASSESSMENT);
  assert.strictEqual(filled.schemaVersion, 1);
  assert.strictEqual(filled.assessmentId, id);
  assert.deepStrictEqual(filled.leader, { name: "", role: "", org: "" });
  assert.strictEqual(filled.team, "");
  assert.ok(TLA.isISODate(filled.date));
  assert.strictEqual(filled.length, "quick");
  assert.strictEqual(Object.keys(filled.answers).length, 0);
  assert.strictEqual(filled.team_summary, null);
  assert.deepStrictEqual(filled.snapshots, []);
  assert.strictEqual(filled.plan.commitments, "");
  assert.strictEqual(filled.plan.mentor, "");
  assert.deepStrictEqual(filled.plan.checkins.d30, { did: "", notice: "" });
  assert.strictEqual(filled.plan.chosen, "");
});

check("validation rejects bad files and keeps messages", function () {
  assert.strictEqual(TLA.validate("{", TLA.CONFIG.KIND_ASSESSMENT, idx).message, "This file could not be read as JSON.");
  var id = "cd".repeat(16);
  var newer = TLA.validate({ kind: TLA.CONFIG.KIND_ASSESSMENT, schemaVersion: 2, assessmentId: id }, TLA.CONFIG.KIND_ASSESSMENT, idx);
  assert.strictEqual(newer.ok, false);
  var unknown = TLA.validate({
    kind: TLA.CONFIG.KIND_ASSESSMENT,
    schemaVersion: 1,
    assessmentId: id,
    answers: { NOPE: 3 }
  }, TLA.CONFIG.KIND_ASSESSMENT, idx);
  assert.strictEqual(unknown.message, "This file contains an unknown item.");
  var range = TLA.validate({
    kind: TLA.CONFIG.KIND_ASSESSMENT,
    schemaVersion: 1,
    assessmentId: id,
    answers: { A1: 6 }
  }, TLA.CONFIG.KIND_ASSESSMENT, idx);
  assert.strictEqual(range.message, "A rating in this file is outside the scale.");
  var partial = TLA.validate({ kind: TLA.CONFIG.KIND_ASSESSMENT, assessmentId: id, leader: { name: "A<b>" } }, TLA.CONFIG.KIND_ASSESSMENT, idx);
  assert.strictEqual(partial.ok, true);
  assert.strictEqual(partial.data.leader.name, "A<b>");
  assert.strictEqual(partial.data.team, "");
  var mismatch = TLA.validate({
    kind: TLA.CONFIG.KIND_SUMMARY,
    schemaVersion: 1,
    assessmentId: "ee".repeat(16),
    raterCount: 3,
    items: summaryFromLists(id, [raterBase(), raterBase(), raterBase()]).items
  }, TLA.CONFIG.KIND_SUMMARY, idx, { assessmentId: id });
  assert.strictEqual(mismatch.message, "This summary belongs to a different assessment.");
});

check("summary stores sums only", function () {
  var summary = summaryFromLists("11".repeat(16), [raterBase(), raterBase(), raterBase()]);
  var text = JSON.stringify(summary);
  assert.strictEqual(text.indexOf("DK"), -1);
  assert.strictEqual(Object.keys(summary.items.A1).sort().join(), "n,sum");
  assert.strictEqual(summary.raterCount, 3);
  var round = TLA.validate(summary, TLA.CONFIG.KIND_SUMMARY, idx);
  assert.strictEqual(round.ok, true);
});

check("escapeHtml", function () {
  assert.strictEqual(TLA.escapeHtml('<img src=x onerror="alert(1)">'), "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
});

check("months and check-in window", function () {
  assert.strictEqual(TLA.fullMonths("2026-12-04", "2027-06-03"), 5);
  assert.strictEqual(TLA.fullMonths("2026-12-04", "2027-06-04"), 6);
  assert.strictEqual(TLA.fullMonths("2026-12-04", "2027-12-04"), 12);
});

check("T12 one rating feeds the Name, the export, and the plan", function () {
  assert.strictEqual(idx.askedIds.length, 117);
  assert.strictEqual(idx.quickIds.length, 40);
  var answers = base();
  answers.A1 = 1;
  answers.A6 = 1;
  answers.W3 = 5;
  answers.W8 = 5;
  TLA.setAnswer(answers, "A16", 4, idx);
  assert.strictEqual(answers.N8, 4);
  assert.strictEqual(TLA.attributeValue(answers, "N8", idx), 4);
  var profile = TLA.profile(answers, null, idx);
  var n8 = null;
  profile.lowest.concat(profile.highest).forEach(function (item) { if (item.id === "N8") n8 = item; });
  assert.ok(n8);
  assert.strictEqual(n8.value, 4);
  var stat = TLA.statFromAnswers(idx.partAIds, answers, idx);
  stat.__mode = "self";
  var plan = TLA.buildPlan(stat, answers, idx);
  assert.strictEqual(plan.target, 3);
  var names = plan.focuses.filter(function (focus) { return focus.type === "NAMES"; })[0];
  assert.ok(names.groups.some(function (group) {
    return group.names.some(function (name) { return name.id === "N8" && name.value === 4; });
  }));
  var csv = TLA.toCsv(answers, idx);
  assert.ok(csv.indexOf("A16,4,A16|N8") !== -1);
  assert.ok(csv.indexOf("N8,4,A16|N8") !== -1);
  var n72 = idx.attributes.filter(function (item) { return item.id === "N72"; })[0];
  assert.strictEqual(n72.plan_behavior_self, "I hold my own work to the quality I would expect as a customer.");
  assert.strictEqual(idx.items.W6.remedy, "Give your reasons instead of citing your title, and ask yourself: \"What will I be asked about?\"");
  assert.ok(!idx.items.E7b);
});

check("T13 a Name-card rating changes the Part A item and the level average", function () {
  var answers = base();
  TLA.setAnswer(answers, "A16", 4, idx);
  var before = TLA.scoreLevels(TLA.statFromAnswers(idx.partAIds, answers, idx), "self", idx);
  assert.strictEqual(TLA.trunc2(before.avg[3]), "4.87");
  TLA.setAnswer(answers, "N8", 2, idx);
  assert.strictEqual(answers.A16, 2);
  assert.strictEqual(answers.N8, 2);
  var after = TLA.scoreLevels(TLA.statFromAnswers(idx.partAIds, answers, idx), "self", idx);
  assert.strictEqual(TLA.trunc2(after.avg[3]), "4.62");
});

check("T14 export and import keep both ids and reject a conflict", function () {
  var id = "a1".repeat(16);
  var filled = TLA.normalize({
    kind: TLA.CONFIG.KIND_ASSESSMENT,
    schemaVersion: 1,
    assessmentId: id,
    length: "full",
    answers: { A16: 4 }
  }, idx);
  assert.strictEqual(filled.answers.A16, 4);
  assert.strictEqual(filled.answers.N8, 4);
  var round = TLA.validate(filled, TLA.CONFIG.KIND_ASSESSMENT, idx);
  assert.strictEqual(round.ok, true);
  assert.strictEqual(round.data.answers.A16, 4);
  assert.strictEqual(round.data.answers.N8, 4);
  var onlyName = TLA.normalize({
    kind: TLA.CONFIG.KIND_ASSESSMENT,
    assessmentId: id,
    answers: { N8: 3 }
  }, idx);
  assert.strictEqual(onlyName.answers.A16, 3);
  assert.strictEqual(onlyName.answers.N8, 3);
  var conflict = TLA.validate({
    kind: TLA.CONFIG.KIND_ASSESSMENT,
    schemaVersion: 1,
    assessmentId: id,
    answers: { A16: 4, N8: 2 }
  }, TLA.CONFIG.KIND_ASSESSMENT, idx);
  assert.strictEqual(conflict.ok, false);
  assert.strictEqual(conflict.message, "A16 and N8 are a merged pair and must have the same rating.");
});

check("T15 Quick stays 40 and Full reuses the seven answers", function () {
  assert.strictEqual(idx.quickIds.length, 40);
  var id = "b2".repeat(16);
  var quick = TLA.normalize({
    kind: TLA.CONFIG.KIND_ASSESSMENT,
    schemaVersion: 1,
    assessmentId: id,
    length: "quick",
    answers: { A16: 4, A20: 3 }
  }, idx);
  assert.strictEqual(quick.length, "quick");
  quick.length = "full";
  var full = TLA.normalize(quick, idx);
  assert.strictEqual(full.length, "full");
  assert.strictEqual(full.answers.N8, 4);
  assert.strictEqual(full.answers.N22, 3);
  assert.strictEqual(TLA.attributeValue(full.answers, "N8", idx), 4);
  assert.strictEqual(TLA.counts(idx).full, 124);
});

check("T9 A24 and W9 are asked, scored, printed from the results, and exported", function () {
  assert.strictEqual(idx.orderA[idx.orderA.indexOf("A23") + 1], "A24");
  assert.strictEqual(idx.orderW[idx.orderW.indexOf("W8") + 1], "W9");
  assert.strictEqual(idx.items.A24.level, 3);
  assert.strictEqual(idx.items.A24.reverse, false);
  assert.strictEqual(idx.items.A24.self, "I place each person in the role that fits their strengths, even when another arrangement would be easier for me.");
  assert.strictEqual(idx.items.A24.rater, "This leader places each person in the role that fits their strengths, even when another arrangement would be easier for them.");
  assert.ok(idx.levels[3].names.some(function (name) {
    return name.item_ids.indexOf("A24") !== -1 && name.label.indexOf("Muqaddim") !== -1;
  }));
  assert.strictEqual(idx.items.W9.level, 1);
  assert.strictEqual(idx.items.W9.reverse, true);
  assert.strictEqual(idx.items.W9.self, "I pursue titles or authority for their own sake, more than for the good the role lets me do.");
  assert.strictEqual(idx.items.W9.rater, "This leader seems to pursue titles or authority for their own sake, more than for the good the role brings.");
  var answers = base();
  answers.A24 = 2;
  answers.W9 = 5;
  var view = selfView(answers);
  assert.ok(view.live.some(function (item) { return item.id === "W9" && item.statement === idx.items.W9.self; }));
  var gaps = TLA.strengthsAndGaps(view.stat, idx);
  assert.ok(gaps.gaps.some(function (row) { return row.id === "A24" && row.statement === idx.items.A24.self; }));
  var csv = TLA.toCsv(answers, idx);
  assert.ok(csv.indexOf("\r\nA24,2,") !== -1);
  assert.ok(csv.indexOf("\r\nW9,5,") !== -1);
  var id = "f6".repeat(16);
  var saved = TLA.normalize({
    kind: TLA.CONFIG.KIND_ASSESSMENT,
    schemaVersion: 1,
    assessmentId: id,
    length: "quick",
    answers: answers
  }, idx);
  assert.strictEqual(saved.answers.A24, 2);
  assert.strictEqual(saved.answers.W9, 5);
  var round = TLA.validate(saved, TLA.CONFIG.KIND_ASSESSMENT, idx);
  assert.strictEqual(round.ok, true);
  var summary = summaryFromLists(id, [raterBase({ A24: 4, W9: 5 }), raterBase({ A24: 4, W9: 5 }), raterBase({ A24: 4, W9: 5 })]);
  assert.strictEqual(summary.items.A24.n, 3);
  assert.strictEqual(summary.items.A24.sum, 12);
  assert.strictEqual(summary.items.W9.sum, 15);
  var summaryRound = TLA.validate(summary, TLA.CONFIG.KIND_SUMMARY, idx);
  assert.strictEqual(summaryRound.ok, true);
  var page = path.join(__dirname, "trustee-leader-assessment.html");
  if (fs.existsSync(page)) {
    var html = fs.readFileSync(page, "utf8");
    assert.ok(html.indexOf(idx.items.A24.self) !== -1);
    assert.ok(html.indexOf(idx.items.A24.rater) !== -1);
    assert.ok(html.indexOf(idx.items.W9.self) !== -1);
    assert.ok(html.indexOf(idx.items.W9.rater) !== -1);
    assert.ok(html.indexOf("orderA") !== -1);
    assert.ok(html.indexOf("orderW") !== -1);
  }
});

check("T16 a 360 summary writes both ids and the rater saw the question once", function () {
  assert.deepStrictEqual(idx.quickIds.filter(function (id) { return id === "A16" || id === "N8"; }), ["A16"]);
  var id = "c3".repeat(16);
  var summary = summaryFromLists(id, [raterBase(), raterBase({ A16: 4 }), raterBase({ A16: 5 })]);
  assert.strictEqual(summary.items.A16.n, 3);
  assert.strictEqual(summary.items.A16.sum, 14);
  assert.deepStrictEqual(summary.items.N8, summary.items.A16);
  var round = TLA.validate(summary, TLA.CONFIG.KIND_SUMMARY, idx);
  assert.strictEqual(round.ok, true);
  assert.deepStrictEqual(round.data.items.N8, { n: 3, sum: 14 });
});

check("T17 a training share keeps ratings and a code, and drops identity", function () {
  var id = "d4".repeat(16);
  var person = "e5".repeat(16);
  var assessment = TLA.normalize({
    kind: TLA.CONFIG.KIND_ASSESSMENT,
    schemaVersion: 1,
    assessmentId: id,
    leader: { name: "Amina Hassan", role: "Director of Secret Ops", org: "Secret Org" },
    team: "Night shift",
    date: "2026-06-01",
    length: "full",
    answers: base(),
    plan: { commitments: "Call Amina Hassan every Friday", mentor: "Khalid Mentor", behaviorEdits: { A1: "Amina's private note" } },
    snapshots: [{ date: "2026-01-01", level: 1, avgs: { 1: 3 }, answers: { A1: 3, note: "Amina Hassan" } }]
  }, idx);
  assessment.answers.N1 = 4;
  assessment.answers.notAnItem = "Amina Hassan";
  var leader = TLA.trainingRecord("leader", assessment, idx);
  var text = JSON.stringify(leader);
  assert.strictEqual(leader.kind, "training");
  assert.strictEqual(leader.source, "leader");
  assert.strictEqual(leader.code, id);
  assert.strictEqual(leader.answers.A1, 5);
  assert.strictEqual(leader.answers.N1, 4);
  assert.strictEqual(leader.history.length, 1);
  assert.strictEqual(leader.history[0].answers.A1, 3);
  assert.strictEqual(text.indexOf("Amina"), -1);
  assert.strictEqual(text.indexOf("Secret"), -1);
  assert.strictEqual(text.indexOf("Night shift"), -1);
  assert.strictEqual(text.indexOf("mentor"), -1);
  assert.strictEqual(text.indexOf("commitments"), -1);
  assert.ok(!Object.prototype.hasOwnProperty.call(leader, "leader"));
  var summary = summaryFromLists(id, [raterBase(), raterBase({ A1: 4, E1: "DK" }), raterBase()]);
  var withTeam = TLA.trainingRecord("leader", Object.assign({}, assessment, { team_summary: summary }), idx);
  assert.strictEqual(withTeam.teamSummary.raterCount, 3);
  assert.strictEqual(withTeam.teamSummary.items.A1.sum, 14);
  assert.strictEqual(JSON.stringify(withTeam).indexOf("Amina"), -1);
  var rater = TLA.trainingRecord("rater", {
    assessmentId: id,
    raterId: person,
    submittedOn: "2026-06-02",
    contentVersion: "2.0",
    answers: raterBase({ A2: "DK", leaked: "Amina Hassan" })
  }, idx);
  assert.strictEqual(rater.personCode, person);
  assert.strictEqual(rater.answers.A2, "DK");
  assert.strictEqual(JSON.stringify(rater).indexOf("Amina"), -1);
  assert.strictEqual(JSON.stringify(rater).indexOf("leaked"), -1);
  var team = TLA.trainingRecord("team", summary, idx);
  assert.strictEqual(team.source, "team");
  assert.strictEqual(team.raterCount, 3);
  assert.strictEqual(team.items.A1.n, 3);
  assert.strictEqual(TLA.trainingRecord("rater", { assessmentId: id, raterId: "not-a-code", answers: {} }, idx), null);
  assert.strictEqual(TLA.trainingRecord("leader", { assessmentId: "short", leader: { name: "Amina Hassan" } }, idx), null);
});

check("built page contains the guardrails and the training share only", function () {
  var file = path.join(__dirname, "trustee-leader-assessment.html");
  if (!fs.existsSync(file)) {
    console.log("skip page file until assemble");
    return;
  }
  var html = fs.readFileSync(file, "utf8");
  assert.ok(html.indexOf('http-equiv="Content-Security-Policy"') !== -1);
  assert.ok(html.indexOf("default-src 'none'") !== -1);
  assert.ok(html.indexOf("Your score shows where you stand with your people, never nearness to the pinnacle, which belongs to Allah alone.") !== -1);
  assert.ok(html.indexOf("Maxwell: John C. Maxwell, The 5 Levels of Leadership (New York: Center Street, 2011).") !== -1);
  assert.ok(html.indexOf('id="content"') !== -1);
  assert.strictEqual(html.indexOf("http://"), -1);
  var urls = html.match(/https?:\/\/[^"'\\\s);]+/g) || [];
  var hosts = urls.filter(function (url, index) { return urls.indexOf(url) === index; });
  assert.ok(hosts.length > 0);
  hosts.forEach(function (url) {
    assert.ok(url.indexOf("https://api.web3forms.com") === 0, url);
  });
  assert.ok(hosts.indexOf("https://api.web3forms.com/submit") !== -1);
  assert.ok(html.indexOf("connect-src https://api.web3forms.com") !== -1);
  assert.ok(html.indexOf("Share coded ratings for training") !== -1);
  assert.ok(html.indexOf("This page runs entirely in your browser.") !== -1);
  assert.ok(html.indexOf("Draft wording, pending author approval; a later change request may revise text only (no logic changes).") !== -1);
  assert.ok(html.indexOf('autocomplete="name"') !== -1);
  assert.ok(html.indexOf("Already answered in Part A") !== -1);
  assert.ok(html.indexOf("band-warn") !== -1);
});

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("all passed");
