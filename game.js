(() => {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  // Offscreen canvas used for dynamic darkness & flashlight cutout
  const lightCanvas = document.createElement("canvas");
  lightCanvas.width = canvas.width;
  lightCanvas.height = canvas.height;
  const lightCtx = lightCanvas.getContext("2d");

  // DOM references
  const hud = document.getElementById("hud");
  const relayCountEl = document.getElementById("relay-count");
  const signalFreqEl = document.getElementById("signal-freq");
  const timerEl = document.getElementById("timer");
  const batteryFill = document.getElementById("battery-fill");
  const staminaFill = document.getElementById("stamina-fill");
  const pulseFill = document.getElementById("pulse-fill");
  const promptEl = document.getElementById("prompt");
  const dangerFlash = document.getElementById("danger-flash");

  const startScreen = document.getElementById("start-screen");
  const endScreen = document.getElementById("end-screen");
  const endEyebrow = document.getElementById("end-eyebrow");
  const endTitle = document.getElementById("end-title");
  const endMessage = document.getElementById("end-message");
  const endRelays = document.getElementById("end-relays");
  const endTime = document.getElementById("end-time");

  const startBtn = document.getElementById("start-btn");
  const restartBtn = document.getElementById("restart-btn");

  const W = canvas.width;
  const H = canvas.height;

  // Game state
  let mode = "title"; // "title" | "playing" | "win" | "lose"
  let elapsed = 0;
  let lastTime = 0;
  let shake = 0;
  let flicker = 1;
  let heartbeatTimer = 0;
  let staticTimer = 0;

  // Input state
  const keys = new Set();
  const mouse = { x: W / 2, y: H / 2 };

  // World geometry: outer walls + connected rooms & corridors (960x600 single screen)
  const walls = [
    // Outer boundary (20px thick)
    { x: 0, y: 0, w: W, h: 20 },
    { x: 0, y: H - 20, w: W, h: 20 },
    { x: 0, y: 0, w: 20, h: H },
    { x: W - 20, y: 0, w: 20, h: H },

    // Upper wing vertical dividers (x=290 and x=670) with doorway gaps
    // Left divider (Generator Room <-> North Lobby)
    { x: 282, y: 20, w: 16, h: 68 },
    { x: 282, y: 158, w: 16, h: 62 },
    // Right divider (North Lobby <-> Radio Lab)
    { x: 662, y: 20, w: 16, h: 68 },
    { x: 662, y: 158, w: 16, h: 62 },

    // Upper wing horizontal walls (y=220) separating rooms from central corridor
    { x: 20, y: 212, w: 92, h: 16 },
    { x: 184, y: 212, w: 224, h: 16 },
    { x: 552, y: 212, w: 224, h: 16 },
    { x: 848, y: 212, w: 92, h: 16 },

    // Lower wing horizontal walls (y=360) separating central corridor from lower rooms
    { x: 20, y: 360, w: 92, h: 16 },
    { x: 184, y: 360, w: 224, h: 16 },
    { x: 552, y: 360, w: 224, h: 16 },
    { x: 848, y: 360, w: 92, h: 16 },

    // Lower wing vertical dividers (x=290 and x=670) with doorway gaps
    // Left divider (Storage Vault <-> Entry Hall)
    { x: 282, y: 376, w: 16, h: 58 },
    { x: 282, y: 506, w: 16, h: 74 },
    // Right divider (Entry Hall <-> Boiler Room)
    { x: 662, y: 376, w: 16, h: 58 },
    { x: 662, y: 506, w: 16, h: 74 },

    // Central corridor support pillars (line-of-sight blockers)
    { x: 356, y: 274, w: 36, h: 36 },
    { x: 568, y: 274, w: 36, h: 36 },
    // Small cover props in rooms
    { x: 66, y: 66, w: 46, h: 72 },   // Generator unit
    { x: 816, y: 68, w: 72, h: 42 },  // Radio console
    { x: 68, y: 452, w: 84, h: 32 },  // Storage rack
    { x: 818, y: 444, w: 54, h: 78 }, // Boiler tank
  ];

  // Interior sliding steel doors linking rooms & corridors
  const doors = [
    // Horizontal doors (between corridors and upper/lower rooms)
    { x: 112, y: 215, w: 72, h: 10, axis: "h", openAmt: 0 },
    { x: 408, y: 215, w: 144, h: 10, axis: "h", openAmt: 0 },
    { x: 776, y: 215, w: 72, h: 10, axis: "h", openAmt: 0 },
    { x: 112, y: 363, w: 72, h: 10, axis: "h", openAmt: 0 },
    { x: 408, y: 363, w: 144, h: 10, axis: "h", openAmt: 0 },
    { x: 776, y: 363, w: 72, h: 10, axis: "h", openAmt: 0 },
    // Vertical doors (between side rooms and north/south halls)
    { x: 285, y: 88, w: 10, h: 70, axis: "v", openAmt: 0 },
    { x: 665, y: 88, w: 10, h: 70, axis: "v", openAmt: 0 },
    { x: 285, y: 434, w: 10, h: 72, axis: "v", openAmt: 0 },
    { x: 665, y: 434, w: 10, h: 72, axis: "v", openAmt: 0 },
  ];

  // Painted floor labels & room tint zones
  const rooms = [
    { name: "GEN-01", x: 20, y: 20, w: 262, h: 192, tint: "rgba(32, 42, 36, 0.28)" },
    { name: "NORTH LOBBY", x: 298, y: 20, w: 364, h: 192, tint: "rgba(22, 28, 32, 0.22)" },
    { name: "RADIO LAB", x: 678, y: 20, w: 262, h: 192, tint: "rgba(26, 36, 42, 0.28)" },
    { name: "CORRIDOR", x: 20, y: 228, w: 920, h: 132, tint: "rgba(18, 22, 24, 0.34)" },
    { name: "STORAGE", x: 20, y: 376, w: 262, h: 204, tint: "rgba(36, 32, 28, 0.28)" },
    { name: "ENTRY HALL", x: 298, y: 376, w: 364, h: 204, tint: "rgba(22, 28, 32, 0.22)" },
    { name: "BOILER", x: 678, y: 376, w: 262, h: 204, tint: "rgba(42, 28, 26, 0.28)" },
  ];

  // Exit bulkhead door (top center)
  const exitDoor = { x: W / 2 - 48, y: 16, w: 96, h: 16, open: false };

  let player;
  let stalker;
  let relays;
  let pulseWave;
  let particles;

  // Procedural Web Audio API sound engine
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.droneGain = null;
      this.staticGain = null;
      this.enabled = false;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") this.ctx.resume();
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.enabled = true;

      // Low basement hum drone
      const drone = this.ctx.createOscillator();
      drone.type = "sawtooth";
      drone.frequency.value = 46;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 110;
      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.value = 0.05;
      drone.connect(filter).connect(this.droneGain).connect(this.ctx.destination);
      drone.start();

      // Continuous static noise buffer
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;

      const bandpass = this.ctx.createBiquadFilter();
      bandpass.type = "bandpass";
      bandpass.frequency.value = 1600;
      bandpass.Q.value = 1.2;

      this.staticGain = this.ctx.createGain();
      this.staticGain.gain.value = 0.0;
      noise.connect(bandpass).connect(this.staticGain).connect(this.ctx.destination);
      noise.start();
    }

    setProximity(intensity) {
      if (!this.enabled || !this.staticGain) return;
      const target = Math.min(0.14, intensity * 0.14);
      this.staticGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }

    beep(freq = 640, duration = 0.08, type = "sine", vol = 0.08) {
      if (!this.enabled) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    }

    heartbeat() {
      if (!this.enabled) return;
      this.beep(58, 0.11, "sine", 0.16);
      setTimeout(() => this.beep(48, 0.14, "sine", 0.11), 160);
    }

    pulse() {
      if (!this.enabled) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(60, this.ctx.currentTime + 0.38);
      gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.4);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.4);
    }

    scare() {
      if (!this.enabled) return;
      this.beep(190, 0.65, "sawtooth", 0.18);
      this.beep(840, 0.45, "square", 0.09);
    }

    win() {
      if (!this.enabled) return;
      this.beep(440, 0.15, "triangle", 0.1);
      setTimeout(() => this.beep(554, 0.15, "triangle", 0.1), 140);
      setTimeout(() => this.beep(659, 0.35, "triangle", 0.12), 280);
    }
  }

  const audio = new SoundEngine();

  function resetGame() {
    elapsed = 0;
    shake = 0;
    heartbeatTimer = 0;
    staticTimer = 0;
    pulseWave = null;
    particles = [];
    exitDoor.open = false;

    player = {
      x: 480,
      y: 525,
      r: 12,
      speed: 138,
      angle: -Math.PI / 2,
      lightOn: true,
      battery: 100,
      stamina: 100,
      pulseCharge: 100,
      noise: 0,
      tuningRelay: null,
    };

    stalker = {
      x: 110,
      y: 90,
      r: 14,
      speed: 78,
      state: "patrol", // "patrol" | "investigate" | "chase" | "stunned"
      target: { x: 110, y: 90 },
      stunTimer: 0,
      patrolIndex: 0,
      patrolPoints: [
        { x: 148, y: 140 },
        { x: 148, y: 292 },
        { x: 480, y: 292 },
        { x: 812, y: 292 },
        { x: 812, y: 140 },
        { x: 480, y: 120 },
        { x: 480, y: 292 },
        { x: 148, y: 420 },
        { x: 812, y: 420 },
      ],
      visibleAlpha: 0.25,
    };

    relays = [
      { id: 1, x: 196, y: 92, progress: 0, tuned: false, freq: "91.3" },   // GEN-01
      { id: 2, x: 752, y: 120, progress: 0, tuned: false, freq: "94.7" },  // RADIO LAB
      { id: 3, x: 196, y: 516, progress: 0, tuned: false, freq: "99.1" },  // STORAGE
      { id: 4, x: 754, y: 500, progress: 0, tuned: false, freq: "103.5" }, // BOILER
    ];

    for (const d of doors) d.openAmt = 0;

    updateHud();
  }

  function startGame() {
    audio.init();
    resetGame();
    mode = "playing";
    startScreen.classList.add("hidden");
    endScreen.classList.add("hidden");
    hud.classList.remove("hidden");
  }

  function endGame(won) {
    mode = won ? "win" : "lose";
    hud.classList.add("hidden");
    endScreen.classList.remove("hidden");
    audio.setProximity(0);

    const tunedCount = relays.filter((r) => r.tuned).length;
    endRelays.textContent = `${tunedCount} / ${relays.length}`;
    endTime.textContent = formatTime(elapsed);

    if (won) {
      endEyebrow.textContent = "TRANSMISSION LOCKED";
      endTitle.textContent = "SIGNAL SENT";
      endMessage.textContent = "You slipped through the bulkhead before the dark closed in.";
      audio.win();
    } else {
      endEyebrow.textContent = "TRANSMISSION LOST";
      endTitle.textContent = "SIGNAL SEVERED";
      endMessage.textContent = "It followed the static straight to you.";
      audio.scare();
    }
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  // Reusable collision utilities for walls, closed doors, future objects & hazards
  const Collision = {
    circleRect(cx, cy, r, rect) {
      const nx = clamp(cx, rect.x, rect.x + rect.w);
      const ny = clamp(cy, rect.y, rect.y + rect.h);
      const dx = cx - nx;
      const dy = cy - ny;
      return dx * dx + dy * dy < r * r;
    },

    circleCircle(ax, ay, ar, bx, by, br) {
      const dx = bx - ax;
      const dy = by - ay;
      const rr = ar + br;
      return dx * dx + dy * dy < rr * rr;
    },

    // Returns the solid sliding panel rectangles for a door while it is closed or closing
    doorPanels(door) {
      if (door.openAmt >= 0.85 && !door.locked) return [];
      const panels = [];
      if (door.axis === "h") {
        const half = door.w / 2;
        const slide = door.locked ? 0 : door.openAmt * (half - 4);
        const pw = half - slide;
        if (pw > 1) {
          panels.push({ x: door.x, y: door.y, w: pw, h: door.h });
          panels.push({ x: door.x + half + slide, y: door.y, w: pw, h: door.h });
        }
      } else {
        const half = door.h / 2;
        const slide = door.locked ? 0 : door.openAmt * (half - 4);
        const ph = half - slide;
        if (ph > 1) {
          panels.push({ x: door.x, y: door.y, w: door.w, h: ph });
          panels.push({ x: door.x, y: door.y + half + slide, w: door.w, h: ph });
        }
      }
      return panels;
    },

    // Collects all solid AABBs (walls, closed doors, and any extra object arrays)
    getSolidRects(extraRects = []) {
      const solids = walls.slice();
      for (const d of doors) {
        if (!d.openAmt || d.openAmt < 0.85 || d.locked) {
          solids.push(...Collision.doorPanels(d));
        }
      }
      if (!exitDoor.open) solids.push(exitDoor);
      for (const r of extraRects) solids.push(r);
      return solids;
    },

    // Pushes a circular entity cleanly out of any overlapping AABBs
    resolveCircleRects(entity, rects) {
      for (const rect of rects) {
        const nx = clamp(entity.x, rect.x, rect.x + rect.w);
        const ny = clamp(entity.y, rect.y, rect.y + rect.h);
        const dx = entity.x - nx;
        const dy = entity.y - ny;
        const dSq = dx * dx + dy * dy;

        if (dSq < entity.r * entity.r) {
          if (dSq > 0.0001) {
            const d = Math.sqrt(dSq);
            const overlap = entity.r - d;
            entity.x += (dx / d) * overlap;
            entity.y += (dy / d) * overlap;
          } else {
            // Center is inside rect: push out along nearest edge
            const left = entity.x - rect.x;
            const right = rect.x + rect.w - entity.x;
            const top = entity.y - rect.y;
            const bottom = rect.y + rect.h - entity.y;
            const minEdge = Math.min(left, right, top, bottom);
            if (minEdge === left) entity.x = rect.x - entity.r;
            else if (minEdge === right) entity.x = rect.x + rect.w + entity.r;
            else if (minEdge === top) entity.y = rect.y - entity.r;
            else entity.y = rect.y + rect.h + entity.r;
          }
        }
      }
    },

    // Checks a circular entity against any mix of rect {x,y,w,h} or circle {x,y,r} targets
    hitsAny(cx, cy, r, targets) {
      for (const t of targets) {
        if (typeof t.w === "number" && typeof t.h === "number") {
          if (Collision.circleRect(cx, cy, r, t)) return t;
        } else if (typeof t.r === "number") {
          if (Collision.circleCircle(cx, cy, r, t.x, t.y, t.r)) return t;
        }
      }
      return null;
    },
  };

  function moveWithCollisions(entity, dx, dy, extraRects = []) {
    const solids = Collision.getSolidRects(extraRects);
    const maxStep = 6;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / maxStep));
    const sx = dx / steps;
    const sy = dy / steps;

    for (let i = 0; i < steps; i++) {
      entity.x += sx;
      entity.y += sy;
      Collision.resolveCircleRects(entity, solids);
    }

    // Clamp inside outer playable bounds as a final safety net
    entity.x = clamp(entity.x, 20 + entity.r, W - 20 - entity.r);
    entity.y = clamp(entity.y, 20 + entity.r, H - 20 - entity.r);
  }

  function triggerPulse() {
    if (mode !== "playing" || player.pulseCharge < 100) return;
    player.pulseCharge = 0;
    pulseWave = { x: player.x, y: player.y, r: 10, maxR: 220, alpha: 1 };
    shake = 6;
    audio.pulse();

    const d = dist(player.x, player.y, stalker.x, stalker.y);
    if (d <= 220) {
      stalker.state = "stunned";
      stalker.stunTimer = 3.2;
      spawnBurst(stalker.x, stalker.y, "#6bd0ff", 16);
    } else {
      // Pulse sound can attract it from far away
      stalker.target = { x: player.x, y: player.y };
      if (stalker.state === "patrol") stalker.state = "investigate";
    }
  }

  function spawnBurst(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 90;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.4 + Math.random() * 0.35,
        color,
      });
    }
  }

  function update(dt) {
    if (mode !== "playing") return;

    elapsed += dt;
    shake = Math.max(0, shake - dt * 22);
    flicker = Math.random() < 0.04 ? 0.55 + Math.random() * 0.35 : 0.96 + Math.random() * 0.04;

    // Player aim toward mouse
    player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);

    // Movement input
    let ix = 0;
    let iy = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) iy -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) iy += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) ix -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) ix += 1;

    const moving = ix !== 0 || iy !== 0;
    if (moving) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
    }

    const sprinting = moving && (keys.has("ShiftLeft") || keys.has("ShiftRight")) && player.stamina > 4;
    const speed = sprinting ? player.speed * 1.52 : player.speed;

    if (sprinting) {
      player.stamina = Math.max(0, player.stamina - dt * 32);
      player.noise = 260;
    } else {
      player.stamina = Math.min(100, player.stamina + dt * 18);
      player.noise = moving ? 105 : 24;
    }

    moveWithCollisions(player, ix * speed * dt, iy * speed * dt);

    // Battery drain & recharge
    if (player.lightOn) {
      player.battery = Math.max(0, player.battery - dt * 2.1);
      if (player.battery <= 0) player.lightOn = false;
    } else {
      player.battery = Math.min(100, player.battery + dt * 5.2);
    }

    // Pulse recharge
    player.pulseCharge = Math.min(100, player.pulseCharge + dt * 11.5);

    // Relay tuning interaction
    let nearRelay = null;
    player.tuningRelay = null;
    for (const r of relays) {
      if (!r.tuned && dist(player.x, player.y, r.x, r.y) < 48) {
        nearRelay = r;
        break;
      }
    }

    const holdTune = keys.has("KeyE") || keys.has("Space");
    if (nearRelay && holdTune) {
      player.tuningRelay = nearRelay;
      nearRelay.progress = Math.min(1, nearRelay.progress + dt * 0.42);
      player.noise = 310;
      staticTimer -= dt;
      if (staticTimer <= 0) {
        staticTimer = 0.22;
        audio.beep(360 + nearRelay.progress * 520, 0.05, "square", 0.03);
      }

      if (nearRelay.progress >= 1) {
        nearRelay.tuned = true;
        spawnBurst(nearRelay.x, nearRelay.y, "#7ce8a6", 18);
        audio.beep(780, 0.2, "triangle", 0.12);
        stalker.target = { x: nearRelay.x, y: nearRelay.y };
        if (stalker.state !== "stunned") stalker.state = "investigate";
        shake = 5;
      }
    } else if (nearRelay && !holdTune) {
      nearRelay.progress = Math.max(0, nearRelay.progress - dt * 0.08);
    }

    // Unlock exit when all relays are tuned
    const tunedCount = relays.filter((r) => r.tuned).length;
    if (tunedCount === relays.length && !exitDoor.open) {
      exitDoor.open = true;
      audio.beep(520, 0.25, "sawtooth", 0.08);
    }

    // Check win condition at exit door
    if (
      exitDoor.open &&
      player.x > exitDoor.x &&
      player.x < exitDoor.x + exitDoor.w &&
      player.y < exitDoor.y + exitDoor.h + 26
    ) {
      endGame(true);
      return;
    }

    // Prompt text
    if (nearRelay) {
      promptEl.textContent = holdTune
        ? `Tuning Relay #${nearRelay.id}... ${Math.floor(nearRelay.progress * 100)}%`
        : `Hold [E] / [Space] to tune Relay #${nearRelay.id}`;
      promptEl.classList.remove("hidden");
    } else if (exitDoor.open) {
      promptEl.textContent = "Bulkhead Unlocked — Escape North!";
      promptEl.classList.remove("hidden");
    } else {
      promptEl.classList.add("hidden");
    }

    // Stalker AI
    const dToPlayer = dist(stalker.x, stalker.y, player.x, player.y);
    const detectRange = player.lightOn ? 235 + player.noise * 0.35 : 105 + player.noise * 0.55;
    const danger = clamp(1 - dToPlayer / 320, 0, 1);

    audio.setProximity(danger);
    dangerFlash.style.opacity = String(danger > 0.45 ? (danger - 0.45) * 0.9 : 0);

    if (danger > 0.4) {
      heartbeatTimer -= dt;
      if (heartbeatTimer <= 0) {
        heartbeatTimer = 1.05 - danger * 0.6;
        audio.heartbeat();
      }
    }

    if (stalker.state === "stunned") {
      stalker.stunTimer -= dt;
      if (stalker.stunTimer <= 0) stalker.state = "patrol";
    } else {
      if (dToPlayer < detectRange) {
        stalker.state = "chase";
        stalker.target = { x: player.x, y: player.y };
      } else if (stalker.state === "chase" && dToPlayer > detectRange + 85) {
        stalker.state = "investigate";
      }

      if (stalker.state === "patrol") {
        const pt = stalker.patrolPoints[stalker.patrolIndex];
        stalker.target = pt;
        if (dist(stalker.x, stalker.y, pt.x, pt.y) < 22) {
          stalker.patrolIndex = (stalker.patrolIndex + 1) % stalker.patrolPoints.length;
        }
      } else if (stalker.state === "investigate") {
        if (dist(stalker.x, stalker.y, stalker.target.x, stalker.target.y) < 24) {
          stalker.state = "patrol";
        }
      }

      const ang = Math.atan2(stalker.target.y - stalker.y, stalker.target.x - stalker.x);
      const stSpeed =
        stalker.state === "chase"
          ? 98 + tunedCount * 11
          : stalker.state === "investigate"
          ? 86 + tunedCount * 7
          : 66 + tunedCount * 6;
      moveWithCollisions(stalker, Math.cos(ang) * stSpeed * dt, Math.sin(ang) * stSpeed * dt);
    }

    // Player caught check
    if (stalker.state !== "stunned" && dToPlayer < player.r + stalker.r - 2) {
      endGame(false);
      return;
    }

    // Update pulse wave
    if (pulseWave) {
      pulseWave.r += dt * 480;
      pulseWave.alpha = clamp(1 - pulseWave.r / pulseWave.maxR, 0, 1);
      if (pulseWave.r >= pulseWave.maxR) pulseWave = null;
    }

    // Smoothly slide interior doors open when player or stalker approaches
    for (const d of doors) {
      const cx = d.x + d.w / 2;
      const cy = d.y + d.h / 2;
      const near =
        dist(player.x, player.y, cx, cy) < 76 || dist(stalker.x, stalker.y, cx, cy) < 76;
      const target = near ? 1 : 0;
      d.openAmt += (target - d.openAmt) * Math.min(1, dt * 8);
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    updateHud();
  }

  function updateHud() {
    const tunedCount = relays.filter((r) => r.tuned).length;
    relayCountEl.textContent = `${tunedCount} / ${relays.length}`;
    const nextRelay = relays.find((r) => !r.tuned);
    signalFreqEl.textContent = nextRelay ? `${nextRelay.freq} MHz` : "LOCKED";
    timerEl.textContent = formatTime(elapsed);
    batteryFill.style.width = `${player.battery}%`;
    staminaFill.style.width = `${player.stamina}%`;
    pulseFill.style.width = `${player.pulseCharge}%`;
  }

  function drawWorld() {
    // Concrete floor
    ctx.fillStyle = "#14181b";
    ctx.fillRect(0, 0, W, H);

    // Subtle tile grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.035)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Room floor tint zones & painted stencil labels
    ctx.font = "bold 12px Courier New, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const rm of rooms) {
      ctx.fillStyle = rm.tint;
      ctx.fillRect(rm.x, rm.y, rm.w, rm.h);
      ctx.fillStyle = "rgba(180, 210, 195, 0.14)";
      ctx.fillText(rm.name, rm.x + rm.w / 2, rm.y + rm.h / 2);
    }

    // Interior sliding steel doors
    for (const d of doors) {
      // Door frame track
      ctx.fillStyle = "#0e1215";
      ctx.fillRect(d.x, d.y, d.w, d.h);

      if (d.axis === "h") {
        const half = d.w / 2;
        const slide = d.openAmt * (half - 4);
        ctx.fillStyle = "#4d5961";
        ctx.fillRect(d.x, d.y + 1, half - slide, d.h - 2);
        ctx.fillRect(d.x + half + slide, d.y + 1, half - slide, d.h - 2);
        ctx.fillStyle = "#c9973b";
        ctx.fillRect(d.x + half - slide - 3, d.y + 1, 3, d.h - 2);
        ctx.fillRect(d.x + half + slide, d.y + 1, 3, d.h - 2);
      } else {
        const half = d.h / 2;
        const slide = d.openAmt * (half - 4);
        ctx.fillStyle = "#4d5961";
        ctx.fillRect(d.x + 1, d.y, d.w - 2, half - slide);
        ctx.fillRect(d.x + 1, d.y + half + slide, d.w - 2, half - slide);
        ctx.fillStyle = "#c9973b";
        ctx.fillRect(d.x + 1, d.y + half - slide - 3, d.w - 2, 3);
        ctx.fillRect(d.x + 1, d.y + half + slide, d.w - 2, 3);
      }
    }

    // Exit bulkhead door
    ctx.fillStyle = exitDoor.open ? "#3fd180" : "#5a2727";
    ctx.fillRect(exitDoor.x, exitDoor.y, exitDoor.w, exitDoor.h);
    ctx.strokeStyle = exitDoor.open ? "#b8ffcf" : "#a84a4a";
    ctx.lineWidth = 2;
    ctx.strokeRect(exitDoor.x, exitDoor.y, exitDoor.w, exitDoor.h);

    // Walls & pillars
    for (const w of walls) {
      ctx.fillStyle = "#22292f";
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.strokeStyle = "#36414a";
      ctx.lineWidth = 2;
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }

    // Relays
    for (const r of relays) {
      const glow = r.tuned ? "rgba(124, 232, 166, 0.28)" : "rgba(244, 193, 93, 0.18)";
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 26, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = r.tuned ? "#7ce8a6" : "#f4c15d";
      ctx.fillRect(r.x - 10, r.y - 10, 20, 20);
      ctx.strokeStyle = "#0a0e10";
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x - 10, r.y - 10, 20, 20);

      // Tuning progress ring
      if (!r.tuned && r.progress > 0) {
        ctx.strokeStyle = "#7ce8a6";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * r.progress);
        ctx.stroke();
      }
    }

    // Pulse wave
    if (pulseWave) {
      ctx.strokeStyle = `rgba(107, 208, 255, ${pulseWave.alpha})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pulseWave.x, pulseWave.y, pulseWave.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Particles
    for (const p of particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = clamp(p.life * 2, 0, 1);
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // Stalker entity
    const twitchX = (Math.random() - 0.5) * (stalker.state === "chase" ? 4 : 1.5);
    const twitchY = (Math.random() - 0.5) * (stalker.state === "chase" ? 4 : 1.5);
    ctx.save();
    ctx.translate(stalker.x + twitchX, stalker.y + twitchY);
    ctx.fillStyle = stalker.state === "stunned" ? "#6bd0ff" : "#0b090c";
    ctx.beginPath();
    ctx.arc(0, 0, stalker.r + 2, 0, Math.PI * 2);
    ctx.fill();

    // Glowing eyes
    ctx.fillStyle = stalker.state === "stunned" ? "#dff7ff" : "#ff3b4d";
    ctx.beginPath();
    ctx.arc(-5, -3, 2.5, 0, Math.PI * 2);
    ctx.arc(5, -3, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Player
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    ctx.fillStyle = "#c7d9ce";
    ctx.beginPath();
    ctx.arc(0, 0, player.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#22292f";
    ctx.fillRect(4, -3, 10, 6);
    ctx.restore();
  }

  function drawLighting() {
    lightCtx.globalCompositeOperation = "source-over";
    lightCtx.fillStyle = "rgba(2, 4, 6, 0.94)";
    lightCtx.fillRect(0, 0, W, H);

    lightCtx.globalCompositeOperation = "destination-out";

    // Soft ambient halo around player
    const ambient = lightCtx.createRadialGradient(
      player.x,
      player.y,
      10,
      player.x,
      player.y,
      player.lightOn ? 92 : 64
    );
    ambient.addColorStop(0, "rgba(0,0,0,0.95)");
    ambient.addColorStop(1, "rgba(0,0,0,0)");
    lightCtx.fillStyle = ambient;
    lightCtx.beginPath();
    lightCtx.arc(player.x, player.y, player.lightOn ? 92 : 64, 0, Math.PI * 2);
    lightCtx.fill();

    // Flashlight cone
    if (player.lightOn && player.battery > 0) {
      const coneLen = 290 * flicker;
      const spread = 0.42;
      const grad = lightCtx.createRadialGradient(
        player.x,
        player.y,
        12,
        player.x,
        player.y,
        coneLen
      );
      grad.addColorStop(0, "rgba(0,0,0,1)");
      grad.addColorStop(0.75, "rgba(0,0,0,0.72)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      lightCtx.fillStyle = grad;
      lightCtx.beginPath();
      lightCtx.moveTo(player.x, player.y);
      lightCtx.arc(player.x, player.y, coneLen, player.angle - spread, player.angle + spread);
      lightCtx.closePath();
      lightCtx.fill();
    }

    // Relay beacon lights
    for (const r of relays) {
      const rad = r.tuned ? 75 : 52;
      const rg = lightCtx.createRadialGradient(r.x, r.y, 4, r.x, r.y, rad);
      rg.addColorStop(0, "rgba(0,0,0,0.9)");
      rg.addColorStop(1, "rgba(0,0,0,0)");
      lightCtx.fillStyle = rg;
      lightCtx.beginPath();
      lightCtx.arc(r.x, r.y, rad, 0, Math.PI * 2);
      lightCtx.fill();
    }

    // Exit door glow when open
    if (exitDoor.open) {
      const eg = lightCtx.createRadialGradient(
        exitDoor.x + exitDoor.w / 2,
        exitDoor.y + exitDoor.h,
        8,
        exitDoor.x + exitDoor.w / 2,
        exitDoor.y + exitDoor.h,
        130
      );
      eg.addColorStop(0, "rgba(0,0,0,0.95)");
      eg.addColorStop(1, "rgba(0,0,0,0)");
      lightCtx.fillStyle = eg;
      lightCtx.beginPath();
      lightCtx.arc(exitDoor.x + exitDoor.w / 2, exitDoor.y + exitDoor.h, 130, 0, Math.PI * 2);
      lightCtx.fill();
    }

    ctx.drawImage(lightCanvas, 0, 0);
  }

  function render() {
    ctx.save();
    if (shake > 0) {
      const sx = (Math.random() - 0.5) * shake;
      const sy = (Math.random() - 0.5) * shake;
      ctx.translate(sx, sy);
    }
    drawWorld();
    drawLighting();
    ctx.restore();
  }

  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTime) / 1000 || 0.016);
    lastTime = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Event listeners
  window.addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (mode === "playing") {
      if (e.code === "KeyF") player.lightOn = !player.lightOn;
      if (e.code === "KeyQ") triggerPulse();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * W;
    mouse.y = ((e.clientY - rect.top) / rect.height) * H;
  });

  canvas.addEventListener("mousedown", (e) => {
    if (mode !== "playing") return;
    if (e.button === 0) triggerPulse();
    if (e.button === 2) player.lightOn = !player.lightOn;
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  startBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);

  // Initialize first frame
  resetGame();
  requestAnimationFrame(loop);
})();
