import { Color, Mesh, MeshBasicMaterial, SphereGeometry } from "three";
import type { Object3D } from "three";
import type { DisposalRegistry } from "../engine/DisposalRegistry";

/** Shared by every head that has them: the master at peace, and the master with his staff raised. */
export interface EyeParts {
  ball: SphereGeometry;
  pupil: SphereGeometry;
  white: MeshBasicMaterial;
  black: MeshBasicMaterial;
}

export function eyeParts(registry: DisposalRegistry): EyeParts {
  return {
    ball: registry.track(new SphereGeometry(0.0145, 16, 12)),
    pupil: registry.track(new SphereGeometry(0.0088, 12, 10)),
    white: registry.track(new MeshBasicMaterial({ color: new Color(0.34, 0.31, 0.27), toneMapped: false })),
    black: registry.track(new MeshBasicMaterial({ color: new Color(0.004, 0.004, 0.005), toneMapped: false })),
  };
}

/**
 * The master keeps his eyes shut. He does not need to look at somebody he knows. They open when he no
 * longer knows who is standing there, and nothing ever explains it.
 */
export class Eyes {
  /** 0 shut, 1 open. */
  open = 0;
  private readonly balls: Mesh[];

  constructor(head: Object3D, { ball, pupil, white, black }: EyeParts) {
    this.balls = [1, -1].map((side) => {
      const eye = new Mesh(ball, white);
      eye.position.set(0.034 * side, 0.126, 0.0925);
      const middle = new Mesh(pupil, black);
      middle.position.set(0, 0.001, 0.0078);
      eye.add(middle);
      head.add(eye);
      return eye;
    });
    this.set(0);
  }

  set(open: number): void {
    this.open = open;
    for (const eye of this.balls) {
      eye.scale.set(1.15, 0.05 + 0.5 * open, 0.75);
      eye.visible = open > 0.01;
    }
  }

  /** Lids are quick, but not instant. */
  ease(target: number, dt: number): void {
    if (this.open === target) return;
    const next = this.open + Math.sign(target - this.open) * Math.min(Math.abs(target - this.open), dt / 0.35);
    this.set(next);
  }
}
