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
      const rgba = ctx.getImageData(0, 0, 48, 48).data;
      const alpha = rgba.filter((_, i) => i % 4 === 3);
      // Looker's white eye surrounds blend into its white hive cell.
      const detailAlpha =
        name === "Looker" ? alpha.map((a, i) => a * (1 - rgba[i * 4] / 255)) : alpha;
      // Cache the resampled templates once, independent of screenshots.
      const detailTemplates = detailTransforms.map((tr) => {
        const pixels = Uint8Array.from(tr, (i) => (i < 0 ? 0 : detailAlpha[i]));
        const norm = pixels.reduce((sum, z) => sum + z * z, 0);
        return { pixels, norm };
      });
      return { name, alpha, detailTemplates };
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
// A second search keeps more vertical facial detail and avoids more of the
// level number. The broader range handles imperfect cell centres and scale.
const detailPoints = [];
for (let j = -11; j <= 11; j++)
  for (let i = -13; i <= 13; i++) {
    const u = i / 32, v = j / 32;
    if (
      (u < -0.24 && Math.abs(v) < 0.21) ||
      Math.abs(u) + Math.abs(v) * 0.72 > 0.485
    )
      continue;
    detailPoints.push([u, v]);
  }
const detailTransforms = [];
for (const scale of [0.68, 0.76, 0.84, 0.92, 1.0])
  for (const dx of [-0.09, -0.045, 0, 0.045, 0.09])
    for (const dy of [-0.14, -0.10, -0.06, -0.02, 0.02, 0.06, 0.10]) {
      detailTransforms.push(
        Int16Array.from(detailPoints, ([u, v]) => {
          const x = Math.floor(((u - dx) / scale + 0.5) * 48),
            y = Math.floor(((v - dy) / scale + 0.5) * 48);
          return x < 0 || x >= 48 || y < 0 || y >= 48 ? -1 : y * 48 + x;
        }),
      );
    }

// Look for a compact object crossing the lower face and rim. Use horizontal
// runs so a straight combo stripe alone cannot qualify as equipment.
function findBeequip(at, data, tierHint) {
  let red = 0, centerRed = 0, upperRed = 0, trim = 0, outline = 0, tan = 0, blue = 0;
  let brown = 0, green = 0, purple = 0, leftEye = 0, rightEye = 0;
  let left = 10, right = -10, top = 18;
  for (let j = -9; j <= 17; j++) {
    let edges = 0, previousDark = false;
    for (let i = -9; i <= 9; i++) {
      const k = at(i / 32, j / 32);
      const r = data[k], g = data[k + 1], b = data[k + 2];
      const scarlet = r > 105 && r > g * 1.65 && r > b * 1.55 && b > 23 && g < 130;
      if (j < 0) {
        if (scarlet && j <= -3) upperRed++;
        if (j <= -2 && Math.max(r, g, b) < 100) {
          if (i <= -2 && i >= -8) leftEye++;
          if (i >= 2 && i <= 8) rightEye++;
        }
        if (r > 85 && r < 215 && g > r * 0.50 && g < r * 0.79 && b < g * 0.65) brown++;
        if (g > r * 1.13 && g > b * 1.2) green++;
        if (b > g * 1.15 && b > r * 1.09) purple++;
        continue;
      }
      const dark = Math.max(r, g, b) < 110 && Math.max(r, g, b) - Math.min(r, g, b) < 51;
      if (i > -9 && dark !== previousDark) edges++;
      previousDark = dark;
      if (j >= 9 && j <= 16) {
        if (b > r * 1.25 && b > g * 1.08 && b > 90) blue++;
        if (r > 100 && r > g && g > b && g > r * 0.63 && b > r * 0.34) tan++;
        if (dark || (Math.abs(r - g) < 26 && Math.abs(b - g) < 35 && g < 210)) trim++;
      }
      if (scarlet && j <= 14) {
        red++;
        if (Math.abs(i) <= 5 && j <= 10) centerRed++;
        top = Math.min(top, j);
        left = Math.min(left, i);
        right = Math.max(right, i);
      }
    }
    if (j >= 8 && edges >= 2) outline++;
  }
  const brownFace = brown >= 55 && leftEye >= 5 && rightEye >= 5;
  const scarf = brownFace && red >= 20 && centerRed >= 10 && upperRed < 10;
  const coloured = scarf || red >= 8 && upperRed < 8 && top <= 9 &&
    centerRed >= 3 && outline >= 2 && trim >= 6 && right - left <= 17;
  const wooden = tan >= 32 && outline >= 3 && trim >= 12 &&
    (blue >= 2 || tan >= 45) && purple < 35 && red < 8;
  if (!coloured && !wooden) return null;
  // A scarf can dominate a brown cell. Recover the background from above
  // the item, where the eyes and the original cell colour remain visible.
  let tier = tierHint;
  if (brown >= 45) tier = "Common";
  else if (green >= 45) tier = "Event";
  else if (purple >= 35 && tierHint !== "Rare" && tierHint !== "Epic") tier = "Mythic";
  return {
    tier,
    brownFace,
    top: coloured ? Math.max(-1, top - 2) / 32 : 0.16,
    left: coloured ? (left - 3) / 32 : -0.24,
    right: coloured ? (right + 3) / 32 : 0.24,
  };
}

function detailedMatch(at, data, tierHint, item) {
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const votes = {}, upperVotes = {};
  const rgb = detailPoints.map(([u, v]) => {
    const i = at(u, v);
    return [data[i], data[i + 1], data[i + 2]];
  });
  // Normalize contrast against the cell itself to tolerate dark shadows,
  // gifted glow and image compression.
  const brightness = rgb.map((c) => Math.max(...c)).sort((a, b) => a - b);
  const bright = Math.max(1, brightness[Math.floor(rgb.length * 0.75)]);
  const greens = rgb.map((c) => c[1]).sort((a, b) => a - b);
  const green = Math.max(1, greens[Math.floor(rgb.length * 0.8)]);
  const yellowBackground =
    (!tierHint || tierHint === "Epic" || tierHint === "other") &&
    rgb.filter(([r, g, b]) => r > 95 && g > r * 0.70 && g < r * 1.13 && b < r * 0.30)
      .length > rgb.length * 0.35;
  const darkMask = new Float32Array(detailPoints.length),
    blueMask = new Float32Array(detailPoints.length),
    redMask = new Float32Array(detailPoints.length),
    whiteMask = new Float32Array(detailPoints.length),
    bearMask = new Float32Array(detailPoints.length);
  for (let k = 0; k < detailPoints.length; k++) {
    const [r, g, b] = rgb[k], [, v] = detailPoints[k], max = Math.max(r, g, b);
    const dark = clamp((bright * 0.64 - max) / (bright * 0.34));
    // Blue details blended with a yellow background may no longer look blue.
    const blue = Math.max(
      clamp((b - r * 1.22) / 45) * clamp((b - g - 6) / 28),
      yellowBackground
        ? clamp((b - r * 0.34) / (bright * 0.45)) * clamp((max - bright * 0.43) / (bright * 0.28))
        : 0,
    );
    const red = clamp((r - g - 35) / 65) * clamp((r - b - 20) / 60) * clamp((b - 10) / 35);
    const ink = Math.max(dark, blue, red);
    darkMask[k] = dark * 255;
    blueMask[k] = blue * 255;
    redMask[k] = red * 255;
    // Carpenter has bright eye whites on cyan; Bear has a darker green
    // muzzle surround in addition to its black features.
    whiteMask[k] = Math.max(ink, clamp((Math.min(r, g, b) - 155) / 75)) * 255;
    bearMask[k] = Math.max(ink, clamp((green - g) / (green * 0.70)) * clamp((g - b) / 30)) * 255;
    if (ink < 0.4) {
      const tier =
        b < r * 0.31 && g > r * 0.69 && (r > 190 || g > r * 0.78)
          ? "Epic"
          : b > r * 1.37 && g > r * 1.37 && b > g * 0.73 && g > b * 0.73 && Math.min(b, g) > 70
            ? "Legendary"
            : g > r * 1.13 && g > b * 1.2
              ? "Event"
              : b > g * 1.15 && b > r * 1.09
                ? "Mythic"
                : r > 105 && Math.abs(r - g) < 30 && Math.abs(g - b) < 35
                  ? "Rare"
                  : r > 85 && g < r * 0.76 && b < g * 0.9
                    ? "Common"
                    : "other";
      if (v <= 0) upperVotes[tier] = (upperVotes[tier] || 0) + 1;
      votes[tier] = (votes[tier] || 0) + 1;
    }
  }
  const tier = item?.tier ??
    Object.keys(votes).find((key) => votes[key] > detailPoints.length * 0.4) ??
    Object.keys(upperVotes).find((key) => upperVotes[key] > detailPoints.length * 0.21);

  // Choose the predominant pigment in the centre and upper face, where
  // equipment and level labels are less likely to contaminate the sample.
  const pigments = [darkMask, blueMask, redMask];
  const sums = pigments.map((m) =>
    m.reduce((a, b, k) => {
      const [u, v] = detailPoints[k];
      return a + b * (Math.abs(u) < 0.25 && v < 0.06 ? 1 : 0.15);
    }, 0),
  );
  let dominant = sums.indexOf(Math.max(...sums));
  if (sums[1] > 1500 && sums[1] > sums[0] * 0.47 && sums[1] > sums[2] * 1.15)
    dominant = 1;
  const primary = pigments[dominant];
  let upperRed = 0, upperOther = 0, lowerRed = 0;
  for (let k = 0; k < detailPoints.length; k++) {
    if (detailPoints[k][1] < 0) {
      upperRed += redMask[k];
      upperOther += Math.max(darkMask[k], blueMask[k]);
    } else {
      lowerRed += redMask[k];
    }
  }
  // Downweight likely red accessories when the upper face is a different
  // colour. Keep red facial features if they extend into the upper face.
  const obstructed = !!item || upperOther > 1800 && upperRed < upperOther * 0.22 && lowerRed > 1800;
  const weights = detailPoints.map(([u, v], k) => {
    if (item && v >= item.top && u >= item.left && u <= item.right) return 0.04;
    return obstructed && v >= 0 && redMask[k] > 105 ? 0.15 : 1;
  });
  const norms = new Map();
  for (const m of [primary, whiteMask, bearMask])
    norms.set(m, m.reduce((a, b, k) => a + b * b * weights[k], 0));

  const scores = refs.map(({ name, detailTemplates }) => {
    const m =
      name === "Carpenter" && tier === "Legendary" ? whiteMask :
      name === "Bear" && tier === "Event" ? bearMask : primary;
    const total = norms.get(m);
    let best = 0;
    for (const { pixels, norm } of detailTemplates) {
      let dot = 0, n = norm;
      if (obstructed) {
        n = 0;
        for (let k = 0; k < m.length; k++) {
          const z = pixels[k], weight = weights[k];
          dot += z * m[k] * weight;
          n += z * z * weight;
        }
      } else {
        for (let k = 0; k < m.length; k++) dot += pixels[k] * m[k];
      }
      best = Math.max(best, 2 * dot / (n + total + 1));
    }
    return [name, best + (tiers[tier]?.includes(name) ? 0.10 : 0), best];
  }).sort((a, b) => b[1] - a[1]);
  return { scores, tier };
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
  const original = scores;
  const [first, runner] = original;
  const oldMargin = first[1] - runner[1];
  const item = findBeequip(at, data, tier);
  const needsDetail = !!item || first[2] < 0.82 || oldMargin < 0.16;
  const detailed = needsDetail ? detailedMatch(at, data, tier, item) : { scores: original, tier };
  // Basic is the only bee on a brown background. Check both eyes before using that
  // evidence to distinguish a covered mouth from Fire or a similar face.
  if (item?.brownFace && item.tier === "Common") {
    const basic = detailed.scores.find(([name]) => name === "Basic");
    if (basic && basic[2] >= 0.43) {
      basic[1] += 0.18;
      detailed.scores.sort((a, b) => b[1] - a[1]);
    }
  }
  const [candidate, next] = detailed.scores;
  const newMargin = candidate[1] - next[1];
  const agreesWithTier = tiers[detailed.tier]?.includes(candidate[0]);
  const previous = original.find((s) => s[0] === candidate[0]);
  const supported = first[1] - previous[1] < 0.055;
  let changed = false;
  // A second, stronger match can rescue weak guesses. Keep a clear original
  // match, and require colour and shape evidence before changing its label.
  if (candidate[0] === first[0]) {
    if (candidate[2] >= first[2] && newMargin >= oldMargin && agreesWithTier)
      scores = detailed.scores;
  } else if (
    item?.brownFace && candidate[0] === "Basic" && candidate[2] >= 0.43 &&
    newMargin >= 0.04 && (first[2] < 0.76 || oldMargin < 0.12)
  ) {
    scores = detailed.scores;
    changed = true;
  } else if (
    item && agreesWithTier && candidate[2] >= 0.57 && newMargin >= 0.06 &&
    (first[2] < 0.74 || oldMargin < 0.10 || !tiers[detailed.tier].includes(first[0]))
  ) {
    scores = detailed.scores;
    changed = true;
  } else if (
    agreesWithTier && first[2] < 0.80 && oldMargin < 0.16 &&
    ((supported && newMargin >= 0.05 && candidate[2] >= 0.51 && candidate[2] > first[2] - 0.015) ||
      (newMargin >= 0.095 && candidate[2] >= 0.48 && candidate[2] >= first[2] + 0.07) ||
      (first[2] < 0.60 && oldMargin < 0.08 && newMargin >= 0.035 && candidate[2] >= first[2] + 0.12))
  ) {
    scores = detailed.scores;
    changed = true;
  }
  // If the scarf hides nearly all of the lower face, the remaining eyes
  // can match several templates. Offer Basic for review without accepting
  // it automatically when the two face comparisons disagree.
  const coveredMouth = item?.brownFace && item.top <= 0.03 &&
    scores[0][0] !== "Basic" && first[2] < 0.76 && oldMargin < 0.12 &&
    candidate[2] < 0.60;
  if (coveredMouth) {
    const basic = detailed.scores.find(([name]) => name === "Basic");
    if (basic && basic[2] >= 0.30) {
      scores = [basic, ...detailed.scores.filter((entry) => entry !== basic)];
      changed = true;
    }
  }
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
  const rimTier = item?.tier ?? tier;
  if (!locked && rimTier && rimTier !== "Epic" && hits < 3) {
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
  const rimMatch = tiers[item?.tier ?? tier]?.includes(name) &&
    ((glow >= 15 && partial >= 1) || (glow >= 20 && strongestSide >= 2));
  const gifted = hits >= 3 || (glow >= 17 && partial >= 1) || Boolean(rimMatch);
  const uncertain =
    score < 0.62 ||
    (changed && (score < 0.78 || newMargin < 0.13 || first[1] - previous[1] > 0.08)) ||
    // A strong background disagreement can indicate an accessory or a border
    // was mistaken for part of the face. Leave such cases for review.
    (score < 0.85 && tier === detailed.tier && tiers[tier] && !tiers[tier].includes(name)) ||
    rank - second < 0.075 ||
    (partial >= 2 && !gifted) ||
    p < 40;
  return {
    name,
    score,
    margin: Math.max(0, rank - second),
    gifted,
    hits,
    locked,
    uncertain,
    beequip: !!item,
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
  for (let [pos, x, y, locked] of g.cells) {
    const bee = identify(frame, g.pitch, x, y, locked);
    // Optional level recognition must never prevent a successful face detection.
    let level = null;
    try { level = LevelReader.read(frame, g.pitch, x, y); } catch (error) {
      console.warn("Level recognition unavailable for slot", pos, error);
    }
    board[pos] = { ...bee, level };
  }
  return { board, pitch: g.pitch };
}
const loaded = setup();
