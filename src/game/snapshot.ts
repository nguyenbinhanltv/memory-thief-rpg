import { measureSound, measureTone } from "./audio/measure";
import { STOLEN_CARDS } from "./combat/moves";
import type { MoveId } from "./combat/moves";
import { CAMERA_MODES } from "./engine/CameraRig";
import type { CameraMode } from "./engine/CameraRig";
import type { Game } from "./Game";
import type { Domain, SkillId } from "./types";
import { erosionShared } from "./vfx/inkErosionShader";

function framed(game: Game) {
  const { x, z } = game.roninAt;
  const at = game.rig.look3d(x, 1, z);
  return { x: at.x, y: at.y };
}

/**
 * Deterministic hooks for tests, screenshots and the debug overlay: `window.__MEMORY_THIEF__`.
 * `hold()` takes the clock away from requestAnimationFrame, then `step(n)` moves it by exact
 * 1/60 s ticks with a seeded simulation.
 */
export function createDebugApi(game: Game) {
  const target = () => game.combat.enemies.find((e) => e.alive) ?? null;

  const api = {
    version: 1,
    cameras: CAMERA_MODES,

    snapshot() {
      const { combat, encounter, memory, npc, pass, renderer, registry, loop, rig } = game;
      const { info } = renderer;
      const ui = game.ui.get();
      return {
        phase: ui.phase,
        /** Where the player looks: direction and distance. */
        view: { heading: rig.heading, zoom: rig.zoom },
        uiRevision: game.ui.revision,
        objective: ui.objective,
        stage: encounter?.stage ?? null,
        tick: loop.tick,
        time: encounter?.time ?? 0,
        camera: rig.mode,
        player: combat && {
          state: combat.player.state,
          x: combat.player.pos.x,
          z: combat.player.pos.z,
          blade: combat.player.blade.id,
          composure: combat.composure,
          view: game.roninAt,
          facing: game.roninFacing,
          /** Where he is in the picture, -1..1. */
          frame: framed(game),
        },
        enemies: (combat?.enemies ?? []).map((e) => ({
          kind: e.def.kind,
          state: e.state,
          hp: e.hp,
          move: e.move?.id ?? null,
          strikeIn: e.strikeIn,
          x: e.pos.x,
          z: e.pos.z,
          available: e.availableMoves(),
        })),
        extract: combat?.extractState ? { left: combat.extractState.left, kind: combat.extractState.enemy.def.kind } : null,
        plea: combat?.plea?.time ?? null,
        deck: memory.cards().map(({ id, domain, decay, pinned, origin, given = false }) => ({ id, domain, decay, pinned, origin, given })),
        swallowed: [...(combat?.swallowed ?? [])],
        anchors: memory.state.anchors,
        purges: memory.state.purges,
        log: memory.state.log.map(({ kind, cardId }) => ({ kind, cardId })),
        npc: { ...npc.state, speaker: npc.speaker, line: ui.line?.id ?? null },
        world: { ...pass.current, reflecting: game.arena?.reflecting ?? false },
        summary: ui.summary,
        sound: game.soundState,
        speaking: game.someoneTalks,
        last: game.lastPage,
        pupil: game.pupil,
        boss: game.bossShape,
        called: game.called,
        way: encounter?.way ? { lined: game.arena.lined } : null,
        master: game.besides,
        plaque: game.arena?.plaque.reads ?? "",
        smoulder: game.arena?.plaque.smoulder ?? 0,
        bare: game.arena?.blossoms.bareness ?? 0,
        considered: game.considered,
        lifted: rig.camera.view?.enabled ?? false,
        face: game.face,
        timeScale: loop.timeScale,
        burn: game.vfx?.burn ?? null,
        words: game.vfx?.words ?? "",
        charred: game.vfx?.charred ?? null,
        render: {
          frames: game.drawn,
          calls: info.render.calls,
          triangles: info.render.triangles,
          geometries: info.memory.geometries,
          textures: info.memory.textures,
          tracked: registry.size,
          programs: info.programs?.length ?? 0,
          pixelRatio: renderer.getPixelRatio(),
        },
      };
    },

    start: () => game.start(),
    restart: () => game.restart(),

    /** Stop the automatic clock. */
    hold(on = true) {
      game.loop.manual = on;
    },
    /** Where a point of the world falls in the picture, -1..1. */
    project: (x: number, y: number, z: number) => {
      const at = game.rig.look3d(x, y, z);
      return { x: at.x, y: at.y };
    },
    /** How the nth enemy looks: gold in his seams, his blade's lowest and highest point, how much of him is brushed away. */
    looks: (n: number) => {
      const enemy = game.combat.enemies[n];
      return enemy ? game.look(enemy) : null;
    },
    step: (ticks = 1) => game.loop.step(ticks),
    /** Like `step`, without drawing: for long scripted runs. */
    advance(ticks = 1) {
      for (let i = 0; i < ticks; i++) game.loop.advance(1 / 60);
    },

    /** Burn the first burnable card of a domain, or a given one, without taking damage. */
    forcePurge: (domain: Domain, cardId?: string, willing = false) => game.forcePurge(domain, cardId, willing)?.id ?? null,

    /** Take a lethal hit: opens the real purge dialog. */
    lethal() {
      game.combat.composure = 0;
      game.combat.player.kneel();
      game.combat.events.emit("lethal", { cause: "một đòn thử" });
    },

    /** Pin every erosion shader to one uProgress value (0-1); null gives it back to the game. */
    scrub: (value: number | null) => game.vfx.scrub(value),
    get scrubbed() {
      return erosionShared.uScrub.value < 0 ? null : erosionShared.uScrub.value;
    },
    /** Pin how many names in the boss's ring have burned (0-11); null gives it back to the game. */
    scorch: (names: number | null) => game.scorch(names),
    /** Pin how many metres in front of the lens are kept free of scenery; null gives it back to the game. */
    clear(metres: number | null) {
      game.stageClear = metres;
    },
    /** Lay down one of each stroke in front of the ronin, to look at the erosion. */
    specimen() {
      const { pos, yaw } = game.combat.player;
      const at = game.rig.camera.position.clone().set(pos.x, 1.1, pos.z);
      game.vfx.slash(at, yaw, { radius: 2.2, roll: -0.2, life: 6 });
      game.vfx.ring(at, 3.6, "spirit", 6);
      game.vfx.splat(at.clone().setY(2.4), 0.8, "cinnabar", 6);
    },

    setCamera(mode: CameraMode) {
      game.rig.mode = mode;
      game.rig.update(0, 0, game.cameraSubject(), true);
    },

    begin: () => game.encounter.begin(),
    boss: () => {
      for (const enemy of [...game.combat.enemies]) enemy.hit(1e6, 0, 0);
      game.encounter.startBoss();
    },
    talk: () => game.npc.talk(),
    /** Two lines, the second waiting for the first, and then silence. Returns how long they would have gone on. */
    pileUp: () => game.pileUp(),
    choose: (id: string) => game.npc.choose(id),
    place(x: number, z: number, yaw?: number) {
      const { player } = game.combat;
      player.pos.x = player.prev.x = x;
      player.pos.z = player.prev.z = z;
      if (yaw !== undefined) player.yaw = player.prevYaw = yaw;
    },
    /** Make the nearest enemy start a move now. */
    force: (move: MoveId) => target()?.force(move),
    hurt: (amount: number) => target()?.hit(amount, 0, 0),
    /** Stand up whole: keeps scripted scenes from being cut short by a purge. */
    rest() {
      game.combat.composure = 100;
      game.combat.player.stand(0);
    },
    /** Put a stolen move into the deck. */
    give: (skill: SkillId) => game.memory.steal(STOLEN_CARDS[skill]!),
    /** Walk along a direction of the world for some ticks. */
    walk(x: number, z: number, ticks: number) {
      game.lead = { x, z };
      game.loop.step(ticks);
      game.lead = null;
    },
    /** Wet prints on the page right now. */
    prints: () => game.vfx.prints,
    parry: () => game.combat.player.press("parry"),
    extract: () => game.combat.tryExtract(),
    attack: () => game.combat.player.press("attack"),
    skill: (slot: number) => game.combat.useSlot(slot),
    confirmPurge: (id: string) => game.confirmPurge(id),
    exportLog: () => game.exportLog(),
    /** Peak, loudness and length of every sound, rendered offline: nobody hears it. */
    measureSound,
    measureTone,

    /** Compiled shader programs: a new one in the middle of a fight is a hitch. */
    programs: () =>
      (game.renderer.info.programs ?? []).map((p) => ({ name: p.name, key: p.cacheKey, short: p.cacheKey.split(",").find((part) => part.startsWith("ink-")) ?? "" })),

    /** Tear everything down and report what the renderer still holds. */
    teardown() {
      const { info } = game.renderer;
      game.dispose();
      return { geometries: info.memory.geometries, textures: info.memory.textures, tracked: game.registry.size };
    },
  };
  return api;
}

export type DebugApi = ReturnType<typeof createDebugApi>;

declare global {
  interface Window {
    __MEMORY_THIEF__?: DebugApi;
  }
}
