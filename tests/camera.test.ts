import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { CameraRig } from "../src/game/engine/CameraRig";
import type { CameraMode, CameraSubject } from "../src/game/engine/CameraRig";
import { createRandom } from "../src/game/engine/random";

const subject = (patch: Partial<CameraSubject>): CameraSubject => ({
  player: { x: 0, z: 0 }, playerYaw: 0, focus: null, focusHeight: 0, threat: null, mentor: { x: -8, z: 3 }, reveal: 0, ...patch,
});

function layouts(count: number) {
  const random = createRandom(5);
  const spot = (r: number) => {
    const a = random() * Math.PI * 2;
    const d = Math.sqrt(random()) * r;
    return { x: Math.sin(a) * d, z: Math.cos(a) * d };
  };
  return Array.from({ length: count }, () => ({ player: spot(6), focus: spot(7), threat: spot(7) }));
}

function share(mode: CameraMode, limit: number) {
  let good = 0;
  const all = layouts(200);
  for (const { player, focus, threat } of all) {
    const rig = new CameraRig();
    rig.resize(16 / 9);
    rig.mode = mode;
    const s = subject({ player, focus, threat, focusHeight: 1.9 });
    for (let i = 0; i < 240; i++) rig.update(1 / 60, 1 / 60, s);
    const seen = [player, focus, threat].map((p) => rig.look3d(p.x, 1, p.z));
    if (seen.every((p) => Math.abs(p.x) < limit && p.z < 1)) good += 1;
  }
  return good / all.length;
}

describe("Beside a panel", () => {
  it("shows the same view, higher up, and leaves nothing behind", () => {
    const rig = new CameraRig();
    const s = subject({});
    const at = () => rig.look3d(0, 1, 0).toArray();
    const run = (frames: number) => {
      for (let i = 0; i < frames; i++) rig.update(1 / 60, 1 / 60, s);
      return at();
    };
    rig.resize(16 / 9);
    const before = run(240);
    rig.lift = 1;
    const beside = run(120);
    expect(beside[1]! - before[1]!).toBeCloseTo(0.4, 2);
    expect(beside[0]).toBeCloseTo(before[0]!, 5);
    // A window that changes its shape in the meantime does not lose it.
    rig.resize(1.5);
    expect(run(1)[1]).toBeCloseTo(beside[1]!, 2);
    rig.resize(16 / 9);
    rig.lift = 0;
    expect(run(200)).toEqual(before);
    expect(rig.camera.view).toBeNull();
  });
});

describe("Two enemies", () => {
  it("are both in the picture in a fight", () => {
    expect(share("follow", 0.92)).toBeGreaterThan(0.98);
  });

  it("are both in the picture from the side", () => {
    expect(share("duel", 0.92)).toBeGreaterThan(0.98);
  });

  it("do not make the view swing when the target changes", () => {
    const a = { x: -3, z: -4 };
    const b = { x: 3, z: -4 };
    const rig = new CameraRig();
    rig.resize(16 / 9);
    for (let i = 0; i < 300; i++) rig.update(1 / 60, 1 / 60, subject({ focus: a, threat: b, focusHeight: 1.9 }));
    const before = rig.yaw;
    for (let i = 0; i < 120; i++) rig.update(1 / 60, 1 / 60, subject({ focus: b, threat: a, focusHeight: 1.9 }));
    expect(Math.abs(rig.yaw - before)).toBeLessThan(0.05);
  });
});

describe("One enemy", () => {
  it("is framed as before, whatever happened to the other", () => {
    const run = (threatFirst: boolean) => {
      const rig = new CameraRig();
      rig.resize(16 / 9);
      const focus = { x: 1, z: -4 };
      for (let i = 0; i < 200; i++) rig.update(1 / 60, 1 / 60, subject({ focus, threat: threatFirst ? { x: -4, z: -2 } : null, focusHeight: 1.9 }));
      for (let i = 0; i < 900; i++) rig.update(1 / 60, 1 / 60, subject({ focus, focusHeight: 1.9 }));
      return rig.camera.position.clone();
    };
    expect(run(true).distanceTo(run(false))).toBeLessThan(0.05);
  });
});

describe("Cuts", () => {
  const heading = (rig: CameraRig) => rig.camera.getWorldDirection(new Vector3());

  it("never turns the picture over on the way to a staged view", () => {
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const rig = new CameraRig();
      rig.resize(16 / 9);
      const player = { x: Math.sin(i) * 4, z: Math.cos(i * 2) * 4 };
      const near = { x: player.x + Math.sin(angle) * 3, z: player.z + Math.cos(angle) * 3 };
      for (let t = 0; t < 240; t++) rig.update(1 / 60, 1 / 60, subject({ player, focus: near, focusHeight: 1.9 }));
      const boss = { x: 0, z: -6.2 };
      const last = heading(rig);
      const now = new Vector3();
      let whip = 0;
      for (let t = 0; t < 150; t++) {
        const time = t / 60;
        const reveal = time < 1.4 ? Math.min(1, time / 0.3, (1.4 - time) / 0.45) : 0;
        rig.update(1 / 60, 1 / 60, subject({ player, focus: boss, focusHeight: 3.1, reveal }));
        now.copy(heading(rig));
        const turned = now.angleTo(last);
        // One clean cut is fine. Several fast frames in a row are a whip pan.
        whip = turned > 0.21 ? whip + 1 : 0;
        expect(whip, `start ${i}, frame ${t}`).toBeLessThan(3);
        expect(now.y, `start ${i}, frame ${t}`).toBeGreaterThan(-0.75);
        last.copy(now);
      }
    }
  });
});

describe("Beside the man on his knees", () => {
  it("shows both faces, takes one side and keeps it, and leaves the keys as they were", () => {
    const random = createRandom(9);
    const spot = (r: number) => {
      const a = random() * Math.PI * 2;
      const d = Math.sqrt(random()) * r;
      return { x: Math.sin(a) * d, z: Math.cos(a) * d };
    };
    let behind = 0;
    for (let i = 0; i < 200; i++) {
      const player = spot(7);
      const focus = spot(7);
      if (Math.hypot(player.x - focus.x, player.z - focus.z) < 1.4) continue;
      const mentor = spot(8.2);
      const rig = new CameraRig();
      rig.resize(i % 2 ? 16 / 9 : 1.2);
      for (let t = 0; t < 120; t++) rig.update(1 / 60, 1 / 60, subject({ player, focus, mentor, focusHeight: 2.9 }));
      const { yaw } = rig;
      rig.mode = "plea";
      rig.update(1 / 60, 1 / 60, subject({ player, focus, mentor, focusHeight: 2.9 }));
      const see = (p: { x: number; z: number }, y: number) => rig.look3d(p.x, y, p.z);
      const [he, him] = [see(player, 1.7), see(focus, 1.7)];
      // The first picture is already the whole one: it is a cut.
      for (const at of [he, him]) {
        expect(Math.abs(at.x), `layout ${i}`).toBeLessThan(0.95);
        expect(Math.abs(at.y), `layout ${i}`).toBeLessThan(0.9);
      }
      expect(Math.abs(he.x - him.x), `layout ${i}`).toBeGreaterThan(0.2);
      expect(rig.yaw).toBe(yaw);
      const master = see(mentor, 1);
      if (master.z < 1 && Math.abs(master.x) < 1) behind += 1;
      // He walks past behind them. The lens does not jump to the other side.
      const at = rig.camera.position.clone();
      for (let t = 0; t < 60; t++) rig.update(1 / 60, 1 / 60, subject({ player, focus, mentor: spot(8), focusHeight: 2.9 }));
      expect(rig.camera.position.distanceTo(at), `layout ${i}`).toBeLessThan(0.05);
    }
    expect(behind).toBeGreaterThan(80);
  });

  it("gives him room when he stands up, does not turn with the keys, and leaves nothing for the next run", () => {
    const rig = new CameraRig();
    rig.resize(16 / 9);
    const scene = subject({ player: { x: 0, z: -2 }, focus: { x: 0.4, z: 1.2 }, focusHeight: 3.1 });
    for (let t = 0; t < 60; t++) rig.update(1 / 60, 1 / 60, scene);
    rig.mode = "plea";
    for (let t = 0; t < 60; t++) rig.update(1 / 60, 1 / 60, scene);
    expect(rig.clear).toBeGreaterThan(3);
    const { heading } = rig;
    rig.turn(1);
    expect(rig.heading).toBe(heading);
    for (let t = 0; t < 120; t++) {
      rig.update(1 / 60, 1 / 60, { ...scene, rises: true });
      // Never as far as the two of them, not even on the way back.
      expect(rig.clear, `frame ${t}`).toBeLessThan(Math.hypot(rig.camera.position.x - 0.2, rig.camera.position.z + 0.4) - 0.9);
    }
    // From the hem to the antlers.
    for (const y of [0, 3.3]) expect(Math.abs(rig.look3d(0.4, y, 1.2).y)).toBeLessThan(0.95);
    // Restarted from the menu, in the middle of it.
    rig.reset();
    rig.update(1 / 60, 1 / 60, subject({ player: { x: 0, z: 4.2 } }), true);
    expect(rig.yaw).toBe(Math.PI);
    expect(rig.clear).toBe(0);
  });

  it("comes back behind the ronin when they have passed each other", () => {
    const rig = new CameraRig();
    rig.resize(16 / 9);
    const before = subject({ player: { x: 0, z: 2 }, focus: { x: 0, z: -1 }, focusHeight: 3.1 });
    for (let t = 0; t < 200; t++) rig.update(1 / 60, 1 / 60, before);
    rig.mode = "plea";
    const after = subject({ player: { x: 0, z: -4 }, focus: { x: 0, z: -1 }, focusHeight: 3.1 });
    for (let t = 0; t < 30; t++) rig.update(1 / 60, 1 / 60, after);
    rig.mode = "follow";
    rig.update(1 / 60, 1 / 60, subject({ player: { x: 0, z: -4 } }));
    // He looks south now, and the other one stands beyond him.
    expect(Math.cos(rig.yaw)).toBeGreaterThan(0.8);
  });
});
