import type { ReactNode } from "react";

/** Brush motifs, one per memory. Drawn as strokes so decay can thin and break them. */
const MOTIFS: Record<string, ReactNode> = {
  "nhat-thiem": (
    <>
      <path d="M8 40C20 33 33 20 41 7" strokeWidth="5" />
      <path d="M14 42c5-2 9-5 12-8" strokeWidth="1.6" />
    </>
  ),
  "nguyet-luan": <path d="M31 7C17 9 9 19 11 30s13 14 24 9C24 38 18 31 19 22s6-12 12-15z" className="solid" />,
  "hoang-hon": (
    <>
      <circle cx="29" cy="17" r="7.5" className="solid" />
      <path d="M4 38c6-9 9-14 13-14s6 7 9 9 5-6 8-6 6 5 10 11" strokeWidth="3.4" />
      <path d="M8 43h32" strokeWidth="1.6" />
    </>
  ),
  "ten-su-phu": (
    <>
      <path d="M16 7h16v34H16z" strokeWidth="2.6" />
      <path d="M20 15c3-1 6-1 8-1M24 14c0 7-1 11-4 15M22 24c3 1 5 3 7 6M20 35h9" strokeWidth="2.6" />
    </>
  ),
  "ho-soi-trang": (
    <>
      <circle cx="24" cy="14" r="7" strokeWidth="2.8" />
      <path d="M7 28c7-3 10 3 17 0s10 3 17 0" strokeWidth="3.2" />
      <path d="M12 35c5-2 8 2 12 0s8 2 12 0M18 41c3-1 4 1 6 0s4 1 6 0" strokeWidth="2" />
    </>
  ),
  "den-long": (
    <>
      <path d="M24 5v5M18 11h12M15 18c0-4 3-6 9-6s9 2 9 6v10c0 4-3 6-9 6s-9-2-9-6z" strokeWidth="3" />
      <path d="M24 13v21M24 35v8M21 43h6" strokeWidth="1.8" />
    </>
  ),
  "loi-the": (
    <>
      <path d="M12 10c14 2 22 10 14 17s-17-4-6-10 20 4 15 21" strokeWidth="3.6" />
      <path d="M31 40l5 3M35 37l5 1" strokeWidth="2" />
    </>
  ),
  "manh-thich-hon": (
    <>
      <path d="M6 42L34 14" strokeWidth="3.4" />
      <path d="M29 9l12-3-3 12-6-2z" className="solid" />
      <path d="M12 26l-6 2M22 36l-2 6" strokeWidth="2" />
    </>
  ),
  "manh-van-danh": (
    <>
      <path d="M24 4l4 27-4 7-4-7z" className="solid" />
      <path d="M13 40c-4 1-7 1-9 3M35 40c4 1 7 1 9 3M15 34L8 29M33 34l7-5" strokeWidth="2.6" />
    </>
  ),
  "manh-thon-danh": <path d="M25 25c-2-3 2-6 5-3s1 10-6 10-13-7-10-15S28 5 35 11s8 18 2 26-14 7-18 6" strokeWidth="3.4" />,
};

export function Glyph({ id }: { id: string }) {
  return (
    <svg className="glyph" viewBox="0 0 48 48" aria-hidden="true">
      {MOTIFS[id]}
    </svg>
  );
}

export function AnchorIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="icon">
      <path d="M8 5.4V14M4.6 7.6h6.8M2.6 9.4C3 12.3 5 14 8 14s5-1.7 5.4-4.6" />
      <circle cx="8" cy="3.6" r="1.7" />
    </svg>
  );
}

/** Crack lines laid over a Fractured card. */
export function Cracks() {
  return (
    <svg className="cracks" viewBox="0 0 80 112" preserveAspectRatio="none" aria-hidden="true">
      <path d="M52 0l-9 21 11 12-17 19 7 14-15 22 5 24M43 21L22 31 0 27M37 52l25 9 18-6M44 66l14 21 22 5M29 88L0 80" />
    </svg>
  );
}
