import { ENEMIES } from "../combat/moves";
import type { NPCState, Stage } from "./NPCSystem";
import { tr } from "../../i18n";

/** The one line that tells the player what the scene wants. Pure, so it can never lag behind the state. */
export function objectiveFor(stage: Stage, npc: NPCState, talked: boolean, master: string, begging = false, way = false): string {
  const fighting = npc.engaged && !npc.defeated;
  switch (stage) {
    case "prologue":
      return talked || npc.allegiance !== "Ally" ? "Bước vào giữa sân" : "Nói chuyện với Sư phụ, rồi bước vào giữa sân";
    case "wave":
      return "Hạ những kẻ Vô Danh";
    case "boss":
      if (begging) return "Nó đang xin ngươi một cái tên";
      return fighting ? tr`Hạ ${ENEMIES.boss.name} và ${master}` : tr`Hạ ${ENEMIES.boss.name}`;
    case "aftermath":
      if (fighting) return tr`Hạ ${master}`;
      if (npc.turning !== null) return "Giữ khoảng cách. Người ấy chưa nhận ra ngươi";
      if (way) return npc.allegiance === "Ally" && !npc.defeated ? "Theo đèn ra cổng" : "Qua cổng, xuống núi";
      return "Lắng nghe điều còn lại";
    case "ended":
      return "";
  }
}
