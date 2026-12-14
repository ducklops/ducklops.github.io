/* =====================================================================
   DUCKLOPS — SITE SETTINGS
   This is the one file to edit for day-to-day changes.
   ===================================================================== */

window.DUCKLOPS_CONFIG = {

  /* --- Your YouTube channel ------------------------------------------- */
  channelId: "UCfzosx6K6cPJolK7zgRDAqg",
  channelUrl: "https://youtube.com/@ducklops",
  joinUrl: "https://www.youtube.com/channel/UCfzosx6K6cPJolK7zgRDAqg/join",

  /* --- Live subscriber count + automatic "latest video" --------------
     No API key lives here any more. A GitHub Action (see README) fetches
     your stats every few hours using a private repo secret and saves
     them to assets/data/youtube.json, which this site reads.           */

  /* --- Latest video (used when there's no API key) -------------------- */
  latestVideo: {
    id: "ZwOKMdkDIJE",                 // the bit after youtu.be/
    title: "Timberborn Update 1.1",
    blurb: "A look at everything new in Timberborn’s 1.1 update. Pull up a chair and watch along."
  },

  /* --- Next video drop ------------------------------------------------
     date: release time in UK time, e.g. "2026-10-18T18:00". Shows a live
     countdown on the home page. Leave as "" to show "DATE TO BE ANNOUNCED".
     label: the video's title.
     url: the YouTube link, once you have it (optional).
     pushedBack: number of days it slipped. Shows the old date crossed out
     under the countdown. Set back to 0 for the next video.

     EVENT MODE: for the 6 hours before the date, everyone who opens the
     site lands on the countdown stage (ducklops.com/special), with pyro
     and confetti at release. 30 minutes after, the site goes back to
     normal by itself. eventMode: false skips it for this video.        */
  nextVideo: {
    date: "2026-12-15T18:00",
    label: "EVERYTHING To Expect In Prehistoric Kingdom UPDATE 18",
    url: "https://youtu.be/eOW5IG4Uu-A",
    pushedBack: 2,
    eventMode: true
  },

  /* --- Scrolling banner across the top of every page ------------------
     on: true to show it, false to hide it.
     messages: one or more lines; they scroll past one after another.
     link: optional, makes the banner clickable, e.g. "readables/".     */
  banner: {
    on: true,
    messages: [
      "New videos come out on Sundays",
      "Duck tier members get videos early"
    ],
    link: "https://www.youtube.com/channel/UCfzosx6K6cPJolK7zgRDAqg/join",
    speed: 40                          // pixels per second; lower = slower
  },

  /* --- Pop-up notice ---------------------------------------------------
     on: true to show it, false to turn it off.
     Visitors only see it once. To show a NEW notice to everyone again,
     change the id (any word, e.g. "notice-2").
     homeOnly: true = only on the home page, false = whichever page
     they land on first.                                                 */
  popup: {
    on: false,
    id: "notice-6",
    title: "NOTICE.TXT",
    message: "Due to technical issues uploading the video to YouTube, it has been postponed 24 hours. Members will be able to access the video as soon as processing is complete, and its title has been announced!",
    button: "OK",
    link: "https://www.youtube.com/channel/UCfzosx6K6cPJolK7zgRDAqg/join",                          // optional extra button, e.g. "https://youtu.be/..."
    linkText: "Access early",
    homeOnly: true,
    delay: 1.5                         // seconds before it appears
  },

  /* --- Downtime ---------------------------------------------------------
     For emergencies, maintenance, or when something the site relies on
     (like YouTube) isn't working. While it's on, every page sends visitors
     to ducklops.com/down instead. Only the Console (/admin/) still opens.
     Easiest to run from the Console's Downtime tab, which also keeps the
     uptime log (assets/data/uptime.json) for you.

     on: true takes the site down, false brings it back.
     id: any word, new for each outage (the Console makes one for you).
     type: "maintenance", "outage" (emergency) or "service" (something we rely on).
     service: for type "service", what's down, e.g. "YouTube".
     title / message: what the page says. Leave "" for the standard wording.
     since: when it went down (UK time), e.g. "2026-12-03T18:00". A time in
       the future schedules it: the site stays up until then.
     until: when you expect it back (UK time). Optional; "" = not sure yet.
     autoEnd: true = the site comes back by itself at "until".
     updates: progress notes shown on the page, newest first.
     links: where people can follow along while it's down.
     notify: show the "Ping me when it's back" button.
     history: show the uptime log on the page.
     bots: true = search engines still see the normal site.            */
  downtime: {
    on: false,
    id: "",
    type: "maintenance",
    service: "",
    title: "Maintenance Mode Test",
    message: "We're just testing maintenance mode and the site will be back quicker than you can verbally abuse me on Twitter.",
    since: "2026-12-03T18:15",
    until: "2026-12-03T18:20",
    autoEnd: true,
    updates: [
      {"at":"2026-12-03T18:16","label":"monitoring","text":"Double-checking"},
      {"at":"2026-12-03T18:16","label":"fixing","text":"Repairing it for real"},
      {"at":"2026-12-03T18:15","label":"identified","text":"Someone hit the server with a hammer again"},
      {"at":"2026-12-03T18:15","label":"fixing","text":"Hitting it harder with my own hammer"},
      {"at":"2026-12-03T18:15","label":"identified","text":"Someone hit the server with a hammer"},
      {"at":"2026-12-03T18:15","label":"investigating","text":"Taking a magnifying glass to the server"}
    ],
    links: [
      {"label":"Bluesky","url":"https://bsky.app/profile/ducklops.com"},
      {"label":"YouTube community","url":"https://youtube.com/@ducklops/posts"}
    ],
    notify: true,
    history: true,
    bots: true
  },

  /* --- Messages that scroll along the desktop taskbar ----------------- */
  ticker: [
    "Welcome to DucklopsOS. Mind the ducks.",
    "Duck tier members get new videos early!",
    "Prefer reading? Every review lives in Readables.",
    "Spotted a mistake? Check the Corrections page, then let me know!",
    "Tip: click the bread.",
    "Psst. Something's hiding behind the Welcome window...",
    "This weather we're having - am I right?",
    "Weeeeeeeeeeeeeeeeeeeeeeeeeeee!"
  ]
};
