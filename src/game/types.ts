export type Domain = "Combat" | "World" | "Bond";
export type Decay = "Intact" | "Faded" | "Fractured" | "Voided";
export type Allegiance = "Ally" | "Stranger" | "Hostile";
export type WorldLayer = "twilight" | "reflection" | "lantern";
export type BondKind = "name" | "oath";
export type BladeId = "katana" | "cleaver" | "spirit";

export type SkillId =
  | "nhat_thiem"
  | "nguyet_luan"
  | "ta_duong"
  | "goi_ten"
  | "thich_hon"
  | "van_danh"
  | "thon_danh";

export interface Vec2 {
  x: number;
  z: number;
}

export const DOMAIN_LABEL: Record<Domain, string> = { Combat: "Combat", World: "World", Bond: "Bond" };

export const DECAY_LABEL: Record<Decay, string> = {
  Intact: "Intact",
  Faded: "Faded",
  Fractured: "Cracked",
  Voided: "Burned",
};

export const ALLEGIANCE_LABEL: Record<Allegiance, string> = {
  Ally: "Ally",
  Stranger: "Stranger",
  Hostile: "Hostile",
};
