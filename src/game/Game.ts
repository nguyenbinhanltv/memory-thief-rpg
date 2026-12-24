import { MathUtils, NoToneMapping, PCFShadowMap, Scene, Vector3, WebGLRenderer } from "three";
import { Soundscape } from "./audio/Soundscape";
import { CALL, THROATS } from "./audio/speech";
import { wireSound } from "./audio/wireSound";
import { CombatSystem, RECLAIM_BELOW } from "./combat/CombatSystem";
import type { DenyReason } from "./combat/CombatSystem";
import { SPAWN_TIME } from "./combat/EnemyAI";
import type { EnemyAI } from "./combat/EnemyAI";
import { angleDelta, ASH, BLADES, ENEMIES, PARRY_LEAD, PLEA, SKILLS, SOLDIER_CARD, STANDS_UP, STOLEN_CARDS, SWALLOWED_MOVE } from "./combat/moves";
import type { MoveId, SkillDef } from "./combat/moves";
import { CameraRig } from "./engine/CameraRig";
import { DisposalRegistry } from "./engine/DisposalRegistry";
import { Encounter, WAY } from "./engine/Encounter";
import { cappedPixelRatio, GameLoop } from "./engine/GameLoop";
import { Input } from "./engine/Input";
import { Resolution } from "./engine/Resolution";
import type { Command } from "./engine/Input";
import { MemoryEngine, STOLEN_DECAY } from "./engine/MemoryEngine";
import type { MemoryCard } from "./engine/MemoryEngine";
import { createRandom } from "./engine/random";
import { bossSays } from "./narrative/bossVoice";
import type { BossFacts, BossMoment } from "./narrative/bossVoice";
import { around, hides } from "./engine/around";
import type { Body } from "./engine/around";
import { framed, leaveFrame } from "./frame";
import { previewBurn } from "./narrative/consequences";
import type { BurnFate } from "./narrative/consequences";
import { exportRun } from "./narrative/endings";
import { saveFaces, savedFaces } from "./narrative/faces";
import { lastWords, wholeWords } from "./narrative/lastWords";
import { NPCSystem } from "./narrative/NPCSystem";
import type { SpokenLine } from "./narrative/NPCSystem";
import { PLAQUE } from "./narrative/plaque";
import { WITNESS } from "./narrative/witness";
import { lastEnding, rememberEnding } from "./narrative/seenEndings";
import { objectiveFor } from "./narrative/objective";
import type { Domain, Vec2 } from "./types";
import { UiBridge } from "./UiBridge";
import type { Voice } from "./UiBridge";
import { InkMaterials, inkShared } from "./vfx/inkMaterial";
import { lampFire, MOVE_STROKES, SKILL_STROKES, SKILL_TONE } from "./vfx/strokes";
import { Vfx } from "./vfx/Vfx";
import type { Tone } from "./vfx/Vfx";
import { BLANK_WORLD, worldLayers } from "./vfx/worldLayers";
import type { WorldLayers } from "./vfx/worldLayers";
import { WorldMemoryPass } from "./vfx/worldMemoryPass";
import { EnemyView, MentorView, RoninView } from "./world/ActorView";
import { Shade } from "./world/Shade";
import { eyeParts } from "./world/Eyes";
import type { EyeParts } from "./world/Eyes";
import { LastPicture } from "./world/LastPicture";
import { Arena } from "./world/Arena";
import { Assets } from "./world/Assets";
import { deathTime } from "./world/dissolve";
import { t, tr } from "../i18n";

const TALK_RANGE = 2.6;
const BARK_TIME = 5.2;
const PURGE_DELAY = 0.65;
/** As long as the voice animation in styles.css. */
const VOICE_TIME = 4.2;
/** Nobody's enemy, and still to be seen. */
const STAYS = new Set(["pupil", "empty", "home"]);
/** What the master called him. The screen never shows it before it is his again. */
const HIS_NAME = "Vãn Quy";
/** The way down begins under the board. */
const GATE = { x: 0, z: -13 };
/** How long the boss waits before he remarks on a fire: the master speaks first. */
const REMARK = 2.8;
/** A fall gives time to look at what goes: seconds, and the share of them before the fire. */
/** What the bar says over somebody who was refused a name. */
const NAMELESS = "Nó đi mà không có tên";
/** The world while the ronin goes down. */
const FALLING = 0.12;
const OWN_MEMORIES = PLAQUE.length - 1;
/** How much of a loss is shown while it is only a thought. The rest belongs to the fire. */
const THOUGHT: Record<keyof WorldLayers, number> = { saturation: 0.7, ink: 0.7, sky: 0.7, lantern: 0.94, reflection: 0.9 };
const BURN = { life: 2.4, hold: 0.36 };
/** In the middle of a fight there is less. */
const BLAZE = { life: 1.5, hold: 0.16 };
const HUD_INTERVAL = 1 / 20;
/** What the boss was called before he ate everything, this name included. */
const TRUE_NAME = t("Tuyết Hành");

export interface GameOptions {
  seed?: number;
}

/** Owns the renderer, the simulation and every GPU resource. React only mounts it. */
export class Game {
  readonly ui: UiBridge;
  readonly memory: MemoryEngine;
  readonly npc: NPCSystem;
  readonly loop: GameLoop;
  readonly rig = new CameraRig();
  readonly registry = new DisposalRegistry();
  readonly renderer: WebGLRenderer;
  readonly pass: WorldMemoryPass;
  readonly scene = new Scene();
  combat!: CombatSystem;
  encounter!: Encounter;
  vfx!: Vfx;
  arena!: Arena;

  private readonly host: HTMLElement;
  private readonly input: Input;
  private readonly materials: InkMaterials;
  private readonly seed: number;
  private random: () => number;
  private runs = 0;
  private assets!: Assets;
  private ronin!: RoninView;
  private mentor!: MentorView;
  private last!: LastPicture;
  /** The card the player is looking at in the purge dialog, and for how many seconds he has looked at each. */
  private thought: string | null = null;
  private readonly pondered = new Map<string, number>();
  /** The dialog has opened on this card. Nobody has picked it up yet. */
  private offered = false;
  /** The dialog leaves the courtyard in sight. */
  private roomy = false;
  /** A World memory has burned: the paper has its place. */
  private inked = false;
  private eyes!: EyeParts;
  /** Seconds since the master began to forget, while the world stands still and watches. */
  private forgetting: number | null = null;
  /** He has forgotten in the silence over the dead boss. The picture of it comes with his question. */
  private late = false;
  /** The card belongs to that picture. */
  private lateCard: MemoryCard | null = null;
  private heldOver = false;
  /** What he will say when he has looked. */
  private unsaid: SpokenLine | null = null;
  private readonly cleared: EnemyView[] = [];
  /** Scripts burn memories without the staging. */
  private scripted = false;
  private readonly enemyViews = new Map<EnemyAI, EnemyView>();
  /** Whatever calls from under the gate before the boss is there. */
  private shade: Shade | null = null;
  private readonly spawnMentor: Vec2 = { x: 0, z: 0 };
  private readonly watchPoint: Vec2 = { x: 0, z: 0 };
  private readonly spawnPlayer: Vec2 = { x: 0, z: 0 };
  private ready = false;
  private disposed = false;
  private height = 1;
  private readonly quality = new Resolution();
  private readonly sound = new Soundscape();
  /** Scripts lead the ronin by the hand; `null` leaves him to the keys. */
  lead: Vec2 | null = null;
  /** The canvas has the wrong size. It is resized right before the next picture, never after one. */
  private stale = false;
  /** Pixel ratio of the screen at the last resize: a window can move to another one. */
  private screenRatio = 0;
  /** When the last picture was drawn behind the pause menu, 0 while the game runs. */
  private heldAt = 0;
  private frames = 0;
  private key = 0;
  private barkLeft = 0;
  private purgeIn = 0;
  private purgeCause = "";
  private slowLeft = 0;
  /** Seconds the camera stays on the Mentor for a story beat. */
  private beatLeft = 0;
  /** The prices on the screen count what the fire does to the boss. */
  private priced = false;
  /** What the boss will say about the fire, once the master has had his word about it. Seconds, and how many fires. */
  private remark: { left: number; fires: number } | null = null;
  /** How long the line of a boss or a soldier still stands. It waits behind the pause menu, like everything. */
  private voiceLeft = 0;
  private autoMentor = false;
  private logFromPause = false;
  private talked = false;
  /** Enemies spawned this run: gives each one its own breathing phase. */
  private spawned = 0;
  /** Where the Mentor stands in the last picture. */
  private lastPlace: Vec2 | null = null;
  /** The parry lesson was given. Once per visit, not once per run. */
  /** Boss and ronin called the master in one voice, and he answered them both. */
  private bothCalled = false;
  /** Nameless soldiers killed in this run. */
  private taught = false;
  /** When each refusal was last explained, so a mashed key does not repeat itself. */
  private readonly refused = new Map<string, number>();
  private readonly reached = new Set<string>();
  private hudClock = 0;
  private denied = { index: -1, left: 0 };
  private perf = { time: 0, frames: 0, worst: 0 };
  private readonly scratch = new Vector3();
  private readonly chest = new Vector3();

  constructor(host: HTMLElement, options: GameOptions = {}) {
    this.host = host;
    this.seed = options.seed ?? 20261224;
    this.random = createRandom(this.seed);
    this.loop = new GameLoop({
      fixed: (dt) => this.fixed(dt),
      visual: (simDt, realDt, alpha) => this.visual(simDt, realDt, alpha),
      render: () => this.render(),
    });
    this.memory = new MemoryEngine(() => this.encounter?.time ?? 0);
    this.npc = new NPCSystem(this.memory);
    this.ui = new UiBridge({
      phase: "loading", progress: 0, error: null, memory: this.memory.state, npc: this.npc.state, speaker: this.npc.speaker,
      line: null, purge: null, extract: null, plea: null, parryCue: null, swallowed: [], canTalk: false, canReturn: false, calling: false, foe: null, objective: "",
      blade: { id: "katana", name: BLADES.katana.name, count: 1 }, toast: null, voice: null, witness: false, logOpen: false, perfOpen: false, summary: null, sound: { volume: this.sound.volume, muted: this.sound.muted }, firstTime: false, frayed: false, arming: null,
    });

    this.renderer = this.registry.track(new WebGLRenderer({ antialias: false, powerPreference: "high-performance" }));
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.info.autoReset = false;
    this.renderer.domElement.className = "stage";
    host.append(this.renderer.domElement);
    this.registry.track(this.sound);
    this.materials = new InkMaterials(this.registry);
    this.pass = new WorldMemoryPass(this.registry);

    this.input = new Input(this.renderer.domElement, {
      command: (command) => this.command(command),
      orbit: (radians) => this.rig.turn(radians),
      zoom: (factor) => this.rig.dolly(factor),
      burning: (on) => this.arm(on),
      stick: (view) => this.ui.pushStick(view),
      playing: () => this.ui.get().phase === "playing" && !this.npc.inConversation,
    });
    const observer = new ResizeObserver(() => (this.stale = true));
    observer.observe(host);
    const hide = () => {
      if (document.hidden && this.ui.get().phase === "playing" && !this.loop.manual) this.setPaused(true);
    };
    document.addEventListener("visibilitychange", hide);
    // Alt-tab to another window leaves the page visible, and the ronin alone.
    const leave = () => {
      if (this.ui.get().phase === "playing" && !this.loop.manual) this.setPaused(true);
    };
    window.addEventListener("blur", leave);
    const calmer = matchMedia("(prefers-reduced-motion: reduce)");
    const calm = () => (this.rig.calm = calmer.matches);
    calm();
    calmer.addEventListener("change", calm);
    // The browser took the GPU away. three rebuilds itself on return; the fight must not go on meanwhile.
    const canvas = this.renderer.domElement;
    const lost = () => {
      this.setPaused(true);
      this.toast("Trình duyệt vừa ngắt đồ họa. Đang nối lại...");
    };
    const back = () => this.toast("Đã nối lại");
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", back);
    this.registry.onDispose(() => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", leave);
      calmer.removeEventListener("change", calm);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", back);
      this.input.dispose();
      this.npc.dispose();
      this.memory.events.clear();
      this.renderer.domElement.remove();
    });
  }

  async load(): Promise<void> {
    try {
      const assets = await Assets.load(this.registry, (progress) => {
        if (!this.disposed) this.ui.set({ progress });
      });
      await Promise.all(["700 40px Phudu", "400 20px 'Be Vietnam Pro'"].map((font) => document.fonts.load(font, "Ký ức")));
      if (this.disposed) return this.registry.disposeAll();
      this.assets = assets;
      this.build();
      this.ready = true;
      this.resize();
      this.restart("title");
      this.warm();
      this.loop.start();
    } catch (error) {
      if (this.disposed) return this.registry.disposeAll();
      console.error(error);
      this.ui.set({ phase: "error", error: error instanceof Error ? error.message : String(error) });
    }
  }

  /** Draw every pooled effect once, so no shader compiles in the middle of a fight. */
  private warm(): void {
    this.vfx.showAll(true);
    this.vfx.window.show("ten-su-phu");
    this.vfx.window.render(this.renderer, 0);
    this.pass.render(this.renderer, this.scene, this.rig.camera);
    // three keys shadow programs on the light setup of the previous frame, and the first frame has
    // none. Compile them again now, in the form every later character will ask for.
    this.scene.traverse((node) => {
      if (node.customDepthMaterial) node.customDepthMaterial.needsUpdate = true;
    });
    this.pass.render(this.renderer, this.scene, this.rig.camera);
    this.vfx.showAll(false);
  }

  private build(): void {
    this.scene.add(this.rig.camera);
    this.arena = new Arena(this.scene, this.assets, this.materials, this.registry);
    const at = (name: string): Vec2 => {
      const p = this.arena.sockets.get(name);
      if (!p) throw new Error(tr`Sân đấu thiếu điểm "${name}".`);
      return { x: p.x, z: p.z };
    };
    Object.assign(this.spawnPlayer, at("spawn_player"));
    Object.assign(this.spawnMentor, at("spawn_mentor"));
    const watch = this.arena.sockets.get("mentor_watch");
    Object.assign(this.watchPoint, watch ? { x: watch.x, z: watch.z } : this.spawnMentor);
    this.vfx = new Vfx(this.scene, this.rig.camera, this.assets, this.registry);
    this.ronin = new RoninView(this.scene, this.assets, this.materials, this.registry);
    this.eyes = eyeParts(this.registry);
    this.mentor = new MentorView(this.scene, this.assets, this.materials, this.registry, this.eyes);
    this.last = new LastPicture(this.scene, this.assets, this.materials, this.registry);
    this.combat = new CombatSystem(this.memory, this.npc, () => this.random());
    this.combat.faces = savedFaces();
    this.encounter = new Encounter(this.combat, this.npc, this.memory, {
      player: this.spawnPlayer,
      mentor: this.spawnMentor,
      boss: at("spawn_boss"),
      grunts: [at("spawn_grunt_0"), at("spawn_grunt_1")],
    });
    this.wire();
  }

  // ------------------------------------------------------------------ commands from React and keys

  start(): void {
    if (this.ui.get().phase !== "title") return;
    this.sound.unlock();
    this.ui.set({ phase: "playing" });
    this.loop.paused = false;
    this.rig.centre();
    this.rig.mode = "follow";
    this.pass.setTarget(worldLayers(this.memory));
    this.npc.bark("start");
  }

  /** Back to the first frame of a run, on the title screen or straight into play. */
  restart(phase: "title" | "playing" = "playing"): void {
    // Every run is dealt differently. Tests hold the clock, and get the same run each time.
    this.random = createRandom(this.loop.manual ? this.seed : this.seed + 7919 * this.runs++);
    this.endWitness();
    this.late = this.heldOver = false;
    this.input.holdBurn(false);
    this.lateCard = null;
    this.memory.reset();
    this.npc.reset();
    for (const view of this.enemyViews.values()) view.dispose();
    this.dropShade();
    this.enemyViews.clear();
    this.vfx.reset();
    this.loop.reset();
    this.rig.reset();
    this.combat.reset(this.spawnPlayer, Math.PI);
    this.encounter.reset(this.loop.manual ? 0 : Math.floor(this.random() * 4));
    this.purgeIn = this.slowLeft = this.barkLeft = this.beatLeft = this.voiceLeft = 0;
    this.remark = null;
    this.autoMentor = this.logFromPause = this.talked = false;
    this.spawned = 0;
    this.lastPlace = null;
    this.refused.clear();
    this.reached.clear();
    this.bothCalled = false;
    this.quality.reset();
    this.sound.reset();
    this.npc.last = lastEnding();
    // Whoever burned everything last time finds the title still blank. Colour comes back when he walks in.
    this.pass.setTarget(phase === "title" && this.npc.last === "no-self" ? BLANK_WORLD : worldLayers(this.memory), true);
    this.arena.reset(this.pass);
    const left = phase === "title" && this.npc.last === "no-self" ? PLAQUE.length : this.memory.lost;
    this.arena.plaque.reset(left);
    this.arena.blossoms.reset(Math.min(1, left / OWN_MEMORIES));
    this.last.reset();
    this.pass.setOrigin(0, 0);
    this.inked = false;
    this.pass.wound = 0;
    this.wake();
    this.ronin.setOath(1, true);
    this.ronin.snap(this.combat.player);
    this.mentor.root.visible = true;
    this.mentor.setAllegiance("Ally");
    this.mentor.setErode(0);
    this.mentor.snap(this.encounter.mentorAt, this.spawnPlayer);
    if (phase === "title") this.rig.mode = "title";
    this.rig.update(0, 0, this.subject(), true);
    this.ui.set({
      phase, line: null, purge: null, extract: null, plea: null, parryCue: null, swallowed: [], canTalk: false, canReturn: false, calling: false, foe: null, toast: null, voice: null, witness: false, summary: null,
      logOpen: false, speaker: this.npc.speaker, blade: this.bladeView(), objective: this.objective(),
    });
    if (phase === "playing") this.npc.bark("start");
  }

  /** The burning hand of a touch screen, where nobody can hold `F`. */
  holdBurn(on: boolean): void {
    this.heldOver = false;
    this.input.holdBurn(on);
    this.arm(this.input.burning);
  }

  command(command: Command): void {
    const { phase, line } = this.ui.get();
    this.sound.unlock();
    if (command === "mute") return this.setMuted(!this.sound.muted);
    if (command === "perf") return this.ui.set({ perfOpen: !this.ui.get().perfOpen });
    if (command === "log" && (phase === "playing" || phase === "paused")) return this.toggleLog();
    if (command === "pause") {
      if (this.ui.get().logOpen) return this.toggleLog();
      // Nothing is running: inside the site's frame, the next step back is out of the game.
      if (framed && phase !== "playing" && phase !== "purge") return leaveFrame();
      if (phase === "paused") return this.setPaused(false);
      if (this.npc.inConversation) return this.npc.closeTalk();
      return this.setPaused(true);
    }
    if (phase !== "playing" || this.purgeIn > 0 || this.forgetting !== null) return;
    // Both answers are still dim. What is begun now would land as one of them.
    if (this.combat.deaf && (command === "attack" || command.startsWith("slot"))) return;
    if (this.npc.inConversation) {
      const index = command.startsWith("slot") ? Number(command.slice(4)) : command === "extract" || command === "attack" ? 0 : -1;
      const choices = line?.choices ?? [];
      // [E] on a line with one way out closes it; with several, the number keys choose.
      const choice = command === "extract" && choices.length > 1 ? choices.at(-1) : choices[index];
      if (choice && command !== "attack") this.npc.choose(choice.id);
      return;
    }
    const { player } = this.combat;
    switch (command) {
      case "attack":
      case "parry":
      case "dodge":
        player.press(command);
        break;
      case "extract":
        if (this.combat.extractState || this.combat.plea) this.combat.tryExtract();
        else if (this.ui.get().canReturn) this.combat.giveBack();
        else if (this.ui.get().calling) this.encounter.answer();
        else if (this.ui.get().canTalk) this.npc.talk();
        break;
      case "blade":
        this.combat.cycleBlade();
        this.ui.set({ blade: this.bladeView() });
        break;
      default:
        if (this.input.burning && !this.heldOver) {
          this.combat.sacrifice(Number(command.slice(4)));
          this.holdBurn(false);
        } else this.combat.pressSlot(Number(command.slice(4)));
    }
  }

  setMuted(muted: boolean): void {
    this.sound.unlock();
    // The slider at zero is no sound to come back to.
    if (!muted && this.sound.volume === 0) this.sound.volume = 0.7;
    this.sound.muted = muted;
    this.ui.set({ sound: { volume: this.sound.volume, muted } });
  }

  setVolume(volume: number): void {
    this.sound.unlock();
    this.sound.volume = volume;
    this.sound.muted = volume === 0;
    this.ui.set({ sound: { volume: this.sound.volume, muted: this.sound.muted } });
  }

  choose(id: string): void {
    this.npc.choose(id);
  }

  setPaused(paused: boolean): void {
    const { phase } = this.ui.get();
    if (phase !== "playing" && phase !== "paused") return;
    this.loop.paused = paused;
    this.ui.set({ phase: paused ? "paused" : "playing" });
  }

  toggleLog(): void {
    const { logOpen, phase } = this.ui.get();
    if (!logOpen) this.logFromPause = phase === "paused";
    this.ui.set({ logOpen: !logOpen });
    // Reading the log stops the fight. Closing it goes back to where it was opened from.
    this.setPaused(!logOpen || this.logFromPause);
  }

  togglePerf(): void {
    this.ui.set({ perfOpen: !this.ui.get().perfOpen });
  }

  togglePin(id: string): void {
    if (!this.memory.togglePin(id) && this.memory.state.anchors < 1) this.toast("Neo Thế Giới đã dùng rồi");
  }

  exportLog(): string {
    return exportRun(this.memory, this.ui.get().summary);
  }

  /** The player chose what to forget. */
  confirmPurge(id: string): void {
    if (!this.memory.state.purgePending) return;
    // What he held over the fire for a while and then put down again. Passing over it with the arrow keys is not a thought.
    const held = this.memory.cards().filter((card) => card.bond && card.id !== id && (this.pondered.get(card.id) ?? 0) > 1.5);
    this.npc.weigh((held.find((card) => card.bond === "name") ?? held[0])?.bond ?? null);
    if (!this.memory.purge(id)) return;
    this.combat.recover();
    this.loop.paused = false;
    if (this.forgetting === null) {
      // The world holds its breath while the card burns.
      this.loop.timeScale = 0.08;
      this.slowLeft = BURN.life * 0.82;
    }
    this.ui.set({ purge: null, phase: "playing" });
  }

  /**
   * The player is looking at one card in the dialog: the courtyard behind it shows what would be gone. What the
   * master would do is not shown: that has its own moment.
   */
  imagine(id: string): void {
    if (this.ui.get().phase !== "purge") return;
    if (id !== this.thought) this.offered = this.thought === null;
    this.thought = id;
    const { memory, pass, ronin, vfx } = this;
    const { player } = this.combat;
    const card = memory.find(id);
    const after = memory.imagine(id);
    const now = worldLayers(memory);
    const then = worldLayers(after);
    for (const key of Object.keys(then) as (keyof WorldLayers)[]) then[key] = MathUtils.lerp(now[key], then[key], THOUGHT[key]);
    if (card?.domain === "World") this.spreadFrom(player.pos);
    pass.setTarget(then);
    pass.dreaming = card?.domain === "World" && !this.rig.calm;
    ronin.setOath(after.bondStrength("oath"));
    const blade = player.blade.id;
    ronin.imagined = blade === "katana" || after.state.active.some((c) => c?.blade === blade && c.decay !== "Voided") ? null : "katana";
    vfx.ghost(card?.domain === "Combat" ? this.scratch.set(player.pos.x, 0.95, player.pos.z) : null, player.yaw, id === "nguyet-luan", then.ink > 0.2 ? "ink" : "moon");
  }

  /** Nothing is only imagined any more. */
  private wake(): void {
    this.thought = null;
    this.pondered.clear();
    this.pass.dreaming = false;
    this.pass.focus = 0;
    this.rig.lift = 0;
    this.ronin.imagined = null;
    this.vfx.ghost(null);
  }

  /** Paper that is already there keeps its place. Only the first of it spreads from where the ronin stands. */
  private spreadFrom({ x, z }: { x: number; z: number }): void {
    if (this.inked) return;
    this.pass.setOrigin(x, z);
  }

  /** With room for both, the dialog lies along the lower edge and the courtyard is lit. Without, it covers the picture. */
  private stagePurge(): void {
    const roomy = matchMedia("(min-width: 1160px) and (min-height: 640px)").matches;
    this.roomy = roomy;
    this.pass.focus = roomy ? 0 : 1;
    this.rig.lift = roomy ? 1 : 0;
  }

  /** Debug: burn a card without taking damage. */
  forcePurge(domain: Domain, id?: string, willing = false): MemoryCard | null {
    const card = id ? this.memory.find(id) : this.memory.firstBurnable(domain);
    this.scripted = true;
    const burned = card ? (this.memory.purge(card.id, willing)?.card ?? null) : null;
    this.scripted = false;
    return burned;
  }

  /** Where the ronin is drawn, for tests. */
  get roninAt(): { x: number; z: number } {
    const { x, z } = this.ronin.root.position;
    return { x, z };
  }

  get someoneTalks(): boolean {
    return this.sound.talking;
  }

  pileUp(): number {
    this.sound.say(lastWords(3), THROATS.soldier);
    this.sound.say(lastWords(0), THROATS.master, undefined, 2);
    const { left } = this.sound;
    this.sound.silence();
    return left;
  }

  get soundState(): string {
    return this.sound.state;
  }

  /** The master's face, for checks: where it is in the picture and how far his eyes are open. */
  get face() {
    if (!this.mentor) return null;
    const { x, y, z } = this.mentor.world("head");
    const at = this.rig.look3d(x, y + 0.12, z);
    return { x: at.x, y: at.y, eyes: this.mentor.eyes.open, lamp: this.mentor.lamp.color.getHexString() };
  }

  /** What a memory that is only considered takes from the ronin. For checks. */
  get considered() {
    return { cloak: this.ronin?.cloakLeft ?? 1, blade: this.ronin?.shown ?? null, stroke: this.vfx?.haunted ?? false, lights: this.arena?.lights ?? 1 };
  }

  /** Where the master stands in the picture, for checks. */
  get besides() {
    if (!this.mentor) return null;
    const { x, z } = this.encounter.mentorAt;
    return { x: this.rig.look3d(x, 1.2, z).x, visible: this.mentor.root.visible, at: { x, z } };
  }

  /** Pin how far in front of the lens no scenery is drawn; null gives it back to the game. For checks. */
  stageClear: number | null = null;

  /** Pin how many of his names have burned; null gives it back to the game. For checks. */
  scorch(names: number | null): void {
    const view = this.encounter.boss && this.enemyViews.get(this.encounter.boss);
    if (view) view.scrub = names;
  }

  /** The boss's robe and his ring of names, and where his face is in the picture. For checks. */
  get bossShape() {
    const boss = this.encounter?.boss;
    const view = boss && this.enemyViews.get(boss);
    if (!view?.names) return null;
    const chest = view.world("mouth_socket");
    const { x, y } = this.rig.look3d(chest.x, chest.y, chest.z);
    return { ...view.names, x, y, height: chest.y, camera: this.rig.mode };
  }

  /** The one who was given a name: where he is in the picture, and how far he has mended. For checks. */
  get pupil() {
    const boss = this.encounter?.boss;
    const view = boss?.state === "pupil" ? this.enemyViews.get(boss) : undefined;
    if (!boss || !view?.root.visible) return null;
    const at = this.rig.look3d(boss.pos.x, 1.6, boss.pos.z);
    return { x: at.x, y: at.y, mended: view.seams };
  }

  /** What the last page shows, for checks. */
  get lastPage() {
    const lamp = this.last?.lamp;
    const at = lamp && this.rig.look3d(lamp.x, lamp.y, lamp.z);
    return { ronin: this.ronin?.root.visible ?? true, sword: this.last?.standing ?? null, lamp: at ? { x: at.x, y: at.y, light: this.mentor.lamp.intensity } : null, erode: this.ronin?.eroded ?? 0 };
  }

  /** Pictures drawn so far. */
  get drawn(): number {
    return this.frames;
  }

  /** The way he is drawn, between two ticks. */
  get roninFacing(): number {
    return this.ronin.root.rotation.y;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.loop.stop();
    // While assets are still in flight, `load()` finishes the teardown.
    if (this.ready || this.ui.get().phase === "error") this.registry.disposeAll();
  }

  // ------------------------------------------------------------------ frame

  private fixed(dt: number): void {
    if (this.ui.get().phase !== "playing") return;
    const { x, y } = this.npc.inConversation || this.purgeIn > 0 ? { x: 0, y: 0 } : this.input.axes();
    const h = this.rig.heading;
    this.combat.update(dt, this.lead ?? { x: Math.sin(h) * y - Math.cos(h) * x, z: Math.cos(h) * y + Math.sin(h) * x });
    this.encounter.update(dt);
    for (const enemy of this.combat.enemies.filter((e) => !e.alive)) {
      const view = this.enemyViews.get(enemy);
      if (view && !STAYS.has(enemy.state) && enemy.time > view.deathTime) {
        view.dispose();
        this.enemyViews.delete(enemy);
        this.combat.enemies.splice(this.combat.enemies.indexOf(enemy), 1);
      }
    }
    this.syncUi();
  }

  private visual(simDt: number, realDt: number, alpha: number): void {
    if (this.ready) this.listen();
    // Paused means paused: a burning card, a flash or the spreading ink wait behind the menu too.
    if (!this.ready || (this.halted && simDt === 0)) return;
    this.timers(realDt);
    this.rig.turn(this.input.turning * realDt * 1.9);
    // `F` can go down or stay down across a talk, a pause or a fall. Never burn without showing the price. Here and
    // not in a tick: slow motion runs only five of those a second.
    if (!this.input.burning) this.heldOver = false;
    const arming = this.input.burning && !this.heldOver && this.forgetting === null && !this.npc.inConversation && this.ui.get().phase === "playing";
    // He can arrive, or go on his knees, while the hand is open.
    const fed = arming && this.combat.enemies.some((e) => e.def.kind === "boss" && e.alive && e.state !== "spawn" && e.state !== "begging");
    if (arming !== (this.ui.get().arming !== null) || fed !== this.priced) this.arm(arming);
    this.priced = fed;
    const { vfx } = this;
    const { player } = this.combat;
    if (this.lastPlace) player.yaw += angleDelta(player.yaw, Math.PI) * (1 - Math.exp(-realDt * 2.5));
    if (this.npc.inConversation) {
      const { mentorAt } = this.encounter;
      player.yaw += angleDelta(player.yaw, Math.atan2(mentorAt.x - player.pos.x, mentorAt.z - player.pos.z)) * (1 - Math.exp(-realDt * 6));
    }
    this.shade?.update(player.pos, realDt, alpha, this.pass.current.ink > 0.3);
    this.ronin.leave(this.last.update(realDt));
    this.ronin.update(player, simDt, realDt, alpha, this.combat.swallowed.length);
    const paper = this.pass.current.ink > 0.3;
    if (this.ronin.footfall) {
      this.sound.play("step");
      if (paper) vfx.footprint(this.ronin.footfall, this.ronin.footYaw);
    }
    for (const view of this.enemyViews.values()) {
      view.update(simDt, realDt, alpha);
      if (view.ring?.landed) {
        this.sound.play("names");
        vfx.ring(this.point(view.enemy), 3, "moon", 0.9);
      }
      if (paper && view.footfall) vfx.footprint(view.footfall, view.footYaw);
    }
    if (this.mentor.root.visible) {
      const settled = this.encounter.stage === "prologue" || this.encounter.stage === "ended" || this.npc.state.hollow;
      const beside = this.encounter.stage === "aftermath" && this.npc.state.allegiance === "Ally";
      const together = this.lastPlace !== null && (this.npc.state.allegiance === "Ally" || this.npc.state.hollow);
      // The way down is open: he goes ahead with the lamp, unless somebody is talking to him.
      const crowd = this.combat.enemies.filter((e) => e.state === "pupil" || e.state === "empty" || e.state === "home").map((e): Body => [e.pos, e.def.radius + 0.55]);
      const ahead = this.npc.inConversation ? this.encounter.mentorAt : around(this.encounter.mentorAt, WAY.ahead, [[player.pos, 1], ...crowd]);
      const goal = together ? this.lastPlace! : settled ? this.encounter.mentorAt : beside ? (this.encounter.way ? ahead : this.besidePlayer()) : this.watchPoint;
      // The one who has forgotten watches the moon, not the ronin.
      const at = this.encounter.mentorAt;
      const look = together && this.npc.state.hollow ? { x: at.x, z: at.z - 5 } : player.pos;
      if (this.forgetting === null) this.mentor.update(at, goal, look, simDt, realDt, this.npc.inConversation, this.encounter.way ? 2.8 : 1.9);
      else this.watchHimForget(realDt, alpha);
    }
    const foe = this.encounter.mentorFoe;
    const fighter = foe && this.enemyViews.get(foe);
    const flare = foe?.move?.id === "m_flare" && foe.state === "windup" ? foe.phase * 1.8 : 0;
    // On the last page a master who was still fighting is out of the picture, and so is his red light.
    const bearer = this.last.lamp ?? (this.lastPlace && foe?.alive ? null : (fighter ?? (this.npc.state.defeated ? null : this.mentor)));
    this.mentor.carry(bearer, realDt, flare);
    this.chest.set(this.ronin.root.position.x, 1.2, this.ronin.root.position.z);
    this.vfx.update(simDt, alpha, this.chest, this.forewarned ? PARRY_LEAD.called : PARRY_LEAD.alone, (enemy) => this.glint(enemy));
    this.vfx.updateCard(realDt);
    this.pass.update(realDt, this.loop.simTime);
    // On the last page the wound has nothing left to say.
    const wound = this.lastPlace ? 0 : Math.max(0, this.combat.wound - 0.12) * 0.95;
    // While he chooses, the picture has to show what he is choosing.
    this.pass.wound = this.thought !== null && this.roomy ? Math.min(0.3, wound) : wound;
    if (this.thought !== null && !this.offered) this.pondered.set(this.thought, (this.pondered.get(this.thought) ?? 0) + realDt);
    inkShared.uPixelHeight.value = this.height;
    this.arena.update(this.pass, this.loop.simTime, realDt, this.encounter.way);
    // On the title after Vô Ngã nobody has written the name back yet.
    const blank = this.ui.get().phase === "title" && this.npc.last === "no-self";
    const lost = blank ? PLAQUE.length : this.memory.lost;
    this.arena.blossoms.update(realDt, Math.min(1, lost / OWN_MEMORIES));
    this.arena.plaque.update(realDt, lost, this.thought === null ? lost : this.memory.imagine(this.thought).lost);
    const subject = this.subject();
    this.rig.update(simDt, realDt, subject);
    inkShared.uSeeA.value.copy(this.chest);
    const other = this.rig.mode === "mentor" || this.rig.mode === "witness" ? subject.mentor : subject.focus;
    if (other) inkShared.uSeeB.value.set(other.x, Math.max(1.2, subject.focusHeight * 0.55), other.z);
    else inkShared.uSeeB.value.copy(this.chest);
    this.brushAside(subject);
    inkShared.uClear.value = this.stageClear ?? this.rig.clear;
    this.pass.depth = this.rig.camera.position.distanceTo(this.chest);
    this.pushHud(realDt);
  }

  /**
   * A robbed soldier stands where he stands. In a fight, and when the picture belongs to somebody else, he is not drawn
   * while he would hide what has to be seen. Otherwise he may be looked at.
   */
  private brushAside({ player, focus }: { player: { x: number; z: number }; focus: Vec2 | null }): void {
    const lens = this.rig.camera.position;
    const staged = this.rig.mode === "plea";
    const busy = staged || this.combat.enemies.some((e) => e.alive);
    const wide = staged ? 0.75 : 0.5;
    for (const [enemy, view] of this.enemyViews) {
      view.inTheWay = busy && enemy.state === "empty" && (hides(lens, enemy.pos, player, wide) || (staged && focus !== null && hides(lens, enemy.pos, focus, wide)));
    }
  }

  /** How somebody looks, for checks. */
  look(enemy: EnemyAI) {
    const view = this.enemyViews.get(enemy);
    return view ? { seams: view.seams, blade: view.blade, faded: view.eroded } : null;
  }

  /** What the ear is told: the memories that are left, and how much danger there is. */
  private listen(): void {
    const { combat, memory } = this;
    const { phase } = this.ui.get();
    const foes = combat.enemies.filter((e) => e.alive);
    this.sound.update({
      sky: memory.layerStrength("twilight"),
      pond: memory.layerStrength("reflection"),
      lantern: memory.layerStrength("lantern"),
      name: memory.bondStrength("name"),
      // Whoever won is still standing there on the last page. The drums are not.
      // Nor for a man on his knees.
      fight: phase === "title" || phase === "ended" || !foes.length || combat.plea ? 0 : foes.some((e) => e.def.kind !== "grunt") ? 2 : 1,
      hush: this.encounter.hushed || this.last.empty,
      frayed: combat.frayed && phase === "playing",
      pace: phase === "purge" ? 0.1 : this.loop.timeScale,
      halted: this.halted,
      playing: phase === "playing",
    });
  }

  private render(): void {
    if (!this.ready || this.disposed) return;
    const start = performance.now();
    if (this.halted && !this.loop.manual && !this.ui.get().perfOpen) {
      // Nothing moves behind the pause menu. A slow heartbeat is enough, and slow is not a verdict on the GPU.
      this.perf = { time: 0, frames: 0, worst: 0 };
      if (this.heldAt && !this.stale && start - this.heldAt < 100) return;
      this.heldAt = start;
    } else this.heldAt = 0;
    if (this.stale) this.resize();
    this.frames += 1;
    this.renderer.info.reset();
    if (this.vfx.remembering) {
      this.vfx.window.calm = this.rig.calm;
      this.vfx.window.render(this.renderer, this.vfx.burn ?? 0);
    }
    this.pass.render(this.renderer, this.scene, this.rig.camera);
    if (!this.heldAt) this.measure(start);
  }

  private timers(realDt: number): void {
    if (this.loop.paused) return;
    // He finishes forgetting first. A fall and the boss's words wait for him.
    const watching = this.forgetting !== null;
    if (!watching && this.purgeIn > 0 && (this.purgeIn -= realDt) <= 0) this.openPurge();
    if (this.slowLeft > 0 && (this.slowLeft -= realDt) <= 0) this.loop.timeScale = 1;
    this.beatLeft = Math.max(0, this.beatLeft - realDt);
    // Nor does he talk over himself.
    if (!watching && this.remark && (this.remark.left -= realDt) <= 0 && this.voiceLeft <= 0) {
      const { boss } = this.encounter;
      // Dead, on his knees or in the middle of his own name, he has something else to say.
      const { fires } = this.remark;
      // "One more" only while there is exactly one that a hand can throw.
      const left = this.memory.state.active.filter((card) => card?.skill && card.origin === "own" && card.decay !== "Voided").length;
      if (boss?.alive && boss.state !== "begging" && boss.state !== "fading" && boss.state !== "recite" && (fires < 3 || left === 1)) this.bossSays("charred", { fires });
      this.remark = null;
    }
    if (!watching && this.voiceLeft > 0 && (this.voiceLeft -= realDt) <= 0) this.ui.set({ voice: null });
    if (this.barkLeft > 0 && (this.barkLeft -= realDt) <= 0 && this.ui.get().line?.mode === "bark") this.ui.set({ line: null });
  }

  /** His name, or the oath, has caught fire. The world stands still, and the picture is his face. */
  private witness(): void {
    this.forgetting = 0;
    this.unsaid = null;
    this.loop.timeScale = 0;
    this.slowLeft = 0;
    // A cut to him, not a slide: the dialog that had lifted the picture is gone.
    this.rig.lift = 0;
    this.rig.mode = "witness";
    this.mentor.setAllegiance("Ally");
    // Whatever was being said or shown belongs to a moment ago.
    this.sound.silence();
    this.ui.set({ witness: true, line: null, extract: null, parryCue: null, toast: null });
    const { player } = this.combat;
    const { mentorAt } = this.encounter;
    // Whoever stands between the lens and him steps aside for a moment.
    const gap = Math.hypot(player.pos.x - mentorAt.x, player.pos.z - mentorAt.z) || 1;
    const [fx, fz] = [(player.pos.x - mentorAt.x) / gap, (player.pos.z - mentorAt.z) / gap];
    this.ronin.aside = gap < 3.8;
    // Strokes and sparks that stopped in the air are not part of this picture.
    this.vfx.group.visible = false;
    for (const view of this.enemyViews.values()) {
      const [ex, ez] = [view.enemy.pos.x - mentorAt.x, view.enemy.pos.z - mentorAt.z];
      const along = ex * fx + ez * fz;
      if (along < -1 || along > 3.6 || Math.abs(ex * fz - ez * fx) > 1.3 + view.enemy.def.radius) continue;
      view.root.visible = false;
      this.cleared.push(view);
    }
    this.rig.update(0, 0, this.cameraSubject(), true);
  }

  /** Runs on real time. Returns while nothing else may move. */
  private watchHimForget(realDt: number, alpha: number): void {
    if (this.forgetting === null) return;
    const before = this.forgetting;
    const now = (this.forgetting += realDt);
    const { mentorAt } = this.encounter;
    if (before < WITNESS.dark && now >= WITNESS.dark) this.mentor.setAllegiance("Stranger");
    if (before < WITNESS.word && now >= WITNESS.word && this.unsaid) {
      this.ui.set({ line: this.unsaid });
      this.barkLeft = BARK_TIME;
      this.unsaid = null;
    }
    this.mentor.forget(mentorAt, this.combat.player.pos, now, realDt);
    if (now < WITNESS.end) return;
    this.endWitness(alpha);
    this.vfx.ring(this.scratch.set(mentorAt.x, 0, mentorAt.z), 3, "moon", 0.9);
    this.rig.update(0, 0, this.cameraSubject(), true);
  }

  private endWitness(alpha = 1): void {
    if (this.forgetting === null) return;
    // `F` that was down all the while does not cover his question with prices. It has to be pressed again.
    this.input.holdBurn(false);
    this.heldOver = this.input.burning;
    this.forgetting = null;
    this.vfx.group.visible = true;
    this.ronin.aside = false;
    // The picture cuts back in this very frame, and he has to be in it.
    this.ronin.update(this.combat.player, 0, 0, alpha, this.combat.swallowed.length);
    for (const view of this.cleared.splice(0)) view.root.visible = true;
    this.loop.timeScale = this.purgeIn > 0 ? FALLING : 1;
    this.rig.mode = "follow";
    this.ui.set({ witness: false });
    // A window that is still open gets its prompt back.
    const open = this.combat.extractState;
    if (open?.enemy.alive) this.ui.set({ extract: { key: ++this.key, ...this.offer(open.enemy) } });
  }

  private subject() {
    this.followStory();
    return this.cameraSubject();
  }

  /** Conversations and story beats borrow the camera and give it back. */
  private followStory(): void {
    // A beat may only borrow the camera when nobody is left who could strike from outside the picture.
    const onMentor = this.npc.inConversation || (this.beatLeft > 0 && !this.combat.enemies.some((e) => e.alive));
    const staged = this.kneeling !== null && !onMentor;
    if (staged && this.rig.mode === "follow") this.rig.mode = "plea";
    else if (!staged && this.rig.mode === "plea") this.rig.mode = "follow";
    this.ui.set({ kneels: this.rig.mode === "plea" });
    if (onMentor && this.rig.mode === "follow") {
      this.rig.mode = "mentor";
      this.autoMentor = true;
    } else if (!onMentor && this.autoMentor) {
      this.autoMentor = false;
      if (this.rig.mode === "mentor") this.rig.mode = "follow";
    }
  }

  /** The boss while the picture belongs to him on his knees: he asks, and then he gets up or he does not. */
  private get kneeling(): EnemyAI | null {
    const { boss } = this.encounter;
    if (!boss) return null;
    const { answer } = this.combat;
    if (boss.state === "begging" || (boss.state === "pupil" && boss.time < STANDS_UP + 0.8)) return boss;
    return boss.state === "dead" && (answer === "refused" || answer === "waited") && boss.time < deathTime(boss) - 0.6 ? boss : null;
  }

  /** Everything the rig needs to frame this moment. */
  cameraSubject() {
    const { player, target, enemies } = this.combat;
    // The boss cannot be targeted while it is being written, but that is exactly what to look at.
    const arriving = this.combat.enemies.find((e) => e.def.kind === "boss" && e.state === "spawn");
    // Nobody looks away from a man who has just remembered his name.
    const fading = enemies.find((e) => e.state === "fading");
    const focus = arriving ?? (this.rig.mode === "plea" ? this.kneeling : null) ?? target ?? fading ?? (this.encounter.hushed ? this.encounter.boss : null);
    const others = enemies.filter((e) => e.alive && e !== focus && e.state !== "spawn");
    const away = (e: EnemyAI) => Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) - (e.attacking ? 6 : 0);
    const threat = arriving ? undefined : others.sort((a, b) => away(a) - away(b))[0];
    return {
      player: this.ronin.root.position,
      playerYaw: player.yaw,
      rises: this.rig.mode === "plea" && focus?.state === "pupil" && focus.time >= STANDS_UP,
      focus: focus ? focus.pos : null,
      focusHeight: focus?.def.height ?? 0,
      threat: threat ? threat.pos : null,
      mentor: this.encounter.mentorAt,
      toward: this.encounter.way || (this.encounter.stage === "wave" && this.encounter.calls > 0) ? GATE : null,
      witness: MathUtils.smoothstep(this.forgetting ?? 0, 0.4, 1.4),
      // Eased out before he can fight, so the lens is back behind the ronin in time.
      reveal: arriving ? MathUtils.clamp(Math.min(arriving.time / 0.3, (SPAWN_TIME - arriving.time) / 0.45), 0, 1) : 0,
    };
  }

  private besidePlayer(): Vec2 {
    const { pos } = this.combat.player;
    const at = this.encounter.mentorAt;
    let way = Math.atan2(at.x - pos.x, at.z - pos.z);
    const { boss } = this.encounter;
    if (boss?.state === "pupil" && Math.hypot(boss.pos.x - pos.x, boss.pos.z - pos.z) < 3.6) {
      // Beside both of them, never inside the other pupil.
      const there = Math.atan2(boss.pos.x - pos.x, boss.pos.z - pos.z);
      const off = angleDelta(there, way);
      if (Math.abs(off) < 1.3) way = there + (off < 0 ? -1.3 : 1.3);
    }
    return { x: pos.x + Math.sin(way) * 1.9, z: pos.z + Math.cos(way) * 1.9 };
  }

  /** What the master was saying is over: the question it belonged to has been answered. */
  private dropBark(): void {
    if (this.ui.get().line?.mode !== "bark") return;
    this.barkLeft = 0;
    this.ui.set({ line: null });
  }

  // ------------------------------------------------------------------ events -> picture and UI

  private wire(): void {
    const { combat, vfx, ui, npc, memory, encounter } = this;
    const c = combat.events;

    memory.events.on("change", (state) => ui.set({ memory: state }));
    memory.events.on("purge", ({ card, previous, kept, willing }) => {
      if (kept) this.toast(tr`Neo tan ra. “${kept.name}” vẫn còn đây`);
      this.wake();
      if (card.domain === "World") {
        this.spreadFrom(combat.player.pos);
        this.inked = true;
      }
      this.pass.setTarget(worldLayers(memory));
      this.ronin.setOath(memory.bondStrength("oath"));
      const { life, hold } = willing && this.forgetting === null ? BLAZE : BURN;
      // As it was a moment ago: the card in the fire still says what was known.
      const burning = { ...card, decay: previous };
      if (this.late && card.domain === "Bond") this.lateCard = burning;
      else vfx.burnCard(burning, life, hold);
      vfx.spray(this.chest, 36, card.domain === "Bond" ? "lamp" : "ink", 3.4);
      vfx.ring(this.chest, 6.5, card.domain === "World" ? "dusk" : "moon", 1);
      if (!combat.blades().includes(combat.player.blade.id)) combat.player.blade = BLADES.katana;
      this.tellHud();
      ui.set({ blade: this.bladeView(), swallowed: [...combat.swallowed] });
    });

    memory.events.on("reclaim", ({ card }) => {
      // It comes back in his words.
      vfx.showCard(card, 3);
      this.ronin.setOath(memory.bondStrength("oath"));
      ui.set({ speaker: npc.speaker });
    });

    npc.events.on("change", () => this.tellHud());
    npc.events.on("line", (line) => {
      // While he forgets only his question counts. What he thinks of an anchor set behind the pause menu does not.
      if (this.forgetting !== null && !line.id.startsWith("turn-")) return;
      if (this.late) {
        this.late = false;
        if (line.id.startsWith("turn-stranger")) {
          this.witness();
          if (this.lateCard) vfx.burnCard(this.lateCard, BURN.life, BURN.hold);
          this.sound.play("turned", WITNESS.dark);
        } else this.mentor.setAllegiance(npc.state.allegiance, npc.state.hollow);
        this.lateCard = null;
      }
      if (line.mode === "talk") this.talked = true;
      this.tellHud();
      if (this.forgetting !== null && this.forgetting < WITNESS.word) {
        this.unsaid = line;
        return ui.set({ line: null });
      }
      ui.set({ line });
      this.barkLeft = line.mode === "bark" ? BARK_TIME : 0;
    });
    npc.events.on("close", () => ui.set({ line: null }));
    npc.events.on("allegiance", ({ from, to }) => {
      if (from === "Ally" && to === "Stranger" && !npc.state.hollow && !this.scripted) {
        // Nobody looks away from a dying man. The picture waits, like the question.
        this.late = npc.hushed;
        return this.late ? undefined : this.witness();
      }
      this.late = false;
      this.mentor.setAllegiance(to, npc.state.hollow);
      vfx.ring(this.scratch.set(encounter.mentorAt.x, 0, encounter.mentorAt.z), 3, to === "Hostile" ? "cinnabar" : "moon", 0.9);
    });

    encounter.events.on("stage", () => this.tellHud());
    encounter.events.on("way", () => this.tellHud());
    encounter.events.on("stage", (stage) => {
      if (stage === "wave" || !this.shade) return;
      // It has stopped calling: it is here.
      this.dropShade();
      this.voiceLeft = 0;
      ui.set({ voice: null });
    });
    encounter.events.on("calls", (n) => {
      this.shade ??= new Shade(this.scene, this.assets, this.materials, this.registry, this.eyes);
      this.shade.call(n);
      this.speak(bossSays("calls"), "boss");
      // What the ear hears is the name. It has not been swallowed, so it still has its melody.
      this.sound.say(HIS_NAME, { ...THROATS.boss, range: 1 });
    });
    encounter.events.on("ended", (summary) => {
      const { player } = combat;
      // The last picture needs open ground: no lantern where the master will stand, no pillar at the lens.
      // In front of the gate the board hangs at the height of the title: he stands to the left, and both can be read.
      player.pos.x = MathUtils.clamp(player.pos.x, -4.5, player.pos.z < -4 ? -2.2 : 5.2);
      player.pos.z = MathUtils.clamp(player.pos.z, -6.5, 2.2);
      player.yaw = Math.PI;
      combat.settle();
      this.ronin.snap(player);
      for (const view of this.enemyViews.values()) view.root.visible = false;
      const { boss } = encounter;
      if (summary.ending === "given" && boss?.state === "pupil") {
        // Three of them go down the mountain. He walks behind, where there was nobody for so long.
        Object.assign(boss.pos, { x: player.pos.x - 0.35, z: player.pos.z - 3 });
        Object.assign(boss.prev, boss.pos);
        boss.yaw = boss.prevYaw = 0;
        const view = this.enemyViews.get(boss);
        if (view) view.root.visible = true;
      }
      this.last.begin(summary, player.blade.id, player.pos, this.rig.calm);
      const firstTime = rememberEnding(summary.ending);
      this.autoMentor = false;
      this.rig.mode = "ending";
      this.lastPlace = { x: player.pos.x + 1.3, z: player.pos.z - 0.5 };
      if (this.mentor.root.visible && (npc.state.allegiance === "Ally" || npc.state.hollow)) {
        // He walks in from the right edge, never between the lens and the ronin.
        Object.assign(encounter.mentorAt, { x: this.lastPlace.x + 1.2, z: this.lastPlace.z + 0.9 });
        this.mentor.snap(encounter.mentorAt, player.pos);
      }
      // A cut. Gliding here from the south would turn the view upside down on the way.
      this.rig.update(0, 0, this.cameraSubject(), true);
      this.loop.paused = false;
      ui.set({ phase: "ended", summary, firstTime, line: null, foe: null, extract: null, plea: null, canTalk: false, canReturn: false });
    });

    c.on("spawn", ({ enemy }) => {
      const view = new EnemyView(enemy, this.scene, this.assets, this.materials, this.registry, (++this.spawned * 2.399) % 10, this.eyes);
      this.enemyViews.set(enemy, view);
      if (enemy.def.kind === "grunt") saveFaces(combat.faces);
      if (enemy.def.kind === "mentor") {
        // The same man, now holding the staff for another reason.
        this.mentor.root.visible = false;
        view.setGlow("#ff3a22", 3.2);
        view.setErode(0);
        enemy.state = "approach";
        enemy.yaw = enemy.prevYaw = this.mentor.root.rotation.y;
      } else vfx.ring(this.point(enemy), enemy.def.radius * 5, "ink", 1.2);
      if (enemy.def.kind === "boss") {
        this.rig.shake(0.7);
        vfx.vortex(this.point(enemy), 5, "spirit", 1.8);
      }
    });
    c.on("brace", ({ enemy }) => {
      this.enemyViews.get(enemy)?.hitFlash("#ff4a28", 1);
      vfx.ring(this.point(enemy), 1.5, "cinnabar", 0.45);
    });
    c.on("windup", ({ enemy, move }) => vfx.telegraph(enemy, move, memory.layerStrength("lantern")));
    c.on("strike", ({ enemy, move }) => this.enemyVfx(enemy, move.id));
    c.on("swing", ({ combo, yaw }) => {
      const { player } = combat;
      const strength = memory.domainStrength("Combat");
      const tone: Tone = player.blade.id === "cleaver" ? "cinnabar" : player.blade.id === "spirit" ? "spirit" : "moon";
      const at = this.scratch.set(player.pos.x, combo === 2 ? 1.15 : 1.12, player.pos.z);
      const radius = (combo === 2 ? 2.35 : 2.05) * player.blade.reach;
      const base = { radius, tone, strength, life: combo === 2 ? 0.5 : 0.36 };
      if (combo === 2) vfx.slash(at, yaw, { ...base, roll: 1.36, pitch: 0.12 });
      else vfx.slash(at, yaw, { ...base, mirror: combo === 1, roll: combo === 1 ? 0.24 : -0.2, pitch: 0.06 });
    });
    c.on("skill", ({ skill, yaw, answered, blaze, startled }) => {
      if (startled) this.bothCalled = answered;
      this.skillVfx(skill, yaw, answered, startled);
      if (!blaze) return;
      this.loop.hitStop(60);
      this.rig.shake(0.7);
      this.ronin.hitFlash("#ffb45e", 1, 2.4);
      vfx.ring(this.chest, 6, "cinnabar", 0.9);
      vfx.vortex(this.chest, 3, "lamp", 0.9);
      vfx.spray(this.chest, 80, "cinnabar", 5.5);
    });
    c.on("projectile", (bolt) => vfx.crescent(bolt, 1.05, "moon"));
    c.on("enemyHit", ({ enemy, damage, killed, heavy }) => {
      const half = enemy.def.hp * RECLAIM_BELOW;
      if (enemy.hp <= half && enemy.hp + damage > half && combat.reclaimable(enemy)) this.toast("Người lung lay: đỡ đòn rồi đoạt lại ký ức");
      this.loop.hitStop(killed || heavy ? 60 : 38);
      this.rig.shake(killed ? 0.55 : heavy ? 0.42 : 0.2);
      this.enemyViews.get(enemy)?.hitFlash("#fff2e0");
      const at = this.point(enemy, enemy.def.height * 0.6);
      const from = combat.player.pos;
      const dir = new Vector3(enemy.pos.x - from.x, 0.4, enemy.pos.z - from.z).normalize();
      vfx.splat(at, heavy ? 1.15 : 0.75, "ink", 0.4);
      vfx.spray(at, heavy ? 22 : 11, enemy.def.kind === "boss" ? "spirit" : "ink", 4.2, { dir });
      if (killed && enemy.def.kind === "grunt") {
        const words = lastWords(enemy.face);
        this.speak(words, "soldier");
        this.sound.say(words, THROATS.soldier);
      }
      if (killed && enemy.def.kind === "boss") {
        if (combat.answer) this.dropBark();
        this.bossSays("dying", { refused: combat.answer === "refused", mentorDown: npc.state.defeated, answered: this.bothCalled, worldLost: npc.worldLost });
      }
      if (killed) {
        vfx.spray(at, 60, enemy.def.kind === "boss" ? "spirit" : "cinnabar", 5, { homing: enemy.def.kind === "boss", size: 1.3 });
        vfx.ring(at, enemy.def.radius * 7, "ink", 1.1);
      }
    });
    c.on("playerHit", () => {
      this.endLesson();
      this.loop.hitStop(60);
      this.rig.shake(0.6);
      this.ronin.hitFlash("#b03024");
      vfx.splat(this.chest.clone(), 1, "cinnabar", 0.45);
      vfx.spray(this.chest, 18, "cinnabar", 4);
    });
    c.on("dodged", () => vfx.ring(this.chest, 1.6, "moon", 0.4));
    c.on("frayed", ({ on }) => ui.set({ frayed: on }));
    c.on("denied", ({ index, reason, card }) => this.deny(index, reason, card));
    c.on("parry", ({ enemy }) => {
      this.endLesson();
      this.loop.hitStop(60);
      this.rig.shake(0.5);
      this.rig.punch(0.5);
      const at = this.point(enemy, 1.25).lerp(this.chest, 0.55);
      vfx.splat(at, 1.9, "lamp", 0.36);
      vfx.spray(at, 34, "lamp", 6, { size: 0.7 });
      vfx.ring(this.chest, 3.2, "lamp", 0.55);
      this.enemyViews.get(enemy)?.hitFlash("#ffd48a", 1, 3.2);
      ui.set({ extract: { key: ++this.key, ...this.offer(enemy) } });
    });
    c.on("extract", ({ enemy, move, skill, kept, ash }) => {
      this.loop.hitStop(60);
      this.rig.punch(0.7);
      const at = this.point(enemy, enemy.def.height * 0.6);
      const tone = SKILL_TONE[skill];
      vfx.splat(at, 1.9, tone, 0.8);
      vfx.vortex(at, 2.6, tone, 0.9);
      vfx.spray(at, 110, tone, 4.6, { homing: true, size: 1.25 });
      vfx.streak(at, Math.atan2(this.chest.x - at.x, this.chest.z - at.z), at.distanceTo(this.chest), 0.55, tone, 0.7);
      ui.set({ extract: null, blade: this.bladeView() });
      const spent = memory.burns(STOLEN_CARDS[skill]?.id ?? "") >= STOLEN_DECAY.length;
      this.toast(
        kept
          ? tr`Đã đoạt: ${move.name}`
          : spent
            ? "Nó mất đòn. Ngươi đã đốt ký ức này quá nhiều lần để còn nhớ được"
            : "Nó đã mất đòn, nhưng ngươi không còn chỗ để nhớ",
      );
      if (kept && enemy.def.kind === "grunt") {
        // What he still had. When he falls he has nothing left to say, and the player knows why.
        const words = lastWords(enemy.face);
        this.speak(words, "soldier");
        if (!ash) this.sound.say(words, THROATS.soldier);
      }
      // What he says about the fire is worth more than what he says about the theft.
      if (kept && !ash) npc.bark("steal");
    });
    c.on("reclaim", ({ enemy, card }) => {
      this.loop.hitStop(60);
      this.rig.punch(0.8);
      const at = this.point(enemy, 1.5);
      vfx.splat(at, 0.95, "lamp", 1);
      vfx.vortex(at, 2.6, "lamp", 1.2);
      vfx.spray(at, 90, "lamp", 3.2, { homing: true });
      // Hold on his face while he forgets.
      this.beatLeft = 3.4;
      this.unmask(enemy);
      ui.set({ extract: null });
      this.toast(tr`Đã đoạt lại: ${card.name}`);
    });
    c.on("lowered", ({ enemy }) => {
      const at = this.point(enemy, 1.4);
      vfx.ring(at, 5, "lamp", 1.6);
      vfx.spray(at, 60, "lamp", 2.2, { size: 1.2 });
      this.beatLeft = 3.8;
      this.unmask(enemy);
      ui.set({ extract: null, blade: this.bladeView(), swallowed: [...combat.swallowed] });
      this.toast("Ngươi hạ kiếm");
    });
    c.on("returned", ({ enemy, card }) => {
      const at = this.point(enemy, 1.2);
      const { chest } = this;
      vfx.streak(chest, Math.atan2(at.x - chest.x, at.z - chest.z), at.distanceTo(chest), 0.7, "lamp", 0.9);
      ui.set({ blade: this.bladeView(), canReturn: false });
      this.toast(tr`Đã trả: ${card.name}`);
    });
    c.on("home", ({ enemy }) => {
      const at = this.point(enemy, 1.1);
      vfx.spray(at, 46, "lamp", 1.5, { size: 1, dir: new Vector3(0, 0.6, 0) });
      vfx.ring(this.point(enemy), 3.4, "lamp", 1.2);
      const words = wholeWords(enemy.face);
      this.speak(words, "soldier");
      this.sound.say(words, THROATS.soldier, undefined, 0.4);
    });
    c.on("recalled", ({ enemy, move }) => {
      // He has nothing to fight with it for any more.
      if (enemy.state === "empty") return;
      const at = this.point(enemy, enemy.def.height * 0.6);
      const { chest } = this;
      vfx.streak(chest, Math.atan2(at.x - chest.x, at.z - chest.z), at.distanceTo(chest), 0.6, "cinnabar", 0.9);
      vfx.vortex(at, 2.8, "cinnabar", 1.1);
      this.enemyViews.get(enemy)?.hitFlash("#ff4a28", 1);
      this.toast(tr`${enemy.def.name} nhớ lại ${move.name}`);
    });
    c.on("halved", ({ enemy }) => {
      const at = this.point(enemy, enemy.def.height * 0.6);
      this.rig.shake(0.7);
      vfx.ring(this.point(enemy), 7, "spirit", 1.1);
      vfx.vortex(at, 4, "spirit", 1.4);
      vfx.spray(at, 70, "spirit", 5.5);
    });
    c.on("swallow", ({ enemy, card }) => {
      const mouth = this.enemyViews.get(enemy)?.world("mouth_socket") ?? this.point(enemy, 2);
      const { chest } = this;
      vfx.streak(chest, Math.atan2(mouth.x - chest.x, mouth.z - chest.z), mouth.distanceTo(chest), 0.7, "spirit", 0.8);
      vfx.splat(mouth.clone(), 0.8, "spirit", 0.6);
      ui.set({ swallowed: [...combat.swallowed] });
      this.bossSays("swallow", { skill: card.skill });
    });
    c.on("innerFire", ({ enemy }) => {
      const at = this.point(enemy, enemy.def.height * 0.55);
      this.enemyViews.get(enemy)?.hitFlash("#ff7a2e", 1, 1.6);
      vfx.spray(at, 60, "cinnabar", 4.5);
      this.bossSays("burned");
    });
    c.on("charred", ({ enemy }) => {
      const at = this.point(enemy, enemy.def.height * 0.9);
      this.enemyViews.get(enemy)?.hitFlash("#ff7a2e", 1, 1.6);
      vfx.spray(at, 70, "cinnabar", 3.4, { size: 1.2 });
      this.rig.punch(0.5);
      // The first time, and when hardly anything is left to burn.
      if (enemy.ash === 1 || enemy.ash === 3) this.remark = { left: REMARK, fires: enemy.ash };
    });
    c.on("recite", ({ enemy, how }) => {
      if (how === "gone" || how === "start") vfx.vortex(this.point(enemy), 4, "spirit", 0.9);
      // The first time the master warns him in the same breath, and that is what has to be heard.
      if (how === "start") this.bossSays("read", { reading: enemy.readings }, !(enemy.readings === 1 && ui.get().line?.id.startsWith("recite-")));
      else if (how === "broken") {
        this.rig.punch(0.6);
        vfx.splat(this.point(enemy, enemy.def.height * 0.6), 1.5, "spirit", 0.6);
        // A fire in his belly has just made him say something better.
        if (this.voiceLeft < VOICE_TIME) this.bossSays("cut");
      }
    });
    c.on("begging", ({ enemy }) => {
      // The blow is still in the air when he is already on his knees. Give the hand time to stop.
      this.loop.hitStop(160);
      this.loop.timeScale = 0.35;
      this.slowLeft = 1.3;
      this.rig.punch(0.5);
      vfx.ring(this.point(enemy), 5, "spirit", 1.2);
      ui.set({ extract: null, parryCue: null, toast: null });
      this.bossSays("begs");
    });
    c.on("pleading", () => this.bossSays("sheds"));
    c.on("given", ({ enemy, kept }) => {
      this.dropBark();
      const at = this.point(enemy, enemy.def.height * 0.45);
      this.rig.punch(0.4);
      vfx.streak(this.chest, Math.atan2(at.x - this.chest.x, at.z - this.chest.z), at.distanceTo(this.chest), 0.7, "lamp", 0.8);
      vfx.spray(at, 60, "lamp", 1.6, { size: 1.1, dir: new Vector3(0, 0.6, 0) });
      vfx.ring(this.point(enemy), 6, "lamp", 1.4);
      this.bossSays("given", { kept });
      ui.set({ speaker: npc.speaker, objective: this.objective() });
    });
    c.on("startled", ({ enemy }) => {
      this.enemyViews.get(enemy)?.hitFlash("#ffb45e", 1, 2);
      vfx.ring(this.point(enemy), 4, "lamp", 1.2);
      this.bossSays("called");
    });
    c.on("regurgitate", ({ enemy, torn }) => {
      const at = this.point(enemy, enemy.def.height * 0.6);
      this.rig.punch(torn ? 0.7 : 0);
      vfx.splat(at, 1.4, "moon", 0.7);
      vfx.spray(at, 90, "moon", 4.4, { homing: true, size: 1.2 });
      ui.set({ extract: null, swallowed: [...combat.swallowed] });
      // The deck shows what came back. When he dies his last words are already on the screen.
      if (torn) this.bossSays("torn");
    });
    c.on("extractFailed", ({ enemy }) => {
      ui.set({ extract: null });
      // He has something to say about being parried. Do not talk over it.
      if (enemy.def.kind === "mentor") return;
      this.toast("Kẻ này không còn đòn nào để đoạt");
    });
    // Prices on screen follow whatever changes them while `F` is down.
    const reprice = () => {
      if (ui.get().arming) this.arm(true);
    };
    memory.events.on("change", reprice);
    npc.events.on("change", reprice);
    c.on("swallow", reprice);
    c.on("regurgitate", reprice);
    c.on("lethal", ({ cause }) => {
      this.purgeCause = cause;
      this.purgeIn = PURGE_DELAY;
      if (this.forgetting === null) this.loop.timeScale = FALLING;
      this.npc.closeTalk();
    });
    // Last, so that the picture has decided when a line is said.
    wireSound(this.sound, this, () => this.forgetting !== null);
  }

  /** What `E` would do to this enemy at this moment. Cuts during the window can change it. */
  private offer(enemy: EnemyAI): { label: string; act: string; available: boolean } {
    const { combat, memory } = this;
    if (combat.yields(enemy)) {
      const stolen = memory.state.active.some((card) => card?.origin === "stolen" && card.domain === "Combat" && card.decay !== "Voided");
      return { label: stolen ? "Buông kiếm, và mọi đòn đã đoạt" : "Buông kiếm xuống", act: "Buông kiếm", available: true };
    }
    const mine = combat.reclaimable(enemy) ?? (enemy.def.kind === "boss" ? combat.inBelly : null);
    if (mine) return { label: tr`Đoạt lại “${mine.name}”`, act: "Đoạt lại", available: true };
    const fragments = enemy.fragments();
    const next = fragments.find((m) => m.id === enemy.move?.id) ?? fragments[0];
    // Taking is not free, and the hand that reaches should know what it lets go of.
    const lost = next?.steals && combat.forgets(next.steals);
    const name = next?.name ?? "";
    // One card holds them all: the second man's words are written over the first man's.
    const other = enemy.def.kind === "grunt" ? memory.find(SOLDIER_CARD) : null;
    if (next && other && other.decay !== "Voided" && other.voice !== enemy.face) return { label: tr`Đoạt ${name}, xóa lời người lính trước`, act: "Đoạt đòn", available: true };
    return { label: lost ? tr`Đoạt ${name}, quên “${lost.name}”` : tr`Đoạt ${name}`, act: "Đoạt đòn", available: next !== undefined };
  }

  private openPurge(): void {
    this.purgeIn = 0;
    this.loop.timeScale = 1;
    if (!this.memory.requestPurge(this.purgeCause)) {
      // Nothing left to burn: the run ends here.
      this.encounter.finish(false);
      return;
    }
    this.loop.paused = true;
    this.pondered.clear();
    this.stagePurge();
    this.ui.set({
      phase: "purge",
      extract: null,
      purge: {
        cause: this.purgeCause,
        options: this.memory.cards().filter((c) => c.decay !== "Voided").map((card) => previewBurn(card, this.memory, this.npc, this.fate(card))),
      },
    });
  }

  /** Show what each memory would cost before the hand that holds `F` spends one. */
  private arm(on: boolean): void {
    if (!on || this.heldOver || this.forgetting !== null || this.ui.get().phase !== "playing" || this.npc.inConversation) {
      if (this.ui.get().arming) this.ui.set({ arming: null });
      return;
    }
    const { active } = this.memory.state;
    const options = active.filter((card) => card !== null && card.skill !== undefined && card.decay !== "Voided");
    this.ui.set({ arming: options.map((card) => previewBurn(card!, this.memory, this.npc, { ...this.fate(card!), owner: null, feeds: this.combat.feeds(card!) !== null })) });
  }

  /** The fighter becomes the old man again, on the same spot. */
  private unmask(enemy: EnemyAI): void {
    const { combat, encounter } = this;
    this.enemyViews.get(enemy)?.dispose();
    this.enemyViews.delete(enemy);
    combat.enemies.splice(combat.enemies.indexOf(enemy), 1);
    Object.assign(encounter.mentorAt, enemy.pos);
    this.mentor.root.visible = true;
    this.mentor.snap(encounter.mentorAt, combat.player.pos);
  }

  private endLesson(): void {
    if (this.loop.timeScale !== 0.4) return;
    this.loop.timeScale = 1;
    this.slowLeft = 0;
  }

  /** The hand went for something that is not there. The scene, the deck and the master all notice. */
  private deny(index: number, reason: DenyReason, card: MemoryCard | null): void {
    this.denied = { index, left: 0.32 };
    if (reason === "cooling") return;
    if (reason === "burned" && card) {
      const { pos, yaw } = this.combat.player;
      const at = new Vector3(pos.x, 1.1, pos.z);
      this.vfx.slash(at, yaw, { radius: 2.2, roll: 0.5, tone: "ink", life: 1.1, dry: true });
      this.vfx.spray(at, 16, "ink", 1.6);
      // What the master says over the dead boss is not to be talked over.
      const farewell = this.encounter.hushed || (this.encounter.stage === "aftermath" && this.barkLeft > 0);
      if (!farewell && !this.reached.has(card.id)) {
        this.reached.add(card.id);
        this.npc.bark("reach");
      }
    }
    const id = `${reason}:${card?.id ?? index}`;
    const now = this.loop.simTime;
    if (now - (this.refused.get(id) ?? -9) < 4) return;
    this.refused.set(id, now);
    if (reason === "burned") this.toast(tr`Tay ngươi tìm “${card!.name}” mà không thấy`);
    else if (reason === "anchored") this.toast(tr`Neo đang giữ “${card!.name}”. Nó không cháy được`);
    else if (reason === "held") this.toast(tr`“${card!.name}” đang ở trong bụng nó`);
    else this.toast("Ô này còn trống: đỡ đòn rồi đoạt lấy một đòn");
  }

  private fate(card: MemoryCard): BurnFate {
    const owner = this.combat.ownerOf(card);
    return {
      owner: owner?.def.name ?? null,
      home: owner?.state === "empty",
      inside: this.combat.swallowed.includes(card.id) ? ENEMIES.boss.name : null,
    };
  }

  private skillVfx({ id }: SkillDef, yaw: number, answered: boolean, startled: boolean): void {
    const { vfx, combat } = this;
    if (id !== "goi_ten") {
      const { pos } = combat.player;
      SKILL_STROKES[id]({ vfx, at: new Vector3(pos.x, 1.1, pos.z), yaw, shake: (amount) => this.rig.shake(amount) });
      return;
    }
    const heard = this.npc.bark(startled ? "calledBoth" : "called");
    if (answered) lampFire(vfx, this.mentor.world("lantern_socket"), combat.target?.pos ?? null);
    else if (!heard && !startled) this.toast("Không ai thưa");
  }

  private enemyVfx(enemy: EnemyAI, move: MoveId): void {
    MOVE_STROKES[move]({
      vfx: this.vfx,
      at: this.point(enemy, enemy.def.kind === "boss" ? 1.5 : 1.15),
      yaw: enemy.yaw,
      shake: (amount) => this.rig.shake(amount),
      borrowed: enemy.borrowed.has(move),
    });
  }

  /** The master calls the blow, or the boss gives himself away: he says the name he has just learned. */
  private get forewarned(): boolean {
    return this.npc.state.hints || (this.combat.answered && this.encounter.boss?.alive === true);
  }

  private dropShade(): void {
    this.shade?.dispose();
    this.shade = null;
  }

  /** What calls from under the gate, for checks. */
  get called() {
    return this.shade ? { ...this.shade.there, calls: this.encounter.calls } : null;
  }

  /** The blade flashes just before the parry window. An Ally also says so in the HUD. */
  private glint(enemy: EnemyAI): void {
    const view = this.enemyViews.get(enemy);
    if (!view) return;
    const at = enemy.def.kind === "mentor" ? view.world("lantern_socket") : view.world("telegraph_pivot");
    this.sound.play("glint");
    this.vfx.splat(at.clone(), enemy.def.kind === "boss" ? 1.1 : 0.7, "lamp", 0.24);
    if (!this.forewarned) return;
    // The very first call is a lesson: the world slows down and says what to do.
    const lesson = !this.taught && !this.loop.manual;
    if (lesson) {
      this.taught = true;
      this.loop.timeScale = 0.4;
      this.slowLeft = 1.2;
    }
    this.ui.set({ parryCue: { key: ++this.key, lesson } });
  }

  private point(enemy: EnemyAI, y = 0): Vector3 {
    return new Vector3(enemy.pos.x, y, enemy.pos.z);
  }

  private bossSays(moment: BossMoment, facts?: BossFacts, aloud = true): void {
    const words = bossSays(moment, facts);
    this.speak(words, "boss");
    if (!aloud) return;
    // Called by the voice he once obeyed, and dying with his name back, he sounds like a man again.
    this.sound.say(words, { ...THROATS.boss, range: moment === "called" || moment === "dying" || moment === "given" ? 1 : moment === "begs" || moment === "sheds" ? 0.5 : 0 }, undefined, moment === "called" ? CALL : 0);
  }

  private speak(words: string, who: Voice): void {
    this.voiceLeft = VOICE_TIME;
    this.ui.set({ voice: { key: ++this.key, text: tr`“${words}”`, who } });
  }

  private toast(text: string): void {
    this.ui.set({ toast: { key: ++this.key, text } });
  }

  private objective(): string {
    return objectiveFor(this.encounter.stage, this.npc.state, this.talked, this.npc.speaker, this.combat.plea !== null, this.encounter.way);
  }

  private bladeView() {
    const { blade } = this.combat.player;
    return { id: blade.id, name: blade.name, count: this.combat.blades().length };
  }

  /** Discrete values derived from the simulation. UiBridge ignores the ones that did not change. */
  /** Over the dead boss the HUD knows no more of the master than the picture does. */
  private tellHud(): void {
    const { npc, ui } = this;
    const shown = ui.get();
    const waits = npc.hushed && npc.state.allegiance !== shown.npc.allegiance;
    const state = waits ? shown.npc : npc.state;
    const speaker = waits ? shown.speaker : npc.speaker;
    ui.set({ npc: state, speaker, objective: objectiveFor(this.encounter.stage, state, this.talked, speaker, this.combat.plea !== null, this.encounter.way) });
  }

  private syncUi(): void {
    const { combat, encounter, memory, npc, ui } = this;
    // The silence is over and nobody has said anything about it.
    if (!npc.hushed && ui.get().npc.allegiance !== npc.state.allegiance) this.tellHud();
    const at = encounter.mentorAt;
    const near = Math.hypot(at.x - combat.player.pos.x, at.z - combat.player.pos.z) < TALK_RANGE;
    const calm = !combat.enemies.some((e) => e.alive);
    // While the picture holds on him, his line must be heard: a second tap of `E` is not a question.
    const mayTalk = near && calm && this.beatLeft <= 0 && !encounter.hushed && !encounter.welcoming && !npc.inConversation && !npc.state.defeated && !encounter.mentorFoe?.alive && encounter.stage !== "ended";
    // Whoever stands nearer is meant.
    const soldier = calm && this.beatLeft <= 0 && !encounter.hushed && !npc.inConversation && encounter.stage !== "ended" ? combat.returnable : null;
    const canReturn = soldier !== null && (!mayTalk || Math.hypot(soldier.pos.x - combat.player.pos.x, soldier.pos.z - combat.player.pos.z) < Math.hypot(at.x - combat.player.pos.x, at.z - combat.player.pos.z));
    const calling = encounter.calling && !npc.inConversation && !canReturn;
    const canTalk = mayTalk && !canReturn && !calling;
    const state = ui.get();
    if (state.canTalk !== canTalk || state.canReturn !== canReturn || state.calling !== calling) ui.set({ canTalk, canReturn, calling });
    if (state.extract) {
      const now = combat.extractState && this.offer(combat.extractState.enemy);
      if (!now) ui.set({ extract: null });
      else if (now.label !== state.extract.label || now.available !== state.extract.available) ui.set({ extract: { ...state.extract, ...now } });
    }
    if (state.parryCue !== null && !combat.enemies.some((e) => e.state === "windup")) ui.set({ parryCue: null });

    const pleading = combat.plea !== null;
    if (pleading !== (state.plea !== null)) ui.set({ plea: pleading ? { key: ++this.key } : null, objective: this.objective() });

    const { boss } = encounter;
    if (boss?.state === "pupil") {
      // Somebody has said his name, and there it stands.
      const greeted = !encounter.welcoming && encounter.stage === "aftermath";
      const name = greeted ? TRUE_NAME : t(boss.def.name);
      const erased = greeted ? 0 : name.replaceAll(" ", "").length;
      const hint = greeted ? "Nó có tên rồi" : "Nó đang gọi tên Sư phụ";
      if (state.foe?.name !== name || state.foe.hint !== hint) ui.set({ foe: { name, erased, hint } });
      return;
    }
    if (boss?.state === "dead" && combat.answer === "refused") {
      // Nobody gave him one, and he had no time to remember.
      const name = t(boss.def.name);
      if (boss.time >= deathTime(boss)) ui.set({ foe: null });
      else if (state.foe?.hint !== NAMELESS) ui.set({ foe: { name, erased: name.replaceAll(" ", "").length, hint: NAMELESS } });
      return;
    }
    if (boss?.state === "dead" && boss.time < deathTime(boss)) {
      // The bar writes his real name while the stolen ones leave him.
      if (state.foe?.name !== TRUE_NAME) ui.set({ foe: { name: TRUE_NAME, erased: 0, hint: "Nó nhớ ra rồi" } });
      return;
    }
    const foe = boss?.alive ? boss : encounter.mentorFoe?.alive ? encounter.mentorFoe : null;
    if (!foe) {
      if (state.foe) ui.set({ foe: null });
      return;
    }
    // The box, the bar and the objective have to agree on who this is.
    const name = t(foe.def.kind === "mentor" ? npc.speaker : foe.def.name);
    const letters = name.replaceAll(" ", "").length;
    // The last letter stands as long as he does.
    const charred = Math.min(letters - 1, ASH.letters * foe.ash);
    const erased = Math.max(charred, Math.min(letters - 1, Math.floor((1 - foe.hp / foe.def.hp) * (letters + 0.999))));
    const held = combat.swallowed.length;
    const using = combat.swallowed
      .map((id) => memory.find(id))
      .filter((card) => card?.skill && foe.borrowed.has(SWALLOWED_MOVE[card.skill]!))
      .map((card) => card!.name);
    const hint = foe.state === "begging" ? "Chỉ còn một chữ" : foe.state === "recite" ? "Nó đang đọc lại tên mình: chém trúng là cắt ngang" : using.length ? tr`Nó đang dùng ${using.map(t).join(t(" và "))} của ngươi: đỡ đòn để đoạt lại` : foe.def.kind === "boss" && held ? tr`Đang ngậm ${held} ký ức của ngươi: đỡ đòn để đoạt lại` : foe.def.kind === "boss" && combat.answered && !foe.enraged ? "Nó biết tên ngươi: trúng đòn là mất ký ức" : foe.def.kind === "boss" ? tr`Còn ${foe.fragments().length} đòn có thể đoạt` : combat.reclaimable(foe) ? "Đỡ đòn để đoạt lại ký ức về mình" : "Người từng dạy ngươi cầm kiếm";
    const reading = foe.state === "recite";
    if (state.foe?.name !== name || state.foe.erased !== erased || (state.foe.charred ?? 0) !== charred || state.foe.hint !== hint || (state.foe.reading ?? false) !== reading) {
      ui.set({ foe: { name, erased, charred, hint, reading } });
    }
  }

  private pushHud(realDt: number): void {
    this.hudClock += realDt;
    this.denied.left -= realDt;
    if (this.hudClock < HUD_INTERVAL) return;
    this.hudClock = 0;
    const { combat, memory } = this;
    this.ui.pushHud({
      cooldowns: memory.state.active.map((card) =>
        card?.skill ? (combat.cooldowns.get(card.skill) ?? 0) / SKILLS[card.skill].cooldown : 0,
      ),
      denied: this.denied.left > 0 ? this.denied.index : -1,
      seconds: memory.state.active.map((card) => (card?.skill ? Math.ceil(combat.cooldowns.get(card.skill) ?? 0) : 0)),
      extract: combat.extractState ? combat.extractState.left / 1.2 : combat.plea ? Math.max(0, 1 - combat.plea.time / PLEA.time) : 0,
    });
  }

  private measure(start: number): void {
    const now = performance.now();
    const p = this.perf;
    if (!p.time) p.time = now;
    p.frames += 1;
    p.worst = Math.max(p.worst, now - start);
    const span = now - p.time;
    if (span < 500) return;
    const fps = (p.frames * 1000) / span;
    const { info } = this.renderer;
    if (this.ui.wantsPerf) {
      this.ui.pushPerf({
        fps, frameMs: p.worst, calls: info.render.calls, triangles: info.render.triangles,
        geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs?.length ?? 0,
        pixelRatio: this.renderer.getPixelRatio(), tracked: this.registry.size, tick: this.loop.tick,
      });
    }
    if (!this.loop.manual && !document.hidden && this.quality.sample(fps)) this.stale = true;
    if (cappedPixelRatio() !== this.screenRatio) this.stale = true;
    this.perf = { time: now, frames: 0, worst: 0 };
  }

  /** The pause menu is open. The title and the purge dialog also stop the clock, but not the picture. */
  private get halted(): boolean {
    return this.ui.get().phase === "paused";
  }

  private resize(): void {
    this.stale = false;
    this.screenRatio = cappedPixelRatio();
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    const ratio = this.screenRatio * this.quality.scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.height = height * ratio;
    this.pass.resize(width, height, ratio);
    this.rig.resize(width / height);
    if (this.ui.get().phase === "purge") this.stagePurge();
  }
}
