import { loadBristol } from "./scenery.js";
import "./style.css";
import { circuits, carspecs, clamp } from "./circuits.js";
import { Race, DT, FIELD, readyPhysics } from "./race.js";
import { loadBodies } from "./vehicles.js";
import { View } from "./view.js";
import { Inputs } from "./input.js";
import { MotorAudio } from "./audio.js";
import { tireNames } from "./tires.js";

const $ = (s) => document.querySelector(s),
  canvas = $("#game"),
  audio = new MotorAudio();
let mode = "loading",
  trackIdx = 0,
  modelIdx = 0,
  view,
  race,
  modal = "",
  lastFrame = 0,
  accumulator = 0,
  hudAt = -1,
  lastImpact = -1;
let raceMap,
  feedback = "",
  feedbackUntil = 0;
const prettyTime = (t) =>
  Math.floor(t / 60) + ":" + (t % 60).toFixed(2).padStart(5, "0");
function mapMarkup(t, live = false) {
  const xs = t.samples.map((p) => p.x),
    zs = t.samples.map((p) => p.z),
    x = Math.min(...xs),
    z = Math.min(...zs),
    w = Math.max(...xs) - x,
    h = Math.max(...zs) - z;
  const d =
    t.samples
      .filter((_, i) => i % 4 === 0)
      .map((p, i) => (i ? "L" : "M") + p.x.toFixed(1) + " " + p.z.toFixed(1))
      .join(" ") + " Z";
  const size = Math.max(w, h) / 36;
  return (
    '<svg class="' +
    (live ? "" : "track-map") +
    '" viewBox="' +
    [x - w * 0.1, z - h * 0.19, w * 1.2, h * 1.38].join(" ") +
    '" aria-hidden="true"><path d="' +
    d +
    '" fill="none" stroke="currentColor" stroke-width="' +
    size * 0.65 +
    '" stroke-linejoin="round"/><circle cx="' +
    t.samples[0].x +
    '" cy="' +
    t.samples[0].z +
    '" r="' +
    size * 0.85 +
    '" fill="#ff714b"/>' +
    (live ? '<g id="dots"></g>' : "") +
    "</svg>"
  );
}
const statDefs = [
  {
    key: "vmax",
    label: "Top speed",
    format: (v) => Math.round(v * 2.23694) + " mph",
  },
  {
    key: "power",
    label: "Acceleration",
    format: (v) => v.toFixed(1) + " m/s²",
  },
  {
    key: "grip",
    label: "Handling",
    format: (v) => (v / 9.81).toFixed(2) + " G",
  },
  {
    key: "mass",
    label: "Weight",
    format: (v) => v.toLocaleString("en-US") + " kg",
  },
];
const statBounds = Object.fromEntries(
  statDefs.map(({ key }) => {
    const vals = carspecs.map((s) => s[key]);
    return [key, { min: Math.min(...vals), max: Math.max(...vals) }];
  }),
);
const relativeStatPct = (key, value) => {
  const { min, max } = statBounds[key];
  return max === min ? 100 : 34 + ((value - min) / (max - min)) * 66;
};
function renderCarStats(spec) {
  const panel = $("#car-stats");
  if (!panel) return;
  if (!panel.dataset.built) {
    panel.innerHTML =
      '<div class="car-stats-head"><span class="eyebrow">STRENGTH</span><strong id="car-strength"></strong></div>' +
      '<div class="car-stats-list">' +
      statDefs
        .map(
          ({ key, label }) =>
            '<div class="stat-row" data-stat-row="' +
            key +
            '"><div class="stat-head"><span class="stat-label">' +
            label +
            '</span><span class="stat-val" data-stat-val="' +
            key +
            '"></span></div><div class="stat-track" data-stat-track="' +
            key +
            '" role="meter" aria-label="' +
            label +
            '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="stat-fill" data-stat-fill="' +
            key +
            '"></div><div class="stat-ticks" data-stat-ticks="' +
            key +
            '"></div></div></div>',
        )
        .join("") +
      "</div>";
    panel.dataset.built = "1";
  }
  panel.style.setProperty("--car", spec.color);
  $("#car-strength").textContent = spec.strength;
  for (const { key, format } of statDefs) {
    const val = spec[key],
      pct = relativeStatPct(key, val),
      formatted = format(val),
      row = panel.querySelector('[data-stat-row="' + key + '"]'),
      track = panel.querySelector('[data-stat-track="' + key + '"]'),
      fill = panel.querySelector('[data-stat-fill="' + key + '"]'),
      valEl = panel.querySelector('[data-stat-val="' + key + '"]'),
      ticksEl = panel.querySelector('[data-stat-ticks="' + key + '"]');
    row.classList.toggle("lead", val === statBounds[key].max);
    valEl.textContent = formatted;
    fill.style.width = pct.toFixed(1) + "%";
    track.setAttribute("aria-valuenow", String(Math.round(pct)));
    track.setAttribute("aria-valuetext", formatted);
    ticksEl.innerHTML = carspecs
      .filter((other) => other !== spec)
      .map(
        (other) =>
          '<i class="stat-tick" style="left:' +
          relativeStatPct(key, other[key]).toFixed(1) +
          '%"></i>',
      )
      .join("");
  }
}
function renderGarage() {
  const spec = carspecs[modelIdx],
    t = circuits[trackIdx];
  $("#make").textContent = spec.make.toUpperCase() + " MOTORSPORT";
  $("#model").textContent = spec.name;
  $("#stage-number").textContent = "NO. " + spec.number;
  renderCarStats(spec);
  $("#car-class").textContent = spec.type.toUpperCase();
  $("#models").innerHTML = carspecs
    .map(
      (s, i) =>
        '<button class="model-card ' +
        (i === modelIdx ? "selected" : "") +
        '" aria-pressed="' +
        (i === modelIdx) +
        '" data-car="' +
        i +
        '" style="--car:' +
        s.color +
        '"><span class="model-num">' +
        s.number +
        "</span><span><small>" +
        s.make.toUpperCase() +
        "</small><strong>" +
        s.name +
        "</strong></span></button>",
    )
    .join("");
  $("#tracks").innerHTML = circuits
    .map(
      (t, i) =>
        '<button class="track-card ' +
        (i === trackIdx ? "selected" : "") +
        '" aria-pressed="' +
        (i === trackIdx) +
        '" data-track="' +
        i +
        '">' +
        mapMarkup(t) +
        "<span><small>" +
        t.type.toUpperCase() +
        "</small><strong>" +
        t.name +
        '</strong></span><i class="radio"></i></button>',
    )
    .join("");
  $("#distance").textContent =
    t.laps + " laps · " + ((t.length * t.laps) / 1609.344).toFixed(1) + " mi";
}
function selectCar(i) {
  modelIdx = (i + 3) % 3;
  view?.selectModel(modelIdx);
  renderGarage();
}
function selectTrack(i) {
  trackIdx = (i + 2) % 2;
  renderGarage();
}
$("#models").onclick = (e) => {
  const b = e.target.closest("[data-car]");
  if (b) selectCar(+b.dataset.car);
};
$("#tracks").onclick = (e) => {
  const b = e.target.closest("[data-track]");
  if (b) selectTrack(+b.dataset.track);
};
function drawSound() {
  $("#sound").setAttribute(
    "aria-label",
    audio.muted ? "Enable audio" : "Mute audio",
  );
  $("#sound").innerHTML =
    '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="' +
    (audio.muted ? "m16 9 6 6m0-6-6 6" : "M16 8q5 4 0 8m2-11q8 7 0 14") +
    '"/></svg>';
}
$("#sound").onclick = () => {
  audio.muted = !audio.muted;
  drawSound();
};
let bristolAbort = null;
const formatMb = (bytes) => (bytes / (1024 * 1024)).toFixed(1) + " MB";

async function ensureBristol() {
  if (view.bristolVenue) return true;
  if (bristolAbort) return false;
  const controller = (bristolAbort = new AbortController());
  $("#start").disabled = true;
  openModal(
    "loading",
    "Loading Bristol",
    '<p id="track-load-status">Downloading Bristol Motor Speedway…</p>' +
      '<div id="track-progress" class="progress-bar" role="progressbar" aria-label="Bristol track download progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' +
      '<div id="track-progress-fill" class="progress-fill"></div>' +
      "</div>" +
      '<div class="progress-meta"><span id="track-progress-bytes">Connecting…</span><strong id="track-progress-pct">0%</strong></div>',
    [["Cancel", () => controller.abort()]],
  );
  const statusEl = $("#track-load-status"),
    barEl = $("#track-progress"),
    fillEl = $("#track-progress-fill"),
    bytesEl = $("#track-progress-bytes"),
    pctEl = $("#track-progress-pct");
  try {
    const bristolVenue = await loadBristol(({ phase, loaded, total }) => {
      if (bristolAbort !== controller || controller.signal.aborted) return;
      if (phase === "download") {
        if (total > 0) {
          const pct = clamp((loaded / total) * 100, 0, 100);
          barEl.classList.remove("indeterminate");
          barEl.setAttribute("aria-valuenow", String(Math.round(pct)));
          fillEl.style.width = pct.toFixed(1) + "%";
          bytesEl.textContent = formatMb(loaded) + " / " + formatMb(total);
          pctEl.textContent = Math.round(pct) + "%";
        } else {
          barEl.classList.add("indeterminate");
          barEl.removeAttribute("aria-valuenow");
          fillEl.style.width = "";
          bytesEl.textContent =
            loaded > 0 ? formatMb(loaded) + " downloaded" : "Connecting…";
          pctEl.textContent = "…";
        }
      } else if (phase === "parse") {
        statusEl.textContent = "Preparing Bristol stadium…";
        barEl.classList.remove("indeterminate");
        barEl.setAttribute("aria-valuenow", "100");
        fillEl.style.width = "100%";
        bytesEl.textContent = formatMb(loaded) + " downloaded · Building scene";
        pctEl.textContent = "100%";
      }
    }, controller.signal);
    view.bristolVenue = bristolVenue;
    bristolAbort = null;
    $("#start").disabled = false;
    return true;
  } catch (e) {
    const aborted = controller.signal.aborted || e?.name === "AbortError";
    bristolAbort = null;
    $("#start").disabled = false;
    if (aborted) {
      closeModal();
      $("#start").focus({ preventScroll: true });
      return false;
    }
    console.error(e);
    openModal(
      "load-error",
      "Bristol unavailable",
      '<p id="track-load-error"></p>',
      [
        ["Retry", start],
        ["Back to garage", closeModal],
      ],
    );
    $("#track-load-error").textContent =
      e?.message || "Could not download the Bristol track.";
    return false;
  }
}

async function start() {
  if (!view || bristolAbort) return;
  audio.start();
  const track = circuits[trackIdx],
    chosenModel = modelIdx;
  if (track.id === "oval" && !view.bristolVenue) {
    if (!(await ensureBristol())) return;
  }
  closeModal();
  view.leave();
  race?.dispose();
  race = new Race(track, chosenModel);
  lastImpact = -1;
  hudAt = -1;
  feedback = "";
  accumulator = 0;
  $("#race-view").hidden = false;
  $("#garage").hidden = true;
  $(".top").hidden = true;
  $("#drive-view").append(canvas);
  view.enter(race);
  mode = "race";
  $("#race-name").textContent = race.track.name.toUpperCase();
  $("#race-map").innerHTML = mapMarkup(race.track, true);
  raceMap = $("#dots");
  raceMap.innerHTML = race.cars
    .filter((c) => c !== race.player)
    .concat(race.player)
    .map(
      (c) =>
        '<circle data-id="' +
        c.i +
        '" r="' +
        (race.track.id === "oval"
          ? c === race.player
            ? 6
            : 2.2
          : c === race.player
            ? 13
            : 4.5) +
        '" fill="' +
        (c === race.player ? "#ff774c" : "#e4e6d7") +
        '"/>',
    )
    .join("");
  hud();
  view.render(1);
  canvas.tabIndex = 0;
  canvas.focus({ preventScroll: true });
}
function garage() {
  closeModal();
  view.leave();
  race?.dispose();
  race = null;
  mode = "garage";
  $("#stage").prepend(canvas);
  $("#garage").hidden = false;
  $(".top").hidden = false;
  $("#race-view").hidden = true;
  view.render();
  $("#start").focus({ preventScroll: true });
  audio.update(null, false, 0);
}
$("#start").onclick = start;
$("#pause").onclick = () => action("pause");
function openModal(type, title, body, buttons) {
  modal = type;
  $("#overlay").hidden = false;
  $("#dialog-title").textContent = title;
  $("#dialog-body").innerHTML = body;
  $("#dialog-kicker").textContent =
    type === "results"
      ? "CHECKERED FLAG"
      : type === "controls"
        ? "DRIVER HANDBOOK"
        : type === "loading" || type === "load-error"
          ? "TRACK DOWNLOAD"
          : "RACE CONTROL";
  const actions = $("#dialog-actions");
  actions.replaceChildren();
  for (const [label, fn] of buttons) {
    const b = document.createElement("button");
    b.className = actions.children.length ? "secondary" : "primary";
    b.textContent = label;
    b.onclick = fn;
    actions.append(b);
  }
  actions.firstChild?.focus({ preventScroll: true });
}
function closeModal() {
  modal = "";
  $("#overlay").hidden = true;
  accumulator = 0;
  if (mode === "race") canvas.focus({ preventScroll: true });
}
function controls() {
  const previous = modal;
  const rows = [
    ["Steer", "Left stick", "A / D or ← / →"],
    ["Throttle / brake", "RT / LT", "W / S or ↑ / ↓"],
    ["Cycle camera", "Y", "C"],
    ["Look behind", "Hold right stick click or LB", "Hold B"],
    ["Rejoin track", "X", "R"],
    ["Pause / resume", "Menu", "Esc"],
    ["Choose car / circuit", "D-pad ← → / ↑ ↓", "← → / ↑ ↓"],
    ["Start from garage", "A", "Start race button"],
  ];
  openModal(
    "controls",
    "Driver controls",
    '<ul class="controls-list">' +
      rows
        .map(
          ([a, b, c]) =>
            "<li><span>" + a + "</span><b>" + b + "<br>" + c + "</b></li>",
        )
        .join("") +
      '</ul><p class="hint">Press a button on your Xbox controller to connect it to the browser. A rejoin waits for a gap in traffic. Press F for fullscreen.</p><p class="hint">Bristol venue by Dakta.Grower.Nzl · CC BY 4.0</p>',
    [["Back", previous === "pause" ? pauseMenu : closeModal]],
  );
}
function pauseMenu() {
  openModal(
    "pause",
    "Race paused",
    "<p>" + race.track.name + " · " + carspecs[modelIdx].name + "</p>",
    [
      ["Resume race", closeModal],
      ["Driver controls", controls],
      ["Restart feature", start],
      ["Return to garage", garage],
    ],
  );
}
function results() {
  const p = race.player,
    index = p.finish;
  const list = race.order
    .filter((c, i) => i < 3 || Math.abs((c.finish || 99) - index) <= 1)
    .slice(0, 6);
  openModal(
    "results",
    "Finished P" + index,
    "<p>" +
      race.track.name +
      " · " +
      race.track.laps +
      '-lap feature</p><ul class="result-list">' +
      list
        .map(
          (c) =>
            '<li class="' +
            (c === p ? "current" : "") +
            '"><b>P' +
            (c.finish || race.order.indexOf(c) + 1) +
            " &nbsp; #" +
            c.number +
            " " +
            c.name +
            "</b><span>" +
            c.spec.name +
            "</span></li>",
        )
        .join("") +
      '</ul><p class="hint">Race time ' +
      prettyTime(race.time) +
      (p.best ? " · Best lap " + prettyTime(p.best) : "") +
      "</p>",
    [
      ["Race again", start],
      ["Return to garage", garage],
    ],
  );
}
$("#help").onclick = controls;
$("#controls-link").onclick = controls;
function action(cmd) {
  if (cmd === "fullscreen") {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
    return;
  }
  if (
    (cmd === "blur" || cmd === "disconnect") &&
    race &&
    !modal &&
    race.phase !== "finished"
  ) {
    pauseMenu();
    return;
  }
  if (modal) {
    const buttons = Array.from($("#dialog-actions").children),
      i = Math.max(0, buttons.indexOf(document.activeElement));
    if (["up", "down", "left", "right"].includes(cmd))
      buttons[
        (i + (["up", "left"].includes(cmd) ? -1 : 1) + buttons.length) %
          buttons.length
      ]?.focus();
    if (cmd === "accept") buttons[i]?.click();
    if ((cmd === "cancel" || cmd === "pause") && modal !== "results") {
      if (modal === "controls" || modal === "loading") buttons[0]?.click();
      else closeModal();
    }
    return;
  }
  if (mode === "garage") {
    if (cmd === "left" || cmd === "right")
      selectCar(modelIdx + (cmd === "left" ? -1 : 1));
    if (cmd === "up" || cmd === "down") selectTrack(trackIdx + 1);
    if (cmd === "accept") start();
    if (cmd === "help") controls();
  } else if (mode === "race") {
    if (cmd === "pause") pauseMenu();
    if (cmd === "camera") view.cameraMode = (view.cameraMode + 1) % 3;
    if (
      cmd === "rejoin" &&
      (race.phase === "green" ||
        (race.phase === "yellow" && race.player.yellowCrossing === null))
    ) {
      feedback = race.rejoin() ? "REJOINED" : "WAIT FOR A GAP";
      feedbackUntil = race.time + 1.2;
    }
  }
}
const input = new Inputs(action);
let drag = null;
$("#stage").onpointerdown = (e) => {
  if (mode !== "garage") return;
  drag = e.clientX;
  e.currentTarget.setPointerCapture(e.pointerId);
};
$("#stage").onpointermove = (e) => {
  if (drag === null || !view) return;
  view.orbit -= (e.clientX - drag) * 0.012;
  drag = e.clientX;
};
$("#stage").onpointerup = $("#stage").onpointercancel = () => {
  drag = null;
};
function transmission(c) {
  const gear = clamp(Math.floor(c.speed / 13) + 1, 1, 6),
    rpm = clamp(
      1500 + (c.speed - (gear - 1) * 13) * 290 + gear * 290,
      1300,
      7900,
    );
  return { gear, rpm };
}
function hud() {
  if (!race) return;
  const p = race.player,
    pos = race.order.indexOf(p) + 1,
    lap = clamp(
      1 + Math.floor(Math.max(0, p.s) / race.track.length),
      1,
      race.track.laps,
    );
  $("#position").innerHTML = pos + "<em> / 43</em>";
  $("#lap").innerHTML = lap + "<em> / " + race.track.laps + "</em>";
  const from = clamp(pos - 2, 0, FIELD - 3);
  $("#neighbors").innerHTML = race.order
    .slice(from, from + 3)
    .map(
      (c, i) =>
        '<div class="standing ' +
        (c === p ? "you" : "") +
        '"><b>' +
        String(from + i + 1).padStart(2, "0") +
        "</b><span>#" +
        c.number +
        "</span>" +
        c.name.toUpperCase() +
        "</div>",
    )
    .join("");
  const f = $("#flag"),
    phase = race.phase;
  const yellow = ["yellow", "regroup", "rolling"].includes(phase),
    white = race.leaderLap === race.track.laps;
  f.className = yellow ? "yellow" : white ? "white" : "";
  f.hidden = !(
    yellow ||
    white ||
    race.checkered ||
    race.phaseTime < 2 ||
    (feedbackUntil > race.time && feedback)
  );
  f.innerHTML =
    phase === "yellow"
      ? "YELLOW FLAG<small>" +
        (feedbackUntil > race.time
          ? feedback
          : p.yellowCrossing === null
            ? "RACE BACK TO THE LINE"
            : "POSITION SCORED · AUTO PACE") +
        "</small>"
      : yellow
        ? (phase === "rolling" ? "ROLLING START" : "FULL-COURSE YELLOW") +
          "<small>AUTO PACE · GREEN IN " +
          Math.max(
            1,
            Math.ceil((phase === "rolling" ? 3 : 5) - race.phaseTime),
          ) +
          "</small>"
        : feedbackUntil > race.time && feedback
          ? feedback
          : race.checkered
            ? "CHECKERED FLAG"
            : white
              ? "WHITE FLAG"
              : "GREEN FLAG";
  $("#speed").textContent = Math.round(p.speed * 2.23694);
  const { gear, rpm } = transmission(p);
  $("#gear").textContent = gear;
  $(".rpm i").style.width = (rpm / 7900) * 100 + "%";
  $("#health").textContent = Math.round((1 - p.cage.damage) * 100) + "%";
  const condition = p.tires.map((t, i) => {
    if (p.lostParts.has("wheel" + i) || p.lostParts.has("tire" + i))
      return { rank: -3, text: "OFF" };
    if (t.pressure < 0.12) return { rank: -2, text: "FLAT" };
    if (t.leak)
      return {
        rank: -1 - t.leak * 0.01 + (t.pressure - 1) * 0.1,
        text: t.cut ? "CUT" : "LEAK",
      };
    return { rank: 1 - t.wear, text: Math.round((1 - t.wear) * 100) + "%" };
  });
  const worst = condition.reduce(
    (a, b, i) => (b.rank < condition[a].rank ? i : a),
    0,
  );
  $("#tire-status").textContent =
    tireNames[worst] + " " + condition[worst].text;
  if (raceMap)
    for (const dot of raceMap.children) {
      const c = race.cars[+dot.dataset.id];
      dot.setAttribute("cx", c.x);
      dot.setAttribute("cy", c.z);
    }
}
let lastInput = { gas: 0, brake: 0, steer: 0, back: false };
function tick(steps, dt) {
  lastInput = input.poll();
  const status = $("#pad-status"),
    label = input.pad ? "Xbox / gamepad ready" : "Keyboard ready";
  if (status.lastElementChild.textContent !== label) {
    status.lastElementChild.textContent = label;
    status.classList.toggle("on", !!input.pad);
  }
  if (mode === "race" && !modal) {
    for (let i = 0; i < steps; i++) race.step(lastInput);
    if (race.player.lastContact > 0 && lastImpact !== race.player.lastContact) {
      lastImpact = race.player.lastContact;
      audio.impact(race.lastHit);
      input.rumble(race.lastHit);
    }
    if (race.time - hudAt > 0.085 || hudAt < 0) {
      hud();
      hudAt = race.time;
    }
    if (race.phase === "finished") results();
  }
  audio.update(
    race?.player,
    mode === "race" && !modal,
    race ? transmission(race.player).rpm : 0,
  );
  view?.render(dt, lastInput.back);
}
function frame(now) {
  const elapsed = Math.min(0.2, (now - (lastFrame || now)) / 1000);
  lastFrame = now;
  accumulator += elapsed;
  const steps = Math.floor(accumulator / DT);
  accumulator -= steps * DT;
  tick(steps, elapsed);
  requestAnimationFrame(frame);
}
window.advanceTime = (ms) => {
  tick(Math.max(1, Math.round(ms / 1000 / DT)), Math.max(DT, ms / 1000));
};
window.render_game_to_text = () =>
  JSON.stringify({
    mode,
    modal,
    track: circuits[trackIdx].name,
    model: carspecs[modelIdx].name,
    pad: input.pad?.id || null,
    input: lastInput,
    coordinates:
      "x,z in metres; s is distance along circuit, d is positive right",
    ...(race
      ? {
          phase: race.phase,
          time: +race.time.toFixed(2),
          field: race.cars.length,
          opponents: race.cars.length - 1,
          flags: race.flagHistory,
          classified: race.finishers.length,
          camera: ["chase", "high chase", "hood"][view.cameraMode],
          lookBack: view.back,
          debris: race.debris.length,
          player: {
            racingBack:
              race.phase === "yellow" && race.player.yellowCrossing === null,
            lostParts: [...race.player.lostParts],
            tires: race.player.tires,
            frameBend: Math.max(...race.player.cage.frameOffset.map(Math.abs)),
            wheelAngle: race.player.wheelAngle,
            wheelSpin: race.player.wheelSpin,
            s: +race.player.s.toFixed(2),
            d: +race.player.d.toFixed(2),
            mph: +(race.player.speed * 2.23694).toFixed(1),
            x: race.player.x,
            z: race.player.z,
            yaw: race.player.yaw,
            damage: race.player.cage.damage,
            maxDent: Math.max(...race.player.cage.offset.map(Math.abs)),
            bodyMeshDent: view.models[race.player.i].userData.measureDent(),
            position: race.order.indexOf(race.player) + 1,
            finish: race.player.finish,
            rejoins: race.player.rejoins,
          },
          neighbors: race.order
            .slice(
              Math.max(0, race.order.indexOf(race.player) - 1),
              race.order.indexOf(race.player) + 2,
            )
            .map((c) => ({
              number: c.number,
              s: Math.round(c.s),
              d: Math.round(c.d),
            })),
        }
      : {}),
  });
renderGarage();
drawSound();
try {
  const [lib] = await Promise.all([
    loadBodies(),
    readyPhysics,
    document.fonts.load('italic 800 80px "Barlow Condensed"'),
    document.fonts.load('500 12px "IBM Plex Mono"'),
  ]);

  view = new View(canvas, lib);
  if (modelIdx) view.selectModel(modelIdx);
  $("#loading").hidden = true;
  $("#start").disabled = false;
  mode = "garage";
  requestAnimationFrame(frame);
} catch (e) {
  $("#loading").textContent = "Garage unavailable · " + e.message;
  console.error(e);
}
