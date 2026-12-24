import { t, tr } from "../i18n";
import { useEffect, useRef, useState } from "react";
import type { Game } from "../game/Game";
import { CAMERA_MODES } from "../game/engine/CameraRig";
import type { CameraMode } from "../game/engine/CameraRig";
import type { Domain } from "../game/types";
import { DOMAIN_LABEL } from "../game/types";

type DebugCamera = Exclude<CameraMode, "title" | "ending" | "witness">;

const CAMERA_LABEL: Record<DebugCamera, string> = {
  follow: "Theo sau",
  duel: "Đối đầu",
  mentor: "Sư phụ",
  overview: "Toàn cảnh",
  pond: "Mặt hồ",
};

/** Debug panel. Numbers are written straight to the DOM twice a second. */
export function PerfOverlay({ game }: { game: Game }) {
  const out = useRef<HTMLPreElement>(null);
  const [scrub, setScrub] = useState<number | null>(null);
  const [camera, setCamera] = useState<DebugCamera>(game.rig.mode === "title" || game.rig.mode === "ending" || game.rig.mode === "witness" ? "follow" : game.rig.mode);

  useEffect(
    () =>
      game.ui.onPerf((p) => {
        if (!out.current) return;
        out.current.textContent = [
          `FPS        ${p.fps.toFixed(0).padStart(6)}`,
          `CPU ms max ${p.frameMs.toFixed(1).padStart(6)}`,
          `Draw calls ${String(p.calls).padStart(6)}`,
          tr`Tam giác   ${(p.triangles / 1000).toFixed(0).padStart(5)}k`,
          `Geometry   ${String(p.geometries).padStart(6)}`,
          `Texture    ${String(p.textures).padStart(6)}`,
          `Program    ${String(p.programs).padStart(6)}`,
          `Registry   ${String(p.tracked).padStart(6)}`,
          `DPR        ${p.pixelRatio.toFixed(2).padStart(6)}`,
          `Tick       ${String(p.tick).padStart(6)}`,
        ].join("\n");
      }),
    [game],
  );

  const erode = (value: number | null) => {
    setScrub(value);
    game.vfx.scrub(value);
  };

  return (
    <aside className="perf" aria-label={t("Hiệu năng và gỡ lỗi")}>
      <pre ref={out}>{t("Đang đo...")}</pre>
      <label>
        {t("Góc máy")}
        <select
          value={camera}
          onChange={(event) => {
            const mode = event.target.value as DebugCamera;
            game.rig.mode = mode;
            setCamera(mode);
            event.target.blur();
          }}
        >
          {CAMERA_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {t(CAMERA_LABEL[mode])}
            </option>
          ))}
        </select>
      </label>
      <label>
        uProgress {scrub === null ? t("tự chạy") : scrub.toFixed(2)}
        <input type="range" min="0" max="1" step="0.01" value={scrub ?? 0} onChange={(event) => erode(Number(event.target.value))} />
      </label>
      <button type="button" onClick={() => erode(null)} disabled={scrub === null}>
        {t("Thả uProgress")}
      </button>
      <div className="perf-burn">
        {(["Combat", "World", "Bond"] as Domain[]).map((domain) => (
          <button type="button" key={domain} onClick={() => game.forcePurge(domain)}>
            {tr`Đốt ${DOMAIN_LABEL[domain]}`}
          </button>
        ))}
      </div>
    </aside>
  );
}
