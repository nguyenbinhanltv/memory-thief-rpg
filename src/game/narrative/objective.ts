import { ENEMIES } from "../combat/moves";
import type { NPCState, Stage } from "./NPCSystem";

/** The one line that tells the player what the scene wants. Pure, so it can never lag behind the state. */
export function objectiveFor(stage: Stage, npc: NPCState, talked: boolean): string {
  const master = ENEMIES.mentor.name;
  const fighting = npc.engaged && !npc.defeated;
  switch (stage) {
    case "prologue":
      return talked ? "Bước vào giữa sân" : "Nói chuyện với Sư phụ, rồi bước vào giữa sân";
    case "wave":
      return "Hạ những kẻ Vô Danh";
    case "boss":
      return fighting ? `Hạ ${ENEMIES.boss.name} và ${master}` : `Hạ ${ENEMIES.boss.name}`;
    case "aftermath":
      if (fighting) return `Hạ ${master}`;
      if (npc.turning !== null) return "Giữ khoảng cách. Người ấy chưa nhận ra ngươi";
      return "Lắng nghe điều còn lại";
    case "ended":
      return "";
  }
}
