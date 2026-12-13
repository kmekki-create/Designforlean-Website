"use strict";
(function () {
  var content = JSON.parse(document.getElementById("content").textContent);
  var idx = TLA.indexContent(content);
  var esc = TLA.escapeHtml;

  var G_SHORT = "Your score shows where you stand with your people, never nearness to the pinnacle, which belongs to Allah alone.";
  var G_FULL = "Your score shows where you stand with your people on the trustee's path: what your influence with them currently rests on. It can differ from person to person. Maxwell makes the same point: a leader is not on the same level with every person. It is never a measure of nearness to the pinnacle. The pinnacle belongs to Allah alone, and the fullest human example has already lived in the Prophet \uFDFA. A high score on Level 5 means you are preparing well to hand the trust on. It does not mean you have arrived.";
  var G_SOURCE = "Maxwell: John C. Maxwell, The 5 Levels of Leadership (New York: Center Street, 2011).";
  var PRIVACY = "This page runs entirely in your browser. Nothing is sent unless you press Share coded ratings for training. That send contains ratings and a random code only. Name, role, organization, and team are left out. There is no analytics or tracking. Your answers stay in this browser, on this device, until you export them or choose to share.";
  var SHARE_URL = "https://api.web3forms.com/submit";
  var SHARE_KEY = "7e2847d1-11a8-4428-8d10-2890efc41125";
  var SHARE_NOTE = "Send these ratings to Design for Lean for training and analysis. The message contains the ratings and a random code only. Name, role, organization, and team are left out. The code lets a leader's ratings and the team's ratings be studied together.";
  var PART_A_HELP = "Read each statement and choose the number that best describes what you actually do, not what you intend. Think of the last three months. Answer for one team at a time; if you lead several groups, you may get different results for each.";
  var SCALE_LEGEND = "1 = Never   2 = Rarely   3 = Sometimes   4 = Often   5 = Always";
  var WARN_SELF = "These statements describe failure modes, not strengths. Rate how often they actually happen, not how often you intend to avoid them. In this section, Never (1) is the healthy answer and Always (5) is a warning. Use the same scale and the same three-month window.";
  var RATER_HELP = "Think of the last three months, and rate what you have actually seen. Choose \"Don't know\" if you have not had a chance to observe a behavior; it is left out of the averages.";
  var WARN_RATER = "These statements describe failure modes, not strengths. Rate how often you have actually seen them in the last three months. In this section, Never (1) is the healthy answer and Always (5) is a warning. Choose \"Don't know\" if you have not had a chance to observe the behavior.";
  var ANON = "Your answers are anonymous: no name is collected, and the leader sees only averages, and only when at least three people have rated.";
  var FACILITATOR_NOTE = "Anonymity depends on someone other than the leader collecting and merging these files. If you are the leader, please ask a colleague to do this step.";
  var TEAM_ABSENT = "Team results appear after at least 3 people have rated you. Fewer than three raters cannot stay anonymous, so team results are not shown.";
  var HUMAN = "Each item rates the human share a leader can reflect, never the Name itself. No one equals Allah.";
  var ESSENTIAL_HELP = "How often is each of these true of this leader? (For the self version, of you.)";
  var ATTR_HELP = "How often is each of these true of you? Think of the last three months.";
  var WARN_UNDER = "A raw score of 4 or 5, or a low reversed score, is the failure mode for that level showing itself.";
  var BLIND_UNDER = "Where you rate yourself 2 or more points higher than your team does, you have found a blind spot. Thank the raters; do not hunt for who said what.";
  var TOP_TEN = "If you are weak in any of the first ten, work there before anything else.";
  var STORAGE_BANNER = "Auto-save is off in this browser. Export your file before you close this page.";
  var BOOK_START = "Start one level up, not at the top, unless a warning is live on your established level, in which case start there.";
  var BOOK_COMPARE = "Compare self and 360. Thank the raters; do not hunt for who said what.";
  var BOOK_L5 = "Treat Level 5 as preparation, not achievement.";
  var CHAPTER = "See Chapter 6 for examples.";
  var DAY1 = "Pick one visible change from the focus areas above and start. One behavior for the next ninety days.";
  var YEARLY = "Once a year, read the Table 5.2 warnings and ask, honestly, where you have begun to claim what is not yours: greatness, indispensability, ownership, the right to compel.";
  var DRAFT_NOTE = "Draft wording, pending author approval; a later change request may revise text only (no logic changes).";

  var mem = Object.create(null);
  var S = {
    storageOn: true,
    index: [],
    byId: Object.create(null),
    current: null,
    draft: { name: "", role: "", org: "", team: "", date: TLA.todayISO(), length: "quick" },
    error: "",
    notice: "",
    dialog: null,
    inviteName: "",
    showInvite: false,
    openClusters: Object.create(null),
    rater: { setup: null, raterId: "", answers: Object.create(null) },
    fac: { setup: null, rows: [], accepted: [] },
    pendingShare: null,
    sending: false
  };

  function detectStorage() {
    try {
      var key = "tla.v1.probe";
      localStorage.setItem(key, "1");
      localStorage.removeItem(key);
      return true;
    } catch (err) {
      return false;
    }
  }

  function storeGet(key) {
    if (!S.storageOn) return mem[key] == null ? null : mem[key];
    try { return localStorage.getItem(key); }
    catch (err) { S.storageOn = false; return mem[key] == null ? null : mem[key]; }
  }

  function storeSet(key, value) {
    if (!S.storageOn) { mem[key] = value; return; }
    try { localStorage.setItem(key, value); }
    catch (err) { S.storageOn = false; mem[key] = value; }
  }

  function route() {
    var path = (location.hash || "#/start").replace(/^#/, "").split("?")[0];
    if (path.charAt(0) !== "/") path = "/" + path;
    if (path === "/start" || path === "/leader" || path === "/results" || path === "/plan" || path === "/rater" || path === "/facilitator") return path;
    return "/start";
  }

  function loadAll() {
    S.storageOn = detectStorage();
    var raw = storeGet(TLA.CONFIG.INDEX_KEY);
    var items = [];
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.items)) items = parsed.items;
      } catch (err) { items = []; }
    }
    S.index = [];
    S.byId = Object.create(null);
    items.forEach(function (item) {
      if (!item || typeof item.id !== "string") return;
      var body = storeGet(TLA.CONFIG.ASSESSMENT_PREFIX + item.id);
      if (!body) return;
      var record = null;
      try { record = JSON.parse(body); } catch (err2) { return; }
      if (record && typeof record.schemaVersion === "number" && record.schemaVersion > 1) {
        S.notice = "A saved assessment uses a newer format and was left unopened.";
        return;
      }
      var filled = TLA.normalize(record, idx);
      if (!filled.assessmentId) return;
      S.byId[filled.assessmentId] = filled;
      S.index.push({ id: filled.assessmentId, name: filled.leader.name, team: filled.team, date: filled.date });
    });
    var currentId = storeGet(TLA.CONFIG.CURRENT_KEY);
    if (currentId && S.byId[currentId]) S.current = S.byId[currentId];
  }

  function writeIndex() {
    var items = S.index.map(function (item) {
      return { id: item.id, name: item.name, team: item.team, date: item.date };
    });
    storeSet(TLA.CONFIG.INDEX_KEY, JSON.stringify({ items: items }));
  }

  function saveCurrent() {
    if (!S.current) return;
    S.current.updatedAt = new Date().toISOString();
    var filled = TLA.normalize(S.current, idx);
    filled.updatedAt = S.current.updatedAt;
    S.current = filled;
    S.byId[filled.assessmentId] = filled;
    storeSet(TLA.CONFIG.ASSESSMENT_PREFIX + filled.assessmentId, JSON.stringify(filled));
    var kept = false;
    S.index.forEach(function (item) {
      if (item.id === filled.assessmentId) {
        item.name = filled.leader.name;
        item.team = filled.team;
        item.date = filled.date;
        kept = true;
      }
    });
    if (!kept) S.index.unshift({ id: filled.assessmentId, name: filled.leader.name, team: filled.team, date: filled.date });
    writeIndex();
    storeSet(TLA.CONFIG.CURRENT_KEY, filled.assessmentId);
  }

  function saveRater() {
    if (!S.rater.setup) return;
    storeSet(TLA.CONFIG.RATER_PREFIX + S.rater.setup.assessmentId, JSON.stringify({
      raterId: S.rater.raterId,
      answers: S.rater.answers
    }));
  }

  function fileSafe(name) {
    var text = String(name || "leader").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
    return text || "leader";
  }

  function download(filename, obj) {
    var text = typeof obj === "string" ? obj : JSON.stringify(obj, null, 2);
    var blob = new Blob([text], { type: typeof obj === "string" ? "text/csv" : "application/json" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function formatName(name) {
    var match = /^(.*)\(([^)]*)\)\s*$/.exec(String(name || ""));
    if (!match || !/[\u0600-\u06FF]/.test(match[2])) return esc(name);
    return esc(match[1].trim()) + ' (<span lang="ar" dir="rtl">' + esc(match[2].trim()) + "</span>)";
  }

  function monthsBanner(assessment) {
    var n = TLA.fullMonths(assessment.date, TLA.todayISO());
    if (n < 6) return "";
    var html = '<p class="banner">It has been ' + n + " months. The book suggests repeating the assessment after six to twelve months, ideally with the same raters.</p>";
    if (n >= 12) html += '<p class="banner">Time for the yearly warnings audit (Table 5.2). It is in the Full assessment.</p>';
    return html;
  }

  function banner() {
    var html = "";
    if (!S.storageOn) html += '<p class="banner" role="status">' + STORAGE_BANNER + "</p>";
    if (S.error) html += '<p class="error" role="alert">' + esc(S.error) + "</p>";
    if (S.notice) html += '<p class="note" role="status">' + esc(S.notice) + "</p>";
    return html;
  }

  function header(current) {
    var mark = '<svg class="brand-mark" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="10" fill="#16171b"/><rect x="9" y="20" width="6" height="10" rx="1.5" fill="#E8BE72"/><rect x="17" y="14" width="6" height="16" rx="1.5" fill="#E8BE72"/><rect x="25" y="7" width="6" height="23" rx="1.5" fill="#F3D189"/></svg>';
    var html = '<header class="top"><div class="brand">' + mark + '<div><p class="mark-sub">Design for Lean</p><p class="mark">The Trustee Leader</p></div></div><nav aria-label="Pages">';
    function link(path, label) {
      html += '<a href="#' + path + '"' + (current === path ? ' aria-current="page"' : "") + ">" + label + "</a>";
    }
    link("/start", "Start");
    if (S.current && current !== "/rater" && current !== "/facilitator") {
      link("/leader", "Leader");
      link("/results", "Results");
      link("/plan", "Plan");
    }
    html += "</nav></header>";
    return html;
  }

  function footer() {
    return '<footer>Content version ' + esc(content.contentVersion) + ". Local assessment. Ratings stay on this device unless you export them or choose Share coded ratings for training.</footer>";
  }

  function field(id, label, value, bind, type, complete) {
    return '<label class="field" for="' + id + '">' + label + '</label><input id="' + id + '" name="' + id + '" autocomplete="' + (complete || "on") + '" type="' + (type || "text") + '" data-bind="' + bind + '" value="' + esc(value || "") + '">';
  }

  function draftNote() {
    return '<p class="small draft-note">' + DRAFT_NOTE + "</p>";
  }

  function readAutofill(target) {
    var form = target && target.form;
    if (!form) {
      if (target && target.dataset && target.dataset.bind) bindValue(target.dataset.bind, target.value);
      return;
    }
    var nodes = form.querySelectorAll("[data-bind]");
    for (var i = 0; i < nodes.length; i += 1) bindValue(nodes[i].dataset.bind, nodes[i].value);
  }

  function ratings(id, current, withDK) {
    var html = '<div class="choices">';
    content.scale.forEach(function (step) {
      var checked = current === step.value ? " checked" : "";
      html += '<label class="choice"><input type="radio" name="q-' + id + '" id="q-' + id + "-" + step.value + '" value="' + step.value + '"' + checked + "><span>" + step.value + " " + esc(step.label) + "</span></label>";
    });
    if (withDK) {
      html += '<label class="choice"><input type="radio" name="q-' + id + '" id="q-' + id + '-DK" value="DK"' + (current === "DK" ? " checked" : "") + "><span>" + esc(content.dont_know.label) + "</span></label>";
    }
    html += "</div>";
    return html;
  }

  function answeredCount(ids, answers) {
    var n = 0;
    ids.forEach(function (id) {
      var value = answers[id];
      if (TLA.isScale(value) || value === "DK") n += 1;
    });
    return n;
  }

  function bundleOf(assessment) {
    return TLA.viewBundle(assessment.answers, assessment.team_summary, idx);
  }

  function wording(assessment, id, book) {
    var edit = assessment.plan.behaviorEdits[id];
    if (typeof edit === "string" && edit !== book) return { text: edit, custom: true };
    return { text: book, custom: false };
  }

  function inviteMessage() {
    var who = S.inviteName.trim() || "the facilitator";
    return 'Please rate my leadership over the last three months, honestly. It takes about as long as a short survey. Open the app, choose "I am rating a leader", load the attached file, answer, and send the file it gives you back to ' + who + ", not to me. You will not be asked for your name.";
  }

  function setupFile(assessment) {
    return {
      kind: TLA.CONFIG.KIND_SETUP,
      schemaVersion: 1,
      contentVersion: content.contentVersion,
      assessmentId: assessment.assessmentId,
      leader: { name: assessment.leader.name },
      team: assessment.team,
      date: assessment.date,
      length: "quick"
    };
  }

  function invitePanel(assessment) {
    var html = '<section class="card" id="invite"><h2 class="band band-plan">Invite raters</h2>';
    html += '<label class="field" for="facilitator-name">Who will collect the ratings?</label>';
    html += '<input id="facilitator-name" name="facilitator-name" autocomplete="name" type="text" data-bind="invite" value="' + esc(S.inviteName) + '">';
    html += '<label class="field" for="invite-text">Suggested message</label>';
    html += '<textarea id="invite-text" readonly>' + esc(inviteMessage()) + "</textarea>";
    html += '<div class="row-actions"><button type="button" class="primary" data-action="copy-invite">Copy invitation</button>';
    html += '<button type="button" data-action="export-setup">Download setup file</button></div>';
    html += '<p class="small">Send the setup file and this page. Raters send their files to the person collecting them.</p></section>';
    return html;
  }

  function lengthNote(moving) {
    var n = TLA.counts(idx);
    return '<p class="small">Quick is ' + n.quick + " ratings. Full is " + n.full + " ratings and can be done in several sittings." + (moving ? " Moving to Full keeps the answers you already gave." : "") + "</p>";
  }

  function identityFields(assessment) {
    var html = '<form autocomplete="on"><fieldset class="setup"><legend>This assessment</legend>';
    html += field("leader-name", "Leader name", assessment.leader.name, "name", "text", "name");
    html += field("leader-role", "Role", assessment.leader.role, "role", "text", "organization-title");
    html += field("leader-org", "Organization", assessment.leader.org, "org", "text", "organization");
    html += field("team", "Team", assessment.team, "team", "text", "on");
    html += '<p class="small">One team at a time. A leader of several groups may get different results for each.</p>';
    html += field("assessment-date", "Assessment date", assessment.date, "date", "date");
    html += '<label class="field" for="length">Length</label><select id="length" data-bind="length">';
    html += '<option value="quick"' + (assessment.length !== "full" ? " selected" : "") + ">Quick</option>";
    html += '<option value="full"' + (assessment.length === "full" ? " selected" : "") + ">Full</option></select>";
    html += lengthNote(true);
    html += '<div class="row-actions"><button type="button" data-action="another-team">Start another assessment for a different team</button>';
    html += '<button type="button" data-action="refresh">Show the statements</button>';
    html += '<button type="button" data-action="toggle-invite">Invite raters</button></div>';
    if (S.showInvite) html += invitePanel(assessment);
    html += "</fieldset></form>";
    return html;
  }

  function leaderItems(assessment) {
    var answers = assessment.answers;
    var missing = TLA.missingPartA(answers, idx);
    var html = '<div class="scale-sticky">' + SCALE_LEGEND + "</div>";
    html += '<p aria-live="polite">' + answeredCount(idx.partAIds, answers) + " of " + idx.partAIds.length + " answered</p>";
    html += '<p><button type="button" data-action="first-unanswered">Go to first unanswered</button></p>';
    html += '<h2 class="band band-do">Leadership behaviors</h2><p>' + PART_A_HELP + "</p>";
    idx.orderA.forEach(function (id, index) {
      var item = idx.items[id];
      html += '<fieldset class="item" id="item-' + id + '"><legend><span class="num">' + (index + 1) + "</span> " + esc(item.self) + "</legend>";
      html += ratings(id, answers[id], false) + "</fieldset>";
    });
    html += '<h2 class="band band-warn">Warning signs</h2><p>' + WARN_SELF + "</p>";
    idx.orderW.forEach(function (id) {
      var item = idx.items[id];
      html += '<fieldset class="item" id="item-' + id + '"><legend><span class="num">' + esc(id) + "</span> " + esc(item.self) + "</legend>";
      html += ratings(id, answers[id], false) + "</fieldset>";
    });
    if (missing.length) {
      html += "<p>Answer all " + idx.partAIds.length + " statements to see your level.</p><p>Missing: " + missing.map(function (id) { return esc(TLA.partANumber(id, idx)); }).join(", ") + "</p>";
    } else {
      html += '<p class="note">All ' + idx.partAIds.length + ' statements are answered. <a href="#/results">See your level</a></p>';
    }
    html += draftNote();
    html += '<h2 class="band band-essential">Essentials</h2><p>' + HUMAN + "</p><p>" + ESSENTIAL_HELP + "</p>";
    idx.essentials.forEach(function (item) {
      html += '<fieldset class="item" id="item-' + item.id + '"><legend>' + esc(item.label) + "</legend>";
      html += '<p class="small">' + esc(item.names) + "</p>";
      html += '<p><span class="k">Reflect:</span> ' + esc(item.test_question) + "</p>";
      if (item.self_question) html += '<p class="book">' + esc(item.self_question) + "</p>";
      html += '<p><span class="k">Red flag:</span> ' + esc(item.red_flag) + "</p>";
      html += ratings(item.id, answers[item.id], false);
      html += '<button type="button" class="texty" data-action="clear" data-id="' + item.id + '">Clear</button></fieldset>';
    });
    if (assessment.length === "full") {
      html += '<h2 class="band band-attr">Attributes</h2><p>' + HUMAN + "</p><p>" + ATTR_HELP + "</p>";
      idx.clusters.forEach(function (cluster) {
        var attrs = idx.attributes.filter(function (item) { return item.cluster === cluster.id; });
        var rated = attrs.filter(function (item) { return TLA.attributeValue(answers, item.id, idx) != null; }).length;
        var open = S.openClusters[String(cluster.id)] ? " open" : "";
        html += '<details data-cluster="' + cluster.id + '"' + open + "><summary>" + esc(cluster.name) + " <span class=\"small\">" + rated + " of " + attrs.length + " rated</span></summary>";
        html += '<p class="small">' + esc(cluster.description) + "</p>";
        attrs.forEach(function (item) {
          var merged = item.asked_separately === false && item.asked_as;
          var value = TLA.attributeValue(answers, item.id, idx);
          html += '<fieldset class="item" id="item-' + item.id + '"><legend><span lang="ar" dir="rtl">' + esc(item.arabic) + "</span> " + esc(item.name);
          if (item.top_ten) html += ' <span class="pill">Top Ten</span>';
          html += "</legend><p>" + esc(item.label) + "</p>";
          if (merged) {
            html += '<p class="book">' + esc(idx.items[item.asked_as].self) + "</p>";
            html += '<p class="small">Already answered in Part A (' + esc(item.asked_as) + "). This rating also counts for this Name.</p>";
          } else if (item.plain_self) {
            html += '<p class="plain">' + esc(item.plain_self) + "</p>";
          }
          html += ratings(item.id, value, false);
          html += '<button type="button" class="texty" data-action="clear" data-id="' + item.id + '">Clear</button></fieldset>';
        });
        html += "</details>";
      });
      html += '<h2 class="band band-audit">Allah-alone warnings</h2><p>' + HUMAN + "</p><p>" + WARN_SELF + "</p>";
      idx.warnings.forEach(function (item) {
        html += '<fieldset class="item" id="item-' + item.id + '"><legend>' + formatName(item.name) + "</legend>";
        html += "<p>" + esc(item.prompt) + "</p>";
        html += ratings(item.id, answers[item.id], false);
        html += '<button type="button" class="texty" data-action="clear" data-id="' + item.id + '">Clear</button></fieldset>';
      });
    }
    return html;
  }

  function createForm() {
    var d = S.draft;
    var html = '<form autocomplete="on"><h1>I am the leader</h1>';
    html += field("leader-name", "Leader name", d.name, "draft-name", "text", "name");
    html += field("leader-role", "Role", d.role, "draft-role", "text", "organization-title");
    html += field("leader-org", "Organization", d.org, "draft-org", "text", "organization");
    html += field("team", "Team", d.team, "draft-team", "text", "on");
    html += '<p class="small">One team at a time. A leader of several groups may get different results for each.</p>';
    html += field("assessment-date", "Assessment date", d.date, "draft-date", "date");
    html += '<label class="field" for="length">Length</label><select id="length" data-bind="draft-length"><option value="quick"' + (d.length !== "full" ? " selected" : "") + '>Quick</option><option value="full"' + (d.length === "full" ? " selected" : "") + ">Full</option></select>";
    html += lengthNote(false);
    html += '<div class="row-actions"><button type="button" class="primary" data-action="create">Continue</button></div></form>';
    return html;
  }

  function leaderView() {
    if (!S.current) return createForm();
    var html = "<h1>" + esc(S.current.leader.name || "Leader") + "</h1>";
    html += monthsBanner(S.current);
    html += identityFields(S.current);
    if (S.current.leader.name.trim() && S.current.team.trim()) html += leaderItems(S.current);
    else html += '<p class="note">Enter the leader name and the team to show the statements.</p>';
    return html;
  }

  function barRow(level, scored, selfAvg) {
    var meta = idx.levels[level];
    var value = scored.avg[level];
    var pct = value == null ? 0 : Math.max(0, Math.min(100, (value / 5) * 100));
    var status = scored.status[level];
    var text = TLA.barText(scored, level);
    var based = TLA.basedOnText(scored, level);
    var shown = value == null ? "" : TLA.trunc2(value);
    var label = "Level " + level + ", " + meta.name + ". " + text + (based ? ". " + based : "") + (shown ? ". Average " + shown : "");
    var html = '<div class="bar-row"><h3>Level ' + level + ", " + esc(meta.name) + '</h3><p class="small">' + esc(meta.failure_mode) + "</p>";
    html += '<div class="track" role="img" aria-label="' + esc(label) + '"><div class="fill ' + status + '" style="width:' + pct.toFixed(2) + '%"></div><div class="marker" style="left:90%"></div>';
    if (selfAvg != null) {
      var mark = Math.max(0, Math.min(100, (selfAvg / 5) * 100));
      html += '<div class="self-marker" style="left:' + mark.toFixed(2) + '%"></div>';
    }
    html += '</div><p class="small marker-label">4.50</p>';
    if (selfAvg != null) html += '<p class="small">Your view ' + esc(TLA.trunc2(selfAvg)) + "</p>";
    html += '<p class="status-' + status + '">' + esc(text) + (based ? " " + esc(based) : "") + "</p>";
    if (shown) html += '<p class="small">Average ' + esc(shown) + "</p></div>";
    else html += "</div>";
    return html;
  }

  function levelsBlock(scored, selfAvgs) {
    var html = "";
    for (var level = 1; level <= 5; level += 1) html += barRow(level, scored, selfAvgs ? selfAvgs[level] : null);
    var note = TLA.blockedNote(scored);
    if (note) html += '<p class="book">' + esc(note) + "</p>";
    return html;
  }

  function warningsBlock(live) {
    var html = '<h3 class="warn-title">Warning signs to work on first</h3>';
    if (!live.length) html += "<p>No warning sign rated Often or Always.</p>";
    live.forEach(function (item) {
      html += '<article class="warn-card"><p class="book">' + esc(item.statement) + "</p><p>Level " + item.level + ", " + esc(idx.levels[item.level].name) + ". " + esc(TLA.scaleWord(item.raw, content.scale)) + "</p></article>";
    });
    return html;
  }

  function barsColumn(lines, scored, selfAvgs) {
    var html = lines.map(function (line) { return '<p class="book">' + esc(line) + "</p>"; }).join("");
    html += levelsBlock(scored, selfAvgs);
    return html;
  }

  function strengthBlock(pack) {
    var html = '<h2 class="band band-do">Top strengths</h2>';
    if (!pack.strengths.length) html += "<p>No item at 4.50 or higher yet.</p>";
    pack.strengths.forEach(function (row) {
      html += '<p class="book">' + esc(row.statement) + ' <span class="small">' + esc(TLA.trunc2(row.eff)) + "</span></p>";
    });
    html += '<h2 class="band band-gap">Top gaps</h2>';
    pack.gaps.forEach(function (row) {
      html += '<p class="book">' + esc(row.statement) + ' <span class="small">' + esc(TLA.trunc2(row.eff)) + "</span></p>";
    });
    return html;
  }

  function gapBlock(gaps) {
    var html = '<h2 class="band band-essential">Blind spots and hidden strengths</h2>';
    gaps.blind.concat(gaps.hidden).forEach(function (item) {
      html += '<article class="card"><p class="k">' + esc(TLA.gapLabel(item)) + '</p><p class="book">' + esc(item.statement) + "</p><p>" + esc(TLA.trunc2(item.gap)) + "</p></article>";
    });
    html += '<p class="book">' + BLIND_UNDER + "</p>";
    return html;
  }

  function neutralBar(label, value, extra) {
    var pct = value == null ? 0 : Math.max(0, Math.min(100, (value / 5) * 100));
    var shown = value == null ? "Not rated" : TLA.trunc2(value);
    return '<div class="bar-row neutral"><h3>' + esc(label) + '</h3><div class="track" role="img" aria-label="' + esc(label + " " + shown) + '"><div class="fill" style="width:' + pct.toFixed(2) + '%"></div></div><p>' + esc(shown) + (extra ? " " + extra : "") + "</p></div>";
  }

  function profileBlock(assessment, profile) {
    if (!profile.anyEssential && !profile.anyAttribute && !profile.anyAudit) return "";
    var html = '<h2 class="band band-attr">Character profile</h2><p>' + HUMAN + "</p>";
    if (profile.anyEssential) {
      html += "<h3>Essentials</h3>";
      profile.essentialsSorted.forEach(function (item) {
        var extra = item.team != null ? esc("Team " + TLA.trunc2(item.team)) : "";
        html += neutralBar(item.label, item.self, extra);
        html += '<p><span class="k">Red flag:</span> ' + esc(item.red_flag) + "</p>";
      });
    }
    if (profile.anyAttribute || assessment.length === "full") {
      html += "<h3>Clusters</h3>";
      profile.clusters.forEach(function (cluster) {
        var extra = cluster.rated + " of " + cluster.size + " rated";
        if (cluster.avg == null) html += '<div class="bar-row"><h3>' + esc(cluster.name) + "</h3><p>Not enough ratings. " + extra + "</p></div>";
        else html += neutralBar(cluster.name, cluster.avg, esc(extra));
      });
      html += "<h3>Top Ten</h3>";
      if (profile.topTen == null) html += "<p>Not enough ratings.</p>";
      else html += neutralBar("Top Ten average", profile.topTen, "");
      html += "<p>" + TOP_TEN + "</p>";
      if (profile.highest.length) {
        html += "<h3>Highest five</h3><ul>";
        profile.highest.forEach(function (item) { html += "<li>" + esc(item.name) + " " + esc(TLA.trunc2(item.value)) + "</li>"; });
        html += "</ul><h3>Lowest five</h3><ul>";
        profile.lowest.forEach(function (item) { html += "<li>" + esc(item.name) + " " + esc(TLA.trunc2(item.value)) + "</li>"; });
        html += "</ul>";
      }
    }
    if (assessment.length === "full" || profile.anyAudit) {
      html += "<h3>Yearly warnings audit</h3>";
      var live = profile.warnings.filter(function (item) { return item.live; });
      if (!live.length) html += "<p>No warning sign rated Often or Always.</p>";
      live.forEach(function (item) {
        html += '<article class="warn-card"><h3>' + formatName(item.name) + "</h3><p>" + esc(item.prompt) + "</p><p>" + esc(item.human_share) + "</p><p>" + esc(TLA.scaleWord(item.raw, content.scale)) + "</p></article>";
      });
    }
    return html;
  }

  function gFull() {
    return '<p class="guard book">' + esc(G_FULL) + '</p><p class="small">' + esc(G_SOURCE) + "</p>";
  }

  function resultsBody(assessment) {
    var missing = TLA.missingPartA(assessment.answers, idx);
    if (missing.length) {
      return "<p>Answer all " + idx.partAIds.length + " statements to see your level.</p><p>Missing: " + missing.map(function (id) { return esc(TLA.partANumber(id, idx)); }).join(", ") + '</p><p><a href="#/leader">Back to the statements</a></p>';
    }
    var bundle = bundleOf(assessment);
    var html = '<p class="guard">' + esc(G_SHORT) + "</p>";
    html += "<p>" + esc(assessment.leader.name) + (assessment.team ? " · " + esc(assessment.team) : "") + " · " + esc(assessment.date) + "</p>";
    if (bundle.team) {
      html += '<div class="panels"><section class="panel"><h2 class="band band-do">Your view</h2>' + barsColumn(bundle.selfHeadlines, bundle.selfScored, null) + '</section>';
      html += '<section class="panel"><h2 class="band band-essential">Team view (' + bundle.team.raterCount + " raters)</h2>" + barsColumn(bundle.team.headlines, bundle.team.scored, bundle.selfScored.avg) + "</section></div>";
    } else {
      html += "<p>Based on your own answers.</p>";
      html += "<p>" + TEAM_ABSENT + "</p>";
      html += barsColumn(bundle.selfHeadlines, bundle.selfScored, null);
    }
    html += gFull();
    if (bundle.team) html += "<h3>Your view</h3>";
    html += warningsBlock(bundle.selfLive);
    if (bundle.team) {
      html += "<h3>Team view</h3>";
      html += warningsBlock(bundle.team.live);
    }
    html += '<p class="book">' + WARN_UNDER + "</p>";
    if (bundle.team) html += "<p>Based on your team's view</p>";
    html += strengthBlock(bundle.team ? bundle.team.strengths : bundle.selfStrengths);
    if (bundle.team) html += gapBlock(bundle.team.gaps);
    html += profileBlock(assessment, bundle.profile);
    return html;
  }

  function resultsView() {
    if (!S.current) return '<p>Answer all ' + idx.partAIds.length + ' statements to see your level.</p><p><a href="#/leader">I am the leader</a></p>';
    var html = "<h1>Results</h1>" + monthsBanner(S.current) + resultsBody(S.current);
    html += '<div class="buttons">';
    html += '<a class="button" href="#/plan">See my action plan</a>';
    html += '<button type="button" class="primary" data-action="print-report">Print report</button>';
    html += '<button type="button" data-action="export-assessment">Export my file</button>';
    html += '<button type="button" data-action="export-csv">Export CSV</button>';
    html += '<button type="button" data-action="share-ask" data-share="leader">Share coded ratings for training</button>';
    html += '<button type="button" data-action="toggle-invite">Invite raters</button>';
    html += '<label class="file-btn">Add team view<input type="file" accept="application/json,.json" data-action="import-summary"></label>';
    html += '<button type="button" data-action="start-new">Start a new assessment</button></div>';
    if (S.showInvite) html += invitePanel(S.current);
    return html;
  }

  function focusRateItems(plan) {
    var rows = [];
    plan.focuses.forEach(function (focus) {
      if (focus.itemId) rows.push({ id: focus.itemId, label: focus.statement });
      if (focus.type === "NAMES" && focus.mode === "rated") {
        focus.groups.forEach(function (group) {
          group.names.forEach(function (name) { rows.push({ id: name.id, label: name.label }); });
        });
      }
      if (focus.type === "NAMES" && focus.mode === "unrated") {
        idx.levels[plan.target].names.forEach(function (name) {
          rows.push({ id: "N" + name.attr, label: name.label });
        });
      }
    });
    return rows;
  }

  function planBody(assessment, interactive) {
    var missing = TLA.missingPartA(assessment.answers, idx);
    if (missing.length) return "<p>Answer all " + idx.partAIds.length + " statements to see your level.</p>";
    var bundle = bundleOf(assessment);
    var plan = bundle.plan;
    var html = "<p>" + (bundle.basis === "team" ? "Based on your team's view" : "Based on your own answers") + "</p>";
    html += '<p class="book">' + BOOK_START + "</p><p class=\"book\">" + BOOK_COMPARE + "</p>";
    if (plan.established === 5) html += '<p class="book">' + BOOK_L5 + "</p>";
    html += '<p class="small">' + CHAPTER + "</p>";
    var usesDraft = plan.focuses.some(function (focus) {
      if (focus.remedy) return true;
      return focus.groups && focus.groups.some(function (group) { return group.draft; });
    });
    if (usesDraft) html += draftNote();
    plan.focuses.forEach(function (focus, index) {
      var tone = focus.type === "STOP" ? "warn" : focus.type === "NAMES" ? "essential" : "do";
      html += '<article class="focus focus-' + tone + '"><h2 class="band band-' + tone + '">Focus ' + (index + 1) + "</h2>";
      html += '<p class="suggested">' + esc(focus.why) + "</p>";
      if (focus.type === "NAMES") html += namesFocusHtml(assessment, focus, interactive);
      else html += behaviorHtml(assessment, focus, interactive);
      if (interactive) {
        var checked = assessment.plan.chosen === String(index) ? " checked" : "";
        html += '<label class="choice"><input type="radio" name="ninety" value="' + index + '"' + checked + "><span>One behavior for the next ninety days</span></label>";
      }
      html += "</article>";
    });
    if (plan.also.length) {
      html += '<h2 class="band band-warn">Also keep an eye on</h2>';
      plan.also.forEach(function (item) {
        html += '<p class="book">' + esc(item.statement) + " <span class=\"small\">Level " + item.level + ", " + esc(TLA.scaleWord(item.raw, content.scale)) + "</span></p>";
      });
    }
    html += '<h2 class="band band-plan">Reflection</h2>';
    plan.reflections.forEach(function (line) { html += "<p class=\"book\">" + esc(line) + "</p>"; });
    var d30 = TLA.addDays(assessment.date, 30);
    var d60 = TLA.addDays(assessment.date, 60);
    var d90 = TLA.addDays(assessment.date, 90);
    var from = TLA.addMonths(assessment.date, 6);
    var to = TLA.addMonths(assessment.date, 12);
    html += '<section class="timeline suggested"><p class="k">Suggested</p>';
    html += '<h2 class="day-title">Day 1</h2><p>' + DAY1 + "</p>";
    html += checkinBlock(assessment, "d30", "Day 30 (" + d30 + ")", interactive);
    html += checkinBlock(assessment, "d60", "Day 60 (" + d60 + ")", interactive);
    html += '<h2 class="day-title">Day 90 (' + esc(d90) + ")</h2><p>Re-rate your focus items</p>";
    if (interactive) html += rerateForm(assessment, plan);
    else if (assessment.plan.lastRerate) html += compareHtml(assessment.plan.lastRerate);
    html += "<p>Repeat the whole assessment between " + esc(from) + " and " + esc(to) + ", with the same raters if possible.</p>";
    html += "<p>" + YEARLY + " Due " + esc(to) + ".</p></section>";
    if (interactive) {
      html += '<label class="field" for="mentor">A mentor to share this with</label><input id="mentor" name="mentor" autocomplete="name" type="text" data-bind="mentor" value="' + esc(assessment.plan.mentor) + '">';
      html += '<label class="field" for="commitments">Commitments I will make</label><textarea id="commitments" data-bind="commitments">' + esc(assessment.plan.commitments) + "</textarea>";
    } else {
      if (assessment.plan.mentor) html += "<p>A mentor to share this with: " + esc(assessment.plan.mentor) + "</p>";
      if (assessment.plan.commitments) html += "<p>Commitments I will make: " + esc(assessment.plan.commitments) + "</p>";
    }
    if (assessment.snapshots.length) {
      html += '<h2 class="band band-plan">Snapshots</h2><ol>';
      assessment.snapshots.forEach(function (snap) {
        var bits = [];
        for (var level = 1; level <= 5; level += 1) bits.push(snap.avgs[level] == null ? "—" : TLA.trunc2(snap.avgs[level]));
        html += "<li>" + esc(snap.date) + " · Level " + snap.level + " · " + bits.join(" / ") + "</li>";
      });
      html += "</ol>";
    }
    return html;
  }

  function behaviorHtml(assessment, focus, interactive) {
    var book = focus.statement;
    var current = wording(assessment, focus.itemId, book);
    var html = "";
    if (focus.type === "STOP") html += "<p class=\"k\">Stop doing this:</p>";
    else html += "<p class=\"k\">Make this true more often:</p>";
    html += '<p class="book">' + esc(book) + "</p>";
    if (current.custom) html += '<p class="k">Your wording</p><p>' + esc(current.text) + "</p>";
    if (interactive) {
      html += '<label class="field" for="edit-' + focus.itemId + '">Your wording</label>';
      html += '<textarea id="edit-' + focus.itemId + '" data-edit="' + focus.itemId + '">' + esc(current.custom ? current.text : book) + "</textarea>";
    }
    if (focus.humanShare) html += '<p class="k">The praiseworthy human share (Table 5.2):</p><p class="book">' + esc(focus.humanShare) + "</p>";
    if (focus.remedy) html += '<p class="k">Remedy (draft):</p><p class="book">' + esc(focus.remedy) + "</p>";
    return html;
  }

  function namesFocusHtml(assessment, focus, interactive) {
    if (focus.mode === "unrated") {
      var html = "<p>Rate these Names in the Full assessment to see which to work on:</p><ul>";
      focus.labels.forEach(function (label) { html += "<li>" + esc(label) + "</li>"; });
      return html + "</ul>";
    }
    var html = "";
    focus.groups.forEach(function (group) {
      var title = group.names.map(function (name) {
        return name.label + " (" + name.id + ", " + TLA.trunc2(name.value) + ")";
      }).join(", ");
      html += "<h3>" + esc(title) + "</h3>";
      if (!group.statements.length) html += "<p>No matching behavior statement yet.</p>";
      group.statements.forEach(function (statement, index) {
        var itemId = group.item_ids ? group.item_ids[index] : (group.names[0] && group.names[0].item_ids ? group.names[0].item_ids[index] : "");
        html += '<p class="k">Make this true more often:</p><p class="book">' + esc(statement);
        if (group.sameAs) html += " (same behavior as focus " + group.sameAs + ")";
        html += "</p>";
        if (interactive && itemId) {
          var current = wording(assessment, itemId, statement);
          if (current.custom) html += '<p class="k">Your wording</p><p>' + esc(current.text) + "</p>";
          html += '<label class="field" for="edit-' + itemId + '">Your wording</label><textarea id="edit-' + itemId + '" data-edit="' + itemId + '">' + esc(current.custom ? current.text : statement) + "</textarea>";
        }
      });
    });
    return html;
  }

  function checkinBlock(assessment, key, title, interactive) {
    var node = assessment.plan.checkins[key];
    var html = '<h2 class="day-title">' + esc(title) + "</h2>";
    if (interactive) {
      html += '<label class="field" for="' + key + '-did">What did I do?</label><textarea id="' + key + '-did" data-checkin="' + key + '" data-part="did">' + esc(node.did) + "</textarea>";
      html += '<label class="field" for="' + key + '-notice">What did I notice?</label><textarea id="' + key + '-notice" data-checkin="' + key + '" data-part="notice">' + esc(node.notice) + "</textarea>";
    } else {
      html += "<p>What did I do? " + esc(node.did) + "</p><p>What did I notice? " + esc(node.notice) + "</p>";
    }
    return html;
  }

  function rerateForm(assessment, plan) {
    var html = "";
    focusRateItems(plan).forEach(function (row) {
      var current = assessment.plan.rerate[row.id] != null ? assessment.plan.rerate[row.id] : assessment.answers[row.id];
      html += '<fieldset class="item"><legend>' + esc(row.label) + "</legend>";
      html += ratings("re-" + row.id, current, false).replace(/name="q-re-/g, 'data-rerate="' + row.id + '" name="re-');
      html += "</fieldset>";
    });
    if (assessment.plan.lastRerate) html += compareHtml(assessment.plan.lastRerate);
    html += '<button type="button" class="primary" data-action="save-rerate">Save this re-rating</button>';
    return html;
  }

  function compareHtml(compare) {
    var html = "<h3>Before and after</h3><ul>";
    Object.keys(compare.after).forEach(function (id) {
      var before = compare.before[id];
      html += "<li>" + esc(id) + ": " + esc(before == null ? "—" : TLA.scaleWord(before, content.scale)) + " → " + esc(TLA.scaleWord(compare.after[id], content.scale)) + "</li>";
    });
    return html + "</ul>";
  }

  function planView() {
    if (!S.current) return "<p>Answer all " + idx.partAIds.length + " statements to see your level.</p>";
    var html = "<h1>Action plan</h1>" + monthsBanner(S.current) + planBody(S.current, true);
    html += '<div class="buttons"><button type="button" data-action="print-card">Print leader card</button><button type="button" data-action="print-report">Print report</button></div>';
    return html;
  }

  function chosenText(assessment, plan) {
    if (assessment.plan.chosen === "") return DAY1;
    var index = Number(assessment.plan.chosen);
    var focus = plan.focuses[index];
    if (!focus) return DAY1;
    if (focus.type === "NAMES") {
      if (focus.mode !== "rated") return focus.labels.join("; ");
      return focus.groups.map(function (group) {
        if (!group.statements.length) return "No matching behavior statement yet.";
        return group.statements.join(" ");
      }).join(" ");
    }
    return wording(assessment, focus.itemId, focus.statement).text;
  }

  function cardBody(assessment) {
    var missing = TLA.missingPartA(assessment.answers, idx);
    if (missing.length) return "<p>Answer all " + idx.partAIds.length + " statements to see your level.</p>";
    var bundle = bundleOf(assessment);
    var pack = bundle.team ? bundle.team.strengths : bundle.selfStrengths;
    var stop = null;
    bundle.plan.focuses.forEach(function (focus) { if (!stop && focus.type === "STOP") stop = focus; });
    var from = TLA.addMonths(assessment.date, 6);
    var to = TLA.addMonths(assessment.date, 12);
    var html = "<h1>" + esc(assessment.leader.name) + "</h1>";
    html += "<p>" + esc(assessment.team) + " · " + esc(assessment.date) + "</p>";
    html += "<p>" + (bundle.basis === "team" ? "Based on your team's view" : "Based on your own answers") + "</p>";
    var lines = bundle.basis === "team" ? bundle.team.headlines : bundle.selfHeadlines;
    lines.forEach(function (line) { html += '<p class="book">' + esc(line) + "</p>"; });
    html += '<p class="guard">' + esc(G_SHORT) + "</p>";
    html += '<h2 class="band band-do">Top strengths</h2>';
    if (!pack.strengths.length) html += "<p>No item at 4.50 or higher yet.</p>";
    pack.strengths.forEach(function (row) { html += "<p>" + esc(row.statement) + "</p>"; });
    html += '<h2 class="band band-gap">Top gaps</h2>';
    pack.gaps.forEach(function (row) { html += "<p>" + esc(row.statement) + "</p>"; });
    if (stop) html += '<h2 class="band band-warn">Stop doing this:</h2><p>' + esc(wording(assessment, stop.itemId, stop.statement).text) + "</p>";
    html += '<h2 class="band band-plan">Ninety days</h2><p>' + esc(chosenText(assessment, bundle.plan)) + "</p>";
    html += "<p>Day 30 (" + esc(TLA.addDays(assessment.date, 30)) + ") · Day 60 (" + esc(TLA.addDays(assessment.date, 60)) + ") · Day 90 (" + esc(TLA.addDays(assessment.date, 90)) + ")</p>";
    html += "<p>Repeat the whole assessment between " + esc(from) + " and " + esc(to) + ", with the same raters if possible.</p>";
    html += "<p>" + YEARLY + " Due " + esc(to) + ".</p>";
    return html;
  }

  function fillPrint() {
    var full = document.getElementById("print-full");
    var card = document.getElementById("print-card");
    if (!S.current) { full.innerHTML = ""; card.innerHTML = ""; return; }
    full.innerHTML = '<article class="print-sheet"><h1>Results</h1>' + resultsBody(S.current) + "<h1>Action plan</h1>" + planBody(S.current, false) + "</article>";
    card.innerHTML = '<article class="print-sheet">' + cardBody(S.current) + "</article>";
  }

  function raterItems() {
    var answers = S.rater.answers;
    var setup = S.rater.setup;
    var html = "<h1>Rating " + esc(setup.leader.name) + "</h1>";
    html += "<p>" + esc(setup.team) + " · " + esc(setup.date) + "</p>";
    html += "<p>" + ANON + "</p>";
    html += '<div class="scale-sticky">' + SCALE_LEGEND + "</div>";
    html += '<p aria-live="polite">' + answeredCount(idx.quickIds, answers) + " of " + idx.quickIds.length + " answered</p>";
    html += '<p><button type="button" data-action="first-unanswered">Go to first unanswered</button></p>';
    html += "<p>" + RATER_HELP + '</p>' + draftNote() + '<h2 class="band band-do">Leadership behaviors</h2>';
    idx.orderA.forEach(function (id, index) {
      html += '<fieldset class="item" id="item-' + id + '"><legend><span class="num">' + (index + 1) + "</span> " + esc(idx.items[id].rater) + "</legend>" + ratings(id, answers[id], true) + "</fieldset>";
    });
    html += '<h2 class="band band-warn">Warning signs</h2><p>' + WARN_RATER + "</p>";
    idx.orderW.forEach(function (id) {
      html += '<fieldset class="item" id="item-' + id + '"><legend><span class="num">' + esc(id) + "</span> " + esc(idx.items[id].rater) + "</legend>" + ratings(id, answers[id], true) + "</fieldset>";
    });
    html += '<h2 class="band band-essential">Essentials</h2><p>' + HUMAN + "</p><p>" + ESSENTIAL_HELP + "</p>";
    idx.essentials.forEach(function (item) {
      html += '<fieldset class="item" id="item-' + item.id + '"><legend>' + esc(item.label) + "</legend>";
      if (item.rater_question) html += '<p class="book">' + esc(item.rater_question) + "</p>";
      html += '<p><span class="k">Red flag:</span> ' + esc(item.red_flag) + "</p>";
      html += ratings(item.id, answers[item.id], true);
      html += '<button type="button" class="texty" data-action="clear" data-id="' + item.id + '">Clear</button></fieldset>';
    });
    html += '<div class="buttons"><button type="button" class="primary" data-action="export-rater">Export my ratings</button>';
    html += '<button type="button" data-action="share-ask" data-share="rater">Share coded ratings for training</button>';
    html += '<button type="button" data-action="clear-rater">Clear my answers from this browser</button></div>';
    return html;
  }

  function raterView() {
    if (!S.rater.setup) {
      return "<h1>I am rating a leader</h1><p>" + ANON + '</p><label class="file-btn">Load the setup file<input id="rater-file" type="file" accept="application/json,.json" data-action="load-setup"></label>';
    }
    return raterItems();
  }

  function facilitatorView() {
    var html = "<h1>I am collecting ratings</h1><p class=\"banner\">" + FACILITATOR_NOTE + "</p>";
    html += '<div class="row-actions"><label class="file-btn">Load the setup file<input type="file" accept="application/json,.json" data-action="fac-setup"></label>';
    if (S.fac.setup) {
      html += '<label class="file-btn">Load response files<input type="file" accept="application/json,.json" multiple data-action="fac-responses"></label>';
    }
    html += "</div>";
    if (!S.fac.setup) return html;
    html += "<p>" + esc(S.fac.setup.leader.name) + " · " + esc(S.fac.setup.team) + "</p>";
    html += "<p>Raters accepted: " + S.fac.accepted.length + "</p><ul>";
    S.fac.rows.forEach(function (row, index) {
      html += "<li>File " + (index + 1) + ": " + esc(row.status) + "</li>";
    });
    html += "</ul>";
    if (S.fac.rows.length && S.fac.accepted.length < 3) {
      html += "<p>Only " + S.fac.accepted.length + " rater(s) so far. Fewer than three raters cannot stay anonymous, so team results are not shown.</p>";
    }
    if (S.fac.rows.length) html += '<button type="button" data-action="fac-clear">Clear loaded files</button> ';
    html += '<button type="button" class="primary" data-action="export-summary"' + (S.fac.accepted.length < 3 ? " disabled" : "") + ">Export team summary</button> ";
    html += '<button type="button" data-action="share-ask" data-share="team"' + (S.fac.accepted.length < 3 ? " disabled" : "") + ">Share coded team summary for training</button>";
    return html;
  }

  function startView() {
    var html = '<div class="hero"><h1>The Trustee Leader self-assessment</h1>';
    html += "<p>See where you stand on the trustee's path, compare your view with the people you lead, and leave with a 90-day plan.</p></div>";
    html += '<div class="roles"><button type="button" class="role role-leader primary" data-action="go-leader">I am the leader</button>';
    html += '<button type="button" class="role role-rater" data-action="go-rater">I am rating a leader</button>';
    html += '<button type="button" class="role role-fac" data-action="go-fac">I am collecting ratings</button></div>';
    html += '<p class="privacy">' + PRIVACY + "</p>";
    html += '<label class="file-btn">Import an assessment file<input type="file" accept="application/json,.json" data-action="import-assessment"></label>';
    if (S.index.length) {
      html += '<h2 class="band band-plan">Assessments on this device</h2><ul class="saved">';
      S.index.forEach(function (item) {
        html += "<li>" + esc(item.name || "Leader") + " · " + esc(item.team || "") + " · " + esc(item.date || "") + ' <button type="button" data-action="open" data-id="' + esc(item.id) + '">Open</button></li>';
      });
      html += "</ul>";
    }
    return html;
  }

  function trainingReady(source) {
    if (source === "leader") {
      if (!S.current) return { error: "Open an assessment before sharing." };
      var missing = TLA.missingPartA(S.current.answers, idx);
      if (missing.length) return { error: "Answer all " + idx.partAIds.length + " statements before sharing." };
      var leader = TLA.trainingRecord("leader", S.current, idx);
      if (!leader) return { error: "These ratings could not be coded for sharing." };
      return { payload: leader };
    }
    if (source === "rater") {
      if (!S.rater.setup) return { error: "Load the setup file before sharing." };
      var unanswered = idx.quickIds.filter(function (id) {
        var value = S.rater.answers[id];
        return !(TLA.isScale(value) || value === "DK");
      });
      if (unanswered.length) return { error: "Every statement needs a rating or Don't know before sharing." };
      var rater = TLA.trainingRecord("rater", {
        assessmentId: S.rater.setup.assessmentId,
        raterId: S.rater.raterId,
        submittedOn: TLA.todayISO(),
        contentVersion: content.contentVersion,
        answers: S.rater.answers
      }, idx);
      if (!rater) return { error: "These ratings could not be coded for sharing." };
      return { payload: rater };
    }
    if (!S.fac.setup || S.fac.accepted.length < 3) return { error: "A coded team summary needs at least 3 raters." };
    var summary = TLA.buildSummary(S.fac.setup.assessmentId, S.fac.accepted, idx, content.contentVersion);
    var team = TLA.trainingRecord("team", summary, idx);
    if (!team) return { error: "These ratings could not be coded for sharing." };
    return { payload: team };
  }

  function shareDialog() {
    var source = S.pendingShare;
    var title = source === "team" ? "Share the coded team summary?" : "Share coded ratings for training?";
    var html = '<div class="dialog-back"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="share-title">';
    html += '<h2 id="share-title">' + title + "</h2>";
    html += "<p>" + SHARE_NOTE + "</p>";
    html += '<div class="row-actions">';
    html += '<button type="button" class="primary" id="share-send" data-action="share-send"' + (S.sending ? " disabled" : "") + ">Send coded ratings</button>";
    html += '<button type="button" data-action="share-cancel"' + (S.sending ? " disabled" : "") + ">Cancel</button>";
    html += "</div></div></div>";
    return html;
  }

  function trainingFilename(payload) {
    return "training-" + payload.source + "-" + payload.code.slice(0, 8) + ".json";
  }

  function shareFailed(payload) {
    download(trainingFilename(payload), payload);
    S.sending = false;
    S.pendingShare = null;
    S.notice = "";
    S.error = "The send did not go through. A coded file was downloaded. Email it to info@designforlean.com. It has no name, role, organization, or team.";
    render();
  }

  function postTraining(payload) {
    S.sending = true;
    S.error = "";
    S.notice = "";
    render();
    var body = {
      access_key: SHARE_KEY,
      subject: "Trustee Leader training share (" + payload.source + " " + payload.code.slice(0, 8) + ")",
      from_name: "Trustee Leader assessment",
      botcheck: "",
      message: "Coded ratings for training and analysis. No name, role, organization, or team.\n" + JSON.stringify(payload)
    };
    fetch(SHARE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body)
    }).then(function (res) {
      return res.json();
    }).then(function (data) {
      if (!data || data.success !== true) { shareFailed(payload); return; }
      S.sending = false;
      S.pendingShare = null;
      S.error = "";
      S.notice = "Coded ratings sent for training. Name, role, organization, and team were not included.";
      render();
    }).catch(function () {
      shareFailed(payload);
    });
  }

  function dialogHtml() {
    var incomingTime = String((S.dialog.raw && S.dialog.raw.updatedAt) || "");
    var existingTime = String((S.dialog.existing && S.dialog.existing.updatedAt) || "");
    var replaceDefault = incomingTime >= existingTime;
    var html = '<div class="dialog-back"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title">';
    html += '<h2 id="dlg-title">Replace the saved copy, keep both (as a new assessment), or cancel?</h2>';
    html += '<div class="row-actions">';
    html += '<button type="button" id="dlg-replace" data-action="import-replace"' + (replaceDefault ? " autofocus" : "") + ">Replace the saved copy</button>";
    html += '<button type="button" data-action="import-both">Keep both</button>';
    html += '<button type="button" id="dlg-cancel" data-action="import-cancel"' + (replaceDefault ? "" : " autofocus") + ">Cancel</button>";
    html += "</div></div></div>";
    return html;
  }

  function view() {
    var path = route();
    var html = banner() + header(path);
    if (path === "/start") html += startView();
    else if (path === "/leader") html += leaderView();
    else if (path === "/results") html += resultsView();
    else if (path === "/plan") html += planView();
    else if (path === "/rater") html += raterView();
    else html += facilitatorView();
    html += footer();
    if (S.dialog) html += dialogHtml();
    if (S.pendingShare) html += shareDialog();
    return html;
  }

  function render() {
    var y = window.scrollY;
    var active = document.activeElement;
    var key = active && active.id ? active.id : "";
    var sel = null;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA") && typeof active.selectionStart === "number") {
      sel = { start: active.selectionStart, end: active.selectionEnd };
    }
    document.getElementById("app").innerHTML = view();
    fillPrint();
    if (S.dialog || S.pendingShare) {
      var button = document.getElementById(S.pendingShare ? "share-send" : (String((S.dialog.raw && S.dialog.raw.updatedAt) || "") >= String((S.dialog.existing && S.dialog.existing.updatedAt) || "") ? "dlg-replace" : "dlg-cancel"));
      if (button) button.focus();
      return;
    }
    if (key) {
      var el = document.getElementById(key);
      if (el && el.focus) {
        try { el.focus({ preventScroll: true }); } catch (err) { el.focus(); }
        if (sel && el.setSelectionRange) { try { el.setSelectionRange(sel.start, sel.end); } catch (err2) {} }
      }
    }
    window.scrollTo(0, y);
  }

  function readFiles(list, done) {
    var files = Array.prototype.slice.call(list || []);
    var out = new Array(files.length);
    var left = files.length;
    if (!left) { done([]); return; }
    files.forEach(function (file, index) {
      var reader = new FileReader();
      reader.onload = function () { out[index] = { name: file.name, text: String(reader.result || "") }; if (--left === 0) done(out); };
      reader.onerror = function () { out[index] = { name: file.name, error: true }; if (--left === 0) done(out); };
      reader.readAsText(file);
    });
  }

  function parseText(text) {
    try { return { data: JSON.parse(text) }; }
    catch (err) { return { error: true }; }
  }

  function go(path) {
    if (location.hash !== "#" + path) location.hash = path;
    else render();
  }

  function bindValue(key, value) {
    if (key.indexOf("draft-") === 0) {
      S.draft[key.slice(6)] = value;
      return;
    }
    if (!S.current) {
      if (key === "invite") S.inviteName = value;
      return;
    }
    if (key === "name") S.current.leader.name = value;
    else if (key === "role") S.current.leader.role = value;
    else if (key === "org") S.current.leader.org = value;
    else if (key === "team") S.current.team = value;
    else if (key === "date") { if (TLA.isISODate(value)) S.current.date = value; }
    else if (key === "length") S.current.length = value === "full" ? "full" : "quick";
    else if (key === "mentor") S.current.plan.mentor = value;
    else if (key === "commitments") S.current.plan.commitments = value;
    else if (key === "invite") {
      S.inviteName = value;
      var box = document.getElementById("invite-text");
      if (box) box.value = inviteMessage();
    }
  }

  function adopt(data) {
    S.current = data;
    S.byId[data.assessmentId] = data;
    saveCurrent();
    S.dialog = null;
    S.error = "";
    go("/leader");
  }

  function firstUnanswered() {
    var ids;
    var answers;
    if (route() === "/rater") {
      ids = idx.quickIds;
      answers = S.rater.answers;
    } else if (S.current) {
      ids = idx.partAIds;
      answers = S.current.answers;
    } else return;
    var found = "";
    ids.forEach(function (id) {
      if (found) return;
      var value = answers[id];
      var ok = route() === "/rater" ? (TLA.isScale(value) || value === "DK") : TLA.isScale(value);
      if (!ok) found = id;
    });
    if (!found) return;
    var node = document.getElementById("item-" + found);
    if (node && node.scrollIntoView) node.scrollIntoView({ block: "center" });
    var input = node && node.querySelector("input");
    if (input) input.focus();
  }

  function exportAssessment() {
    if (!S.current) return;
    saveCurrent();
    var file = JSON.parse(JSON.stringify(S.current));
    file.metadata = { maps_to: idx.pairs.map(function (pair) { return pair.maps_to.slice(); }) };
    download("assessment-" + fileSafe(S.current.leader.name) + ".json", file);
  }

  function exportCsv() {
    if (!S.current) return;
    saveCurrent();
    download("assessment-" + fileSafe(S.current.leader.name) + ".csv", TLA.toCsv(S.current.answers, idx));
  }

  function exportSetup() {
    if (!S.current) return;
    if (!S.current.leader.name.trim() || !S.current.team.trim()) {
      S.error = "Leader name and team are required.";
      render();
      return;
    }
    download("setup-" + fileSafe(S.current.leader.name) + ".json", setupFile(S.current));
  }

  function exportRater() {
    var missing = idx.quickIds.filter(function (id) {
      var value = S.rater.answers[id];
      return !(TLA.isScale(value) || value === "DK");
    });
    if (missing.length) {
      S.error = "Every statement needs a rating or Don't know. Missing: " + missing.map(function (id) { return TLA.partANumber(id, idx); }).join(", ");
      render();
      return;
    }
    var file = {
      kind: TLA.CONFIG.KIND_RESPONSE,
      schemaVersion: 1,
      contentVersion: content.contentVersion,
      assessmentId: S.rater.setup.assessmentId,
      raterId: S.rater.raterId,
      submittedOn: TLA.todayISO(),
      answers: S.rater.answers
    };
    var checked = TLA.validate(file, TLA.CONFIG.KIND_RESPONSE, idx);
    if (!checked.ok) { S.error = checked.message; render(); return; }
    download("rating-" + fileSafe(S.rater.setup.leader.name) + "-" + TLA.randomId().slice(0, 4) + ".json", checked.data);
    S.notice = "Ratings file downloaded.";
    S.error = "";
    render();
  }

  function saveRerate() {
    var assessment = S.current;
    var plan = bundleOf(assessment).plan;
    var before = Object.create(null);
    var after = Object.create(null);
    focusRateItems(plan).forEach(function (row) {
      before[row.id] = TLA.isScale(assessment.answers[row.id]) ? assessment.answers[row.id] : null;
      if (TLA.isScale(assessment.plan.rerate[row.id])) {
        TLA.setAnswer(assessment.answers, row.id, assessment.plan.rerate[row.id], idx);
        after[row.id] = assessment.plan.rerate[row.id];
      }
    });
    var stat = TLA.statFromAnswers(idx.partAIds, assessment.answers, idx);
    var scored = TLA.scoreLevels(stat, "self", idx);
    var avgs = {};
    for (var level = 1; level <= 5; level += 1) avgs[level] = scored.avg[level];
    var answers = Object.create(null);
    Object.keys(assessment.answers).forEach(function (id) { if (TLA.isScale(assessment.answers[id])) answers[id] = assessment.answers[id]; });
    assessment.snapshots = assessment.snapshots.concat([{ date: TLA.todayISO(), level: scored.established, avgs: avgs, answers: answers }]).slice(-TLA.CONFIG.MAX_SNAPSHOTS);
    assessment.plan.lastRerate = { date: TLA.todayISO(), before: before, after: after };
    saveCurrent();
    S.notice = "Re-rating saved.";
    render();
  }

  function onFile(action, input) {
    readFiles(input.files, function (files) {
      input.value = "";
      if (action === "import-assessment") {
        var parsed = files[0] && !files[0].error ? parseText(files[0].text) : { error: true };
        if (parsed.error) { S.error = "This file could not be read as JSON."; render(); return; }
        var result = TLA.validate(parsed.data, TLA.CONFIG.KIND_ASSESSMENT, idx);
        if (!result.ok) { S.error = result.message; render(); return; }
        var existing = S.byId[result.data.assessmentId];
        if (existing) { S.dialog = { raw: parsed.data, incoming: result.data, existing: existing }; S.error = ""; render(); return; }
        S.error = "";
        adopt(result.data);
        return;
      }
      if (action === "import-summary") {
        if (!S.current) return;
        var summaryParsed = files[0] && !files[0].error ? parseText(files[0].text) : { error: true };
        if (summaryParsed.error) { S.error = "This file could not be read as JSON."; render(); return; }
        var summary = TLA.validate(summaryParsed.data, TLA.CONFIG.KIND_SUMMARY, idx, { assessmentId: S.current.assessmentId });
        if (!summary.ok) { S.error = summary.message; render(); return; }
        S.current.team_summary = summary.data;
        saveCurrent();
        S.error = "";
        S.notice = "Team view added.";
        render();
        return;
      }
      if (action === "load-setup") {
        var setupParsed = files[0] && !files[0].error ? parseText(files[0].text) : { error: true };
        if (setupParsed.error) { S.error = "This file could not be read as JSON."; render(); return; }
        var setup = TLA.validate(setupParsed.data, TLA.CONFIG.KIND_SETUP, idx);
        if (!setup.ok) { S.error = setup.message; render(); return; }
        var draftRaw = storeGet(TLA.CONFIG.RATER_PREFIX + setup.data.assessmentId);
        var draft = null;
        if (draftRaw) { try { draft = JSON.parse(draftRaw); } catch (err) { draft = null; } }
        S.rater.setup = setup.data;
        S.rater.raterId = draft && typeof draft.raterId === "string" ? draft.raterId : TLA.randomId();
        S.rater.answers = Object.create(null);
        if (draft && draft.answers) {
          Object.keys(draft.answers).forEach(function (id) {
            if (TLA.isScale(draft.answers[id]) || draft.answers[id] === "DK") S.rater.answers[id] = draft.answers[id];
          });
        }
        S.error = "";
        render();
        return;
      }
      if (action === "fac-setup") {
        var facParsed = files[0] && !files[0].error ? parseText(files[0].text) : { error: true };
        if (facParsed.error) { S.error = "This file could not be read as JSON."; render(); return; }
        var facSetup = TLA.validate(facParsed.data, TLA.CONFIG.KIND_SETUP, idx);
        if (!facSetup.ok) { S.error = facSetup.message; render(); return; }
        S.fac = { setup: facSetup.data, rows: [], accepted: [] };
        S.error = "";
        render();
        return;
      }
      if (action === "fac-responses") {
        if (!S.fac.setup) return;
        var parsedFiles = files.map(function (file) {
          if (file.error) return { error: true };
          return parseText(file.text);
        });
        var prior = S.fac._parsed || [];
        var combined = prior.concat(parsedFiles);
        var again = TLA.classifyResponses(S.fac.setup.assessmentId, combined, idx);
        S.fac._parsed = combined;
        S.fac.rows = again.rows;
        S.fac.accepted = again.accepted;
        S.error = "";
        render();
      }
    });
  }

  document.body.addEventListener("input", function (event) {
    var target = event.target;
    if (target.dataset && target.dataset.bind) {
      readAutofill(target);
      if (S.current && target.dataset.bind.indexOf("draft-") !== 0 && target.dataset.bind !== "invite") saveCurrent();
      return;
    }
    if (target.dataset && target.dataset.edit && S.current) {
      var book = "";
      var id = target.dataset.edit;
      if (idx.items[id] && idx.items[id].self) book = idx.items[id].self;
      if (target.value === book) delete S.current.plan.behaviorEdits[id];
      else S.current.plan.behaviorEdits[id] = target.value;
      saveCurrent();
      return;
    }
    if (target.dataset && target.dataset.checkin && S.current) {
      S.current.plan.checkins[target.dataset.checkin][target.dataset.part] = target.value;
      saveCurrent();
    }
  });

  document.body.addEventListener("change", function (event) {
    var target = event.target;
    if (target.dataset && target.dataset.action && target.type === "file") {
      onFile(target.dataset.action, target);
      return;
    }
    if (target.dataset && target.dataset.bind) {
      readAutofill(target);
      if (S.current && target.dataset.bind.indexOf("draft-") !== 0) saveCurrent();
      if (target.dataset.bind === "length" || target.dataset.bind === "draft-length") render();
      return;
    }
    if (target.name && target.name.indexOf("q-") === 0) {
      var id = target.name.slice(2);
      var value = target.value === "DK" ? "DK" : Number(target.value);
      if (route() === "/rater") {
        S.rater.answers[id] = value;
        saveRater();
      } else if (S.current && TLA.isScale(value)) {
        TLA.setAnswer(S.current.answers, id, value, idx);
        saveCurrent();
      }
      render();
      return;
    }
    if (target.name && target.name.indexOf("re-") === 0 && S.current) {
      var rid = target.getAttribute("data-rerate");
      if (rid && TLA.isScale(Number(target.value))) {
        S.current.plan.rerate[rid] = Number(target.value);
        saveCurrent();
      }
      return;
    }
    if (target.name === "ninety" && S.current) {
      S.current.plan.chosen = target.value;
      saveCurrent();
      render();
    }
  });

  document.body.addEventListener("submit", function (event) {
    event.preventDefault();
    var form = event.target;
    if (form && form.querySelectorAll) {
      var nodes = form.querySelectorAll("[data-bind]");
      for (var i = 0; i < nodes.length; i += 1) bindValue(nodes[i].dataset.bind, nodes[i].value);
    }
    if (!S.current && route() === "/leader") {
      var create = document.querySelector("[data-action='create']");
      if (create) create.click();
    } else if (S.current) saveCurrent();
  });

  document.body.addEventListener("click", function (event) {
    var target = event.target.closest("[data-action]");
    if (!target || target.type === "file") return;
    var action = target.dataset.action;
    if (action === "go-leader") { go("/leader"); return; }
    if (action === "go-rater") { go("/rater"); return; }
    if (action === "go-fac") { go("/facilitator"); return; }
    if (action === "create") {
      if (!S.draft.name.trim() || !S.draft.team.trim()) { S.error = "Leader name and team are required."; render(); return; }
      S.current = TLA.normalize({
        kind: TLA.CONFIG.KIND_ASSESSMENT,
        schemaVersion: 1,
        contentVersion: content.contentVersion,
        assessmentId: TLA.randomId(),
        leader: { name: S.draft.name.trim(), role: S.draft.role.trim(), org: S.draft.org.trim() },
        team: S.draft.team.trim(),
        date: TLA.isISODate(S.draft.date) ? S.draft.date : TLA.todayISO(),
        length: S.draft.length === "full" ? "full" : "quick"
      }, idx);
      S.error = "";
      saveCurrent();
      render();
      return;
    }
    if (action === "open") {
      var found = S.byId[target.dataset.id];
      if (!found) return;
      S.current = found;
      storeSet(TLA.CONFIG.CURRENT_KEY, found.assessmentId);
      go("/leader");
      return;
    }
    if (action === "another-team" && S.current) {
      S.draft = {
        name: S.current.leader.name,
        role: S.current.leader.role,
        org: S.current.leader.org,
        team: "",
        date: TLA.todayISO(),
        length: S.current.length
      };
      S.current = null;
      go("/leader");
      return;
    }
    if (action === "refresh") { render(); return; }
    if (action === "toggle-invite") { S.showInvite = !S.showInvite; render(); return; }
    if (action === "clear" && target.dataset.id) {
      if (route() === "/rater") delete S.rater.answers[target.dataset.id];
      else if (S.current) TLA.setAnswer(S.current.answers, target.dataset.id, null, idx);
      if (route() === "/rater") saveRater(); else saveCurrent();
      render();
      return;
    }
    if (action === "first-unanswered") { firstUnanswered(); return; }
    if (action === "export-assessment") { exportAssessment(); return; }
    if (action === "export-csv") { exportCsv(); return; }
    if (action === "export-setup") { exportSetup(); return; }
    if (action === "export-rater") { exportRater(); return; }
    if (action === "clear-rater") {
      if (S.rater.setup) storeSet(TLA.CONFIG.RATER_PREFIX + S.rater.setup.assessmentId, "");
      S.rater.raterId = TLA.randomId();
      S.rater.answers = Object.create(null);
      saveRater();
      S.notice = "Answers cleared from this browser.";
      render();
      return;
    }
    if (action === "fac-clear") {
      S.fac.rows = [];
      S.fac.accepted = [];
      S.fac._parsed = [];
      render();
      return;
    }
    if (action === "share-ask") {
      var ready = trainingReady(target.dataset.share);
      if (ready.error) { S.error = ready.error; S.pendingShare = null; render(); return; }
      S.error = "";
      S.pendingShare = target.dataset.share;
      render();
      return;
    }
    if (action === "share-cancel") { S.pendingShare = null; render(); return; }
    if (action === "share-send") {
      if (S.sending || !S.pendingShare) return;
      var packed = trainingReady(S.pendingShare);
      if (packed.error) { S.pendingShare = null; S.error = packed.error; render(); return; }
      postTraining(packed.payload);
      return;
    }
    if (action === "export-summary") {
      if (!S.fac.setup || S.fac.accepted.length < 3) return;
      var summary = TLA.buildSummary(S.fac.setup.assessmentId, S.fac.accepted, idx, content.contentVersion);
      download("summary-" + fileSafe(S.fac.setup.leader.name) + ".json", summary);
      return;
    }
    if (action === "print-report") {
      document.body.classList.remove("print-card");
      document.body.classList.add("print-full");
      window.print();
      return;
    }
    if (action === "print-card") {
      document.body.classList.remove("print-full");
      document.body.classList.add("print-card");
      window.print();
      return;
    }
    if (action === "start-new") {
      S.current = null;
      S.draft = { name: "", role: "", org: "", team: "", date: TLA.todayISO(), length: "quick" };
      storeSet(TLA.CONFIG.CURRENT_KEY, "");
      go("/leader");
      return;
    }
    if (action === "copy-invite") {
      var text = inviteMessage();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { S.notice = "Invitation text copied."; render(); }, function () {
          S.error = "Select the invitation text and copy it.";
          render();
        });
      }
      return;
    }
    if (action === "save-rerate") { saveRerate(); return; }
    if (action === "import-replace" && S.dialog) { adopt(S.dialog.incoming); return; }
    if (action === "import-cancel") { S.dialog = null; render(); return; }
    if (action === "import-both" && S.dialog) {
      var raw = JSON.parse(JSON.stringify(S.dialog.raw));
      raw.assessmentId = TLA.randomId();
      if (raw.team_summary && typeof raw.team_summary === "object") raw.team_summary.assessmentId = raw.assessmentId;
      var copied = TLA.validate(raw, TLA.CONFIG.KIND_ASSESSMENT, idx);
      if (!copied.ok) { S.dialog = null; S.error = copied.message; render(); return; }
      adopt(copied.data);
    }
  });

  document.body.addEventListener("toggle", function (event) {
    var node = event.target;
    if (node && node.dataset && node.dataset.cluster) S.openClusters[node.dataset.cluster] = node.open;
  }, true);

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && (S.dialog || S.pendingShare) && !S.sending) {
      S.dialog = null;
      S.pendingShare = null;
      render();
    }
  });

  window.addEventListener("hashchange", function () { S.error = ""; render(); });
  window.addEventListener("beforeprint", function () {
    if (!document.body.classList.contains("print-card") && !document.body.classList.contains("print-full")) document.body.classList.add("print-full");
  });
  window.addEventListener("afterprint", function () {
    document.body.classList.remove("print-full", "print-card");
  });

  if (!location.hash) history.replaceState(null, "", "#/start");
  loadAll();
  render();
})();
