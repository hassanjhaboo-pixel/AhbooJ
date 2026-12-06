{
// ---------- data ----------
// Opening hours in Trinidad time, minutes from midnight. A close past 1440 runs into the next day.
const HOURS = [
  ["Sunday", 1020, 1380],
  ["Monday", null, null],
  ["Tuesday", 960, 1435],
  ["Wednesday", 960, 1435],
  ["Thursday", 960, 1435],
  ["Friday", 960, 1560],
  ["Saturday", 960, 1560],
];

const MENU = [
  { id: "fill-yuh-belly", name: "Fill yuh belly", plain: "Burgers, tacos, steaks and plates", items: [
    ["Beef burgers", 85, "Served with fries and Decky’s house-made pickles.", "beef-burger.jpg"],
    ["Lamb burgers", 95, "Served with fries and Decky’s house-made pickles.", "lamb-burger.jpg"],
    ["Decky’s Chicken Club sandwich", 65, "Served with fries and Decky’s house-made pickles."],
    ["Succulent grilled Salmon", 140, "Served with your choice of fries, creamy mashed potatoes, cassava wedges or salad.", "salmon.jpg"],
    ["Shrimp Burger", 104, "Plump, juicy shrimp packed in a brioche bun, served with our coated fries."],
    ["Sichuan Baby Back Ribs (half rack)", 160, "Choice pork ribs seasoned with a hint of roasted Sichuan red peppers, smothered with our house-made bar-b-q sauce infused with Angostura 7 rum. Served with coleslaw and one side: fries, creamy mashed potatoes or our house salad."],
    ["Salmon Burger", 99, "Two patties of Alaskan goodness, served with fries and your choice of toppings."],
    ["The Surf and Surf Burger", 130, "A grilled salmon patty topped with plump, succulent shrimp on a toasted brioche bun, served with coated or shoestring fries."],
    ["Christmas Ham sandwich", 55, "Ham glazed with balsamic honey mustard, served with coated or shoestring fries."],
    ["Herb infused pan-seared Strip Steak", 170, "Served with your choice of mashed potatoes, coated or shoestring fries or sweet potato fries, and coleslaw or house salad."],
    ["Turf and surf", 240, "The classic combination of plump, succulent shrimp and tender, juicy strip steak with your choice of side, served with coleslaw or house salad."],
    ["Steak Taco", 95, "Marinated grilled strip steak on a bed of lettuce, tomato, red onions and corn. Sour cream optional. Two soft shell tacos."],
    ["Chicken Taco", 70, "Grilled tender chicken breast on a bed of lettuce, tomato, red onions and corn. Sour cream optional. Two soft shell tacos."],
    ["Shrimp Taco", 104, "Marinated grilled jumbo shrimp on a bed of lettuce, tomato, red onions and corn. Sour cream optional. Two soft shell tacos."],
    ["Rib Eye Steak", 185, "Herb infused pan-seared rib eye. Served with your choice of mashed potatoes, coated or shoestring fries or sweet potato fries, and coleslaw or house salad."],
  ]},
  { id: "feeling-peckish", name: "Feeling peckish", plain: "Wings, salads, shrimp and sides", items: [
    ["Decky's House Salad", 45, ""],
    ["Decky's House Salad with Chicken", 70, ""],
    ["Decky's House Salad with Shrimp", 95, ""],
    ["Shrimp Tempura", 80, ""],
    ["Sweet Potato Fries", 40, ""],
    ["Coated or shoestring French fries", 35, ""],
    ["Decky’s Signature wings", 70, "Tender fried, served with our house-made turmeric sauce."],
    ["Decky’s Boneless Wings (tenders)", 75, "Tender fried, with your choice of tamarind or turmeric sauce."],
    ["Decky’s Mudda in law mango wings", 75, "Tender fried and smothered in a spicy mango-infused bar-b-q sauce."],
    ["Cassava Wedges", 50, "With olive tapenade and tomato salsa."],
    ["Grilled Shrimp", 80, "Succulent shrimp grilled to perfection, with fresh lettuce and tomatoes.", "grilled-shrimp.jpg"],
    ["Garlic Fries", 38, "Crispy coated fries infused with fresh garlic and topped with scallions."],
    ["Loaded fries", 51, "Coated or shoestring fries smothered in cheddar cheese and crispy bacon."],
    ["Compound buttered corn on the cob", 30, "Sweet corn buttered with herb-infused compound butter."],
    ["Flame broiled garlic shrimp", 80, "Plump jumbo shrimp, flame broiled and drizzled with garlic butter."],
    ["Truffle fries", 50, "Shoestring or coated fries tossed in truffle zest."],
    ["Crispy Calamari", 70, "Crispy fried calamari served with our mildly spicy tartar sauce."],
  ]},
  { id: "lil-sumptin-sweet", name: "Lil sumptin sweet", plain: "Cakes, ice cream and squares", items: [
    ["Toco Coco", 45, "5 oz of rich chocolate cake with chocolate frosting.", "toco-coco.jpg"],
    ["Caramel Coconut Ice Cream", 30, "Coconut ice cream drizzled with your choice of regular or sea salt caramel."],
    ["Chocolate Ice cream", 30, "Three scoops of chocolate ice cream with creamy white chocolate sauce."],
    ["Eggless Brownie square", 20, ""],
    ["Eggless Red velvet square", 20, ""],
    ["Black Forest cake", 45, "Traditional light and moist Black Forest cake."],
  ]},
];

// ---------- helpers ----------
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const slug = s => s.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const money = n => "$" + n;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
function fmt(min) {
  min = min % 1440;
  const h = Math.floor(min / 60), m = min % 60, ap = h < 12 ? "am" : "pm", h12 = h % 12 || 12;
  return m ? `${h12}:${String(m).padStart(2, "0")} ${ap}` : `${h12} ${ap}`;
}
const span = d => d[1] == null ? "Closed" : `${fmt(d[1])} to ${fmt(d[2])}`;
function trinidadNow() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Port_of_Spain", weekday: "long", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  const get = t => parts.find(p => p.type === t).value;
  return { day: HOURS.findIndex(d => d[0] === get("weekday")), h: +get("hour") % 24, m: +get("minute"), s: +get("second") };
}
function status() {
  const n = trinidadNow(), min = n.h * 60 + n.m, today = HOURS[n.day], yday = HOURS[(n.day + 6) % 7];
  if (yday[2] > 1440 && min < yday[2] - 1440) return { open: true, text: `till ${fmt(yday[2])}` };
  if (today[1] != null && min >= today[1] && min < today[2]) return { open: true, text: `till ${fmt(today[2])}` };
  if (today[1] != null && min < today[1]) return { open: false, text: `Opens ${fmt(today[1])} today` };
  for (let i = 1; i <= 7; i++) {
    const d = HOURS[(n.day + i) % 7];
    if (d[1] != null) return { open: false, text: `Opens ${i === 1 ? "tomorrow" : d[0]} ${fmt(d[1])}` };
  }
  return { open: false, text: "" };
}

// ---------- motion setup ----------
const root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const G = window.gsap, ST = window.ScrollTrigger, Flip = window.Flip;
const motion = !calm && !!G && !!ST;
if (!motion) root.classList.remove("motion", "intro");
let lenis = null;
if (motion) {
  G.registerPlugin(ST, Flip);
  if (window.Lenis) {
    lenis = new Lenis({ lerp: 0.1 });
    lenis.on("scroll", ST.update);
    G.ticker.add(t => lenis.raf(t * 1000));
    G.ticker.lagSmoothing(0);
  }
}
const headH = () => $(".top").offsetHeight;
const jump = y => lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y);
const glide = target => lenis ? lenis.scrollTo(target, { offset: -(headH() + 72), duration: 1.2 }) : (typeof target === "number" ? scrollTo({ top: target }) : target.scrollIntoView());

let cleanups = [], ctx = null;
const later = f => cleanups.push(f);

// ---------- shared painters ----------
function paintStatus() {
  const s = status();
  for (const el of $$("[data-status]")) {
    $(".state", el).textContent = s.open ? "Open now" : "Closed now";
    $(".when", el).textContent = s.text;
    el.setAttribute("aria-label", (s.open ? "Open now, " : "Closed now. ") + s.text);
  }
  const line = $("[data-status-line]");
  if (line) line.textContent = s.open ? `Open now, ${s.text}` : `Closed now. ${s.text}`;
}
function paintHours() {
  const { day } = trinidadNow();
  for (const t of $$("[data-hours]")) {
    t.innerHTML = "<tbody>" + [1, 2, 3, 4, 5, 6, 0].map(i => `<tr${i === day ? ' class="today"' : ""}><td>${HOURS[i][0]}</td><td>${span(HOURS[i])}</td></tr>`).join("") + "</tbody>";
  }
}
function splitHeads(main) {
  for (const h of $$("[data-split]", main)) {
    const text = h.textContent.trim();
    h.classList.remove("mask");
    h.innerHTML = text.split(" ").map(w => `<span class="mw"><span>${esc(w)}</span></span>`).join(" ");
  }
}
setInterval(paintStatus, 60000);

// ---------- home ----------
function home(main) {
  // film sound
  const film = $("#film", main), soundBtn = $("[data-sound]", main);
  if (calm) { film.removeAttribute("autoplay"); film.pause(); soundBtn.textContent = "Play film"; }
  soundBtn.addEventListener("click", () => {
    const on = film.muted || film.paused;
    film.muted = !on;
    if (on) film.play().catch(() => {});
    soundBtn.setAttribute("aria-pressed", String(on));
    soundBtn.textContent = on ? "Sound off" : "Sound on";
  });

  // plates
  const picks = [];
  for (const c of MENU) for (const it of c.items) if (it[3]) picks.push(it);
  $("[data-plates]", main).innerHTML = picks.map(it => `<a class="rp" href="menu.html#${slug(it[0])}">
      <span class="rp-disc"><img src="img/${it[3]}" alt="${esc(it[0])} at Decky's"></span>
      <span class="rp-row"><span class="rp-name">${esc(it[0])}</span><span class="price">${money(it[1])}</span></span></a>`).join("");

  // marquee rows
  const row = MENU.map(c => `<a href="menu.html#${c.id}">${esc(c.name)}</a><span class="mq-dot"></span>`).join("");
  for (const r of $$("[data-mq]", main)) r.innerHTML = row.repeat(4);

  if (!motion) return;
  const night = $("[data-night]", main);
  night.classList.add("live");

  ctx.add(() => {
    // 1. hero: the full-bleed film closes into the red disc while the copy wipes in
    const stage = $(".hero-stage", main), wrap = $("[data-film-wrap]", main), copy = $("[data-hero-copy]", main);
    const disc = $("[data-status]", main), ring = $("[data-ring]", main);
    const geo = () => {
      const w = stage.clientWidth, h = stage.clientHeight, mob = w < 860;
      const r = mob ? Math.min(w * 0.3, h * 0.17) : Math.min(h * 0.36, w * 0.26);
      return { w, h, r, cx: mob ? w * 0.5 : w * 0.7, cy: mob ? h * 0.24 : h * 0.5, R: Math.hypot(w, h), mob };
    };
    const circ = (r, g) => `circle(${r}px at ${g.cx}px ${g.cy}px)`;
    const discTo = () => {
      const g = geo(), cx = disc.offsetLeft + disc.offsetWidth / 2, cy = disc.offsetTop + disc.offsetHeight / 2;
      const tx = g.mob ? g.cx + g.r * 0.78 : g.cx - g.r * 0.78, ty = g.cy + g.r * 0.72;
      return { x: tx - cx, y: ty - cy };
    };
    G.set(ring, { left: () => geo().cx - geo().r - 10, top: () => geo().cy - geo().r - 10, width: () => geo().r * 2 + 20, height: () => geo().r * 2 + 20 });
    const tl = G.timeline({ defaults: { ease: "none" }, scrollTrigger: {
      trigger: stage, start: () => `top ${headH()}`, end: "+=120%", pin: true, scrub: 0.8, invalidateOnRefresh: true,
      onRefresh: () => G.set(ring, { left: geo().cx - geo().r - 10, top: geo().cy - geo().r - 10, width: geo().r * 2 + 20, height: geo().r * 2 + 20 }) } });
    tl.fromTo(wrap, { clipPath: () => circ(geo().R, geo()) }, { clipPath: () => circ(geo().r, geo()), duration: 1, ease: "power2.inOut" })
      .fromTo(film, { scale: 1 }, { scale: 1.12, duration: 1 }, 0)
      .fromTo(copy, { clipPath: "inset(0% 100% 0% 0%)", x: -60 }, { clipPath: "inset(0% 0% 0% 0%)", x: 0, duration: 0.5, ease: "power3.out" }, 0.62)
      .fromTo(disc, { x: 0, y: 0, rotation: 0 }, { x: () => discTo().x, y: () => discTo().y, rotation: 360, duration: 0.7, ease: "power2.inOut" }, 0.3)
      .fromTo(ring, { opacity: 0, scale: 1.25 }, { opacity: 1, scale: 1, duration: 0.3, ease: "back.out(2)" }, 0.75)
      .to({}, { duration: 0.25 });

    // 2. plates roll across: rotation follows distance, like a plate rolling on its rim
    const rollStage = $(".roll-stage", main), track = $("[data-plates]", main), imgs = $$(".rp-disc img", main);
    const dist = () => Math.max(0, track.scrollWidth - rollStage.clientWidth);
    const roll = G.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: rollStage, start: () => `top ${headH()}`, end: () => "+=" + dist(), pin: true, scrub: 0.6, invalidateOnRefresh: true } });
    roll.fromTo(track, { x: 0 }, { x: () => -dist() }, 0)
        .fromTo(imgs, { rotation: 0 }, { rotation: () => -(dist() / ((imgs[0]?.offsetWidth || 300) / 2)) * 57.3 }, 0);

    // 3. the night: the clock runs 4 pm to 2 am, plates roll in and out, colour floods between chapters
    const nStage = $(".night-stage", main), steps = $$(".steps li", main);
    const from = steps.map(li => +li.dataset.from);
    const body = getComputedStyle(document.body);
    const pal = { bg: [body.backgroundColor, body.color], red: ["#b11016", "#fff"], black: ["#000", "#fff"], night: ["#3b0c0e", "#fff"] };
    const hourH = $(".hand-h", main), minH = $(".hand-m", main), readout = $("[data-readout]", main), bar = $("[data-bar]", main);
    G.set([hourH, minH], { svgOrigin: "0 0" });
    const knotsT = steps.map((_, i) => i).concat([steps.length - 0.5]), knotsH = from.concat([26]);
    const hourAt = t => { for (let i = 1; i < knotsT.length; i++) if (t <= knotsT[i]) { const a = knotsT[i - 1], b = knotsT[i]; return knotsH[i - 1] + (knotsH[i] - knotsH[i - 1]) * ((t - a) / (b - a)); } return 26; };
    const clockText = h => { const q = Math.floor(h * 4) / 4, hh = Math.floor(q) % 24, mm = Math.round((q % 1) * 60); return `${hh % 12 || 12}:${String(mm).padStart(2, "0")} ${hh < 12 ? "am" : "pm"}`; };
    G.set(steps.slice(1).map(li => $("img", li)), { x: "70vw", rotation: 300 });
    G.set(steps.slice(1).map(li => $(".txt", li)), { clipPath: "inset(0% 100% 0% 0%)" });
    G.set(nStage, { backgroundColor: pal.bg[0], color: pal.bg[1] });
    const nt = G.timeline({ defaults: { ease: "power2.inOut" }, scrollTrigger: {
      trigger: nStage, start: () => `top ${headH()}`, end: "+=" + steps.length * 100 + "%", pin: true, scrub: 0.7, invalidateOnRefresh: true,
      onUpdate: self => {
        const h = hourAt(self.progress * nt.duration());
        G.set(hourH, { rotation: (h % 12) * 30 });
        G.set(minH, { rotation: (h - 16) * 360 });
        readout.textContent = clockText(h);
        G.set(bar, { scaleX: self.progress });
      } } });
    for (let i = 1; i < steps.length; i++) {
      const prev = steps[i - 1], cur = steps[i], at = i - 0.6, c = pal[cur.dataset.bg] || pal.bg;
      nt.to($("img", prev), { x: "-70vw", rotation: -300, duration: 0.6, ease: "power2.in" }, at)
        .to($(".txt", prev), { clipPath: "inset(0% 0% 0% 100%)", duration: 0.4 }, at)
        .to(nStage, { backgroundColor: c[0], color: c[1], duration: 0.35, ease: "none" }, at + 0.25)
        .to($("img", cur), { x: 0, rotation: 0, duration: 0.6, ease: "power2.out" }, at + 0.3)
        .to($(".txt", cur), { clipPath: "inset(0% 0% 0% 0%)", duration: 0.45 }, at + 0.45);
    }
    nt.to({}, { duration: 0.5 });

    // 4. marquee: the three section names slide against each other with the scroll
    for (const r of $$("[data-mq]", main)) {
      const dir = +r.dataset.mq;
      G.fromTo(r, { xPercent: dir < 0 ? 0 : -30 }, { xPercent: dir < 0 ? -30 : 0, ease: "none",
        scrollTrigger: { trigger: r.parentElement, start: "top bottom", end: "bottom top", scrub: 0.5 } });
    }
  });
}

// ---------- menu ----------
function menu(main) {
  const host = $("[data-menu]", main), cats = $("[data-cats]", main), pill = $(".cat-pill", cats), input = $("[data-search]", main);
  cats.insertAdjacentHTML("beforeend", MENU.map(c => `<a href="#${c.id}">${esc(c.name)}</a>`).join(""));
  host.innerHTML = MENU.map(c => `<section class="cat" id="${c.id}">
      <div class="cat-head"><h2>${esc(c.name)}</h2><p>${esc(c.plain)}</p></div>
      <ul class="items">${c.items.map(it => `<li class="item${it[3] ? " has-img" : ""}" id="${slug(it[0])}" data-q="${esc((it[0] + " " + it[2]).toLowerCase())}">
        ${it[3] ? `<img src="img/${it[3]}" alt="" loading="lazy">` : ""}
        <h3>${esc(it[0])}</h3><span class="price">${money(it[1])}</span>
        ${it[2] ? `<p>${esc(it[2])}</p>` : ""}</li>`).join("")}</ul></section>`).join("") +
    `<p class="empty" data-empty hidden></p>`;

  // sliding section pill
  const links = $$("a", cats);
  const setCat = id => {
    const a = links.find(l => l.hash === "#" + id); if (!a) return;
    links.forEach(l => l.classList.toggle("on", l === a));
    pill.style.width = a.offsetWidth + "px"; pill.style.transform = `translateX(${a.offsetLeft}px)`;
  };
  const secIO = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) setCat(e.target.id); }, { rootMargin: "-35% 0px -60% 0px" });
  $$(".cat", host).forEach(s => secIO.observe(s));
  setCat(MENU[0].id);
  later(() => secIO.disconnect());

  // dish disc follows what you read
  const disc = $("[data-dish-disc]", main), img = $("[data-dish-img]", main), word = $("[data-dish-word]", main);
  const nm = $("[data-dish-name]", main), pr = $("[data-dish-price]", main);
  const byId = {};
  for (const c of MENU) for (const it of c.items) byId[slug(it[0])] = it;
  let current = null;
  const show = li => {
    if (!li || li === current || li.hidden) return;
    current?.classList.remove("current");
    current = li; li.classList.add("current");
    const it = byId[li.id]; if (!it) return;
    const swap = () => {
      if (it[3]) { img.src = "img/" + it[3]; img.alt = it[0]; word.textContent = ""; nm.textContent = it[0]; }
      else { img.removeAttribute("src"); img.alt = ""; word.textContent = it[0]; nm.textContent = ""; }
      pr.textContent = money(it[1]);
    };
    if (motion) {
      G.timeline().to(disc, { scale: 0.82, duration: 0.14, ease: "power2.in" }).add(swap).to(disc, { scale: 1, duration: 0.5, ease: "back.out(2.2)" });
    } else swap();
  };
  host.addEventListener("pointerover", e => show(e.target.closest(".item")));
  host.addEventListener("focusin", e => show(e.target.closest(".item")));
  const itemIO = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) show(e.target); }, { rootMargin: "-45% 0px -50% 0px" });
  $$(".item", host).forEach(li => itemIO.observe(li));
  show($(".item", host));
  later(() => itemIO.disconnect());

  // search with layout animation
  const empty = $("[data-empty]", host);
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    const els = $$(".item, .cat", host);
    const state = motion ? Flip.getState(els) : null;
    let shown = 0;
    for (const li of $$(".item", host)) { const ok = !q || li.dataset.q.includes(q); li.hidden = !ok; if (ok) shown++; }
    for (const s of $$(".cat", host)) s.hidden = !$$(".item", s).some(li => !li.hidden);
    empty.hidden = !!shown;
    empty.textContent = shown ? "" : `Nothing on the menu matches “${q}”. Try “wings”, “shrimp” or “cake”.`;
    if (motion) {
      Flip.from(state, { duration: 0.55, ease: "power3.inOut", onEnter: els => G.fromTo(els, { scale: 0.92 }, { scale: 1, duration: 0.45, ease: "back.out(1.8)" }), onComplete: () => ST.refresh() });
    }
  });

  if (!motion) return;
  ctx.add(() => {
    // the dish photo turns as the page passes under it
    ST.create({ start: 0, end: "max", onUpdate: self => G.set(img, { rotation: self.scroll() * 0.08 }) });
    // section names drift across their rule as they pass
    for (const h of $$(".cat-head h2", host)) {
      G.fromTo(h, { xPercent: 12 }, { xPercent: -6, ease: "none", scrollTrigger: { trigger: h, start: "top bottom", end: "bottom top", scrub: 0.6 } });
    }
  });
}

// ---------- visit ----------
function visit(main) {
  const svg = $(".live-clock", main); if (!svg) return;
  const hh = $(".hand-h", svg), mm = $(".hand-m", svg), ss = $(".hand-s", svg);
  if (motion) G.set([hh, mm, ss], { svgOrigin: "0 0" });
  const set = (first) => {
    const n = trinidadNow();
    const rh = ((n.h % 12) + n.m / 60) * 30, rm = (n.m + n.s / 60) * 6, rs = n.s * 6;
    if (motion && first) {
      G.fromTo(hh, { rotation: rh - 360 }, { rotation: rh, duration: 1.6, ease: "power3.inOut" });
      G.fromTo(mm, { rotation: rm - 720 }, { rotation: rm, duration: 1.6, ease: "power3.inOut" });
      G.set(ss, { rotation: rs });
    } else {
      (motion ? G.set : (el, v) => el.style.transform = `rotate(${v.rotation}deg)`)(hh, { rotation: rh });
      (motion ? G.set : (el, v) => el.style.transform = `rotate(${v.rotation}deg)`)(mm, { rotation: rm });
      if (motion) G.to(ss, { rotation: rs === 0 ? 360 : rs, duration: 0.35, ease: "back.out(3)", onComplete: () => rs === 0 && G.set(ss, { rotation: 0 }) });
      else ss.style.transform = `rotate(${rs}deg)`;
    }
  };
  set(true);
  const t = setInterval(() => set(false), 1000);
  later(() => clearInterval(t));
}

// ---------- page lifecycle ----------
function initPage() {
  const main = $("main"), page = main.dataset.page;
  paintStatus(); paintHours(); splitHeads(main);
  if (motion) ctx = G.context(() => {});
  if (page === "home") home(main);
  if (page === "menu") menu(main);
  if (page === "visit") visit(main);
  if (motion) ST.refresh();
}
function teardown() {
  cleanups.forEach(f => f()); cleanups = [];
  if (ctx) { ctx.revert(); ctx = null; }
  ST?.getAll().forEach(t => t.kill());
}
function enter() {
  if (!motion) return;
  const main = $("main");
  G.fromTo($$(".mw > span", main), { yPercent: 110 }, { yPercent: 0, duration: 0.7, stagger: 0.06, ease: "power3.out" });
  const d = $(".hero-scene [data-status]", main);
  if (d) G.fromTo(d, { scale: 0, rotation: -180 }, { scale: 1, rotation: 0, duration: 0.8, ease: "back.out(1.6)", clearProps: "scale,rotate" });
}

// nav pill
const nav = $(".nav"), navPill = $(".nav-pill");
function setNav(path) {
  const file = (path.split("/").pop() || "index.html");
  let cur = null;
  for (const a of $$("a", nav)) {
    const on = a.getAttribute("href") === file;
    if (on) { a.setAttribute("aria-current", "page"); cur = a; } else a.removeAttribute("aria-current");
  }
  if (cur) { navPill.style.width = cur.offsetWidth + "px"; navPill.style.transform = `translateX(${cur.offsetLeft}px)`; }
  nav.classList.add("ready");
}
setNav(location.pathname.endsWith(".html") ? location.pathname : "index.html");
addEventListener("resize", () => setNav(location.pathname.endsWith(".html") ? location.pathname : "index.html"));

// buttons: the fill disc starts where the pointer enters
document.addEventListener("pointerover", e => {
  const b = e.target.closest(".btn"); if (!b || b.contains(e.relatedTarget)) return;
  const r = b.getBoundingClientRect();
  b.style.setProperty("--x", e.clientX - r.left + "px"); b.style.setProperty("--y", e.clientY - r.top + "px");
});

// ---------- the veil: page changes travel through the red disc ----------
const veil = $("[data-veil]"), veilWord = $("[data-veil-word]");
const label = p => p.includes("menu") ? "Menu" : p.includes("visit") ? "Hours and location" : "Decky's";
const reach = (x, y) => Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 20;
function anchorPoint() {
  const a = $("main [data-anchor]");
  if (a) { const r = a.getBoundingClientRect(); if (r.width && r.bottom > 0 && r.top < innerHeight) return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  return { x: innerWidth / 2, y: innerHeight / 2 };
}
let busy = false;
async function go(href, push = true, x = innerWidth / 2, y = innerHeight / 2) {
  if (busy) return; busy = true;
  const url = new URL(href, location.href);
  veilWord.innerHTML = label(url.pathname).split(" ").map(w => `<span>${esc(w)}</span>`).join(" ");
  const page = fetch(url.href).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); });
  veil.classList.add("cover");
  G.set($$("span", veilWord), { yPercent: 110 });
  await G.fromTo(veil, { clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${reach(x, y)}px at ${x}px ${y}px)`, duration: 0.65, ease: "power3.inOut" });
  const words = G.to($$("span", veilWord), { yPercent: 0, duration: 0.45, stagger: 0.06, ease: "power3.out" });
  let html;
  try { html = await page; } catch { location.href = url.href; return; }
  const doc = new DOMParser().parseFromString(html, "text/html"), next = $("main", doc);
  if (!next) { location.href = url.href; return; }
  teardown();
  $("main").replaceWith(document.adoptNode(next));
  document.title = doc.title;
  if (push) { try { history.pushState({}, "", url.href); } catch {} }
  setNav(url.pathname);
  jump(0);
  initPage();
  if (url.hash) { const t = document.getElementById(decodeURIComponent(url.hash.slice(1))); if (t) jump(t.getBoundingClientRect().top + scrollY - headH() - 72); }
  await words;
  await G.to($$("span", veilWord), { yPercent: -110, duration: 0.3, stagger: 0.04, ease: "power2.in" });
  const p = anchorPoint();
  await G.fromTo(veil, { clipPath: `circle(${reach(p.x, p.y)}px at ${p.x}px ${p.y}px)` }, { clipPath: `circle(0px at ${p.x}px ${p.y}px)`, duration: 0.75, ease: "power3.inOut" });
  veil.classList.remove("cover");
  enter();
  busy = false;
}
if (motion) {
  document.addEventListener("click", e => {
    const a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || !/\.html$/.test(url.pathname) && !url.hash) return;
    const here = url.pathname === location.pathname || (!/\.html$/.test(url.pathname));
    if (here && url.hash) { e.preventDefault(); const t = document.getElementById(decodeURIComponent(url.hash.slice(1))); if (t) glide(t); return; }
    if (here) { e.preventDefault(); glide(0); return; }
    e.preventDefault();
    go(url.href, true, e.clientX || innerWidth / 2, e.clientY || innerHeight / 2);
  });
  addEventListener("popstate", () => go(location.href, false));
}

// curtain: the red band and footer wait under the page and are uncovered at the end
const curtain = $("[data-curtain]");
const sizeCurtain = () => { if (motion && curtain) root.style.setProperty("--curtain", curtain.offsetHeight + "px"); };
sizeCurtain();
addEventListener("resize", () => { sizeCurtain(); });

// ---------- first load ----------
initPage();
if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(() => jump(t.getBoundingClientRect().top + scrollY - headH() - 72), 50); }
if (motion && root.classList.contains("intro")) {
  try { sessionStorage.setItem("dk-intro", "1"); } catch {}
  const logo = $(".veil-logo", veil), c = { x: innerWidth / 2, y: innerHeight / 2 };
  veil.classList.add("cover");
  G.set(veil, { clipPath: `circle(${reach(c.x, c.y)}px at ${c.x}px ${c.y}px)` });
  const tl = G.timeline({ onComplete: () => { root.classList.remove("intro"); veil.classList.remove("cover"); G.set(logo, { clearProps: "all" }); enter(); } });
  tl.fromTo(logo, { scale: 0, rotation: -140 }, { scale: 1, rotation: 0, duration: 0.8, ease: "back.out(1.5)" })
    .to(logo, { scale: 0.9, duration: 0.3, ease: "power1.inOut" }, "+=0.25")
    .to(logo, { scale: 0, rotation: 90, duration: 0.45, ease: "power3.in" })
    .to(veil, { clipPath: () => { const p = anchorPoint(); return `circle(0px at ${p.x}px ${p.y}px)`; }, duration: 0.8, ease: "power3.inOut" }, "-=0.25");
  veil.addEventListener("click", () => tl.progress(1), { once: true });
} else enter();
}
