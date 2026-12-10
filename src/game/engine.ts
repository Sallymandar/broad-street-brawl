import { mayorById, type MayorId } from "./roster";
import { spriteUrl } from "./sheets";

export const VIEW_W = 960;
export const VIEW_H = 540;

const LANE_TOP = 368;
const LANE_BOT = 508;
const WORLD_W = 3600;
const STEP = 1 / 60;

type Phase = "title" | "play" | "win" | "lose";
type PickupKind = "steak" | "pretzel" | "pipe" | "beer";

type Floater = { x: number; y: number; text: string; life: number; vy: number };

type Actor = {
  id: number;
  kind: "player" | "enemy" | "pickup" | "boom";
  x: number;
  y: number;
  facing: number;
  hp: number;
  maxHp: number;
  state: "idle" | "walk" | "attack" | "hurt" | "special" | "down";
  timer: number;
  frame: number;
  frameT: number;
  iFrames: number;
  attackLive: boolean;
  comboStep: number;
  comboWindow: number;
  elite: boolean;
  pickup: PickupKind | null;
  pipe: number;
  bugged: number;
  dead: boolean;
};

export type Hud = {
  name: string;
  hp: number;
  maxHp: number;
  special: number;
  score: number;
  best: number;
  wave: number;
  waves: number;
  combo: number;
  banner: string;
  pipe: boolean;
};

type Hooks = {
  onPhase: (phase: Phase) => void;
  onHud: (hud: Hud) => void;
};

const BEST_KEY = "broad-street-brawl-best";

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`missing ${src}`));
    img.src = spriteUrl(src);
  });
}

export class Brawl {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private hooks: Hooks;
  private keys = new Set<string>();
  private qa: Set<string> | null = null;
  private raf = 0;
  private acc = 0;
  private last = 0;
  private phase: Phase = "title";
  private mayor: MayorId = "rizzo";
  private sprites = new Map<string, HTMLImageElement>();
  private street: HTMLImageElement | null = null;
  private player!: Actor;
  private actors: Actor[] = [];
  private nextId = 1;
  private cam = 0;
  private shake = 0;
  private hitstop = 0;
  private score = 0;
  private best = 0;
  private special = 0;
  private wave = 1;
  private readonly waves = 3;
  private toSpawn = 0;
  private spawnT = 0;
  private banner = "";
  private bannerT = 0;
  private combo = 0;
  private comboT = 0;
  private floaters: Floater[] = [];
  private booms: { x: number; y: number; t: number; r: number }[] = [];
  private charges: { x: number; y: number; t: number }[] = [];
  private audio: AudioContext | null = null;
  private attract = 0;
  private destroyed = false;
  private vx = 0;

  constructor(canvas: HTMLCanvasElement, hooks: Hooks) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    this.ctx = ctx;
    this.hooks = hooks;
    try {
      this.best = Number(localStorage.getItem(BEST_KEY) || 0) || 0;
    } catch {
      this.best = 0;
    }
    this.resetPlayer();
    this.bind();
    this.preload();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    this.publish();
    this.expose();
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    if (window.__controlsTest) delete window.__controlsTest;
  }

  hold(code: string, down: boolean) {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
    if (down) this.unlock();
  }

  setKeys(codes: string[]) {
    this.qa = codes.length ? new Set(codes) : null;
  }

  held(): Set<string> {
    return this.qa ?? this.keys;
  }

  toTitle() {
    this.phase = "title";
    this.actors = [];
    this.charges = [];
    this.booms = [];
    this.hooks.onPhase("title");
  }

  start(id: MayorId) {
    this.unlock();
    this.mayor = id;
    this.phase = "play";
    this.score = 0;
    this.special = 0;
    this.wave = 1;
    this.combo = 0;
    this.comboT = 0;
    this.floaters = [];
    this.booms = [];
    this.charges = [];
    this.actors = [];
    this.resetPlayer();
    this.queueWave();
    this.banner = "Kensington — keep the ward";
    this.bannerT = 2.2;
    this.hooks.onPhase("play");
    this.tone(180, 0.08, "square");
  }

  private resetPlayer() {
    const m = mayorById(this.mayor);
    this.player = {
      id: 0,
      kind: "player",
      x: 280,
      y: 450,
      facing: 1,
      hp: m.hp,
      maxHp: m.hp,
      state: "idle",
      timer: 0,
      frame: 0,
      frameT: 0,
      iFrames: 0,
      attackLive: false,
      comboStep: 0,
      comboWindow: 0,
      elite: false,
      pickup: null,
      pipe: 0,
      bugged: 0,
      dead: false,
    };
    this.cam = 0;
  }

  private queueWave() {
    const counts = [3, 4, 5];
    this.toSpawn = counts[this.wave - 1] ?? 4;
    this.spawnT = 0.4;
  }

  private bind() {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const move = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "KeyA", "KeyD", "KeyW", "KeyS", "KeyJ", "KeyK", "KeyL"].includes(e.code);
    if (move) e.preventDefault();
    this.keys.add(e.code);
    if (e.code === "KeyJ" || e.code === "Space" || e.code === "KeyK") this.tryAttack();
    if (e.code === "KeyL") this.trySpecial();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
  };

  pressAttack() {
    this.unlock();
    this.tryAttack();
  }

  pressSpecial() {
    this.unlock();
    this.trySpecial();
  }

  private unlock() {
    if (!this.audio) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.audio = new AC();
    }
    if (this.audio?.state === "suspended") void this.audio.resume();
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain = 0.05) {
    if (!this.audio) return;
    const t = this.audio.currentTime;
    const osc = this.audio.createOscillator();
    const g = this.audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.audio.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  private async preload() {
    const ids = ["ashbridge", "rizzo", "goode", "street", "thug", "pickups"];
    await Promise.all(
      ids.map(async (id) => {
        try {
          const img = await loadImage(`/game/${id}/sheet.png`);
          this.sprites.set(id, img);
        } catch {
          /* sheet may still be processing */
        }
      }),
    );
    try {
      this.street = await loadImage("/game/street.jpg");
    } catch {
      this.street = null;
    }
  }

  private expose() {
    window.__controlsTest = {
      getX: () => this.player.x,
      getYaw: () => this.player.facing,
      getSpeed: () => Math.abs(this.vx),
      setKeys: (codes: string[]) => this.setKeys(codes),
      getFacing: () => this.player.facing,
    };
  }

  private playerVx() {
    const h = this.held();
    let x = 0;
    if (h.has("KeyA") || h.has("ArrowLeft")) x -= 1;
    if (h.has("KeyD") || h.has("ArrowRight")) x += 1;
    return x;
  }

  private frame = (now: number) => {
    if (this.destroyed) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.acc += dt;
    while (this.acc >= STEP) {
      this.step(STEP);
      this.acc -= STEP;
    }
    this.draw();
    this.publish();
    this.raf = requestAnimationFrame(this.frame);
  };

  private step(dt: number) {
    this.attract += dt;
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      this.decayFx(dt);
      return;
    }
    if (this.phase === "title") {
      this.player.x = 420 + Math.sin(this.attract * 0.7) * 80;
      this.player.facing = Math.cos(this.attract * 0.7) > 0 ? 1 : -1;
      this.player.state = "walk";
      this.player.frameT += dt;
      if (this.player.frameT > 0.14) {
        this.player.frameT = 0;
        this.player.frame = (this.player.frame + 1) % 4;
      }
      this.cam = clamp(this.player.x - VIEW_W * 0.42, 0, WORLD_W - VIEW_W);
      return;
    }
    if (this.phase !== "play") return;

    this.tickPlayer(dt);
    this.tickSpawns(dt);
    this.tickEnemies(dt);
    this.tickCharges(dt);
    this.tickPickups(dt);
    this.decayFx(dt);

    if (this.player.hp <= 0 && this.player.state !== "down") {
      this.player.state = "down";
      this.player.timer = 1.1;
      this.tone(90, 0.3, "sawtooth", 0.06);
    }
    if (this.player.state === "down") {
      this.player.timer -= dt;
      if (this.player.timer <= 0) this.finish(false);
    }

    const alive = this.actors.some((a) => a.kind === "enemy" && !a.dead);
    if (!alive && this.toSpawn <= 0 && this.player.state !== "down") {
      if (this.bannerT <= 0 && this.wave < this.waves) {
        this.wave += 1;
        this.queueWave();
        this.banner = this.wave === this.waves ? "Last push — the ward boss is out" : `Wave ${this.wave}`;
        this.bannerT = 1.6;
        this.tone(320, 0.1, "square");
      } else if (this.bannerT <= 0 && this.wave >= this.waves) {
        this.finish(true);
      }
    }
  }

  private tickPlayer(dt: number) {
    const p = this.player;
    const m = mayorById(this.mayor);
    p.iFrames = Math.max(0, p.iFrames - dt);
    p.pipe = Math.max(0, p.pipe - dt);
    if (p.state !== "attack") {
      p.comboWindow = Math.max(0, p.comboWindow - dt);
      if (p.comboWindow <= 0) p.comboStep = 0;
    }
    if (p.state === "down") return;

    const locked = p.state === "attack" || p.state === "hurt" || p.state === "special";
    if (locked) this.vx = 0;
    if (locked) {
      p.timer -= dt;
      if (p.state === "attack") {
        const hitAt = 0.1;
        const total = 0.32;
        if (!p.attackLive && p.timer < total - hitAt && p.timer > total - hitAt - 0.12) {
          p.attackLive = true;
          this.playerStrike();
        }
        if (p.timer <= 0) {
          p.state = "idle";
          p.attackLive = false;
          p.comboWindow = 0.38;
        }
      } else if (p.timer <= 0) {
        p.state = "idle";
      }
    }

    if (!locked) {
      const h = this.held();
      let mx = 0;
      let my = 0;
      if (h.has("KeyA") || h.has("ArrowLeft")) mx -= 1;
      if (h.has("KeyD") || h.has("ArrowRight")) mx += 1;
      if (h.has("KeyW") || h.has("ArrowUp")) my -= 1;
      if (h.has("KeyS") || h.has("ArrowDown")) my += 1;
      const len = Math.hypot(mx, my) || 1;
      const spd = m.speed * (p.pipe > 0 ? 1.05 : 1);
      p.x = clamp(p.x + (mx / len) * spd * dt, 80, WORLD_W - 80);
      p.y = clamp(p.y + (my / len) * spd * 0.72 * dt, LANE_TOP, LANE_BOT);
      if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
      const moving = mx !== 0 || my !== 0;
      this.vx = moving ? (mx / len) * spd : 0;
      p.state = moving ? "walk" : "idle";
      if (moving) {
        p.frameT += dt;
        if (p.frameT > 0.12) {
          p.frameT = 0;
          p.frame = (p.frame + 1) % 4;
        }
      } else {
        p.frame = 0;
      }
    }

    this.cam = clamp(p.x - VIEW_W * 0.42, 0, WORLD_W - VIEW_W);
  }

  private tryAttack() {
    if (this.phase !== "play") return;
    const p = this.player;
    if (p.state === "down" || p.state === "hurt" || p.state === "special") return;
    if (p.state === "attack") return;
    const step = p.comboWindow > 0 ? (p.comboStep + 1) % 3 : 0;
    p.comboStep = step;
    p.state = "attack";
    p.timer = 0.28 + step * 0.02;
    p.attackLive = false;
    p.x += p.facing * (10 + step * 6);
    this.tone(220 + step * 60, 0.05, "square", 0.04);
  }

  private trySpecial() {
    if (this.phase !== "play") return;
    const p = this.player;
    if (p.state === "down" || p.state === "hurt" || p.state === "attack" || p.state === "special") return;
    if (this.special < 100) return;
    this.special = 0;
    p.state = "special";
    p.timer = 0.45;
    this.shake = 7;
    const m = this.mayor;
    if (m === "goode") {
      this.charges.push({ x: p.x + p.facing * 140, y: p.y, t: 0.7 });
      this.banner = "Charge set";
      this.bannerT = 0.8;
      this.tone(140, 0.16, "sawtooth", 0.05);
    } else if (m === "street") {
      for (const e of this.actors) {
        if (e.kind === "enemy" && !e.dead) e.bugged = 4.2;
      }
      p.hp = Math.min(p.maxHp, p.hp + 14);
      this.floaters.push({ x: p.x, y: p.y - 110, text: "BUGGED", life: 0.8, vy: -30 });
      this.tone(520, 0.12, "triangle", 0.05);
    } else {
      this.playerStrike(m === "rizzo" ? 150 : 110, m === "rizzo" ? 2.1 : 1.7);
      this.tone(90, 0.12, "square", 0.06);
    }
  }

  private playerStrike(reach = 78, mul = 1) {
    const p = this.player;
    const m = mayorById(this.mayor);
    const dmg = Math.round(m.damage * (1 + p.comboStep * 0.25) * (p.pipe > 0 ? 1.55 : 1) * mul);
    let hits = 0;
    for (const e of this.actors) {
      if (e.kind !== "enemy" || e.dead || e.state === "down" || e.iFrames > 0) continue;
      const dx = e.x - p.x;
      const inFront = p.facing > 0 ? dx > -10 && dx < reach : dx < 10 && dx > -reach;
      if (!inFront || Math.abs(e.y - p.y) > 42) continue;
      this.hurtEnemy(e, dmg);
      hits += 1;
    }
    if (hits) {
      this.hitstop = 0.045 + p.comboStep * 0.01;
      this.shake = 3 + hits;
      this.special = Math.min(100, this.special + 12 * hits);
      this.combo += hits;
      this.comboT = 1.4;
    }
  }

  private hurtEnemy(e: Actor, dmg: number) {
    const scaled = e.bugged > 0 ? Math.round(dmg * 1.45) : dmg;
    e.hp -= scaled;
    e.state = "hurt";
    e.timer = 0.22;
    e.x += this.player.facing * 16;
    this.floaters.push({
      x: e.x,
      y: e.y - 120,
      text: String(scaled),
      life: 0.55,
      vy: -40,
    });
    this.tone(160, 0.04, "square", 0.03);
    if (e.hp <= 0) {
      e.dead = true;
      e.state = "down";
      const gain = (e.elite ? 500 : 100) * (1 + Math.min(this.combo, 8) * 0.1);
      this.score += Math.round(gain);
      this.special = Math.min(100, this.special + (e.elite ? 40 : 18));
      if (Math.random() < (e.elite ? 1 : 0.45)) this.dropPickup(e.x, e.y);
      this.tone(80, 0.1, "triangle", 0.04);
    }
  }

  private dropPickup(x: number, y: number) {
    const kinds: PickupKind[] = ["steak", "pretzel", "pipe", "beer"];
    const pickup = kinds[Math.floor(Math.random() * kinds.length)];
    this.actors.push({
      id: this.nextId++,
      kind: "pickup",
      x,
      y: clamp(y, LANE_TOP, LANE_BOT),
      facing: 1,
      hp: 1,
      maxHp: 1,
      state: "idle",
      timer: 8,
      frame: 0,
      frameT: 0,
      iFrames: 0,
      attackLive: false,
      comboStep: 0,
      comboWindow: 0,
      elite: false,
      pickup,
      pipe: 0,
      bugged: 0,
      dead: false,
    });
  }

  private tickPickups(dt: number) {
    const p = this.player;
    for (const a of this.actors) {
      if (a.kind !== "pickup" || a.dead) continue;
      a.timer -= dt;
      a.frameT += dt;
      if (a.timer <= 0) a.dead = true;
      if (Math.abs(a.x - p.x) < 36 && Math.abs(a.y - p.y) < 36 && p.state !== "down") {
        a.dead = true;
        this.takePickup(a.pickup);
      }
    }
    this.actors = this.actors.filter((a) => !a.dead || a.kind === "enemy");
    this.actors = this.actors.filter((a) => !(a.dead && a.kind === "enemy" && a.timer < -0.4));
  }

  private takePickup(kind: PickupKind | null) {
    const p = this.player;
    if (kind === "steak") {
      p.hp = Math.min(p.maxHp, p.hp + 34);
      this.floaters.push({ x: p.x, y: p.y - 100, text: "STEAK", life: 0.7, vy: -20 });
    } else if (kind === "pretzel") {
      p.hp = Math.min(p.maxHp, p.hp + 16);
      this.floaters.push({ x: p.x, y: p.y - 100, text: "PRETZEL", life: 0.7, vy: -20 });
    } else if (kind === "pipe") {
      p.pipe = 8;
      this.floaters.push({ x: p.x, y: p.y - 100, text: "PIPE", life: 0.7, vy: -20 });
    } else if (kind === "beer") {
      this.special = Math.min(100, this.special + 45);
      this.floaters.push({ x: p.x, y: p.y - 100, text: "CHEAP BEER", life: 0.7, vy: -20 });
    }
    this.tone(400, 0.08, "triangle", 0.04);
  }

  private tickSpawns(dt: number) {
    if (this.toSpawn <= 0) return;
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = 0.7;
    this.toSpawn -= 1;
    const elite = this.wave === this.waves && this.toSpawn === 0;
    const fromRight = Math.random() > 0.35;
    const x = fromRight ? this.cam + VIEW_W + 60 : this.cam - 60;
    const y = LANE_TOP + Math.random() * (LANE_BOT - LANE_TOP);
    const hp = (elite ? 220 : 46 + this.wave * 10);
    this.actors.push({
      id: this.nextId++,
      kind: "enemy",
      x: clamp(x, 40, WORLD_W - 40),
      y,
      facing: fromRight ? -1 : 1,
      hp,
      maxHp: hp,
      state: "walk",
      timer: 0,
      frame: 0,
      frameT: 0,
      iFrames: 0.4,
      attackLive: false,
      comboStep: 0,
      comboWindow: 0,
      elite,
      pickup: null,
      pipe: 0,
      bugged: 0,
      dead: false,
    });
    if (elite) {
      this.banner = "Ward boss";
      this.bannerT = 1.4;
    }
  }

  private tickEnemies(dt: number) {
    const p = this.player;
    for (const e of this.actors) {
      if (e.kind !== "enemy" || e.dead) {
        if (e.kind === "enemy" && e.dead) e.timer -= dt;
        continue;
      }
      e.bugged = Math.max(0, e.bugged - dt);
      e.iFrames = Math.max(0, e.iFrames - dt);
      const slow = e.bugged > 0 ? 0.45 : 1;
      if (e.state === "hurt" || e.state === "attack") {
        e.timer -= dt;
        if (e.state === "attack") {
          const wind = e.elite ? 0.55 : 0.42;
          if (!e.attackLive && e.timer < wind - 0.18) {
            e.attackLive = true;
            this.enemyStrike(e);
          }
          if (e.timer <= 0) e.state = "idle";
        } else if (e.timer <= 0) e.state = "idle";
        continue;
      }
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy);
      const reach = e.elite ? 70 : 54;
      if (p.state !== "down" && dist < reach && Math.abs(dy) < 36) {
        e.state = "attack";
        e.timer = e.elite ? 0.55 : 0.42;
        e.attackLive = false;
        e.facing = dx >= 0 ? 1 : -1;
      } else {
        const spd = (e.elite ? 70 : 95 + this.wave * 8) * slow;
        if (dist > 8) {
          e.x += (dx / dist) * spd * dt;
          e.y = clamp(e.y + (dy / dist) * spd * 0.75 * dt, LANE_TOP, LANE_BOT);
          e.facing = dx >= 0 ? 1 : -1;
        }
        e.state = "walk";
        e.frameT += dt * slow;
        if (e.frameT > 0.18) {
          e.frameT = 0;
          e.frame = e.frame === 0 ? 1 : 0;
        }
      }
    }
  }

  private enemyStrike(e: Actor) {
    const p = this.player;
    if (p.state === "down" || p.iFrames > 0) return;
    const dx = p.x - e.x;
    const inFront = e.facing > 0 ? dx > -8 && dx < 72 : dx < 8 && dx > -72;
    if (!inFront || Math.abs(p.y - e.y) > 40) return;
    const dmg = e.elite ? 16 : 8 + this.wave;
    p.hp = Math.max(0, p.hp - dmg);
    p.state = "hurt";
    p.timer = 0.28;
    p.iFrames = 0.55;
    p.x += e.facing * 18;
    this.shake = e.elite ? 8 : 4;
    this.hitstop = 0.05;
    this.combo = 0;
    this.floaters.push({ x: p.x, y: p.y - 110, text: String(dmg), life: 0.5, vy: -24 });
    this.tone(110, 0.08, "sawtooth", 0.05);
  }

  private tickCharges(dt: number) {
    for (const c of this.charges) c.t -= dt;
    const ripe = this.charges.filter((c) => c.t <= 0);
    this.charges = this.charges.filter((c) => c.t > 0);
    for (const c of ripe) {
      this.booms.push({ x: c.x, y: c.y, t: 0.35, r: 120 });
      this.shake = 10;
      this.tone(70, 0.2, "sawtooth", 0.07);
      for (const e of this.actors) {
        if (e.kind !== "enemy" || e.dead) continue;
        if (Math.hypot(e.x - c.x, e.y - c.y) < 130) this.hurtEnemy(e, 36);
      }
      const p = this.player;
      if (Math.hypot(p.x - c.x, p.y - c.y) < 90 && p.iFrames <= 0 && p.state !== "down") {
        p.hp = Math.max(0, p.hp - 8);
        this.floaters.push({ x: p.x, y: p.y - 90, text: "BACKBLAST", life: 0.6, vy: -20 });
      }
    }
    for (const b of this.booms) b.t -= dt;
    this.booms = this.booms.filter((b) => b.t > 0);
  }

  private decayFx(dt: number) {
    this.shake = Math.max(0, this.shake - dt * 18);
    this.bannerT = Math.max(0, this.bannerT - dt);
    this.comboT = Math.max(0, this.comboT - dt);
    if (this.comboT === 0) this.combo = 0;
    for (const f of this.floaters) {
      f.life -= dt;
      f.y += f.vy * dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  private finish(win: boolean) {
    this.phase = win ? "win" : "lose";
    if (this.score > this.best) {
      this.best = this.score;
      try {
        localStorage.setItem(BEST_KEY, String(this.best));
      } catch {
        /* ignore */
      }
    }
    this.hooks.onPhase(this.phase);
    this.tone(win ? 480 : 70, 0.25, win ? "square" : "sawtooth", 0.06);
  }

  private publish() {
    const p = this.player;
    const m = mayorById(this.mayor);
    this.hooks.onHud({
      name: m.name,
      hp: p.hp,
      maxHp: p.maxHp,
      special: this.special,
      score: this.score,
      best: this.best,
      wave: this.wave,
      waves: this.waves,
      combo: this.comboT > 0 ? this.combo : 0,
      banner: this.bannerT > 0 ? this.banner : "",
      pipe: p.pipe > 0,
    });
  }

  private draw() {
    const ctx = this.ctx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const scale = Math.min(w / VIEW_W, h / VIEW_H);
    const ox = (w - VIEW_W * scale) / 2;
    const oy = (h - VIEW_H * scale) / 2;
    ctx.fillStyle = "#0c0a09";
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake;
    ctx.translate(sx, sy);
    this.drawWorld(ctx);
    ctx.restore();
  }

  private drawWorld(ctx: CanvasRenderingContext2D) {
    const img = this.street;
    if (img) {
      const par = this.cam * 0.45;
      const ih = VIEW_H;
      const iw = (img.width / img.height) * ih;
      const start = -((par % iw) + iw) % iw;
      for (let x = start; x < VIEW_W; x += iw - 1) {
        ctx.drawImage(img, x, 0, iw, ih);
      }
    } else {
      ctx.fillStyle = "#1a140f";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    ctx.fillStyle = "rgba(12,10,8,0.28)";
    ctx.fillRect(0, LANE_TOP - 20, VIEW_W, VIEW_H - LANE_TOP + 20);

    const drawables: { y: number; draw: () => void }[] = [];
    drawables.push({ y: this.player.y, draw: () => this.drawActor(ctx, this.player) });
    for (const a of this.actors) {
      if (a.dead && a.kind === "enemy") continue;
      drawables.push({ y: a.y, draw: () => this.drawActor(ctx, a) });
    }
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();

    for (const c of this.charges) {
      const x = c.x - this.cam;
      ctx.strokeStyle = "#f0b429";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, c.y - 40, 18 + Math.sin(c.t * 20) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const b of this.booms) {
      const x = b.x - this.cam;
      ctx.fillStyle = `rgba(226,74,42,${b.t * 1.6})`;
      ctx.beginPath();
      ctx.arc(x, b.y - 30, b.r * (1 - b.t), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = "700 18px 'Source Sans 3', sans-serif";
    ctx.textAlign = "center";
    for (const f of this.floaters) {
      ctx.fillStyle = "#f4efe6";
      ctx.fillText(f.text, f.x - this.cam, f.y);
    }
  }

  private drawActor(ctx: CanvasRenderingContext2D, a: Actor) {
    const x = a.x - this.cam;
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(x, a.y + 4, a.elite ? 36 : 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    if (a.kind === "pickup" && a.pickup) {
      const sheet = this.sprites.get("pickups");
      const col = { steak: 0, pretzel: 1, pipe: 0, beer: 1 }[a.pickup];
      const row = a.pickup === "pipe" || a.pickup === "beer" ? 1 : 0;
      if (sheet) this.blit(ctx, sheet, col, row, x, a.y, 72, 72, false);
      return;
    }

    const key = a.kind === "player" ? this.mayor : "thug";
    const sheet = this.sprites.get(key);
    let col = 0;
    let row = 0;
    if (a.kind === "enemy") {
      if (a.state === "attack") {
        col = a.timer > 0.2 ? 1 : 0;
        row = a.timer > 0.2 ? 0 : 1;
      } else if (a.state === "hurt") {
        col = 1;
        row = 1;
      } else {
        const f = a.frame % 4;
        col = f % 2;
        row = f < 2 ? 0 : 1;
      }
    } else if (a.state === "walk") {
      const f = a.frame % 4;
      col = f % 2;
      row = f < 2 ? 0 : 1;
    } else if (a.state === "attack" || a.state === "special") {
      col = 1;
      row = 0;
    } else if (a.state === "hurt" || a.state === "down") {
      col = 0;
      row = 1;
    }

    const h = a.elite ? 250 : a.kind === "player" ? 210 : 190;
    const flip = a.kind === "enemy" ? a.facing > 0 : a.facing < 0;
    const bob = a.state === "attack" ? -6 : 0;
    if (sheet) {
      if (a.iFrames > 0 && Math.floor(a.iFrames * 20) % 2 === 0 && a.kind === "player") {
        ctx.globalAlpha = 0.55;
      }
      this.blit(ctx, sheet, col, row, x, a.y + bob, h * 0.72, h, flip);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = a.kind === "player" ? "#e24a2a" : "#3a322a";
      ctx.fillRect(x - 18, a.y - 80, 36, 80);
    }

    if (a.kind === "enemy" && !a.dead) {
      const bw = a.elite ? 70 : 46;
      ctx.fillStyle = "#1c1814";
      ctx.fillRect(x - bw / 2, a.y - (a.elite ? 230 : 180), bw, 5);
      ctx.fillStyle = a.bugged > 0 ? "#f0b429" : "#e24a2a";
      ctx.fillRect(x - bw / 2, a.y - (a.elite ? 230 : 180), bw * clamp(a.hp / a.maxHp, 0, 1), 5);
    }
  }

  private blit(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    col: number,
    row: number,
    x: number,
    feet: number,
    dw: number,
    dh: number,
    flip: boolean,
  ) {
    const cw = img.width / 2;
    const ch = img.height / 2;
    ctx.save();
    ctx.translate(x, feet);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(img, col * cw, row * ch, cw, ch, -dw / 2, -dh, dw, dh);
    ctx.restore();
  }
}

declare global {
  interface Window {
    __controlsTest?: {
      getX: () => number;
      getYaw: () => number;
      getSpeed: () => number;
      setKeys: (codes: string[]) => void;
      getFacing: () => number;
    };
  }
}
