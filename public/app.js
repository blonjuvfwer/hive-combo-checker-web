const $ = (id) => document.getElementById(id);
const html = (id, val) => ($(id).innerHTML = val);
const address = (p) => "ABCDE"[Math.floor(p / 10)] + ((p % 10) + 1);
const idMap = {},
  hues = {},
  mutations = new Set();
let state = { board: Array(50).fill(null), release: [], plan: [] },
  result,
  tab = "Available",
  selected,
  original = false,
  screen = "intro",
  editing,
  imageSource,
  pitch,
  working = false,
  libId,
  confirmed = false,
  workspaceMode = "review",
  advisorContext = {ssa:"unknown"},
  recommendations = [],
  advisorOptions = [],
  decisions = [],
  advisorStarted = false,
  levelReviewQueue = [], levelReviewPosition = null;
const effects = {
  "All effects": "",
  Pollen: "pollen",
  "Blue pollen": "blue pollen",
  "Red pollen": "red pollen",
  "White pollen": "white pollen",
  Capacity: "capacity",
  Conversion: "convert rate|conversion",
  Honey: "honey",
  Attack: "attack|damage|impale",
  Critical: "crit",
  Speed: "speed|haste",
  Duration: "duration|lifespan",
  Stacks: "stack",
  Nectar: "nectar",
  Boosts: "boost",
  Bombs: "bomb",
  Lobs: "launch|lob ",
  Balloons: "balloon",
  Blooms: "bloom",
  Bubbles: "bubble",
  Flames: "flame|inferno",
  Marks: "mark",
  "Shooting Stars": "shooting star",
  Inspire: "inspire",
  Triangulate: "triangulate",
  "Ability rate": "ability rate",
};
function feedback(s = "") {
  $("msg").textContent = s;
  $("msg").hidden = !s;
}
function show(id) {
  screen = id;
  for (let name of ["intro", "workspace", "catalog", "utils", "advisor"])
    $(name).hidden = name !== id;
  $("home").classList.toggle("chosen", id === "intro" || id === "workspace" && workspaceMode === "review");
  $("utilsNav").hidden = !confirmed;
  $("utilsNav").classList.toggle("chosen", id === "utils" || id === "advisor" || id === "workspace" && workspaceMode === "combo");
  $("library").classList.toggle("chosen", id === "catalog");
  $("tooltip").hidden = true;
  if (id === "catalog") catalog();
  if(id === "workspace" && result) render();
  if(id === "utils") $("utilsSummary").textContent = count()+" confirmed bees · "+state.board.filter(b=>Number.isInteger(b?.level)).length+" levels recorded";
  if(id === "advisor") renderAdvisor();
}
const count = () => state.board.filter(Boolean).length;
const pending = () => state.board.filter((b) => b?.uncertain).length;
function hue(id) {
  return (
    hues[id] ??
    (hues[id] = Math.round((194 + Object.keys(hues).length * 137.508) % 360))
  );
}
function artist() {
  let a = [
    "Baby",
    "Hasty",
    "Bucko",
    "Bubble",
    "Shy",
    "Frosty",
    "Bomber",
    "Bumble",
    "Diamond",
    "Cool",
    "Rage",
    "Music",
    "Looker",
  ];
  let out = "",
    idx = 0;
  for (let i = -3; i <= 3; i++)
    for (let j = -4; j <= 3; j++) {
      let y = j + (Math.abs(i) % 2) * 0.5;
      let n =
        (Math.abs(i) <= 1 && Math.abs(y) <= 1.5) ||
        (Math.abs(i) === 2 && y === 0)
          ? a[idx++]
          : null;
      out += `<div class="artcell ${n ? "" : "empty"}" style="left:${39 + i * 17.6}%;top:${41.5 - y * 18}%">${n ? '<img alt="" src="data:image/webp;base64,' + faces[n] + '">' : ""}</div>`;
    }
  html("art", out);
}
function choice(id, label, values) {
  html(
    id,
    (label ? `<option value="">${label}</option>` : "") +
      values.map((v) => `<option>${v}</option>`).join(""),
  );
}
function names(c) {
  return c.slots.map((s) => (s[3] ? "★ " : "") + s[2]).join(" · ");
}
function matches(c, q) {
  let str = [
    c.name,
    c.id,
    c.mutation,
    names(c),
    bonuses[c.id],
    rewards[c.id],
    c.slots.some((s) => s[3]) ? "gifted" : "",
  ]
    .join(" ")
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((k) => str.includes(k));
}
function item(c, active, mode, n = "") {
  const info = `<b>${c.name}</b><small>${names(c)}</small>${n}`;
  return `<div class="item ${active ? "on" : ""}" style="--accent:hsl(${hue(c.id)} 65% 45%)"><button type="button" class="pick" data-${mode}="${c.id}">${info}</button><span tabindex="0" class="help" aria-label="Show discovery reward and effects" data-help="${c.id}">?</span></div>`;
}
function catalog() {
  let rows = combos.filter(
    (c) =>
      matches(c, $("query").value) &&
      new RegExp(effects[$("effect").value], "i").test(bonuses[c.id]),
  );
  if (!rows.some((c) => c.id === libId)) libId = rows[0]?.id;
  $("total").textContent = rows.length + " of " + combos.length + " combos";
  html(
    "list",
    rows.map((c) => item(c, c.id === libId, "detail")).join("") ||
      "No matches. Try another effect or reset.",
  );
  let c = idMap[libId];
  if (!c) {
    html("details", "Select a combo to see its layout, reward and effects.");
    return;
  }
  const xy = c.slots.map(([x, y]) => [x, -y - ((x - 1) % 2) * 0.5]);
  let xs = xy.map((a) => a[0]),
    ys = xy.map((a) => a[1]),
    cx = (Math.min(...xs) + Math.max(...xs)) / 2,
    cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  let size = Math.min(
    21,
    92 / (Math.max(...xs) - Math.min(...xs) + 1.4),
    56 / (Math.max(...ys) - Math.min(...ys) + 1.1),
  );
  html(
    "details",
    `<small>${c.id} &nbsp; · &nbsp; ${c.slots.length} bees</small><h2>${c.name}</h2><div class="diagram" style="aspect-ratio:1.65">${c.slots.map((s, i) => `<div class="cell" style="left:${50 + size * (xs[i] - cx)}%;top:${50 + 1.65 * size * (ys[i] - cy)}%;width:${size * 1.24}%;--rim:${s[3] ? "#e6a624" : "#258474"};--fill:${s[3] ? "#fff1bf" : "white"}"><span style="font-size:${size * 0.128}cqw">${s[3] ? "<em>★</em>" : ""}${s[2]}</span></div>`).join("")}</div>${c.slots.some((s) => s[3]) ? "<p>★ Starred bees must be gifted.</p>" : ""}${c.mutation ? "<p>All bees need the " + c.mutation + " mutation.</p>" : ""}<h3>Discovery reward</h3><div class="stat"><strong>${rewards[c.id]}</strong></div><h3>Effects</h3>${bonuses[
      c.id
    ]
      .split(" · ")
      .map((s) => '<div class="stat">' + s + "</div>")
      .join("")}`,
  );
}
function resetAdvisor() {
  recommendations = []; advisorOptions = []; decisions = []; advisorStarted = false;
}
function recompute() {
  resetAdvisor();
  // Guesses are visible for review, but cannot be used as sources or destinations.
  result = solve({
    board: state.board.map((b) =>
      !b || b.uncertain
        ? null
        : {
            name: b.name,
            mutation: b.mutation,
            gifted: b.gifted,
            locked: b.locked,
          },
    ),
    release: state.release,
    plan: state.plan,
  });
  if (result.history.length !== state.plan.length) {
    feedback(
      "Some planned combos no longer fit. Review the updated swap plan before moving bees.",
    );
    state.plan = result.history.map((p) => p.id);
  }
  for (let g of result.groups) hue(g.id);
  render();
}
function instructions(step) {
  return (
    step.swaps
      .map(([a, b]) => address(a) + " ↔ " + address(b))
      .join(" &nbsp; → &nbsp; ") || "Already in position"
  );
}
function render() {
  let todo = pending(),
    ready = result.ready.length;
  $("counts").textContent = [
    count() + " bees",
    state.board.filter((b) => b?.gifted).length + " gifted",
    ready + " available",
    todo + " to review",
  ].join("   ·   ");
  const levelTodo = state.board.filter(needsLevelReview).length;
  $("reviewLevels").hidden = !levelTodo || workspaceMode !== "review";
  $("reviewLevels").textContent = "Review " + levelTodo + " uncertain level" + (levelTodo === 1 ? "" : "s");
  $("review").hidden = !todo;
  $("review").textContent =
    "Review " + todo + " uncertain " + (todo === 1 ? "slot" : "slots");
  $("hint").textContent = todo
    ? "Red slots are excluded until confirmed. Check all gifted stars and combo borders."
    : "Select a bee to edit its original slot. Verify stars, outlines and mutations.";
  const reviewing = workspaceMode === "review";
  $("comboPanel").hidden = reviewing;
  $("confirmPanel").hidden = !reviewing;
  $("bulkLevels").hidden = !reviewing;
  $("confirmHive").disabled = !!todo || !count();
  const known = state.board.filter(b=>b&&!needsLevelReview(b)).length;
  $("reviewStatus").textContent = (count()-todo)+" / "+count()+" bees ready · "+known+" / "+count()+" levels recorded" + (levelTodo ? " / "+levelTodo+" to review" : "");
  if(reviewing) { grid(null); return; }
  const tabs = {
    Available: ready,
    Active: result.groups.length,
    "Check traits": result.traits.length,
    "Swap plan": result.history.length,
  };
  html(
    "tabs",
    Object.keys(tabs)
      .map(
        (t) =>
          `<button class="${t === tab ? "chosen" : ""}" data-tab="${t}">${t} (${tabs[t]})</button>`,
      )
      .join(""),
  );
  $("search").hidden = ["Active", "Swap plan"].includes(tab);
  let options =
    tab === "Available" ? result.ready : result.traits.map((id) => ({ id }));
  options = options.filter((s) => matches(idMap[s.id], $("search").value));
  if (!options.some((o) => o.id === selected)) selected = options[0]?.id;
  let step = options.find((p) => p.id === selected);
  html("actions", "");
  if (tab === "Active") {
    html(
      "results",
      "<p>Uncheck a combo to make its bees reusable. A faint outline marks released cells.</p>" +
        result.groups
          .map(
            (g) =>
              `<div class="item" style="--accent:hsl(${hue(g.id)} 65% 45%)"><label><input type="checkbox" data-release="${g.id}" ${state.release.includes(g.id) ? "" : "checked"}> ${idMap[g.id].name}</label><span class="help" tabindex="0" data-help="${g.id}">?</span><small>${g.cells.map(address).join(" · ")}</small></div>`,
          )
          .join("") +
        (result.groups.length
          ? ""
          : "No complete groups found. Check red slots and individual reservations."),
    );
  } else if (tab === "Swap plan") {
    html(
      "results",
      "<p>Start from the scanned hive. Finish planning before swapping bees in Roblox.</p>" +
        result.history
          .map(
            (p, i) =>
              `<section class="item" style="--accent:hsl(${hue(p.id)} 65% 45%)"><div class="bar"><b>${i + 1}. ${idMap[p.id].name}</b><button data-remove="${i}" aria-label="Remove combo">×</button></div><p>${instructions(p)}</p></section>`,
          )
          .join("") +
        (state.plan.length ? "" : "Add a combo from Available."),
    );
  } else {
    html(
      "results",
      options
        .map((p) =>
          item(
            idMap[p.id],
            selected === p.id,
            "select",
            p.swaps ? `<small>${p.swaps.length} swaps</small>` : "",
          ),
        )
        .join("") ||
        "<p>No matches. Check the search, uncertain slots and reservations.</p>",
    );
    if (step)
      html(
        "actions",
        tab === "Available"
          ? `<b>${idMap[step.id].name}</b><p>${instructions(step)}</p><button class="primary" data-add="${step.id}">Add to plan</button>`
          : `<p>${names(idMap[step.id])}</p>${idMap[step.id].mutation ? "All bees require " + idMap[step.id].mutation : "Confirm gifted stars on the required bees."}`,
      );
  }
  grid(tab === "Available" ? step : null);
}
function grid(preview) {
  const reviewing = workspaceMode === "review",
    base = reviewing || original || tab === "Active",
    cells = state.board.slice(),
    paint = {};
  for (let g of result.groups)
    for (let i of g.cells)
      paint[i] = [hue(g.id), state.release.includes(g.id), g.id];
  if (!base)
    for (let g of [...result.history, ...(preview ? [preview] : [])]) {
      for (let [a, b] of g.swaps) [cells[a], cells[b]] = [cells[b], cells[a]];
      for (let i of g.cells) paint[i] = [hue(g.id), false, g.id];
    }
  $("view").textContent = reviewing ? "Verify your hive" : base
    ? "Original hive"
    : preview
      ? "Combo preview"
      : state.plan.length
        ? "Planned hive"
        : "Your hive";
  $("toggle").hidden = reviewing || tab === "Active" || (!state.plan.length && !preview);
  $("toggle").textContent = original ? "Preview" : "Original";
  const level = (i) => (i % 10) + (Math.floor(i / 10) % 2) * 0.5;
  const top = Math.max(...cells.map((b, i) => (b ? level(i) : 0))),
    h = top + 1.12;
  $("grid").style.aspectRatio = 5.32 / h;
  $("grid").style.maxWidth = Math.min(540, (530 * 5.32) / h) + "px";
  html(
    "grid",
    cells
      .map((b, i) => {
        if (!b) return "";
        let [color, faint, id] = paint[i] || [];
        let style =
          color !== undefined
            ? `--fill:${faint ? "#f3f7f6" : "hsl(" + color + " 72% 88%)"};--rim:hsl(${color} 60% ${faint ? 75 : 43}%);`
            : b.locked
              ? "--fill:#eee4ff;--rim:#9c83c5;"
              : b.gifted
                ? "--fill:#fff4ce;--rim:#eabd4d;"
                : "";
        return `<button class="cell ${b.uncertain ? "warn" : ""} ${reviewing && needsLevelReview(b) ? "level-warn" : ""}" data-slot="${i}" title="${address(i)} · ${b.name || "Unknown"}${id ? " · " + idMap[id].name : ""}" style="${style}left:${50 + ((Math.floor(i / 10) - 2) * 100) / 5.32}%;top:${(100 * (top + 0.56 - level(i))) / h}%"><span><small>${address(i)} · <b class="level-tag">L${needsLevelReview(b) ? "?" : b.level}</b> ${b.gifted ? "<em>★</em>" : ""}${b.locked && (!paint[i] || !faint) ? "◇" : ""}${b.mutation ? "+" : ""}</small><i>${b.name || "Unknown"}${b.uncertain ? "<b> ?</b>" : ""}</i></span></button>`;
      })
      .join(""),
  );
}
function edit(p) {
  editing = p;
  const b = state.board[p];
  $("slot").textContent = "Original slot " + address(p);
  $("bee").value = b.name;
  $("gift").checked = b.gifted;
  $("lock").checked = b.locked;
  $("mutation").value = b.mutation;
  $("beeLevel").value = b.level ?? "";
  html("photo", "");
  if (imageSource && b.x != null) {
    const c = canvas(170, 150);
    c.drawImage(
      imageSource,
      b.x - 0.65 * pitch,
      b.y - 0.57 * pitch,
      pitch * 1.3,
      pitch * 1.14,
      0,
      0,
      170,
      150,
    );
    $("photo").append(c.canvas);
  }
  $("advice").textContent = b.uncertain
    ? "Confirm the face, gifted star and combo outline. This slot is excluded until confirmed."
    : "These changes apply to the current hive only.";
  if (b.giftedUncertain) $("advice").textContent = "Gifted rim may be hidden by a combo border. Verify the star carefully. " + $("advice").textContent;
  if (b.beequip) {
    $("advice").textContent = "A possible beequip covers part of this face. " + $("advice").textContent;
  }
  $("edit").showModal();
}
function newBoard(board, source, d) {
  state = { board, release: [], plan: [] };
  confirmed = false; workspaceMode = "review"; advisorContext = {ssa:"unknown"}; resetAdvisor();
  result = null;
  levelReviewQueue=[]; levelReviewPosition=null;
  imageSource = source;
  pitch = d;
  selected = null;
  tab = "Available";
  original = true;
  $("search").value = "";
  show("workspace");
  recompute();
}
async function scan(file) {
  if (!file || working) return;
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
    return feedback("Choose a PNG, JPEG or WebP screenshot.");
  if (count() && !confirm("Replace this hive and its swap plan?")) return;
  working = true;
  feedback("Reading the hive on this device…");
  let image;
  try {
    await loaded;
    image = await createImageBitmap(file);
    const scale = Math.min(1, 4096 / image.width, 2400 / image.height);
    const ctx = canvas(
      Math.round(image.width * scale),
      Math.round(image.height * scale),
    );
    const { width, height } = ctx.canvas;
    ctx.drawImage(image, 0, 0, width, height);
    await new Promise((resolve) => setTimeout(resolve, 30));
    const found = detect(ctx.getImageData(0, 0, width, height));
    feedback();
    newBoard(found.board, ctx.canvas, found.pitch);
  } catch (e) {
    feedback(
      e.message || "Could not read this image. Try a different screenshot.",
    );
  } finally {
    image?.close();
    working = false;
    $("file").value = "";
  }
}
function size() {
  $("number").value = count() || 25;
  $("resize").showModal();
}
$("sizing").onsubmit = (e) => {
  e.preventDefault();
  const n = +$("number").value;
  let next = Array(50).fill(null);
  for (let i = 0; i < n; i++) {
    let p = 10 * (i % 5) + Math.floor(i / 5);
    next[p] = state.board[p] || {
      name: "",
      level: null,
      uncertain: true,
      gifted: false,
      mutation: "",
      locked: false,
    };
  }
  if (
    state.plan.length &&
    !confirm("Changing the hive size clears the plan. Continue?")
  )
    return;
  $("resize").close();
  feedback();
  newBoard(next, imageSource, pitch);
};
$("editor").onsubmit = (e) => {
  e.preventDefault();
  if (!$("bee").value) {
    $("advice").textContent = "Select a bee name to confirm.";
    return;
  }
  Object.assign(state.board[editing], {
    name: $("bee").value,
    gifted: $("gift").checked,
    locked: $("lock").checked,
    mutation: $("mutation").value,
    level: $("beeLevel").value ? Number($("beeLevel").value) : null,
    levelUncertain: !$("beeLevel").value,
    levelCandidate: null,
    giftedUncertain: false,
    uncertain: false,
  });
  $("edit").close();
  feedback();
  recompute();
};
$("toggle").onclick = () => {
  original = !original;
  render();
};
$("review").onclick = () => edit(state.board.findIndex((b) => b?.uncertain));
$("manual").onclick = $("size").onclick = size;
function openReview() {
  workspaceMode="review"; original=true; show(count()?"workspace":"intro");
}
$("home").onclick = openReview;
$("editHive").onclick = openReview;
$("utilsNav").onclick = $("backUtils").onclick = () => show(confirmed?"utils":"intro");
$("confirmHive").onclick = () => {
  if(pending()||!count())return;
  confirmed=true; feedback(); show("utils");
};
$("openCombos").onclick = () => {workspaceMode="combo"; show("workspace");};
$("openAdvisor").onclick = () => show("advisor");
function needsLevelReview(b) {
  return !!b && (!Number.isInteger(b.level) || b.levelUncertain === true);
}
function nextLevelReview() {
  const p = levelReviewQueue.shift();
  if(p == null) {
    levelReviewPosition = null;
    if($("levelReviewDialog").open) $("levelReviewDialog").close();
    const remaining=state.board.filter(needsLevelReview).length;
    feedback(remaining ? remaining+" level"+(remaining===1?" remains":"s remain")+" to review." : "All bee levels reviewed.");
    render(); return;
  }
  levelReviewPosition=p;
  const b=state.board[p], remaining=state.board.filter(needsLevelReview).length;
  $("levelReviewTitle").textContent="Level: "+address(p)+(b.name?" ("+b.name+")":"");
  $("levelReviewStatus").textContent=remaining+" uncertain level"+(remaining===1?"":"s")+" remaining";
  $("levelReviewSuggestion").textContent=Number.isInteger(b.levelCandidate)?"Possible reading: "+b.levelCandidate+". Check the screenshot before accepting.":"No reliable reading. Enter the level if visible, or skip it.";
  $("reviewLevelInput").value=b.levelCandidate ?? b.level ?? "";
  html("levelReviewPhoto","");html("levelReviewZoom","");
  if(imageSource && b.x != null){
    const draw=(id,w,h,dx,dy,sw,sh)=>{
      const c=canvas(w,h);
      c.imageSmoothingEnabled=false;
      c.drawImage(imageSource,b.x+dx*pitch,b.y+dy*pitch,sw*pitch,sh*pitch,0,0,w,h);
      $(id).append(c.canvas);
    };
    draw("levelReviewPhoto",156,132,-.69,-.57,1.38,1.14);
    draw("levelReviewZoom",124,108,-.70,-.30,.65,.57);
  }
  if(!$("levelReviewDialog").open)$("levelReviewDialog").showModal();
  $("reviewLevelInput").focus();
  $("reviewLevelInput").select();
}
$("reviewLevels").onclick=()=>{
  levelReviewQueue=state.board.flatMap((b,p)=>needsLevelReview(b)?[p]:[]);
  nextLevelReview();
};
$("levelReviewForm").onsubmit=e=>{
  e.preventDefault();
  const level=Number($("reviewLevelInput").value);
  if(levelReviewPosition==null||!Number.isInteger(level)||level<1||level>25)return;
  const b=state.board[levelReviewPosition];
  b.level=level;b.levelUncertain=false;b.levelCandidate=null;resetAdvisor();render();nextLevelReview();
};
$("skipLevel").onclick=()=>nextLevelReview();
$("bulkLevels").onclick = () => {$("allLevel").value=""; $("overwriteLevels").checked=false; $("levelsDialog").showModal();};
$("levelsForm").onsubmit = e => {
  e.preventDefault();
  const level=Number($("allLevel").value);
  if(!Number.isInteger(level)||level<1||level>25)return;
  for(const b of state.board)if(b&&($("overwriteLevels").checked||needsLevelReview(b))){b.level=level;b.levelUncertain=false;b.levelCandidate=null;}
  $("levelsDialog").close(); resetAdvisor(); render();
};
$("library").onclick = () => show("catalog");
$("choose").onclick = $("replace").onclick = () => $("file").click();
$("file").onchange = (e) => scan(e.target.files[0]);
$("search").oninput = () => {
  original = false;
  render();
  $("results").scrollTop = 0;
};
$("effect").onchange = $("query").oninput = () => {
  catalog();
  $("list").scrollTop = 0;
};
$("reset").onclick = () => {
  $("query").value = "";
  $("effect").selectedIndex = 0;
  libId = null;
  $("query").oninput();
};
document.addEventListener("paste", (e) => {
  if (e.clipboardData.files.length && !document.querySelector("dialog[open]")) {
    e.preventDefault();
    scan(e.clipboardData.files[0]);
  }
});
document.ondragover = (e) => {
  e.preventDefault();
  document.body.classList.add("drag");
};
document.ondragleave = () => document.body.classList.remove("drag");
document.ondrop = (e) => {
  e.preventDefault();
  document.body.classList.remove("drag");
  if (!document.querySelector("dialog[open]")) scan(e.dataTransfer.files[0]);
};
document.onclick = (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  const d = t.dataset;
  if (t.classList.contains("close")) return t.closest("dialog").close();
  if (d.detail) {
    libId = d.detail;
    catalog();
    return;
  }
  if (d.slot != null) return edit(+d.slot);
  if (d.tab) {
    tab = d.tab;
    original = tab === "Active";
    $("search").value = "";
    $("results").scrollTop = 0;
    render();
  }
  if (d.select) {
    selected = d.select;
    original = false;
    render();
  }
  if (d.add) {
    state.plan.push(d.add);
    selected = null;
    original = false;
    $("search").value = "";
    recompute();
  }
  if (d.remove != null) {
    state.plan.splice(+d.remove, 1);
    recompute();
  }
};
document.onchange = (e) => {
  const id = e.target.dataset.release;
  if (!id) return;
  if (e.target.checked) state.release = state.release.filter((i) => i !== id);
  else state.release.push(id);
  recompute();
};
const tip = document.createElement("div");
tip.id = "tooltip";
tip.hidden = true;
document.body.append(tip);
function help(e) {
  let id = e.target.dataset?.help;
  if (!id) {
    tip.hidden = true;
    return;
  }
  const box = e.target.getBoundingClientRect();
  tip.textContent = `${idMap[id].name}\nDiscovery reward: ${rewards[id]}\n\n` + bonuses[id].split(" · ").join("\n");
  tip.hidden = false;
  tip.style.left =
    Math.max(5, Math.min(innerWidth - tip.offsetWidth - 8, box.left)) + "px";
  tip.style.top =
    (box.bottom + tip.offsetHeight + 10 > innerHeight
      ? Math.max(5, box.top - tip.offsetHeight - 6)
      : box.bottom + 6) + "px";
}
document.onmouseover = help;
document.onfocusin = help;
document.addEventListener("scroll", () => (tip.hidden = true), true);

function renderAdvisor(){
  const a=HiveAdvisor.analyze(state.board);
  const fmt=n=>n==null?"Unknown":n.toFixed(1).replace(/\.0$/,"");
  const stat=(name,value)=>`<div class="metric"><small>${name}</small><b>${value}</b></div>`;
  html("profile",`<div class="card profile-card">
    <div class="bar"><div><small>Detected hive type</small><h1 class="page-title type-${a.type.toLowerCase()}">${a.type} hive</h1><h2>${a.stage}</h2></div><div class="stage-note">Estimate from bee composition and levels only. Gear, SSA, quests and play style may change your actual stage.</div></div>
    <div class="metrics">${stat("Bees",a.n)}${stat("Average level",fmt(a.mean))}${stat("Median level",fmt(a.median))}${stat("Levels recorded",a.levels.length+" / "+a.n)}</div>
    <div class="composition" aria-label="Bee colors">${Object.entries(a.colors).filter(([,v])=>v).map(([k,v])=>`<span class="segment ${k.toLowerCase()}" style="width:${v/a.n*100}%"></span>`).join("")}</div>
    <div class="color-key">${Object.entries(a.colors).map(([k,v])=>`<span><i class="${k.toLowerCase()}"></i>${k}: ${v}</span>`).join("")}</div>
    <p>Core bees: ${a.bcore} Buoyant/Tadpole · ${a.rcore} Precise/Spicy · ${a.wcore} Vector. ${a.reliable?"Level coverage is sufficient for an approximate stage.":"Not enough recorded levels for a reliable stage."}</p>
    </div>
    <section class="card context-card"><h2>Recommended progression</h2><p>Optional: review individual suggestions and build a priority-based plan from the changes you choose.</p><label>Do you have a suitable Supreme Star Amulet?<select id="ssaContext"><option value="unknown">Not sure / prefer not to say</option><option value="no">No</option><option value="yes">Yes (appropriate passive for my hive)</option></select></label>
    <button id="startProgression" class="primary">${advisorStarted?"Restart recommendations":"View recommendations"}</button>
    <p class="source-notes"><a href="credits.html" target="_blank" rel="noopener">Community guidance checked 1 Jan 2027. Combo meta is new and may change.</a></p></section>`);
  $("ssaContext").value=advisorContext.ssa;
  $("ssaContext").onchange=e=>{advisorContext.ssa=e.target.value;resetAdvisor();renderAdvisor();};
  $("startProgression").onclick=()=>{
    const board=state.board.map(b=>!b||b.uncertain?null:{name:b.name,mutation:b.mutation,gifted:b.gifted&&!b.giftedUncertain,locked:b.locked});
    advisorOptions=HiveAdvisor.comboOpportunities(state.board,result,idMap,advisorContext,bonuses,release=>solve({board,release,plan:[]}));
    recommendations=HiveAdvisor.recommendations(state.board,result,idMap,advisorContext,bonuses,advisorOptions);
    decisions=[];advisorStarted=true;renderAdvisor();
    $("progressionView").scrollIntoView({behavior:"smooth",block:"start"});
  };
  renderProgression();
}
function advisorHive(highlight) {
  const slots=state.board.flatMap((b,p)=>b?[{...b,p}]:[]);
  const max=Math.max(...slots.map(b=>b.p%10+(Math.floor(b.p/10)%2)*.5),0);
  const h=max+1.12;
  return `<div class="advisor-grid" style="aspect-ratio:5.32/${h};max-width:${Math.min(440,430*5.32/h)}px">${slots.map(b=>{
    const color=HiveAdvisor.colorOf(b.name).toLowerCase(),is=highlight.includes(b.p);
    return `<div class="cell advisor-cell ${color} ${is?"highlight":""}" title="${address(b.p)} ${b.name} level ${b.level??"unknown"}" style="left:${50+(Math.floor(b.p/10)-2)*100/5.32}%;top:${100*(max+.56-b.p%10-(Math.floor(b.p/10)%2)*.5)/h}%"><span><small>${address(b.p)} · L${b.level??"?"}</small><i>${b.name}</i></span></div>`;
  }).join("")}</div>`;
}
function ratingBadge(rating){
  return rating?'<span class="combo-rating rating-'+rating.toLowerCase().replaceAll(' ','-')+'">'+rating+'</span>':'';
}
function beeIcon(name){
  return faces[name]?'<img class="bee-icon" alt="" src="data:image/webp;base64,'+faces[name]+'">':'';
}
function beeLabel(name,sub=''){
  return `<span class="bee-label">${beeIcon(name)}<span><b>${name}</b>${sub?`<small>${sub}</small>`:""}</span></span>`;
}
function urgencyBadge(r){
  const u=HiveAdvisor.urgency(r.priority);
  return `<span class="urgency urgency-${u.key}">${u.label}</span>`;
}
function effectsList(effect){
  return `<div class="effect-chips">${(effect||"Effect not recorded").split(" · ").map(v=>`<span>${v}</span>`).join("")}</div>`;
}
function comboOpportunity(o){
  return `<article class="opportunity-card">
    <div class="opportunity-top"><span class="rec-kind">${o.release?"Replace weaker combo":"Available now"}</span>${ratingBadge(o.rating)}</div>
    ${o.release?`<div class="combo-transition"><div><small>Release</small><b>${o.release.name}</b>${ratingBadge(o.release.rating)}</div><span class="flow-arrow" aria-hidden="true">→</span><div><small>Arrange</small><b>${o.name}</b></div></div><div class="opportunity-reuse"><small>Bees freed for the new combo</small>${o.release.reused.map(b=>beeLabel(b.name,address(b.p))).join("")}</div>`:`<h3>${o.name}</h3>`}
    ${effectsList(o.effect)}
    <p class="compact-note">${o.reason}</p>
    <details><summary>View ingredients &amp; ${o.swaps.length} ${o.swaps.length===1?"swap":"swaps"}</summary><div class="ingredient-list">${o.ingredients.map(b=>beeLabel(b.name,address(b.p)+" → "+address(b.dest))).join("")}</div><div class="swap-steps">${o.swaps.map(([a,b],i)=>`<span>${i+1}. ${address(a)} ↔ ${address(b)}</span>`).join("")}</div>${o.release?'<p class="compact-note">Release the old combo in the checker before planning this layout. No rerolls needed.</p>':""}${advisorHive(o.affected)}</details>
  </article>`;
}
function comboAssessment(){
  const ratings=HiveAdvisor.comboRatings(state.board,result,idMap,advisorContext,bonuses);
  return `<section class="card progression-card combo-assessment"><h2>Active combo ratings</h2><p>Rated for your hive. Open a combo to see the effect and its bees.</p>
    ${ratings.length?ratings.map(r=>`<details class="combo-rating-row"><summary><b>${r.name}</b>${ratingBadge(r.rating)}</summary>${effectsList(r.effect)}<p>${r.reason}</p><div class="ingredient-list">${r.slots.map(p=>beeLabel(state.board[p]?.name,address(p))).join("")}</div>${r.slots.length?advisorHive(r.slots):""}</details>`).join(""):"<p>No active combos detected.</p>"}
    <div class="combo-opportunities"><h2>Better combo opportunities</h2><p>Layouts using bees you already own. Each option is tested separately; choose one at a time and recheck before arranging another.</p>
    ${advisorOptions.length?`<div class="opportunity-grid">${advisorOptions.map(comboOpportunity).join("")}</div>`:"<p>No stronger, feasible layouts found with the current bees and reservations.</p>"}</div></section>`;
}
function plannedCounts(){
  const counts={...HiveAdvisor.analyze(state.board).counts};
  recommendations.forEach((r,i)=>{if(decisions[i])for(const x of r.changes||[]){
    const from=state.board[x.p]?.name;
    counts[from]=Math.max(0,(counts[from]||0)-1);counts[x.to]=(counts[x.to]||0)+1;
  }});
  return counts;
}
function countTargetRow(n,count,min,max,why){
  const target=min==null?'≤ '+max:min===max?String(min):min+'–'+max;
  return `<div class="target-row"><div>${beeLabel(n,why)}</div><div class="target-count"><small>Planned</small><b>${count}</b></div><div class="target-count"><small>Target</small><b>${target}</b></div>${min!=null?`<span class="target-gap ${count>=min?"met":""}">${count>=min?"Covered":"+"+(min-count)+" needed"}</span>`:""}</div>`;
}
function recDetail(r){
  const counts=plannedCounts();
  if(r.changes){
    return `<div class="count-transition"><div>${beeLabel(r.bee)}<small>Current</small><strong>${r.before}</strong></div><span class="flow-arrow" aria-hidden="true">→</span><div><small>After this change</small><strong>${r.after}</strong></div><div><small>Target</small><strong>${r.min==null?"≤ "+r.max:r.min+"–"+r.max}</strong></div></div>
      <h3 class="rec-subheading">Replace these slots</h3><div class="replacement-list">${r.changes.map(x=>`<div class="replacement-row"><span class="slot-chip">${address(x.p)}</span>${beeLabel(r.bee)}<span class="flow-arrow" aria-hidden="true">→</span>${beeLabel(x.to,x.why)}</div>`).join("")}</div><p class="compact-note">${r.reason}</p>`;
  }
  if(r.nextSlot){
    const missing=r.needs.filter(x=>(counts[x.n]||0)<x.min).slice(0,3);
    return `<div class="slot-upgrade"><div><small>Hive slots</small><strong>${r.nextSlot-1} <span>→</span> ${r.nextSlot}</strong></div><div class="new-slot">+1</div></div><h3 class="rec-subheading">Best choices for the new slot</h3>
      ${missing.length?`<div class="target-list">${missing.map(x=>countTargetRow(x.n,counts[x.n]||0,x.min,x.max,x.why)).join("")}</div>`:"<p>Choose a missing gifted type or useful permanent support bee.</p>"}<p class="compact-note">${r.reason}</p>`;
  }
  if(r.needs){
    const missing=r.needs.filter(x=>(counts[x.n]||0)<x.min);
    const covered=r.needs.filter(x=>(counts[x.n]||0)>=x.min);
    return `${missing.length?`<div class="target-list">${missing.map(x=>countTargetRow(x.n,counts[x.n]||0,x.min,x.max,x.why)).join("")}</div>`:"<div class='notice'>All suggested deficits are covered by your accepted changes.</div>"}${covered.length&&missing.length?`<p class="compact-note">Covered by accepted changes: ${covered.map(x=>x.n).join(", ")}.</p>`:""}<p class="compact-note">${r.reason}</p>`;
  }
  if(r.surplus){
    const remaining=r.surplus.filter(x=>(counts[x.n]||0)>x.max);
    return `${remaining.length?`<div class="target-list">${remaining.map(x=>countTargetRow(x.n,counts[x.n]||0,null,x.max,"Keep for now")).join("")}</div><div class="notice"><b>No further rerolls recommended.</b><p>Recheck after changing combos or adding bees.</p></div>`:"<div class='notice'>Your accepted changes cover the identified surplus.</div>"}`;
  }
  if(r.levelGoal)return `<div class="level-goal"><small>Target level</small><strong>${r.levelGoal}</strong></div><div class="ingredient-list">${r.slots.map(p=>beeLabel(state.board[p]?.name,address(p)+" · L"+(state.board[p]?.level??"?"))).join("")}</div><p class="compact-note">${r.reason}</p>`;
  return `<p>${r.reason}</p>${r.slots.length?`<div class="ingredient-list">${r.slots.map(p=>beeLabel(state.board[p]?.name,address(p))).join("")}</div>`:""}`;
}
function planGrid(accepted){
  const counts=plannedCounts();
  const tasks=accepted.filter(r=>{
    if(r.needs&&!r.nextSlot)return r.needs.some(x=>(counts[x.n]||0)<x.min);
    if(r.surplus)return r.surplus.some(x=>(counts[x.n]||0)>x.max);
    return true;
  });
  const covered=accepted.length-tasks.length;
  return `${covered?`<p class="compact-note">${covered} accepted ${covered===1?"task is":"tasks are"} already covered by other changes.</p>`:""}<div class="plan-grid">${tasks.map(r=>`<article class="plan-task task-${HiveAdvisor.urgency(r.priority).key}"><div class="task-meta">${urgencyBadge(r)}<small>${r.kind}</small></div><h3>${r.title}</h3>${recDetail(r)}${r.slots.length?`<details><summary>Show affected slots</summary>${advisorHive(r.slots)}</details>`:""}</article>`).join("")}</div>`;
}
function renderProgression(){
  if(!advisorStarted){html("progressionView","");return;}
  const i=decisions.length,r=recommendations[i];
  if(!r){
    const accepted=recommendations.filter((_,j)=>decisions[j]);
    html("progressionView",`<section class="card progression-card"><h2>Your progression plan</h2><p>${accepted.length} accepted · ${recommendations.length-accepted.length} skipped. Use the urgency labels to decide what to work on first. Independent tasks can be done in parallel.</p>
      ${accepted.length?planGrid(accepted):"<p>No recommendations accepted.</p>"}
      <div class="row"><button id="undoDecision" ${i?"":"disabled"}>Back one step</button><button id="restartPlan">Review again</button></div></section>${comboAssessment()}`);
    $("undoDecision").onclick=()=>{decisions.pop();renderProgression();};
    $("restartPlan").onclick=()=>{decisions=[];renderProgression();};
    return;
  }
  html("progressionView",`<section class="card progression-card"><div class="bar"><h2>Review recommendation</h2><small>${i+1} of ${recommendations.length}</small></div><progress value="${i}" max="${recommendations.length}"></progress>
    <div class="rec-layout"><div><div class="task-meta">${urgencyBadge(r)}<span class="rec-kind">${r.kind}</span></div><h2>${r.title}</h2>${recDetail(r)}</div>
    ${r.slots.length?`<div>${advisorHive(r.slots)}<div class="legend">Highlighted cells are the affected slots.</div></div>`:""}</div>
    <div class="bar"><button id="undoDecision" ${i?"":"disabled"}>Back</button><div class="row"><button id="skipRec">Skip</button><button id="acceptRec" class="primary">Accept</button></div></div></section>${comboAssessment()}`);
  $("undoDecision").onclick=()=>{decisions.pop();renderProgression();};
  $("skipRec").onclick=()=>{decisions.push(false);renderProgression();};
  $("acceptRec").onclick=()=>{decisions.push(true);renderProgression();};
}
$("library").disabled = $("manual").disabled = true;
loaded
  .then(() => {
    combos.sort((a, b) => a.name.localeCompare(b.name));
    for (let c of combos) {
      idMap[c.id] = c;
      if (c.mutation) mutations.add(c.mutation);
    }
    choice("bee", "Choose a bee", Object.keys(faces));
    choice("mutation", "None or unknown", [...mutations].sort());
    choice("effect", "", Object.keys(effects));
    artist();
    $("library").disabled = $("manual").disabled = false;
  })
  .catch((e) =>
    feedback(
      "Unable to load the catalog. Reload the page using a web server. " +
        e.message,
    ),
  );
