const tiers = {
  Common: ["Basic"],
  Epic: [
    "Bubble",
    "Bucko",
    "Commander",
    "Demo",
    "Exhausted",
    "Fire",
    "Frosty",
    "Honey",
    "Rage",
    "Riley",
    "Shocked",
  ],
  Event: [
    "Bear",
    "Cobalt",
    "Crimson",
    "Digital",
    "Festive",
    "Gummy",
    "Photon",
    "Puppy",
    "Tabby",
    "Vicious",
    "Windy",
  ],
  Legendary: [
    "Baby",
    "Carpenter",
    "Demon",
    "Diamond",
    "Lion",
    "Music",
    "Ninja",
    "Shy",
  ],
  Mythic: ["Buoyant", "Fuzzy", "Precise", "Spicy", "Tadpole", "Vector"],
  Rare: [
    "Bomber",
    "Brave",
    "Bumble",
    "Cool",
    "Hasty",
    "Looker",
    "Rad",
    "Rascal",
    "Stubborn",
  ],
};
const canvas = (w, h) => {
  let c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d", { willReadFrequently: true });
};
const bytes = new TextEncoder(),
  decode = new TextDecoder();
let wasm, refs, faces, combos, bonuses, rewards;
function call(data, w = 0, h = 0) {
  const p = wasm.input(data.length);
  new Uint8Array(wasm.memory.buffer, p, data.length).set(data);
  const out = wasm.run(w, h);
  return JSON.parse(
    decode.decode(new Uint8Array(wasm.memory.buffer, out, wasm.length())),
  );
}
const solve = (state) => call(bytes.encode(JSON.stringify(state)));
async function setup() {
  const read = async (f) => {
    let r = await fetch(f);
    if (!r.ok) throw Error(f);
    return r.json();
  };
  const [module, f, c, b, r] = await Promise.all([
    fetch("core.wasm")
      .then((r) => r.arrayBuffer())
      .then((a) => WebAssembly.instantiate(a)),
    read("faces.json"),
    read("combos.json"),
    read("bonuses.json"),
    read("rewards.json"),
  ]);
  wasm = module.instance.exports;
  faces = f;
  combos = c;
  bonuses = b;
  rewards = r;
  refs = await Promise.all(
    Object.entries(f).map(async ([name, data]) => {
      const img = new Image();
      img.src = "data:image/webp;base64," + data;
      await img.decode();
      const ctx = canvas(48, 48);
      ctx.drawImage(img, 0, 0, 48, 48);
      return {
        name,
        alpha: ctx
          .getImageData(0, 0, 48, 48)
          .data.filter((_, i) => i % 4 === 3),
      };
    }),
  );
}
// Compare foreground shape rather than hive-cell colors. Ignore the level digits
// and the outermost band where overlapping combo and gifted rims appear.
const points = [];
for (let j = -10; j <= 10; j++)
  for (let i = -13; i <= 13; i++) {
    const u = i / 32,
      v = j / 32;
    if (
      (u < -0.29 && Math.abs(v) < 0.21) ||
      Math.abs(u) + Math.abs(v) * 0.72 > 0.485
    )
      continue;
    points.push([u, v]);
  }
// Faces near the bottom of a hive can sit above the fitted cell centre.
const transforms = [];
for (const scale of [0.74, 0.8, 0.86, 0.92])
  for (const dx of [-0.07, -0.035, 0, 0.035, 0.07])
    for (const dy of [-0.095, -0.055, -0.018, 0.018, 0.055]) {
      transforms.push(
        Int16Array.from(points, ([u, v]) => {
          let x = Math.floor(((u - dx) / scale + 0.5) * 48),
            y = Math.floor(((v - dy) / scale + 0.5) * 48);
          return x < 0 || x >= 48 || y < 0 || y >= 48 ? -1 : y * 48 + x;
        }),
      );
    }
function identify(frame, p, x, y, locked) {
  const { width: w, height: h, data } = frame;
  const at = (u, v) =>
    4 *
    (Math.min(h - 1, Math.max(0, Math.round(y + v * p))) * w +
      Math.min(w - 1, Math.max(0, Math.round(x + u * p))));
  // A background match breaks close ties. A conflicting or obscured
  // background never overrides a clear face match.
  const votes = {}, upperVotes = {};
  const lowerRed = [];
  let upperInk = 0, upperRed = 0;
  const mask = Uint8Array.from(points, ([u, v], k) => {
    const i = at(u, v),
      r = data[i],
      g = data[i + 1],
      b = data[i + 2];
    const red = r - g > 83 && r - b > 60 && b > 28;
    const ink =
      Math.max(r, g, b) < 83 ||
      (b > r * 1.45 && b - g > 24) ||
      red;
    if (v < 0 && ink) {
      upperInk++;
      if (red) upperRed++;
    }
    if (v >= 0 && red) lowerRed.push(k);
    if (!ink) {
      const tier =
        b < r * 0.31 && g > r * 0.69 && (r > 190 || g > r * 0.78)
          ? "Epic"
          : b > 150 && g > 155 && r < 135
            ? "Legendary"
            : g > r * 1.13 && g > b * 1.2
              ? "Event"
              : b > g * 1.26 && b > r * 1.09
                ? "Mythic"
                : r > 155 && Math.abs(r - g) < 25 && Math.abs(g - b) < 30
                  ? "Rare"
                  : r > 110 && g < r * 0.76 && b < g * 0.9
                    ? "Common"
                    : "other";
      if (v <= 0) upperVotes[tier] = (upperVotes[tier] || 0) + 1;
      votes[tier] = (votes[tier] || 0) + 1;
    }
    return ink ? 255 : 0;
  });
  // A red beequip can look like a mouth. Only discard lower red pixels
  // when the visible upper face supplies enough mostly non-red features.
  if (upperInk >= 12 && upperRed * 5 < upperInk) {
    for (const k of lowerRed) mask[k] = 0;
  }
  const total = mask.reduce((a, b) => a + b * b, 0);
  // If the item hides too much background, try the upper half alone.
  const tier =
    Object.keys(votes).find((key) => votes[key] > points.length * 0.4) ??
    Object.keys(upperVotes).find((key) => upperVotes[key] > points.length * 0.21);
  let scores = refs
    .map(({ name, alpha }) => {
      let best = 0;
      for (let tr of transforms) {
        let dot = 0,
          n = 0;
        for (let k = 0; k < mask.length; k++) {
          const z = tr[k] < 0 ? 0 : alpha[tr[k]];
          dot += z * mask[k];
          n += z * z;
        }
        best = Math.max(best, (2 * dot) / (n + total + 1));
      }
      return [name, best + (tiers[tier]?.includes(name) ? 0.08 : 0), best];
    })
    .sort((a, b) => b[1] - a[1]);
  // Yellow trim must be separate from the normal gold frame and the face.
  const vertices = [
    [0.69, 0],
    [0.345, 0.5],
    [-0.345, 0.5],
    [-0.69, 0],
    [-0.345, -0.5],
    [0.345, -0.5],
  ];
  let hits = 0,
    partial = 0,
    strongestSide = 0;
  const yellow = (i) =>
    data[i] > 183 &&
    data[i + 1] > data[i] * 0.952 &&
    data[i + 2] < data[i] * 0.29;
  for (let side = 0; side < 6; side++) {
    let count = 0;
    for (let j = 2; j <= 10; j++) {
      const v = vertices[side],
        u = vertices[(side + 1) % 6],
        a = v[0] + ((u[0] - v[0]) * j) / 12,
        b = v[1] + ((u[1] - v[1]) * j) / 12;
      let band = 0;
      for (let k = 57; k <= 80; k += 2) {
        const i = at((a * k) / 100, (b * k) / 100);
        band = yellow(i) ? band + 1 : 0;
        if (
          band >= 3 &&
          !yellow(at(a * 0.52, b * 0.52)) &&
          !yellow(at(a * 0.48, b * 0.48))
        ) {
          count++;
          break;
        }
      }
    }
    strongestSide = Math.max(strongestSide, count);
    if (count >= 5) hits++;
    if (count >= 3) partial++;
  }
  const [[name, rank, score], [, second]] = scores;
  // On small hives a narrow inner rim may disappear during resampling.
  // Check the outer glow only when a yellow cell or combo cannot explain it.
  let glow = 0;
  if (!locked && tier && tier !== "Epic" && hits < 3) {
    for (let side = 0; side < 6; side++) {
      const [x0, y0] = vertices[side], [x1, y1] = vertices[(side + 1) % 6];
      for (let j = 0; j < 10; j++) {
        for (const radius of [0.82, 0.87, 0.92]) {
          const i = at(radius * (x0 + (x1 - x0) * j / 10), radius * (y0 + (y1 - y0) * j / 10));
          if (data[i] >= 235 && data[i+1] >= 244 && data[i+2] < 70) glow++;
        }
      }
    }
  }
  // With an obstructed rim, require stronger glow for a shorter yellow band
  // and corroborate the background with the recognised face.
  const rimMatch = tiers[tier]?.includes(name) &&
    ((glow >= 15 && partial >= 1) || (glow >= 20 && strongestSide >= 2));
  const gifted = hits >= 3 || (glow >= 17 && partial >= 1) || Boolean(rimMatch);
  const uncertain =
    score < 0.62 ||
    rank - second < 0.075 ||
    (partial >= 2 && !gifted) ||
    p < 40;
  return {
    name,
    score,
    margin: rank - second,
    gifted,
    hits,
    locked,
    uncertain,
    mutation: "",
    x,
    y,
  };
}
function detect(frame) {
  const g = call(frame.data, frame.width, frame.height);
  if (!g || g.cells.length < 3)
    throw Error(
      "Couldn't find the hive. Try a clear screenshot with all five columns and level numbers visible.",
    );
  const board = Array(50).fill(null);
  for (let [pos, x, y, locked] of g.cells)
    board[pos] = identify(frame, g.pitch, x, y, locked);
  return { board, pitch: g.pitch };
}
const loaded = setup();
