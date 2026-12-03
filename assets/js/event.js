/* =====================================================================
   DUCKLOPS — EVENT MODE (and DOWNTIME MODE, further down)
   Runs in the <head> of every page, straight after config.js.

   Downtime comes first: while config.js -> downtime is on, every page
   sends visitors to /down/ (see that block below). Event Mode is skipped.

   For the 6 hours before nextVideo.date, and for 30 minutes after it,
   anyone who opens the site is taken to /special/ (the countdown stage).
   It switches itself on and off by the clock: nothing to do on the day.

   Your only inputs live in config.js -> nextVideo (or the Console):
     date       release time, UK time, e.g. "2026-10-18T16:30"
     label      the video title
     url        the YouTube link (optional; without it "Watch now" goes to the channel)
     eventMode  false = skip Event Mode for this video
   ===================================================================== */
(function () {
  "use strict";

  var LEAD = 6 * 60 * 60 * 1000;   // starts 6 hours before release
  var TAIL = 30 * 60 * 1000;       // ends 30 minutes after release
  var SKIP_KEY = "ducklops-event-skip";

  // the site's root folder, worked out from where this script lives
  var me = document.currentScript && document.currentScript.src;
  var ROOT = me ? me.replace(/assets\/js\/event\.js(?:[?#].*)?$/, "") : "/";

  /* ---------- UK wall-clock time -> exact moment ----------
     config dates are written in UK time, so a viewer in New York or Sydney
     still gets the right countdown (and BST/GMT is handled for you). */
  function londonOffset(t) {          // how far London is ahead of UTC at moment t (ms)
    try {
      var parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London", hourCycle: "h23",
        year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit"
      }).formatToParts(new Date(t));
      var o = {};
      parts.forEach(function (p) { o[p.type] = p.value; });
      var asUTC = Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour % 24, +o.minute, +o.second);
      return asUTC - Math.floor(t / 1000) * 1000;
    } catch (e) {
      return -new Date(t).getTimezoneOffset() * 60000;   // very old browser: use the viewer's own clock
    }
  }
  function ukTime(str) {
    str = String(str || "").trim();
    var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(str);
    if (!m) { var d = Date.parse(str); return isNaN(d) ? null : d; }   // already has a timezone, or junk
    var guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    var t = guess - londonOffset(guess);
    var again = guess - londonOffset(t);                                // settles the BST/GMT changeover hour
    return again;
  }

  function ytId(v) {
    v = String(v || "").trim();
    if (/^[\w-]{11}$/.test(v)) return v;
    var m = v.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);
    return m ? m[1] : "";
  }

  /* ---------- what's scheduled ---------- */
  function info(cfg) {
    var C = cfg || window.DUCKLOPS_CONFIG || {};
    var nv = C.nextVideo || {};
    var release = ukTime(nv.date);
    if (release == null) return null;
    var id = ytId(nv.url);
    var url = id ? "https://youtu.be/" + id : (/^https?:\/\//i.test(nv.url || "") ? nv.url : "");
    var channel = (C.channelUrl || "https://youtube.com/@ducklops").replace(/\/+$/, "");
    return {
      release: release,
      start: release - LEAD,
      end: release + TAIL,
      title: String(nv.label || "").trim(),
      url: url,
      videoId: id,
      watchUrl: url || channel + "/videos",
      enabled: nv.eventMode !== false
    };
  }
  function phase(ev, now) {
    if (!ev) return "none";
    now = now == null ? Date.now() : now;
    if (now < ev.start) return "before";
    if (now < ev.release) return "countdown";
    if (now < ev.end) return "live";
    return "after";
  }
  function skipped(ev) {
    try { return window.sessionStorage.getItem(SKIP_KEY) === String(ev.release); } catch (e) { return false; }
  }
  function skip(ev) {          // "Just take me to the site": don't bounce this tab back again
    try { window.sessionStorage.setItem(SKIP_KEY, String(ev.release)); return skipped(ev); } catch (e) { return false; }
  }

  var api = window.DucklopsEvent = {
    LEAD: LEAD, TAIL: TAIL, root: ROOT,
    ukTime: ukTime, ytId: ytId, info: info, phase: phase, skip: skip, skipped: skipped
  };

  /* =====================================================================
     DOWNTIME MODE (runs first, and wins over Event Mode)
     While config.js -> downtime is on, opening any page takes you to
     /down/, the status page. The Console (/admin/) keeps working.
     ===================================================================== */
  var DOWN_BYPASS = "ducklops-down-bypass";   // localStorage: the Console's "look around anyway" (that device only)
  var DOWN_CLEAR = "ducklops-down-clear";     // sessionStorage: the status page has seen the site come back
  var BOTS = /bot|crawl|spider|slurp|facebookexternalhit|embedly|lighthouse|preview/i;
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function ssGet(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } }

  function downInfo(cfg) {
    var C = cfg || window.DUCKLOPS_CONFIG || {};
    var d = C.downtime || {};
    return {
      on: !!d.on,
      id: String(d.id || d.since || "down"),
      since: ukTime(d.since),
      until: ukTime(d.until),
      autoEnd: !!d.autoEnd,
      bots: !!d.bots,
      raw: d
    };
  }
  function downActive(x, now) {
    if (!x || !x.on) return false;
    now = now == null ? Date.now() : now;
    if (x.since != null && now < x.since) return false;               // scheduled for later
    if (x.autoEnd && x.until != null && now >= x.until) return false;   // came back by itself
    return true;
  }
  function here() {          // first folder of the address, relative to the site root: "admin", "down", "readables"…
    var href = location.href.split(/[?#]/)[0];
    var rel = href.indexOf(ROOT) === 0 ? href.slice(ROOT.length) : location.pathname.replace(/^\/+/, "");
    return rel.split("/")[0].replace(/\.html?$/, "");
  }
  function bypassBar(x) {   // a reminder for the owner while they look around during downtime
    function add() {
      if (document.getElementById("down-bypass")) return;
      var b = document.createElement("div");
      b.id = "down-bypass";
      b.setAttribute("role", "status");
      b.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:9999;max-width:calc(100vw - 24px);display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:8px 12px;background:#ffd23f;color:#1f2421;border:3px solid #1f2421;box-shadow:4px 4px 0 #1f2421;font:14px/1.3 Tiny5,'Courier New',monospace;letter-spacing:.06em;text-transform:uppercase";
      b.innerHTML = "<span>Downtime is on. Only you can see the site.</span>" +
        '<a href="' + ROOT + 'down/" style="color:inherit">Status page</a>' +
        '<button type="button" style="font:inherit;text-transform:inherit;letter-spacing:inherit;background:#1f2421;color:#fbf8ee;border:0;padding:3px 8px;cursor:pointer">Stop</button>';
      b.querySelector("button").addEventListener("click", function () {
        try { window.localStorage.removeItem(DOWN_BYPASS); } catch (e) {}
        location.reload();
      });
      document.body.appendChild(b);
    }
    if (document.body) add(); else document.addEventListener("DOMContentLoaded", add);
  }

  window.DucklopsDown = { info: downInfo, active: downActive, BYPASS: DOWN_BYPASS, CLEAR: DOWN_CLEAR, root: ROOT, here: here };

  var down = downInfo();
  if (downActive(down)) {
    var spot = here();
    if (spot === "admin" || spot === "down") return;
    if (down.bots && BOTS.test(navigator.userAgent || "")) return;
    if (lsGet(DOWN_BYPASS) === down.id) { bypassBar(down); return; }
    if (ssGet(DOWN_CLEAR) === down.id) return;      // already told it's back (this browser may still have the old settings cached)
    api.redirecting = true;
    try { document.documentElement.style.visibility = "hidden"; } catch (e) {}
    location.replace(ROOT + "down/?from=" + encodeURIComponent(location.pathname + location.search + location.hash));
    return;
  }

  /* ---------- the automatic part ---------- */
  var ev = info();
  if (!ev || !ev.enabled) return;
  var p = phase(ev);
  if (p !== "countdown" && p !== "live") return;

  var path = location.pathname;
  if (/\/(special|admin|down)(\/|\/index\.html)?$/.test(path) || /\/(special|admin|down)\//.test(path)) return;
  if (/[?&]noevent\b/.test(location.search)) return;
  if (skipped(ev)) return;
  if (/bot|crawl|spider|slurp|facebookexternalhit|embedly|lighthouse|preview/i.test(navigator.userAgent || "")) return;

  // only when someone *opens* the site: clicking around inside it doesn't bounce you
  try {
    if (document.referrer && new URL(document.referrer).origin === location.origin) return;
  } catch (e) {}

  api.redirecting = true;
  location.replace(ROOT + "special/?from=" + encodeURIComponent(path + location.search + location.hash));
})();
