import { Object3D } from "three";
import { describe, expect, it } from "vitest";
import { drop, lands, NameRing, RING } from "../src/game/world/NameRing";

describe("The ring of stolen names", () => {
  it("hangs in the air, falls, hops once and lies flat", () => {
    const from = 2.4;
    expect(drop(0, from)).toEqual({ y: from, flat: 0 });
    expect(drop(RING.hangs, from).y).toBe(from);
    let last = from;
    for (let t = RING.hangs; t < lands(from); t += 0.01) {
      const { y } = drop(t, from);
      expect(y).toBeLessThanOrEqual(last);
      last = y;
    }
    expect(last).toBeLessThan(0.2);
    expect(drop(lands(from) + RING.hops / 2, from)).toEqual({ y: RING.lies + RING.hop, flat: 1 });
    expect(drop(9, from).y).toBeCloseTo(RING.lies, 6);
  });

  it("belongs to the scene once it has fallen, and goes when he goes", () => {
    const scene = new Object3D();
    const body = new Object3D();
    const torso = new Object3D();
    const node = new Object3D();
    torso.position.y = 1.8;
    node.position.set(0, 0.64, -0.36);
    body.position.set(3, 0, -2);
    scene.add(body.add(torso.add(node)));
    const ring = new NameRing(node);
    ring.fall(0, body);
    expect(node.parent).toBe(scene);
    expect(ring.height).toBeCloseTo(2.44, 6);
    let hits = 0;
    for (let t = 0; t < 3; t += 1 / 60) {
      ring.fall(t, body);
      hits += Number(ring.landed);
    }
    expect(hits).toBe(1);
    expect(node.position.x).toBeCloseTo(3, 6);
    // He turns round on his knees. The names do not.
    const lies = node.quaternion.clone();
    body.rotation.y = 2;
    ring.fall(4, body);
    expect(node.quaternion.angleTo(lies)).toBeCloseTo(0, 6);
    ring.dispose();
    expect(node.parent).toBeNull();
  });
});
