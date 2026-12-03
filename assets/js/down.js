/* =====================================================================
   DUCKLOPS — DOWNTIME / STATUS PAGE (/down/)
   Reads config.js -> downtime (set in the Console's Downtime tab) and the
   uptime log in assets/data/uptime.json.

   Three states:
     down  the site is closed: what's happening, how long it's been down,
           when it should be back, updates, and a "ping me" button.
     back  it came back while you were here (or you were sent here and it's
           now over): a "we're back" message and a way back to your page.
     up    nothing's wrong: "all systems go", plus the uptime log.

   While down, the page checks for news every minute, so updates and the
   all-clear show up without a refresh.

   Preview from the Console: /down/?preview (uses the Console's unsaved
   settings) and /down/?preview=back.
   ===================================================================== */
(function () {
  "use strict";

  var E = window.DucklopsEvent, D = window.DucklopsDown;
  if (!E || !D) return;
  var ROOT = D.root || "../";
  var DAY = 864e5, MIN = 6e4;
  var q = new URLSearchParams(location.search);
  var PREVIEW = q.has("preview"), PREVIEW_BACK = q.get("preview") === "back";
  var DRAFT_KEY = "ducklops-down-draft";
  var POLL = 60 * 1000, POLL_FAST = 30 * 1000;

  function $(n) { return document.querySelector("[data-d-" + n + "]"); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" }[c]; }); }
  function ss(k, v) { try { if (v === undefined) return window.sessionStorage.getItem(k); window.sessionStorage.setItem(k, v); } catch (e) { return null; } }

  /* ---------------- settings ---------------- */
  var cfg = window.DUCKLOPS_CONFIG || {};
  var log = null;                       // assets/data/uptime.json
  if (PREVIEW) {
    try {
      var dr = JSON.parse(window.localStorage.getItem(DRAFT_KEY) || "null");
      if (dr && dr.downtime) cfg = Object.assign({}, cfg, { downtime: dr.downtime });
      if (dr && dr.uptime) log = dr.uptime;
    } catch (e) {}
    $("preview").hidden = false;
  }
  var info = D.info(cfg);

  // where they were heading when they got sent here (only addresses on this site)
  var from = q.get("from") || "";
  if (!/^\/(?!\/)/.test(from) || /\/(admin|down)(\/|$)/i.test(from.split(/[?#]/)[0])) from = "";

  var KINDS = {
    maintenance: {
      label: "Scheduled maintenance", head: "Maintenance", win: "MAINTENANCE.EXE",
      title: "Back soon", tape: "Maintenance in progress",
      msg: "DucklopsOS is having a bit of a tidy-up, so the site's closed for now.\nGrab some bread and check back shortly. Your ducks will be right where you left them."
    },
    outage: {
      label: "Emergency downtime", head: "Offline", win: "CRASH.EXE · NOT RESPONDING",
      title: "We've hit a snag", tape: "Out of order",
      msg: "Something's gone wrong and the site is offline while it gets fixed. Sorry about that!\nNothing you did. It'll be back as soon as possible."
    },
    service: {
      label: "Service outage", head: "Paused", win: "WAITING.EXE",
      title: "Waiting on {service}", tape: "Waiting on {service}",
      msg: "Something the site relies on ({service}) isn't working right now, so the site is paused until it's back.\nNothing's lost. As soon as {service} is up again, so are we."
    }
  };
  var LABELS = { investigating: "Looking into it", identified: "Found the problem", fixing: "Fixing it", monitoring: "Keeping an eye on it", update: "Update", resolved: "Fixed" };

  function kindOf(d) { return KINDS[d.type] ? d.type : "maintenance"; }
  function fill(s, d) { return String(s || "").replace(/\{service\}/g, String(d.service || "").trim() || "a service"); }
  function paras(s) { return String(s || "").split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) { return "<p>" + esc(l) + "</p>"; }).join(""); }
  function withDot(t) { t = esc(t); return /[.!?…]$/.test(t) ? t : t + '<span class="dot">.</span>'; }

  /* ---------------- times ---------------- */
  function when(t, opts) {
    var o = Object.assign({ weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }, opts || {});
    try { return new Date(t).toLocaleString("en-GB", o); } catch (e) { return new Date(t).toLocaleString(); }
  }
  function dayLabel(t) { return when(t, { weekday: undefined, hour: undefined, minute: undefined, year: "numeric" }); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function clock(ms) {                  // "2d 03h 14m" or "03h 14m 09s", for the LCDs
    ms = Math.max(0, ms);
    var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    if (d) return d + "<small>d</small>" + pad(h) + "<small>h</small>" + pad(m) + "<small>m</small>";
    return pad(h) + "<small>h</small>" + pad(m) + "<small>m</small>" + pad(sec) + "<small>s</small>";
  }
  function words(ms) {                  // "2h 14m", for sentences and the log
    ms = Math.max(0, ms);
    var m = Math.round(ms / MIN), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60;
    if (d) return d + "d" + (h ? " " + h + "h" : "");
    if (h) return h + "h" + (mm ? " " + mm + "m" : "");
    return Math.max(1, mm) + "m";
  }

  /* ---------------- state ---------------- */
  var mode = null, wasDown = false, downSince = null, backAt = null, ping = false, lastCheck = 0, checkFail = false, autoBack = null;

  function decide(now) {
    if (PREVIEW) return PREVIEW_BACK ? "back" : "down";
    if (D.active(info, now)) return "down";
    return wasDown || from ? "back" : "up";
  }

  function setKind(k) { document.body.setAttribute("data-kind", k); }

  function render() {
    var d = cfg.downtime || {}, now = Date.now(), m = decide(now);
    if (m === "down") { wasDown = true; if (info.since != null) downSince = info.since; }
    var changed = m !== mode;
    if (changed && m === "back") backAt = info.autoEnd && info.until != null && info.until < now ? info.until : now;
    mode = m;
    if (m === "down") renderDown(d); else if (m === "back") renderBack(d, changed); else renderUp(d);
    document.querySelector(".dn-grid").classList.toggle("solo", $("notifybox").hidden && $("followbox").hidden);
    renderHistory();
    tick();
  }

  function renderDown(d) {
    var k = KINDS[kindOf(d)];
    setKind(kindOf(d));
    var title = fill(d.title || k.title, d);
    $("headstate").textContent = k.head;
    $("badge").textContent = k.head;
    $("wintitle").textContent = k.win;
    $("kind").textContent = d.type === "service" && d.service ? k.label + ": " + d.service : k.label;
    $("title").innerHTML = withDot(title);
    $("msg").innerHTML = paras(fill(d.message || k.msg, d));
    $("tape").textContent = fill(k.tape, d);
    $("clock1").textContent = "Down for";
    $("clock2").textContent = "Expected back";
    $("actions").hidden = true;
    if (!ping) document.title = title + " | Ducklops";

    // keep me posted
    $("notifybox").hidden = d.notify === false;
    $("notifytext").textContent = "Leave this page open and it'll let you know the moment the site's back.";
    $("ping").hidden = false;

    // follow along
    var links = (d.links || []).filter(function (l) { return l && l.url && /^(https?:|mailto:)/i.test(l.url); });
    $("followbox").hidden = !links.length;
    $("links").innerHTML = links.map(function (l) {
      var host = l.url.replace(/^mailto:/i, "").replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
      return '<a href="' + esc(l.url) + '" target="_blank" rel="noopener"><b>' + esc(l.label || host) + "</b><span>" + esc(host) + "</span></a>";
    }).join("");

    // updates
    var ups = (d.updates || []).filter(function (u) { return u && (u.text || u.label); }).slice().sort(function (a, b) { return (E.ukTime(b.at) || 0) - (E.ukTime(a.at) || 0); });
    $("updatesbox").hidden = !ups.length;
    $("feed").innerHTML = ups.map(function (u) {
      var t = E.ukTime(u.at), lab = LABELS[u.label] || (u.label ? String(u.label) : "");
      return "<li><time" + (t != null ? ' datetime="' + new Date(t).toISOString() + '">' + esc(when(t)) : ">") + "</time><div>" +
        (lab ? '<span class="dn-tag" data-l="' + esc(u.label) + '">' + esc(lab) + "</span>" : "") + paras(u.text) + "</div></li>";
    }).join("");
  }

  function renderBack(d, fresh) {
    setKind("up");
    $("headstate").textContent = "Online";
    $("badge").textContent = "Online";
    $("wintitle").textContent = "STATUS.EXE";
    $("kind").textContent = "All systems go";
    $("title").innerHTML = withDot("We're back!");
    $("msg").innerHTML = paras("Everything's up and running again. Thanks for waiting!");
    $("clock1").textContent = "Was down for";
    $("clock2").textContent = "Status";
    $("notifybox").hidden = true;
    $("followbox").hidden = true;
    $("updatesbox").hidden = true;
    $("bar").hidden = true;
    if (!PREVIEW) ss(D.CLEAR, info.id);           // so the old settings in this browser's cache don't send them back here
    var ret = $("return"), stay = $("stay");
    ret.href = from || ROOT;
    ret.textContent = from ? "Back to where you were" : "Go to the site";
    $("actions").hidden = false;
    if (fresh) {
      if (ping) celebrate();
      if (from && !PREVIEW && !autoBack) {
        var n = 10;
        stay.hidden = false;
        autoBack = setInterval(function () {
          n--;
          ret.textContent = "Back to where you were (" + n + ")";
          if (n <= 0) { clearInterval(autoBack); location.href = ret.href; }
        }, 1000);
        ret.textContent = "Back to where you were (" + n + ")";
      }
    }
    if (!ping) document.title = "We're back! | Ducklops";
  }

  function renderUp(d) {
    setKind("up");
    $("headstate").textContent = "Online";
    $("badge").textContent = "Online";
    $("wintitle").textContent = "STATUS.EXE";
    $("kind").textContent = "All systems go";
    $("title").innerHTML = withDot("All systems go");
    var msg = "Ducklops.com is up and running. Nothing to see here, apart from the uptime log below.";
    if (d.on && info.since != null && info.since > Date.now()) {
      var k = KINDS[kindOf(d)];
      msg += "\nHeads-up: " + k.label.toLowerCase() + " is planned for " + when(info.since) + (info.until != null ? ", until about " + when(info.until) : "") + " (your time).";
    }
    $("msg").innerHTML = paras(msg);
    $("clock1").textContent = "Up for";
    $("clock2").textContent = d.on && info.since != null && info.since > Date.now() ? "Maintenance in" : "Status";
    $("notifybox").hidden = true;
    $("followbox").hidden = true;
    $("updatesbox").hidden = true;
    $("bar").hidden = true;
    $("return").href = ROOT; $("return").textContent = "Go to the site";
    $("stay").hidden = true;
    $("actions").hidden = false;
    document.title = "Status: all systems go | Ducklops";
  }

  /* ---------------- the ticking bits ---------------- */
  function tick() {
    var now = Date.now(), m = decide(now);
    if (m !== mode) { render(); return; }
    var v1 = $("clock1v"), n1 = $("clock1n"), v2 = $("clock2v"), n2 = $("clock2n");
    v2.classList.remove("late");

    if (mode === "down") {
      if (info.since != null) { v1.innerHTML = clock(now - info.since); n1.textContent = "Since " + when(info.since); }
      else { v1.textContent = "A LITTLE WHILE"; n1.innerHTML = "&nbsp;"; }
      if (info.until == null) { v2.textContent = "TBC"; n2.textContent = "No time yet. Watch for updates."; }
      else if (now < info.until) { v2.innerHTML = clock(info.until - now); n2.textContent = "Around " + when(info.until) + " (your time)"; }
      else { v2.textContent = "ANY MINUTE"; v2.classList.add("late"); n2.textContent = "Running late. It was due " + when(info.until); }
      var bar = $("bar");
      if (info.since != null && info.until != null && info.until > info.since) {
        var pct = Math.max(0, Math.min(100, (now - info.since) / (info.until - info.since) * 100));
        bar.hidden = false;
        $("barfill").style.width = pct.toFixed(1) + "%";
        bar.querySelector("[role=progressbar]").setAttribute("aria-valuenow", Math.round(pct));
        $("barfrom").textContent = "Down " + when(info.since, { weekday: undefined });
        $("barto").textContent = (now < info.until ? "Due " : "Was due ") + when(info.until, { weekday: undefined });
      } else bar.hidden = true;
    } else if (mode === "back") {
      var end = backAt || now, from0 = info.since != null && info.since <= now ? info.since : downSince;
      if (from0 != null) { v1.innerHTML = clock(end - from0); n1.textContent = "From " + when(from0); }
      else { v1.textContent = "--"; n1.innerHTML = "&nbsp;"; }
      v2.textContent = "ONLINE"; n2.textContent = "Checked " + when(lastCheck || now, { weekday: undefined, day: undefined, month: undefined });
    } else {
      var lastEnd = lastIncidentEnd();
      if (lastEnd != null) { v1.innerHTML = clock(now - lastEnd); n1.textContent = log && log.incidents && log.incidents.length ? "Since the last outage" : "Since records began"; }
      else { v1.textContent = "--"; n1.innerHTML = "&nbsp;"; }
      var d = cfg.downtime || {};
      if (d.on && info.since != null && info.since > now) { v2.innerHTML = clock(info.since - now); n2.textContent = when(info.since) + " (your time)"; }
      else { v2.textContent = "ONLINE"; n2.textContent = "Everything's working"; }
    }

    // footer of the window: when we last checked
    var c = $("checked"), a = $("auto");
    if (PREVIEW) { c.textContent = "Preview"; a.textContent = "Not checking while previewing"; }
    else if (mode === "down") {
      var ago = lastCheck ? Math.round((now - lastCheck) / 1000) : null;
      c.textContent = checkFail ? "Couldn't check just now" : ago == null ? "Checking…" : ago < 5 ? "Checked just now" : "Checked " + (ago < 60 ? ago + "s" : Math.round(ago / 60) + "m") + " ago";
      a.textContent = "Updates show here by themselves";
    } else { c.textContent = "Online"; a.textContent = "DucklopsOS status"; }
  }

  function lastIncidentEnd() {
    var best = null;
    ((log && log.incidents) || []).forEach(function (x) { var e = E.ukTime(x.end); if (e != null && (best == null || e > best)) best = e; });
    if (best == null && log && log.trackingSince) best = E.ukTime(log.trackingSince + "T00:00");
    return best;
  }

  /* ---------------- checking for news ---------------- */
  var pollTimer = null;
  function schedule() {
    clearTimeout(pollTimer);
    if (PREVIEW || mode !== "down") return;
    pollTimer = setTimeout(check, ping ? POLL_FAST : POLL);
  }
  function check() {
    if (PREVIEW) return;
    fetch(ROOT + "assets/js/config.js?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (txt) {
        var w = {};
        new Function("window", "document", txt)(w, undefined);   // the site's own settings file
        if (!w.DUCKLOPS_CONFIG) throw new Error("no config");
        var before = mode;
        cfg = w.DUCKLOPS_CONFIG; info = D.info(cfg);
        lastCheck = Date.now(); checkFail = false;
        render();
        if (before === "down" && mode !== "down") loadLog(true);   // pick up the newly logged outage
      })
      .catch(function () { checkFail = true; tick(); })
      .then(schedule);
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && mode === "down" && Date.now() - lastCheck > POLL / 2) check();
  });

  /* ---------------- ping me ---------------- */
  var pingBtn = $("ping"), note = $("pingnote");
  function canNotify() { return "Notification" in window; }
  function pingNote() {
    if (!ping) { note.textContent = ""; return; }
    var how = canNotify() && Notification.permission === "granted" ? "You'll get a notification and a quack" : "It'll quack and this tab's title will flash";
    note.textContent = "Keep this tab open. " + how + " the moment it's back.";
  }
  pingBtn.addEventListener("click", function () {
    ping = !ping;
    pingBtn.setAttribute("aria-pressed", String(ping));
    pingBtn.textContent = ping ? "I'll ping you ✓" : "Ping me when it's back";
    if (window.Ducklops) window.Ducklops.quackSound(ping ? 1.3 : 0.9);    // also wakes up the sound for later
    if (ping && canNotify() && Notification.permission === "default") {
      try {
        var p = Notification.requestPermission(pingNote);
        if (p && p.then) p.then(pingNote);
      } catch (e) {}
    }
    pingNote();
    if (ping && mode === "down" && !PREVIEW) { if (Date.now() - lastCheck > POLL_FAST) check(); else schedule(); }
  });

  var flashTimer = null;
  function celebrate() {
    if (window.Ducklops) { window.Ducklops.quackSound(1.2); setTimeout(function () { window.Ducklops.quackSound(1.5); }, 260); }
    if (window.Ducklops) window.Ducklops.quack($("duck"), "We're back!", 1.4);
    if (canNotify() && Notification.permission === "granted" && document.visibilityState !== "visible") {
      try {
        var n = new Notification("Ducklops is back!", { body: "The site's up again. Tap to dive back in.", icon: ROOT + "assets/img/logo.png", tag: "ducklops-back" });
        n.onclick = function () { window.focus(); n.close(); };
      } catch (e) {}
    }
    var on = false, base = "We're back! | Ducklops";
    clearInterval(flashTimer);
    flashTimer = setInterval(function () { on = !on; document.title = on ? "● Back online!" : base; }, 900);
    function stop() { if (document.visibilityState === "visible") { setTimeout(function () { clearInterval(flashTimer); document.title = base; }, 4000); document.removeEventListener("visibilitychange", stop); } }
    document.addEventListener("visibilitychange", stop); stop();
  }

  $("stay").addEventListener("click", function () {
    clearInterval(autoBack); autoBack = -1;
    this.hidden = true;
    $("return").textContent = "Back to where you were";
  });
  $("return").addEventListener("click", function () { if (!PREVIEW) ss(D.CLEAR, info.id); });
  $("duck").addEventListener("click", function () { if (window.Ducklops) window.Ducklops.quack(this); });

  /* ---------------- uptime log ---------------- */
  function loadLog(force) {
    if (log && !force) { renderHistory(); return; }
    if (PREVIEW && log) return;
    fetch(ROOT + "assets/data/uptime.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { log = j || {}; renderHistory(); tick(); })
      .catch(function () { log = log || { incidents: [] }; renderHistory(); });
  }

  function incidents(now) {
    var list = ((log && log.incidents) || []).map(function (x) {
      return { start: E.ukTime(x.start), end: E.ukTime(x.end), type: x.type, service: x.service, title: x.title, note: x.note };
    }).filter(function (x) { return x.start != null; });
    if (mode === "down" && info.since != null && !PREVIEW_BACK) {
      var d = cfg.downtime || {};
      list.push({ start: info.since, end: null, now: true, type: d.type, service: d.service, title: d.title });
    }
    list.forEach(function (x) { x.stop = x.end != null ? x.end : now; });
    return list.sort(function (a, b) { return b.start - a.start; });
  }
  function nameOf(x) {
    var k = KINDS[KINDS[x.type] ? x.type : "maintenance"];
    var t = String(x.title || "").trim();
    return t ? fill(t, x) : (x.type === "service" && x.service ? "Waiting on " + x.service : k.label);
  }
  function overlap(list, a, b) {
    var t = 0;
    list.forEach(function (x) { var s = Math.max(a, x.start), e = Math.min(b, x.stop); if (e > s) t += e - s; });
    return t;
  }

  function renderHistory() {
    var box = $("historybox"), d = cfg.downtime || {};
    if (d.history === false || !log) { box.hidden = true; return; }
    box.hidden = false;
    var now = Date.now(), list = incidents(now);
    var start = log.trackingSince ? E.ukTime(log.trackingSince + "T00:00") : null;
    list.forEach(function (x) { if (start == null || x.start < start) start = x.start; });
    if (start == null) start = now;

    function uptime(days) {
      var a = Math.max(now - days * DAY, start), total = now - a;
      if (total < MIN) return "100%";
      var pct = 100 * (1 - overlap(list, a, now) / total);
      return pct >= 99.995 ? "100%" : pct.toFixed(2) + "%";
    }
    $("u30").textContent = uptime(30);
    $("u90").textContent = uptime(90);
    $("count").textContent = String(list.length);
    $("countnote").textContent = "Since " + dayLabel(start);

    // one bar per day (the visitor's own days), oldest first
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var html = "";
    for (var i = 89; i >= 0; i--) {
      var a = new Date(today); a.setDate(a.getDate() - i);
      var b = new Date(a); b.setDate(b.getDate() + 1);
      var as = a.getTime(), bs = Math.min(b.getTime(), now);
      var s, label = when(as, { weekday: "short", hour: undefined, minute: undefined });
      if (bs <= start) { s = "none"; label += ": before records began"; }
      else {
        var down = overlap(list, Math.max(as, start), bs);
        var live = list.some(function (x) { return x.now && x.start < bs; }) && i === 0;
        s = live ? "now" : down >= 60 * MIN ? "major" : down > 0 ? "minor" : "ok";
        label += down > 0 ? ": down for " + words(down) + (live ? " (still going)" : "") : ": no downtime";
      }
      html += '<span role="listitem" tabindex="0" data-s="' + s + '" data-day="' + as + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"></span>';
    }
    $("days").innerHTML = html;

    // the table of past downtime
    var past = $("past");
    if (!list.length) { past.innerHTML = '<div class="dn-none">Nothing to report. The site\'s been up since records began.</div>'; return; }
    past.innerHTML = '<div class="table-wrap"><table class="dn-table"><thead><tr><th>When</th><th>What happened</th><th>Down for</th></tr></thead><tbody>' +
      list.slice(0, 60).map(function (x) {
        var k = KINDS[x.type] ? x.type : "maintenance";
        return "<tr><td>" + esc(when(x.start, { weekday: undefined, year: "numeric" })) + "</td><td>" + esc(nameOf(x)) +
          '<small class="dn-kind" data-k="' + k + '"><i></i>' + esc(KINDS[k].label) + (x.now ? " · still going" : "") + "</small>" +
          (x.note ? "<small>" + esc(x.note) + "</small>" : "") + "</td><td>" + esc(words(x.stop - x.start)) + (x.now ? " so far" : "") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  function dayInfo(el) {
    if (!el || !el.hasAttribute("data-day")) return;
    var a = +el.getAttribute("data-day"), b = a + DAY, list = incidents(Date.now());
    var hits = list.filter(function (x) { return x.start < b && x.stop > a; });
    var head = when(a, { hour: undefined, minute: undefined, year: "numeric" });
    $("dayinfo").textContent = el.getAttribute("data-s") === "none" ? head + ": before records began."
      : hits.length ? head + ": " + hits.map(function (x) { return nameOf(x) + " (" + words(Math.min(b, x.stop) - Math.max(a, x.start)) + ")"; }).join(", ") + "."
      : head + ": no downtime. Lovely.";
  }
  $("days").addEventListener("click", function (e) { dayInfo(e.target); });
  $("days").addEventListener("focusin", function (e) { dayInfo(e.target); });

  window.__ducklopsDown = { check: check };     // for testing

  /* ---------------- go ---------------- */
  render();
  loadLog(false);
  if (!PREVIEW && mode === "down") check();     // this browser may have cached old settings: ask for the latest straight away
  setInterval(tick, 1000);
})();
