{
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

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const slug = s => s.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const money = n => "$" + n;

function fmt(min) {
  min = min % 1440;
  const h = Math.floor(min / 60), m = min % 60;
  const ap = h < 12 ? "am" : "pm";
  const h12 = h % 12 || 12;
  return m ? `${h12}:${String(m).padStart(2, "0")} ${ap}` : `${h12} ${ap}`;
}
const span = d => d[1] == null ? "Closed" : `${fmt(d[1])} to ${fmt(d[2])}`;

function nowInTrinidad() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Port_of_Spain", weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  const get = t => parts.find(p => p.type === t).value;
  const day = HOURS.findIndex(d => d[0] === get("weekday"));
  return { day, min: (+get("hour") % 24) * 60 + +get("minute") };
}

function status() {
  const { day, min } = nowInTrinidad();
  const today = HOURS[day], yday = HOURS[(day + 6) % 7];
  if (yday[2] > 1440 && min < yday[2] - 1440) return { open: true, text: `till ${fmt(yday[2])}` };
  if (today[1] != null && min >= today[1] && min < today[2]) return { open: true, text: `till ${fmt(today[2])}` };
  if (today[1] != null && min < today[1]) return { open: false, text: `Opens ${fmt(today[1])} today` };
  for (let i = 1; i <= 7; i++) {
    const d = HOURS[(day + i) % 7];
    if (d[1] != null) return { open: false, text: `Opens ${i === 1 ? "tomorrow" : d[0]} ${fmt(d[1])}` };
  }
  return { open: false, text: "" };
}

function paintStatus() {
  const s = status();
  for (const el of document.querySelectorAll("[data-status]")) {
    el.querySelector(".state").textContent = s.open ? "Open now" : "Closed now";
    el.querySelector(".when").textContent = s.text;
    el.setAttribute("aria-label", (s.open ? "Open now, " : "Closed now. ") + s.text);
  }
}

function paintHours() {
  const { day } = nowInTrinidad();
  const order = [1, 2, 3, 4, 5, 6, 0];
  for (const t of document.querySelectorAll("[data-hours]")) {
    t.innerHTML = "<tbody>" + order.map(i => `<tr${i === day ? ' class="today"' : ""}><td>${HOURS[i][0]}</td><td>${span(HOURS[i])}</td></tr>`).join("") + "</tbody>";
  }
}

function paintPlates() {
  const host = document.querySelector("[data-plates]");
  if (!host) return;
  const picks = [];
  for (const c of MENU) for (const it of c.items) if (it[3]) picks.push(it);
  host.innerHTML = picks.map(it => `<a class="plate" href="menu.html#${slug(it[0])}">
      <figure><img src="img/${it[3]}" alt="${esc(it[0])} at Decky's" loading="lazy"></figure>
      <div class="row"><h3>${esc(it[0])}</h3><span class="price">${money(it[1])}</span></div>
    </a>`).join("");
}

function paintMenu() {
  const host = document.querySelector("[data-menu]");
  if (!host) return;
  const cats = document.querySelector("[data-cats]");
  cats.innerHTML = MENU.map(c => `<a href="#${c.id}">${esc(c.name)}</a>`).join("");
  const input = document.querySelector("[data-search]");
  const draw = () => {
    const q = (input.value || "").trim().toLowerCase();
    let shown = 0;
    host.innerHTML = MENU.map(c => {
      const list = c.items.filter(it => !q || (it[0] + " " + it[2]).toLowerCase().includes(q));
      shown += list.length;
      if (!list.length) return "";
      return `<section class="cat" id="${c.id}">
        <div class="cat-head"><h2>${esc(c.name)}</h2><p>${esc(c.plain)}</p></div>
        <ul class="items">${list.map(it => `<li class="item${it[3] ? " has-img" : ""}" id="${slug(it[0])}">
          ${it[3] ? `<img src="img/${it[3]}" alt="" loading="lazy">` : ""}
          <h3>${esc(it[0])}</h3><span class="price">${money(it[1])}</span>
          ${it[2] ? `<p>${esc(it[2])}</p>` : ""}
        </li>`).join("")}</ul></section>`;
    }).join("");
    if (!shown) host.innerHTML = `<p class="empty">Nothing on the menu matches “${esc(q)}”. Try “wings”, “shrimp” or “cake”.</p>`;
  };
  input.addEventListener("input", draw);
  draw();
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

paintStatus();
paintHours();
paintPlates();
paintMenu();
const tick = setInterval(paintStatus, 60000);
}
