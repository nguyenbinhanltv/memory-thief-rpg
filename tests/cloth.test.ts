import { Object3D, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { Cloth } from "../src/game/anim/Cloth";
import { DisposalRegistry } from "../src/game/engine/DisposalRegistry";
import type { InkMaterial } from "../src/game/vfx/inkMaterial";

const options = {
  columns: 5, rows: 8, width: 0.44, widthEnd: 0.8, length: 0.98, color: "#ffffff", colorEnd: "#000000",
  drape: new Vector3(0, -0.94, -0.26), wind: 1.1,
};

describe("Cloth", () => {
  it("stays pinned to a running body at any frame rate and in slow motion", () => {
    for (const [fps, scale] of [[60, 1], [75, 1], [144, 1], [165, 1], [60, 0.08]] as const) {
      const socket = new Object3D();
      const registry = new DisposalRegistry();
      const cloth = new Cloth(socket, undefined as unknown as InkMaterial, options, registry);
      const body = new Vector3();
      const at = new Vector3();
      let worst = 0;
      for (let i = 0; i < fps * 2; i++) {
        const dt = scale / fps;
        body.x += 4.6 * dt;
        socket.position.set(body.x, 1.45, -0.13);
        cloth.update(dt, body, 0);
        const position = cloth.mesh.geometry.getAttribute("position");
        for (let k = 0; k < options.columns; k++) {
          const u = k / (options.columns - 1) - 0.5;
          socket.localToWorld(at.set(u * options.width, 0, Math.abs(u) * options.width * 0.3));
          worst = Math.max(worst, at.distanceTo(new Vector3().fromBufferAttribute(position, k)));
        }
      }
      expect(worst, `${fps} fps x${scale}`).toBeLessThan(0.001);
      registry.disposeAll();
    }
  });
});
