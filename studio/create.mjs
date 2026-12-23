// CTRL + CREATE: every visitor who presses the key in the README places the next cubes of a sculpture.
//
//   node studio/create.mjs draw      draws assets/create.png from studio/create.json
//   node studio/create.mjs place     reads the open "CTRL + CREATE" issues, places cubes, draws, updates the README
//   node studio/create.mjs reply     thanks everybody and closes their issues (after the push)
//
// No dependencies. Of a visitor, only the username reaches the page. To take a name off it, add it to "hidden" in
// studio/create.json and run the workflow by hand.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const TITLE = "CTRL + CREATE";
const at = (p) => new URL(p, import.meta.url);
const read = (p) => JSON.parse(readFileSync(at(p), "utf8"));
const PIECES = readdirSync(at("cubes/")).filter((f) => f.endsWith(".json")).sort().map((f) => read(`cubes/${f}`));
const piece = (state) => PIECES[state.piece % PIECES.length];
const next = (state) => PIECES[(state.piece + 1) % PIECES.length];
const REPLIES = `${process.env.RUNNER_TEMP ?? "/tmp"}/create-replies.json`;

// ── drawing ──────────────────────────────────────────────────────────────────────────────────────────────────
const W = 760, H = 620, SS = 2, TURN = -0.42, PITCH = 0.3, VIOLET = [124, 4, 252], GHOST = [139, 141, 160];

function cubesOf(p) {
  const b = Buffer.from(p.cubes, "base64"), rgb = p.colors.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  return Array.from({ length: b.length / 5 }, (_, i) => ({ x: b.readInt8(i * 5) + 0.5, y: b.readInt8(i * 5 + 1) + 0.5, z: b.readInt8(i * 5 + 2) + 0.5, rgb: rgb[b[i * 5 + 3]], open: b[i * 5 + 4] / 255 }));
}

/** `placed` cubes are solid, the newest of them (from `fresh` on) are violet, the rest are dots of what is still to come. */
function draw(p, placed, fresh) {
  const cubes = cubesOf(p), w = W * SS, h = H * SS;
  const color = new Float32Array(w * h * 4), depth = new Float32Array(w * h).fill(-1e9);
  const cy = Math.cos(TURN), sy = Math.sin(TURN), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
  // Turn around the vertical axis, then look down a little. Result: right, up, towards the eye.
  const view = (x, y, z) => { const a = x * cy + z * sy, b = -x * sy + z * cy; return [a, y * cp - b * sp, y * sp + b * cp]; };
  const seen = cubes.map((c) => view(c.x, c.y, c.z));
  const lim = (k, f) => f(...seen.map((v) => v[k]));
  const [x0, x1, y0, y1] = [lim(0, Math.min), lim(0, Math.max), lim(1, Math.min), lim(1, Math.max)];
  const k = Math.min((w * 0.94) / (x1 - x0 + 2), (h * 0.95) / (y1 - y0 + 2)), ox = w / 2 - ((x0 + x1) / 2) * k, oy = h / 2 + ((y0 + y1) / 2) * k;

  const FACES = [[0, 1, 0], [0, 0, 1], [TURN < 0 ? 1 : -1, 0, 0]].map((n) => {
    const v = view(...n), key = Math.max(0, (-0.35 * v[0] + 0.75 * v[1] + 0.55 * v[2]) / 0.994);
    const [u, t] = n[1] ? [[1, 0, 0], [0, 0, 1]] : n[2] ? [[1, 0, 0], [0, 1, 0]] : [[0, 0, 1], [0, 1, 0]];
    return { v, u: view(...u), t: view(...t), light: key * 0.46 + (v[1] * 0.5 + 0.5) * 0.3 + 0.5 };
  });
  const face = (f, c, size, paint) => {
    const s = size * k, mx = ox + (c[0] + f.v[0] * size * 0.5) * k, my = oy - (c[1] + f.v[1] * size * 0.5) * k, z = c[2] + f.v[2] * size * 0.5;
    const ax = f.u[0] * s, ay = -f.u[1] * s, bx = f.t[0] * s, by = -f.t[1] * s, det = ax * by - ay * bx;
    if (Math.abs(det) < 1e-6) return;
    const rx = (Math.abs(ax) + Math.abs(bx)) / 2, ry = (Math.abs(ay) + Math.abs(by)) / 2;
    for (let j = Math.max(0, Math.floor(my - ry)); j <= Math.min(h - 1, my + ry); j++)
      for (let i = Math.max(0, Math.floor(mx - rx)); i <= Math.min(w - 1, mx + rx); i++) {
        const dx = i + 0.5 - mx, dy = j + 0.5 - my, u = (dx * by - dy * bx) / det, t = (dy * ax - dx * ay) / det;
        if (u < -0.501 || u > 0.501 || t < -0.501 || t > 0.501) continue;
        const zz = z + u * f.u[2] * size + t * f.t[2] * size;
        paint(j * w + i, zz, Math.max(Math.abs(u), Math.abs(t)), f.light);
      }
  };

  cubes.forEach((c, n) => {
    if (n >= placed) return;
    const base = n >= fresh ? VIOLET : c.rgb, ao = Math.sqrt(0.3 + 0.7 * c.open);
    for (const f of FACES)
      face(f, seen[n], 1, (o, z, edge, light) => {
        if (z <= depth[o]) return;
        depth[o] = z;
        const l = light * ao * (edge > 0.44 ? 0.8 : edge > 0.36 ? 1.07 : 1);
        for (let q = 0; q < 3; q++) color[o * 4 + q] = Math.min(255, base[q] * l + 7);
        color[o * 4 + 3] = 1;
      });
  });
  // What is still to come: only the side that would be seen, as small dots.
  const skin = new Float32Array(w * h).fill(-1e9);
  cubes.forEach((_, n) => n >= placed && FACES.forEach((f) => face(f, seen[n], 1, (o, z) => { if (z > skin[o]) skin[o] = z; })));
  cubes.forEach((_, n) => n >= placed && FACES.forEach((f) => face(f, seen[n], 0.4, (o, z, _e, light) => {
    if (z + 0.7 < skin[o] || z <= depth[o] || color[o * 4 + 3] === 1) return;
    for (let q = 0; q < 3; q++) color[o * 4 + q] = GHOST[q] * light;
    color[o * 4 + 3] = 0.8;
  })));

  const rows = Buffer.alloc(H * (W * 4 + 1));
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let v = 0; v < SS; v++) for (let u = 0; u < SS; u++) { const o = ((j * SS + v) * w + i * SS + u) * 4, q = color[o + 3]; r += color[o] * q; g += color[o + 1] * q; b += color[o + 2] * q; a += q; }
      if (a) rows.set([r / a, g / a, b / a, (a / SS / SS) * 255].map(Math.round), j * (W * 4 + 1) + 1 + i * 4);
    }
  return png(rows);
}

const CRC = Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function png(rows) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE((body.reduce((c, v) => CRC[(c ^ v) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0, body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(W, 0);
  head.writeUInt32BE(H, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/** How many cubes stand after so many presses. A finished sculpture stays up until somebody starts the next one. */
const upTo = (p, presses) => Math.round((Buffer.from(p.cubes, "base64").length / 5) * Math.min(1, presses / p.presses));

// ── the page ─────────────────────────────────────────────────────────────────────────────────────────────────
function show(state) {
  const p = piece(state), left = p.presses - state.placed;
  writeFileSync(at("../assets/create.png"), draw(p, upTo(p, state.placed), left && state.latest.length ? upTo(p, state.before) : Infinity));
  const names = state.latest.filter((l) => !state.hidden.some((h) => h.toLowerCase() === l.toLowerCase())).slice(0, 5).map((l) => `[@${l}](https://github.com/${l})`).join(", ");
  const now = left ? `Now building: **${p.name}**. ${left} ${left === 1 ? "press" : "presses"} to go.` : `Finished: **${p.name}**. The next press starts **${next(state).name}**.`;
  const file = at("../README.md");
  if (!existsSync(file)) return;
  const page = readFileSync(file, "utf8");
  writeFileSync(file, page.replace(/(<!-- create -->)[\s\S]*?(<!-- \/create -->)/, (_, a, b) => `${a}\n${now}${names ? ` Latest builders: ${names}.` : ""}\n${b}`));
}

// ── visitors ─────────────────────────────────────────────────────────────────────────────────────────────────
async function github(method, path, body) {
  const r = await fetch(`${process.env.GITHUB_API_URL}/repos/${process.env.GITHUB_REPOSITORY}/${path}`, {
    method,
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: "application/vnd.github+json", "user-agent": "ctrl-create" },
    body: body && JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status}`);
  return r.json();
}

/** One visitor presses the key. Returns what to tell them. Builders are kept by id, so a new username is not a new visitor. */
function press(state, { id, login }) {
  if (state.placed >= piece(state).presses) Object.assign(state, { piece: state.piece + 1, placed: 0, before: 0, builders: [] });
  const p = piece(state), from = upTo(p, state.placed) + 1;
  if (state.builders.includes(id)) return `You already have cubes in ${p.name}, @${login}. Come back when the next piece starts.`;
  state.placed++;
  state.total++;
  state.builders.push(id);
  state.latest = [login, ...state.latest.filter((l) => l !== login)].slice(0, 12);
  if (state.placed < p.presses) return `Thank you, @${login}. You placed cubes ${from} to ${upTo(p, state.placed)} of ${p.name}. They are violet until somebody else adds theirs.\n\nSee them on https://github.com/${process.env.GITHUB_REPOSITORY_OWNER ?? "szndy"} in a few minutes.`;
  state.finished.push({ name: p.name, by: login });
  return `You placed the last cubes, @${login}: ${p.name} is finished. It stays up until somebody starts ${next(state).name}.`;
}

/** Every open press, oldest first. Other issues and pull requests are left alone. */
async function presses() {
  const all = [];
  for (let page = 1; page <= 10; page++) {
    const got = await github("GET", `issues?state=open&sort=created&direction=desc&per_page=100&page=${page}`);
    all.push(...got);
    if (got.length < 100) break;
  }
  return all.reverse().filter((i) => !i.pull_request && i.title.trim().toUpperCase() === TITLE && /^[A-Za-z0-9-]{1,39}$/.test(i.user?.login ?? ""));
}

const mode = process.argv[2];
if (mode === "draw") show(read("create.json"));
if (mode === "place") {
  const state = read("create.json"), total = state.total, stood = [state.piece, state.placed];
  // At most 60 a run, which is as fast as GitHub likes to be written to. The daily run takes the rest.
  const replies = (await presses()).slice(0, 60).map((i) => {
    // Counted before, but the answer never got through: answer again, do not count again.
    const had = state.total, text = state.owed[i.number] ?? press(state, i.user);
    if (state.total > had) state.owed[i.number] = text;
    return { number: i.number, text };
  });
  if (state.total > total) {
    // Everybody in this run gets violet cubes, not only the last one.
    state.before = state.piece === stood[0] ? stood[1] : 0;
    state.owed = Object.fromEntries(replies.filter((r) => state.owed[r.number]).map((r) => [r.number, r.text]));
    writeFileSync(at("create.json"), JSON.stringify(state, null, 2) + "\n");
  }
  if (state.total > total || process.env.GITHUB_EVENT_NAME === "workflow_dispatch") show(state);
  writeFileSync(REPLIES, JSON.stringify(replies));
  console.log(`${replies.length} pressed`);
}
if (mode === "reply")
  for (const r of JSON.parse(readFileSync(REPLIES, "utf8"))) {
    // One failed answer must not hold up the others. It stays open and is answered on the next run.
    try {
      await github("POST", `issues/${r.number}/comments`, { body: r.text });
      await github("PATCH", `issues/${r.number}`, { state: "closed", state_reason: "completed" });
    } catch (e) {
      console.log(String(e));
      process.exitCode = 1;
    }
    await new Promise((ok) => setTimeout(ok, +(process.env.PAUSE ?? 1500)));
  }
