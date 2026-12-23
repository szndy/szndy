// The last year of contributions as a level that pixel Zendy walks through.
// One column of cubes per week: the taller the column, the busier the week. The cubes ahead break apart
// and are back together just in time to be stepped on. Phones get their own, with fewer weeks and larger letters.
//
//   GITHUB_TOKEN=… node studio/level.mjs [login]      reads the public contribution calendar
//   node studio/level.mjs --data days.json            { "2026-12-23": 4, … } instead, to try it out
import { readFileSync, writeFileSync } from "node:fs";

const here = (p) => new URL(p, import.meta.url);
const args = process.argv.slice(2);
const DAY = 864e5;

async function calendar(login) {
  const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`;
  const r = await fetch(process.env.GITHUB_GRAPHQL_URL ?? "https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, "content-type": "application/json", "user-agent": "profile-level" },
    body: JSON.stringify({ query, variables: { login } }),
  });
  const { data, errors } = await r.json();
  if (!r.ok || errors) throw new Error(`GitHub said ${r.status}: ${JSON.stringify(errors)}`);
  return data.user.contributionsCollection.contributionCalendar.weeks.map((w) => ({ from: w.contributionDays[0].date, count: w.contributionDays.reduce((n, d) => n + d.contributionCount, 0) }));
}

/** The same weeks from a plain list of days. */
function fromDays(days) {
  const last = Date.parse(Object.keys(days).sort().at(-1) ?? new Date().toISOString().slice(0, 10)), sunday = last - new Date(last).getUTCDay() * DAY;
  return Array.from({ length: 53 }, (_, i) => {
    const start = sunday - (52 - i) * 7 * DAY, date = (t) => new Date(t).toISOString().slice(0, 10);
    return { from: date(start), count: Array.from({ length: 7 }, (_, d) => days[date(start + d * DAY)] ?? 0).reduce((a, b) => a + b, 0) };
  });
}

const n = (v) => +v.toFixed(1), n3 = (v) => +v.toFixed(3);
const noise = (k) => { const s = Math.sin(k * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ── the figures ──────────────────────────────────────────────────────────────────────────────────────────────
const ZENDY = ["....KKKKKKKK....", "..KKHHhhHHHHKK..", ".KHHhhhHHHHHHHK.", ".KHHhHHHHHHHHHK.", "KHHHHHHHHHHHHHHK", "KHHHSHHSSHHSHHHK", "KHHSSSSSSSSSSHHK", "KHHGGGGSSGGGGHHK", ".KHSSSSSSSSSsHK.", "KHK.SSSMMSSs.KHK", ".K.KKWWWWWWKK.K.", "..KSWWWWWWWwSK..", "..KSWWWWWWWwSK..", "..KKWWWWWWWwKK..", "...KJJJJJJJjK...", "...KJJJKKJJjK...", "...KJJK..KJjK...", "...KBBK..KBBK..."];
const CAT = [".........K...K.", "........KWK.KWK", "KK......KWWKWWK", "KWK.....KWWWWWK", "KWK.....KWKWKWK", ".KWKKKKKKWWPWWK", ".KWWWWWWWVVVVVK", "..KWWWWWWWWYWK.", "..KWWWWWWWWWWK.", "..KWwKKKKKKWwK.", "..KKK......KKK."];
const PAL = { K: "#15171C", H: "#2B2E38", h: "#4D5262", S: "#F4C29E", s: "#D99A72", G: "#15171C", W: "#FFFFFF", w: "#C9D1DC", J: "#2C3A6B", j: "#212C55", B: "#3A3D46", M: "#B5483F", P: "#E8798F", V: "#7C04FC", Y: "#F0C808" };
/** One path per colour: a run of equal pixels is one stroke. */
function pixels(rows, y0 = 0, y1 = rows.length, x0 = 0, x1 = rows[0].length) {
  const paths = {};
  for (let y = y0; y < y1; y++)
    for (let c = x0; c < x1; ) {
      const ch = rows[y][c];
      let run = 1;
      while (c + run < x1 && rows[y][c + run] === ch) run++;
      if (ch !== ".") paths[PAL[ch]] = `${paths[PAL[ch]] ?? ""}M${c} ${y}h${run}v1h-${run}z`;
      c += run;
    }
  return Object.entries(paths).map(([fill, d]) => `<path fill="${fill}" d="${d}"/>`).join("");
}
// A pale outline keeps the dark hair readable on a dark page.
const halo = (rows, color) => `<g fill="${color}">${rows.map((r, y) => { const a = r.search(/[^.]/), b = r.length - [...r].reverse().join("").search(/[^.]/); return `<path d="M${a - 0.5} ${y - 0.5}h${b - a + 1}v2h-${b - a + 1}z"/>`; }).join("")}</g>`;

const THEMES = {
  light: { ink: "#1d1d1f", dim: "#5f5f66", plate: "#e4e5ec", rim: "#7C04FC", halo: "none", a: ["#d9c2ff", "#eadcff", "#bf9cf7"], b: ["#b07cff", "#c9a4ff", "#935ce6"], c: ["#8c33fd", "#a964ff", "#6f14dc"], d: ["#6200c9", "#8126ea", "#4a009c"] },
  dark: { ink: "#f5f5f7", dim: "#a1a1a6", plate: "#c9cbd6", rim: "#8f2dff", halo: "#8b90a3", a: ["#43257a", "#583596", "#321a5e"], b: ["#6426bd", "#7d3fdb", "#4c1a94"], c: ["#8a2bff", "#a65cff", "#6b12d6"], d: ["#b98aff", "#d3b3ff", "#9660ea"] },
};

// Host Grotesk as plain shapes: a picture inside a page cannot count on a font being there.
const { unitsPerEm, glyphs } = JSON.parse(readFileSync(here("letters.json"), "utf8"));
function words(text, px, py, size, fill, end = false) {
  const k = size / unitsPerEm, tight = -0.02 * unitsPerEm;
  const wide = [...text].reduce((w, ch) => w + glyphs[ch][0] + tight, 0);
  let at = 0, shapes = "";
  for (const ch of text) { if (glyphs[ch][1]) shapes += `<path transform="translate(${Math.round(at)})" d="${glyphs[ch][1]}"/>`; at += glyphs[ch][0] + tight; }
  return `<g fill="${fill}" transform="translate(${n(px - (end ? wide * k : 0))} ${n(py)}) scale(${+k.toFixed(4)} ${-k.toFixed(4)})">${shapes}</g>`;
}

const year = args[0] === "--data" ? fromDays(JSON.parse(readFileSync(args[1], "utf8"))) : await calendar(args[0] ?? process.env.GITHUB_REPOSITORY_OWNER);

// ── the ground ───────────────────────────────────────────────────────────────────────────────────────────────
// The level opens on the first week with something in it, so a young account does not start with an empty road.
const opens = year.findIndex((w) => w.count);

// Two pictures: the whole year, and a phone-sized one.
draw("level", year.slice(Math.max(0, Math.min(opens < 0 ? 0 : opens - 1, year.length - 41))), 846, "in the last year");
draw("level-phone", year.slice(-17), 358, "in 17 weeks");

function draw(file, weeks, WIDE, when) {
  const STEP = Math.min(26, Math.floor((WIDE - 15) / weeks.length)), U = STEP - 1, TALLEST = Math.floor(150 / STEP);
  // The road reaches from edge to edge, so it lines up with the text around it.
  const LEFT = 8, H = 272, FLOOR = 220, W = Math.max(weeks.length * STEP + 15, WIDE - 40);
  const total = weeks.reduce((n, w) => n + w.count, 0), most = Math.max(1, ...weeks.map((w) => w.count));
  const best = weeks.findLastIndex((w) => w.count === most && total > 0);
  // A square root, so one huge week does not flatten all the others.
  const tall = weeks.map((w) => (w.count ? Math.max(1, Math.round(Math.sqrt(w.count / most) * TALLEST)) : 0));
  const BIG = U / 14;
  const x = (i) => LEFT + i * STEP + U / 2;
  const top = (i) => FLOOR - tall[i] * STEP;

  // ── the walk: a list of moments [seconds, x, y] ──────────────────────────────────────────────────────────────
  const path = [[0, -40, FLOOR]];
  let t = 0;
  const to = (dt, px, py) => path.push([(t += dt), px, py]);
  to(0.55, x(0) - STEP, FLOOR);
  const stand = [];
  for (let i = 0; i < weeks.length; i++) {
    const a = i ? top(i - 1) : FLOOR, b = top(i), x0 = x(i) - STEP;
    if (a === b) to(0.1 + STEP * 0.005, x(i), b);
    else {
      // Up first, then across: feet have to clear the corner of the next column.
      const peak = Math.min(a, b) - 13, up = 0.1 + (a - peak) * 0.0013, down = 0.09 + (b - peak) * 0.0011;
      for (let k = 1; k <= 4; k++) { const s = k / 4; to(up / 4, x0 + STEP * 0.42 * s * s, a + (peak - a) * (1 - (1 - s) ** 2)); }
      for (let k = 1; k <= 4; k++) { const s = k / 4; to(down / 4, x0 + STEP * (0.42 + 0.58 * Math.sqrt(s)), peak + (b - peak) * s * s); }
      to(0.05, x(i), b);
    }
    stand.push(t);
  }
  to(0.17, x(weeks.length - 1) + STEP, FLOOR);
  to(0.6, W + 50, FLOOR);
  const LOOP = t + 0.9;
  // The picture opens in the middle of the walk, so there is somebody on the road from the first moment.
  const OPEN = stand[Math.floor(weeks.length * 0.45)];

  const pc = (s) => +((s / LOOP) * 100).toFixed(2);
  const walk = path.map(([s, px, py]) => `${pc(s)}%{transform:translate(${n(px)}px,${n(py)}px)}`).join("") + `100%{transform:translate(${W + 50}px,${FLOOR}px)}`;

  // ── the cubes ────────────────────────────────────────────────────────────────────────────────────────────────
  const shade = (i) => "abcd"[Math.min(3, Math.floor(((tall[i] - 1) / TALLEST) * 4))];
  let cubes = "";
  weeks.forEach((w, i) => {
    if (!tall[i]) return;
    let column = "";
    for (let j = 0; j < tall[i]; j++) {
      const k = i * 13 + j, far = 20 + noise(k) * 46;
      column += `<g transform="translate(${n(LEFT + i * STEP)} ${FLOOR - (j + 1) * STEP + 1})"><use href="#${shade(i)}" style="--x:${Math.round((noise(k + 0.3) - 0.35) * 70)}px;--y:${-Math.round(far)}px;--r:${Math.round((noise(k + 0.7) - 0.5) * 260)}deg;animation-delay:${n(stand[i] - LOOP - OPEN - 0.42 + j * 0.02 - noise(k) * 0.2)}s"/></g>`;
    }
    cubes += `<g>${column}</g>`;
  });

  const months = [];
  let was = -1, lastX = -99;
  weeks.forEach((w, i) => {
    const m = +w.from.slice(5, 7) - 1;
    if (m !== was && (was !== -1 || +w.from.slice(8) <= 7) && x(i) - lastX > 40 && i < weeks.length - 1) { months.push([MONTH[m], LEFT + i * STEP]); lastX = x(i); }
    was = m;
  });

  for (const [name, c] of Object.entries(THEMES)) {
    const cube = (id) => `<g id="${id}" transform="scale(${n3(BIG)})"><rect width="14" height="14" rx="1.5" fill="${c[id][0]}"/><path d="M1.5 0h11a1.5 1.5 0 0 1 1.5 1.5v1.5h-14v-1.5a1.5 1.5 0 0 1 1.5-1.5z" fill="${c[id][1]}"/><path d="M11.5 3h2.5v9.5a1.5 1.5 0 0 1-1.5 1.5h-1z" fill="${c[id][2]}"/></g>`;
    const flag = best < 0 ? "" : (() => {
      const fx = x(best), fy = top(best), right = fx < W - 176;
      return `<g class="flag" style="--x:0px;--y:-26px;--r:0deg;animation-delay:${n(stand[best] - LOOP - OPEN - 0.3)}s"><path d="M${n(fx)} ${fy}v-34" stroke="${c.ink}" stroke-width="2"/><path d="M${n(fx + 1)} ${fy - 34}h16v4h-4v4h4v4h-16z" fill="#F0C808" transform="${right ? "" : `translate(${n(2 * fx)} 0) scale(-1 1)`}"/>${words(`Best week: ${most.toLocaleString("en-US")}`, fx + (right ? 24 : -24), fy - 21, 17, c.ink, !right)}</g>`;
    })();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${total.toLocaleString("en-US")} ${total === 1 ? "contribution" : "contributions"} ${when}, one column of cubes per week">
<style>
use,.flag{transform-origin:${U / 2}px ${U / 2}px;animation:cube ${n(LOOP)}s linear infinite}
@keyframes cube{0%,82%{transform:none;opacity:1;animation-timing-function:cubic-bezier(.5,0,.9,.5)}87%,94%{transform:translate(var(--x),var(--y)) rotate(var(--r)) scale(.35);opacity:0;animation-timing-function:cubic-bezier(.16,1,.3,1)}100%{transform:none;opacity:1}}
.flag{transform-origin:${n(x(best < 0 ? 0 : best))}px ${top(best < 0 ? 0 : best)}px}
.walk{animation:walk ${n(LOOP)}s linear -${n(OPEN)}s infinite;transform:translate(${n(x(weeks.length - 1))}px,${top(weeks.length - 1)}px)}
@keyframes walk{${walk}}
.cat{animation-delay:-${n(OPEN - 0.62)}s}
.leg{animation:leg .26s steps(1) infinite}.leg+.leg{animation-delay:-.13s}
@keyframes leg{50%{transform:translateY(-1.4px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.cat{display:none}}
</style>
<defs>${["a", "b", "c", "d"].map(cube).join("")}</defs>
${total ? words(`${total.toLocaleString("en-US")} ${total === 1 ? "contribution" : "contributions"} ${when}`, 0, 24, WIDE < 500 ? 22 : 27, c.ink) : ""}
<g>${cubes}</g>
<rect x="${n(LEFT - 8)}" y="${FLOOR}" width="${n(weeks.length * STEP + 15)}" height="8" rx="3" fill="${c.plate}"/><rect x="${n(LEFT - 4)}" y="${FLOOR + 8}" width="${n(weeks.length * STEP + 7)}" height="3" rx="1.5" fill="${c.rim}"/>
${flag}
${months.map(([m, at]) => words(m, at, 254, 17, c.dim)).join("")}
<g class="walk cat"><g transform="translate(-13,-19) scale(1.75)">${pixels(CAT)}</g></g>
<g class="walk"><g transform="translate(-16,-36) scale(2)">${c.halo === "none" ? "" : halo(ZENDY.slice(0, 15), c.halo)}<g class="leg">${pixels(ZENDY, 15, 18, 0, 8)}</g><g class="leg">${pixels(ZENDY, 15, 18, 8, 16)}</g>${pixels(ZENDY, 0, 15)}</g></g>
</svg>
`;
    writeFileSync(here(`../assets/${file}-${name}.svg`), svg);
    console.log(file, name, `${Math.round(svg.length / 1024)} KB`, `${total} contributions`, `${n(LOOP)}s`);
  }
}
