import { Box3, Color, MathUtils, PointLight, Vector3 } from "three";
import type { ColorRepresentation, Mesh, Object3D } from "three";
import { HELD, LOST_STANCE, MENTOR_STANCE, MOVE_CLIPS, PLAYER_CLIPS, SKILL_CLIPS } from "../anim/clips";
import type { BaseId, Clip, Pose } from "../anim/clips";
import { Cloth } from "../anim/Cloth";
import { Puppet } from "../anim/Puppet";
import type { EnemyAI } from "../combat/EnemyAI";
import { angleDelta, ASH, STANDS_UP } from "../combat/moves";
import type { EnemyKind } from "../combat/moves";
import type { Player } from "../combat/Player";
import type { DisposalRegistry } from "../engine/DisposalRegistry";
import type { InkMaterial, InkMaterials } from "../vfx/inkMaterial";
import type { Allegiance, BladeId, Vec2 } from "../types";
import { createDress, dress } from "./Assets";
import type { AssetName, Assets, Dress } from "./Assets";
import { deathTime, dissolve, mended } from "./dissolve";
import { WITNESS } from "../narrative/witness";
import { Eyes } from "./Eyes";
import type { EyeParts } from "./Eyes";
import { holds } from "./LastPicture";
import { NameRing } from "./NameRing";
import { tr } from "../../i18n";

const SPECIES: Record<EnemyKind | "ronin", { asset: AssetName; base: BaseId; glow: [string, number]; blade: BladeId | null }> = {
  ronin: { asset: "ronin", base: "ronin", glow: ["#ffffff", 1], blade: null },
  grunt: { asset: "enemy_grunt", base: "grunt", glow: ["#ff5a33", 3.4], blade: "cleaver" },
  boss: { asset: "boss_name_eater", base: "boss", glow: ["#a89cff", 3.0], blade: "spirit" },
  mentor: { asset: "npc_master", base: "mentor", glow: ["#ffb45e", 3.4], blade: null },
};

/** A character in the scene: model, puppet and its own dissolve and flash uniforms. */
class Actor {
  readonly root: Object3D;
  readonly puppet: Puppet;
  readonly dress: Dress;
  protected readonly registry: DisposalRegistry;
  private readonly glowColor: Color;
  private flash = 0;
  private flashRate = 7;
  private readonly chest: Object3D;
  private readonly chestY: number;
  /** Every surface the hole goes through. */
  protected readonly torn: InkMaterial[];
  /** Surfaces of their own: they share what happens to all of him, and not what happens to one part. */
  private readonly parts: InkMaterial[] = [];
  private tornNow = 0;

  constructor(kind: EnemyKind | "ronin", assets: Assets, materials: InkMaterials, registry: DisposalRegistry, phase = 0) {
    const { asset, base, glow, blade } = SPECIES[kind];
    this.registry = registry;
    this.root = assets.clone(asset);
    this.dress = createDress(materials, ...glow);
    this.glowColor = this.dress.glow.color.clone();
    if (blade) this.socket("weapon_grip").add(assets.clone("blades", `blade_${blade}`));
    dress(this.root, this.dress);
    // The hole goes through the trunk only.
    const { ink, steel } = this.dress;
    const sleeves = [this.part(materials, ink), this.part(materials, steel)] as const;
    for (const arm of ["arm_upper_L", "arm_upper_R"]) {
      this.root.getObjectByName(arm)?.traverse((node) => {
        const mesh = node as Mesh;
        if (mesh.material === ink) mesh.material = sleeves[0];
        else if (mesh.material === steel) mesh.material = sleeves[1];
      });
    }
    this.puppet = new Puppet(this.root, base, phase);
    this.chest = this.socket("torso");
    this.chestY = kind === "boss" ? 0.52 : 0.27;
    this.torn = [this.dress.ink, this.dress.steel];
  }

  protected part(materials: InkMaterials, body: InkMaterial): InkMaterial {
    const surface = materials.surface(body === this.dress.steel ? "steel" : "ink", body.ink);
    this.parts.push(surface);
    return surface;
  }

  socket(name: string): Object3D {
    const node = this.root.getObjectByName(name);
    if (!node) throw new Error(tr`Thiếu socket ${name}`);
    return node;
  }

  world(name: string, out = new Vector3()): Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.socket(name).getWorldPosition(out);
  }

  /** `rate` is how fast it dies: a parry lingers through the hit-stop. */
  hitFlash(color: string, amount = 1, rate = 7): void {
    this.flash = amount;
    this.flashRate = rate;
    for (const m of [this.dress.ink, this.dress.steel]) m.ink.uFlashColor.value.set(color).multiplyScalar(1.6);
  }

  /** `glow` defaults to dying before the body does. */
  setErode(value: number, glow = Math.max(0, 1 - value * 1.4)): void {
    for (const m of [this.dress.ink, this.dress.steel]) m.ink.uErode.value = value;
    this.dress.glow.color.copy(this.glowColor).multiplyScalar(glow);
    // An unlit light is not a black stone hanging in the air.
    this.dress.glow.visible = glow > 0.05;
  }

  /** The seams of what has closed again, and the light inside turning from one colour to another. */
  protected mend(k: number, from: Color, to: Color): void {
    for (const m of [this.dress.ink, this.dress.steel]) m.ink.uMend.value = k;
    this.glowColor.lerpColors(from, to, k);
  }

  /** What the shader of his coat is told, for checks. */
  get eroded(): number {
    return this.dress.ink.ink.uErode.value;
  }

  setGlow(color: ColorRepresentation, power: number): void {
    this.dress.glow.color.set(color).multiplyScalar(power);
    this.glowColor.copy(this.dress.glow.color);
  }

  /** Open or close the hole in the chest. Call it after the pose of this frame is set. */
  protected tear(radius: number, realDt: number): void {
    const next = this.tornNow + (radius - this.tornNow) * (1 - Math.exp(-realDt * 5));
    this.tornNow = Math.abs(next - radius) < 0.002 ? radius : next;
    if (this.tornNow > 0) this.chest.updateWorldMatrix(true, false);
    for (const { ink } of this.torn) {
      ink.uTorn.value = this.tornNow;
      if (!this.tornNow) continue;
      this.chest.localToWorld(ink.uTornAt.value.set(0, this.chestY, 0));
      ink.uTornDir.value.set(0, 0, 1).transformDirection(this.chest.matrixWorld);
    }
  }

  get footfall(): Vector3 | null {
    return this.puppet.footfall;
  }

  get footYaw(): number {
    return this.puppet.footYaw;
  }

  protected place(prev: Vec2, pos: Vec2, prevYaw: number, yaw: number, alpha: number): void {
    this.root.position.set(MathUtils.lerp(prev.x, pos.x, alpha), 0, MathUtils.lerp(prev.z, pos.z, alpha));
    this.root.rotation.y = prevYaw + angleDelta(prevYaw, yaw) * alpha;
  }

  /** Real time: the flash must fade during hit-stop. */
  protected fade(realDt: number): void {
    this.flash = Math.max(0, this.flash - realDt * this.flashRate);
    for (const m of [this.dress.ink, this.dress.steel]) m.ink.uFlash.value = this.flash * 0.95;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const m of [this.dress.ink, this.dress.steel, ...this.parts]) {
      if (m.shadow) this.registry.release(m.shadow);
      this.registry.release(m);
    }
    this.registry.release(this.dress.glow);
  }
}

const SWINGS: Clip[] = [PLAYER_CLIPS.slash1, PLAYER_CLIPS.slash2, PLAYER_CLIPS.slash3];

export class RoninView extends Actor {
  readonly cloths: Cloth[] = [];
  private readonly cloak: Cloth;
  private readonly cloakMaterial;
  private cloakGone = 0;
  private cloakTarget = 0;
  private readonly blades = new Map<BladeId, Object3D>();
  private readonly scarf: InkMaterial;
  private gone = 0;
  /** The blade he would be left with, while he thinks about burning the one he holds. */
  imagined: BladeId | null = null;
  /** Out of the picture for a moment, because he would stand in front of the lens. */
  aside = false;

  constructor(scene: Object3D, assets: Assets, materials: InkMaterials, registry: DisposalRegistry) {
    super("ronin", assets, materials, registry);
    const grip = this.socket("weapon_grip");
    for (const id of ["katana", "cleaver", "spirit"] as const) {
      const blade = assets.clone("blades", `blade_${id}`);
      const look = createDress(materials, "#b9b0ff", 2.6);
      dress(blade, look);
      grip.add(blade);
      this.blades.set(id, blade);
    }
    const scarf = materials.surface("cloth");
    this.scarf = scarf;
    const socket = this.socket("scarf_socket");
    for (const side of [-1, 1]) {
      this.cloths.push(
        new Cloth(socket, scarf, {
          columns: 2, rows: 10, width: 0.085, widthEnd: 0.15, length: side > 0 ? 0.98 : 0.74, color: "#b23c2d", colorEnd: "#5f1d18",
          drape: new Vector3(side * 0.16, -0.55, -0.5), wind: 3.4, layer: 0.075,
        }, registry),
      );
    }
    this.cloakMaterial = materials.surface("cloth");
    this.cloak = new Cloth(this.socket("cape_socket"), this.cloakMaterial, {
      columns: 7, rows: 9, width: 0.44, widthEnd: 0.82, length: 0.98, color: "#a3a9bd", colorEnd: "#3b4157",
      drape: new Vector3(0, -0.94, -0.26), wind: 1.1,
    }, registry);
    this.cloths.push(this.cloak);
    this.torn.push(this.cloakMaterial);
    scene.add(this.root, ...this.cloths.map((c) => c.mesh));
  }

  /** The sect cloak is the Oath made visible: it burns with it. */
  setOath(strength: number, immediate = false): void {
    this.cloakTarget = strength > 0 ? (1 - strength) * 0.42 : 1;
    if (immediate) this.cloakGone = this.cloakTarget;
  }

  /** The blade in his hand and what is left of the cloak, for checks. */
  get shown(): BladeId | null {
    return [...this.blades].find(([, blade]) => blade.visible)?.[0] ?? null;
  }

  get cloakLeft(): number {
    return 1 - this.cloakGone;
  }

  /** The last page of Vô Ngã: nobody is left to stand there. 0 = whole, 1 = nothing. */
  leave(gone: number): void {
    if (gone === this.gone) return;
    this.gone = gone;
    this.setErode(gone);
    this.scarf.ink.uErode.value = gone;
  }

  snap(player: Player): void {
    this.leave(0);
    this.hitFlash("#ffffff", 0);
    this.place(player.pos, player.pos, player.yaw, player.yaw, 1);
    this.puppet.settle(this.pose(player));
    for (const cloth of this.cloths) cloth.reset();
  }

  /** `held` memories of his are in somebody else's belly. */
  update(player: Player, simDt: number, realDt: number, alpha: number, held: number): void {
    this.place(player.prev, player.pos, player.prevYaw, player.yaw, alpha);
    this.puppet.update(simDt, this.pose(player));
    for (const [id, blade] of this.blades) blade.visible = id === (this.imagined ?? player.blade.id) && holds(this.gone);
    this.root.updateMatrixWorld(true);
    for (const cloth of this.cloths) {
      // A cloak that is not there needs no solver, and must not come back mid-swing.
      if (cloth === this.cloak && this.cloakGone >= 0.99) cloth.reset();
      else cloth.update(simDt, this.root.position, this.root.rotation.y);
    }
    this.tear(held ? 0.055 + 0.035 * held : 0, realDt);
    this.cloakGone += (this.cloakTarget - this.cloakGone) * (1 - Math.exp(-realDt * 1.8));
    this.cloakMaterial.ink.uErode.value = this.cloakGone;
    this.root.visible = this.gone < 1 && !this.aside;
    for (const cloth of this.cloths) cloth.mesh.visible = this.root.visible;
    if (this.cloakGone >= 0.99) this.cloak.mesh.visible = false;
    this.fade(realDt);
  }

  private pose(player: Player) {
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const unit = Math.max(speed, 0.001);
    let clip: Clip | null = null;
    let held: Pose | null = null;
    if (player.state === "attack") clip = SWINGS[player.swingIndex]!;
    else if (player.state === "skill") clip = SKILL_CLIPS[player.skill!.id];
    else if (player.state !== "move") held = player.state === "parry" && player.time > 0.34 ? null : HELD[player.state];
    return {
      speed: player.state === "move" ? speed : 0,
      forward: (player.vel.x * sin + player.vel.z * cos) / unit,
      left: (player.vel.x * cos - player.vel.z * sin) / unit,
      clip,
      phase: player.phase,
      held,
    };
  }
}

export class EnemyView extends Actor {
  readonly enemy: EnemyAI;
  readonly ring: NameRing | null = null;
  private readonly robe: InkMaterial | null = null;
  private readonly scorched: InkMaterial | null = null;
  /** He has been on his knees: he does not get up to die. */
  private knelt = false;
  private kneel = 0;
  /** He stands between the lens and what has to be seen: he is brushed away until he does not. */
  inTheWay = false;
  private away = 0;
  /** Pins the number of burned names, to look at them. */
  scrub: number | null = null;
  /** How many tablets the ronin's fires have taken. */
  private burnt = 0;
  /** Seconds since the ring let go of him. */
  private fallen = 0;
  /** The light inside him before and after somebody gave him a name, or gave him back what was his. */
  private readonly cold: Color;
  private readonly warm = new Color("#ffb45e").multiplyScalar(2.6);

  constructor(enemy: EnemyAI, scene: Object3D, assets: Assets, materials: InkMaterials, registry: DisposalRegistry, phase: number, parts: EyeParts) {
    super(enemy.def.kind, assets, materials, registry, phase);
    this.enemy = enemy;
    const [color, power] = SPECIES[enemy.def.kind].glow;
    this.cold = new Color(color).multiplyScalar(power);
    if (enemy.def.kind === "mentor") new Eyes(this.socket("head"), parts).set(1);
    const halo = this.root.getObjectByName("halo");
    if (halo) {
      const { ink } = this.dress;
      this.ring = new NameRing(halo);
      this.robe = this.part(materials, ink);
      this.scorched = this.part(materials, ink);
      this.torn.push(this.robe);
      const give = (mesh: Mesh, surface: InkMaterial) => {
        if (mesh.material !== ink) return;
        mesh.material = surface;
        mesh.customDepthMaterial = surface.shadow;
      };
      give(this.socket("hips") as Mesh, this.robe);
      halo.traverse((node) => give(node as Mesh, this.scorched!));
    }
    scene.add(this.root);
    this.setErode(1);
    this.place(enemy.pos, enemy.pos, enemy.yaw, enemy.yaw, 1);
    this.puppet.settle(this.pose());
  }

  /** How low he is, where the ring of names hangs or lies, and how many of them have burned. For checks. */
  get names() {
    return this.ring && this.robe && this.scorched ? { fold: this.robe.ink.uFold.value, ring: this.ring.height, burnt: this.scorched.ink.uBurnt.value } : null;
  }

  /** How bright the seams are, for checks. */
  get seams(): number {
    return this.dress.ink.ink.uMend.value;
  }

  /** Lowest and highest point of the blade in his hand, for checks. */
  get blade(): [number, number] {
    this.root.updateWorldMatrix(true, true);
    const { min, max } = new Box3().setFromObject(this.socket("weapon_grip"), true);
    return [min.y, max.y];
  }

  get deathTime(): number {
    return deathTime(this.enemy);
  }

  update(simDt: number, realDt: number, alpha: number): void {
    const { enemy } = this;
    this.place(enemy.prev, enemy.pos, enemy.prevYaw, enemy.yaw, alpha);
    this.puppet.update(simDt, this.pose());
    const robbed = enemy.stolen.size;
    this.tear(!robbed || enemy.state === "pupil" ? 0 : enemy.def.kind === "boss" ? 0.09 + 0.06 * robbed : 0.105, realDt);
    this.knelt ||= enemy.state === "begging";
    const down = enemy.state === "begging" || (enemy.state === "pupil" && enemy.time < STANDS_UP) || (enemy.state === "dead" && this.knelt);
    if (this.robe) {
      this.kneel += ((down ? 1 : 0) - this.kneel) * (1 - Math.exp(-simDt * FOLDS));
      this.robe.ink.uFold.value = this.kneel < 0.001 ? 0 : this.kneel;
    }
    if (this.ring && this.knelt) {
      this.fallen = enemy.state === "begging" ? enemy.time : this.fallen + simDt;
      this.ring.fall(this.fallen, this.root);
      this.ring.show(this.root.visible);
    } else this.ring?.spin(simDt * (enemy.state === "spawn" || enemy.state === "fading" || enemy.state === "recite" ? 3.4 : enemy.attacking ? 1.5 : 0.35));
    // Written in on arrival, scarred at half, erased on death.
    const mend = mended(enemy);
    if (mend > 0) this.mend(mend, this.cold, this.warm);
    this.away += ((this.inTheWay && enemy.state === "empty" ? 1 : 0) - this.away) * (1 - Math.exp(-realDt * 9));
    if (this.away < 0.004) this.away = 0;
    const still = dissolve(enemy);
    const gone = still && this.away ? { body: Math.max(still.body, this.away > 0.99 ? 1 : this.away), glow: still.glow * (1 - this.away) } : still;
    // On his knees the fire is low, so that his face is the brightest thing about him. It comes back to finish.
    const low = this.kneel * (1 - mend);
    if (gone) this.setErode(gone.body * (1 - 0.55 * low * (1 - gone.body)), gone.glow * (1 - 0.65 * low));
    else this.setErode(0);
    // Whoever has a name of his own needs none of theirs.
    this.burnt = Math.min(ASH.letters * enemy.ash, this.burnt + (simDt * ASH.letters) / NAME_BURNS);
    if (this.scorched) this.scorched.ink.uBurnt.value = this.scrub ?? Math.max(this.burnt, NAMES * mend);
    this.fade(realDt);
  }

  override dispose(): void {
    this.ring?.dispose();
    super.dispose();
  }

  private pose() {
    const { enemy } = this;
    let held: Pose | null = null;
    if (enemy.state === "stagger") held = HELD.stagger;
    else if (enemy.state === "hurt") held = HELD.hurt;
    else if (enemy.state === "recite") held = HELD.read;
    else if (enemy.state === "begging") held = HELD.beg;
    else if (enemy.state === "pupil") held = enemy.time < STANDS_UP ? HELD.beg : HELD.pupil;
    else if (enemy.state === "dead") held = this.knelt ? HELD.bow : enemy.def.kind === "boss" ? HELD.stagger : HELD.kneel;
    // Circling enemies move sideways, closing ones forward.
    return {
      speed: enemy.speedNow,
      forward: 0.8,
      left: 0.3,
      clip: enemy.move && !held ? MOVE_CLIPS[enemy.move.id] : null,
      phase: enemy.phase,
      held,
      ...(enemy.state === "empty" && { stance: enemy.speedNow > 0.1 || enemy.time < 1 ? LOST_STANCE.walks : LOST_STANCE.stands, snap: 5 }),
      ...(enemy.state === "home" && { stance: LOST_STANCE.home, snap: 5 }),
      // No faster than his robe unfolds, or he hangs in the air over it.
      ...(enemy.state === "pupil" && this.kneel > 0.01 && { snap: FOLDS }),
    };
  }
}

/** How fast the robe goes down and comes up again. */
const FOLDS = 5;
/** Tablets in his ring, and the seconds two of them take to burn. */
const NAMES = 11;
const NAME_BURNS = 1.4;
/** The hand that was held out comes down. */
const FORGETS: Pose = { hips: [0, -8, 0], torso: [-2, -4, 0], head: [-3, 12, 5], arm_upper_L: [-2, 0, 4], arm_lower_L: [-8, 0, 0] };

const LAMP: Record<Allegiance, { color: string; power: number; light: number }> = {
  Ally: { color: "#ffb45e", power: 3.4, light: 3.6 },
  Stranger: { color: "#c9d2d8", power: 1.1, light: 1.6 },
  Hostile: { color: "#ff3a22", power: 3.2, light: 6 },
};

/** The Mentor while he is not fighting. His lantern shows whose side he is on. */
export class MentorView extends Actor {
  /**
   * His light. It lives in the scene, not on a body, because he changes bodies when he fights and
   * hiding a light would also force every lit material to recompile.
   */
  readonly lamp = new PointLight("#ffb45e", 0, 7, 1.7);
  private reach = 0;
  private flicker = 0;
  private yaw = 0;
  private speed = 0;
  private stance: Pose = MENTOR_STANCE.Ally;
  /** What he knew of the ronin was taken out of him. */
  private robbed = false;
  readonly eyes: Eyes;
  private awake = 0;

  constructor(scene: Object3D, assets: Assets, materials: InkMaterials, registry: DisposalRegistry, parts: EyeParts) {
    super("mentor", assets, materials, registry);
    this.eyes = new Eyes(this.socket("head"), parts);
    scene.add(this.root, this.lamp);
  }

  setAllegiance(allegiance: Allegiance, hollow = false): void {
    this.stance = MENTOR_STANCE[hollow ? "hollow" : allegiance];
    this.robbed = hollow;
    this.awake = allegiance === "Ally" ? 0 : 1;
    const { color, power, light } = LAMP[allegiance];
    this.setGlow(color, power);
    this.lamp.color.set(color);
    this.reach = light;
  }

  /** The lamp follows whoever holds the staff now; `null` when he has fallen. `boost` announces a flare. */
  carry(holder: Actor | Vector3 | null, realDt: number, boost = 0): void {
    if (holder instanceof Vector3) {
      // The staff lies on the stone, and nobody has put the light out.
      this.lamp.position.copy(holder);
      this.lamp.color.set(LAMP.Ally.color);
      this.reach = 2.4;
    } else if (holder) holder.world("lantern_socket", this.lamp.position);
    this.flicker += realDt;
    const want = holder ? this.reach * (0.92 + 0.08 * Math.sin(this.flicker * 8.3)) * (1 + boost) : 0;
    this.lamp.intensity += (want - this.lamp.intensity) * (1 - Math.exp(-realDt * 6));
  }

  /** `at` is moved toward `goal` here: a walk with no gameplay meaning. */
  update(at: Vec2, goal: Vec2, look: Vec2, simDt: number, realDt: number, talking: boolean, pace = 1.9): void {
    const dx = goal.x - at.x;
    const dz = goal.z - at.z;
    const distance = Math.hypot(dx, dz);
    this.speed = distance > 0.05 ? Math.min(pace, distance * 2.5) : 0;
    if (distance > 0.05) {
      at.x += (dx / distance) * this.speed * simDt;
      at.z += (dz / distance) * this.speed * simDt;
    }
    const want = this.speed > 0.4 ? Math.atan2(dx, dz) : Math.atan2(look.x - at.x, look.z - at.z);
    const d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += d * (1 - Math.exp(-simDt * 4));
    this.place(at, at, this.yaw, this.yaw, 1);
    const { stance } = this;
    const [x, y, z] = stance.head ?? [0, 0, 0];
    const nod = talking ? Math.sin(this.flicker * 2.3) * 3 : 0;
    // Half a second to turn away, so losing him is seen and not only read.
    this.puppet.update(simDt, {
      speed: this.speed, forward: 1, left: 0, clip: null, phase: 0, held: null, stance: { ...stance, head: [x + nod, y, z] }, snap: 5,
    });
    this.eyes.ease(this.awake, realDt);
    this.tear(this.robbed ? 0.105 : 0, realDt);
    this.fade(realDt);
  }

  /** The world stands still and he forgets. `t` in seconds since the memory caught fire. */
  forget(at: Vec2, look: Vec2, t: number, realDt: number): void {
    this.yaw = Math.atan2(look.x - at.x, look.z - at.z);
    this.place(at, at, this.yaw, this.yaw, 1);
    this.puppet.update(realDt, {
      speed: 0, forward: 1, left: 0, clip: null, phase: 0, held: null, stance: t < WITNESS.dark ? MENTOR_STANCE.Ally : FORGETS, snap: 6,
    });
    this.eyes.ease(t < WITNESS.look ? 0 : 1, realDt);
    this.fade(realDt);
  }

  snap(at: Vec2, look: Vec2): void {
    this.eyes.set(this.awake);
    this.flicker = 0;
    this.lamp.intensity = this.reach;
    this.hitFlash("#ffffff", 0);
    this.yaw = Math.atan2(look.x - at.x, look.z - at.z);
    this.place(at, at, this.yaw, this.yaw, 1);
    this.puppet.settle({ speed: 0, forward: 1, left: 0, clip: null, phase: 0, held: null, stance: this.stance });
  }
}
