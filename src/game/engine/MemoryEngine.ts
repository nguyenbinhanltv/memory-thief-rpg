import { DECAY_LABEL, DOMAIN_LABEL } from "../types";
import type { BladeId, BondKind, Decay, Domain, SkillId, WorldLayer } from "../types";
import { Emitter } from "./Emitter";
import { t, tr } from "../../i18n";

const NOTHING: ReadonlySet<string> = new Set();

export const ACTIVE_SLOTS = 5;
export const PASSIVE_SLOTS = 3;

const DECAY_ORDER: Decay[] = ["Intact", "Faded", "Fractured", "Voided"];
const DECAY_STRENGTH: Record<Decay, number> = { Intact: 1, Faded: 0.66, Fractured: 0.33, Voided: 0 };

export interface MemoryCard {
  readonly id: string;
  readonly name: string;
  readonly domain: Domain;
  readonly decay: Decay;
  readonly pinned: boolean;
  readonly origin: "own" | "stolen";
  /** What the memory is, in the ronin's words. */
  readonly text: string;
  readonly skill?: SkillId;
  readonly layer?: WorldLayer;
  readonly bond?: BondKind;
  readonly blade?: BladeId;
  /** Taken from a soldier: which one he was, so that his sentence stays his. */
  readonly voice?: number;
  /** Handed over, not burned. */
  readonly given?: true;
  /** And it was whole when he gave it. */
  readonly whole?: boolean;
}

export type LogKind = "given" | "stolen" | "purged" | "decayed" | "anchored" | "released" | "returned";

export interface LogEntry {
  readonly seq: number;
  readonly time: number;
  readonly kind: LogKind;
  readonly cardId: string;
  readonly cardName: string;
  readonly domain: Domain;
  readonly decay: Decay;
  readonly note: string;
}

export interface MemoryState {
  readonly active: readonly (MemoryCard | null)[];
  readonly passive: readonly (MemoryCard | null)[];
  readonly anchors: number;
  readonly purgePending: boolean;
  readonly purges: number;
  /** How many of them by the ronin's own hand. */
  readonly byHand: number;
  readonly log: readonly LogEntry[];
}

export interface PurgeEvent {
  card: MemoryCard;
  previous: Decay;
  /** Cards of the same domain that lost one step because this one burned. */
  weakened: MemoryCard[];
  /** Cards of this domain that still hold something. */
  remaining: number;
  /** Burned by the ronin's own hand, not to survive. */
  willing: boolean;
  /** The card the World-Anchor held through this fire. The anchor is gone now. */
  kept: MemoryCard | null;
}

export interface MemoryEvents {
  change: MemoryState;
  purgeRequested: { cause: string; options: MemoryCard[] };
  purge: PurgeEvent;
  steal: { card: MemoryCard; slot: number; replaced: MemoryCard | null };
  pin: { card: MemoryCard; pinned: boolean };
  reclaim: { card: MemoryCard };
  give: { card: MemoryCard; previous: Decay };
}

/** What has become of a card, in one or two words. */
export const stateLabel = (card: MemoryCard): string => (card.given ? "Đã trao" : DECAY_LABEL[card.decay]);

export type CardSeed = Omit<MemoryCard, "decay" | "pinned" | "origin">;

export const STARTING_ACTIVE: readonly (CardSeed | null)[] = [
  {
    id: "nhat-thiem",
    name: "Nhất Thiểm",
    domain: "Combat",
    skill: "nhat_thiem",
    text: "Đường kiếm đầu tiên ta học được, vào một sáng tuyết rơi.",
  },
  {
    id: "nguyet-luan",
    name: "Nguyệt Luân",
    domain: "Combat",
    skill: "nguyet_luan",
    text: "Vầng trăng vỡ làm đôi trên lưỡi kiếm.",
  },
  {
    id: "hoang-hon",
    name: "Hoàng Hôn Thanh Vân",
    domain: "World",
    layer: "twilight",
    skill: "ta_duong",
    text: "Màu trời trên đỉnh Thanh Vân, ngày ta rời núi.",
  },
  {
    id: "ten-su-phu",
    name: "Tên Sư Phụ",
    domain: "Bond",
    bond: "name",
    skill: "goi_ten",
    text: "Vô Trần. Người nhặt ta về từ bãi tha ma.",
  },
  null,
];

export const STARTING_PASSIVE: readonly (CardSeed | null)[] = [
  {
    id: "ho-soi-trang",
    name: "Hồ Soi Trăng",
    domain: "World",
    layer: "reflection",
    text: "Mặt nước từng trả lại khuôn mặt ta.",
  },
  {
    id: "den-long",
    name: "Đêm Hội Đèn Lồng",
    domain: "World",
    layer: "lantern",
    text: "Một ngàn ngọn đèn, và ai đó nắm tay ta.",
  },
  {
    id: "loi-the",
    name: "Lời Thề Tông Môn",
    domain: "Bond",
    bond: "oath",
    text: "Kiếm này không chém người đã trao nó cho ta.",
  },
];

const countOf = (domain: Domain) =>
  [...STARTING_ACTIVE, ...STARTING_PASSIVE].filter((seed) => seed?.domain === domain).length;

const OWN = [...STARTING_ACTIVE, ...STARTING_PASSIVE].flatMap((card) => (card ? [card.id] : []));
const STARTING_COUNT: Record<Domain, number> = {
  Combat: countOf("Combat"),
  World: countOf("World"),
  Bond: countOf("Bond"),
};

const seedCard = (seed: CardSeed | null): MemoryCard | null =>
  seed ? { ...seed, decay: "Intact", pinned: false, origin: "own" } : null;

const initialState = (): MemoryState => ({
  active: STARTING_ACTIVE.map(seedCard),
  passive: STARTING_PASSIVE.map(seedCard),
  anchors: 1,
  purgePending: false,
  purges: 0,
  byHand: 0,
  log: [],
});

/** What is left of a stolen move that was burned 0, 1 or 2 times. After that nothing can be taken back. */
export const STOLEN_DECAY: readonly Decay[] = ["Intact", "Faded", "Fractured"];

/**
 * The player's Memory Deck: health bar, skill bar and story state in one place.
 * State is immutable, so the UI can compare snapshots by reference.
 */
export class MemoryEngine {
  readonly events = new Emitter<MemoryEvents>();
  private current = initialState();
  private readonly clock: () => number;

  constructor(clock: () => number = () => 0) {
    this.clock = clock;
  }

  get state(): MemoryState {
    return this.current;
  }

  cards(): MemoryCard[] {
    return [...this.current.active, ...this.current.passive].filter((card) => card !== null);
  }

  find(id: string): MemoryCard | null {
    return this.cards().find((card) => card.id === id) ?? null;
  }

  strength(card: MemoryCard | null | undefined): number {
    return card ? DECAY_STRENGTH[card.decay] : 0;
  }

  layerStrength(layer: WorldLayer): number {
    return this.strength(this.cards().find((card) => card.layer === layer));
  }

  bondStrength(bond: BondKind): number {
    return this.strength(this.cards().find((card) => card.bond === bond));
  }

  /**
   * Mean strength of the cards the ronin started with in one domain, 0..1. Divided by the starting
   * count, so a burned card whose slot was taken by a stolen one still counts as lost.
   */
  domainStrength(domain: Domain): number {
    const own = this.cards().filter((card) => card.domain === domain && card.origin === "own");
    return own.reduce((sum, card) => sum + this.strength(card), 0) / STARTING_COUNT[domain];
  }

  /** How many of the memories the ronin came with are gone, burned or given away. One taken back counts as his again. */
  get lost(): number {
    return OWN.filter((id) => (this.find(id)?.decay ?? "Voided") === "Voided").length;
  }

  allVoided(domain: Domain): boolean {
    return this.cards().every((card) => card.domain !== domain || card.decay === "Voided");
  }

  burnable(): MemoryCard[] {
    return this.cards().filter((card) => !card.pinned && card.decay !== "Voided");
  }

  /** Cards that lose one decay step when `id` burns. Anchored cards are spared. */
  weakenedBy(id: string): MemoryCard[] {
    const source = this.find(id);
    if (!source) return [];
    return this.cards().filter(
      (card) =>
        card.id !== id &&
        card.domain === source.domain &&
        !card.pinned &&
        (card.decay === "Intact" || card.decay === "Faded"),
    );
  }

  /**
   * Lethal damage. Opens the purge choice and returns true, or returns false when nothing is left
   * to burn, which ends the run.
   */
  requestPurge(cause: string): boolean {
    if (this.current.purgePending) return true;
    const options = this.burnable();
    if (!options.length) return false;
    this.set({ purgePending: true });
    this.events.emit("purgeRequested", { cause, options });
    return true;
  }

  /** Burn a card: it is voided, and the rest of its domain decays one step (never to Voided). */
  purge(id: string, willing = false): PurgeEvent | null {
    const card = this.find(id);
    if (!card || card.pinned || card.decay === "Voided") return null;
    const previous = card.decay;
    const weakenedIds = new Set(this.weakenedBy(id).map((c) => c.id));
    const log = [...this.current.log];
    this.map((c) => {
      if (c.id === id) return { ...c, decay: "Voided" };
      if (weakenedIds.has(c.id)) return { ...c, decay: DECAY_ORDER[DECAY_ORDER.indexOf(c.decay) + 1] };
      return c;
    });
    const burned = this.find(id)!;
    const weakened = this.cards().filter((c) => weakenedIds.has(c.id));
    this.write(log, "purged", burned, tr`${DECAY_LABEL[previous]} → ${DECAY_LABEL.Voided}${willing ? ", tự tay" : ""}`);
    for (const c of weakened) this.write(log, "decayed", c, tr`Phai theo “${burned.name}”`);
    // An anchor holds through exactly one purge.
    const kept = this.cards().find((c) => c.pinned) ?? null;
    for (const c of this.cards()) if (c.pinned) this.write(log, "released", c, "Neo đã giữ được một lần rồi tan");
    this.map((c) => (c.pinned ? { ...c, pinned: false } : c));
    this.set({ log, purgePending: false, purges: this.current.purges + 1, byHand: this.current.byHand + (willing ? 1 : 0) });
    const event: PurgeEvent = {
      card: burned,
      previous,
      weakened,
      remaining: this.cards().filter((c) => c.domain === card.domain && c.decay !== "Voided").length,
      willing,
      kept,
    };
    this.events.emit("purge", event);
    return event;
  }

  /** The deck as it would be after this fire. Nobody is told. */
  imagine(id: string): MemoryEngine {
    const other = new MemoryEngine(this.clock);
    other.current = this.current;
    other.purge(id);
    return other;
  }

  /** First burnable card of a domain, active slots first. Used by the debug hooks. */
  firstBurnable(domain: Domain): MemoryCard | null {
    return this.burnable().find((card) => card.domain === domain) ?? null;
  }

  /**
   * Put a stolen fragment in the deck. The same fragment again makes the card whole, burned or not.
   * Otherwise it takes an empty active slot, then a burned one, then the oldest stolen fragment.
   * The ronin's own living memories and anchored cards are never overwritten, and a burned Bond keeps
   * its place as long as it can: somebody may still remember it.
   */
  steal(seed: CardSeed): { slot: number; replaced: MemoryCard | null } | null {
    const slot = this.slotFor(seed.id);
    if (slot < 0) return null;
    const decay = STOLEN_DECAY[this.burns(seed.id)]!;
    const active = this.current.active;
    const again = active[slot]?.id === seed.id ? slot : -1;
    const replaced = again < 0 ? active[slot]! : null;
    const card: MemoryCard = { ...seed, decay, pinned: again >= 0 && active[again]!.pinned, origin: "stolen" };
    const log = [...this.current.log];
    const note = again >= 0 ? tr`Đoạt lần nữa: ${DECAY_LABEL[decay]}` : replaced ? tr`Thay cho “${replaced.name}”` : tr`Vào ô ${slot + 1}`;
    this.write(log, "stolen", card, note);
    this.set({ active: active.map((c, i) => (i === slot ? card : c)), log });
    this.events.emit("steal", { card, slot, replaced });
    return { slot, replaced };
  }

  /** A burned Bond that still lives in someone else's head. His name comes before the oath. */
  lostBond(): MemoryCard | null {
    const lost = this.cards().filter((card) => card.domain === "Bond" && card.decay === "Voided" && !card.given);
    return lost.find((card) => card.bond === "name") ?? lost[0] ?? null;
  }

  /** Take a burned Bond back from the one who remembers it. It returns cracked, and stolen. */
  reclaim(id: string): MemoryCard | null {
    const card = this.find(id);
    if (card?.domain !== "Bond" || card.decay !== "Voided") return null;
    const log = [...this.current.log];
    this.map((c) => (c.id === id ? { ...c, decay: "Fractured", origin: "stolen" } : c));
    const back = this.find(id)!;
    this.write(log, "stolen", back, "Lấy lại từ trí nhớ của người ấy");
    this.set({ log });
    this.events.emit("reclaim", { card: back });
    return back;
  }

  /**
   * Hand a memory over. It is as gone as a burned one, but nothing burned: nothing fades with it, it is no fall to
   * be counted, and an anchor that held it comes back to the hand.
   */
  give(id: string): MemoryCard | null {
    const card = this.find(id);
    if (!card || card.decay === "Voided") return null;
    const log = [...this.current.log];
    this.map((c) => (c.id === id ? { ...c, decay: "Voided", pinned: false, given: true, whole: card.decay === "Intact" } : c));
    const gone = this.find(id)!;
    this.write(log, "given", gone, "Trao cho Tuyết Hành");
    this.set({ log, anchors: this.current.anchors + (card.pinned ? 1 : 0) });
    this.events.emit("give", { card: gone, previous: card.decay });
    return gone;
  }

  /** Put a stolen move back into the hand it was taken from. Nothing burned, so an anchor on it comes back too. */
  putBack(id: string): MemoryCard | null {
    const card = this.current.active.find((c) => c?.id === id);
    if (!card || card.origin !== "stolen" || card.decay === "Voided") return null;
    const log = [...this.current.log];
    this.write(log, "returned", card, "Trả lại người lính");
    this.set({
      active: this.current.active.map((c) => (c?.id === id ? null : c)),
      anchors: this.current.anchors + (card.pinned ? 1 : 0),
      log,
    });
    return card;
  }

  /** Has the ronin given a name away in this run? */
  get gave(): boolean {
    return this.current.log.some((entry) => entry.kind === "given");
  }

  /** How often a card has been burned in this run. The log knows, even when the card lost its slot since. */
  burns(id: string): number {
    return this.current.log.filter((entry) => entry.kind === "purged" && entry.cardId === id).length;
  }

  /** Lay down every stolen move that is still alive. Returns the cards that went. */
  letGo(): MemoryCard[] {
    const gone = this.current.active.filter(
      (card) => card !== null && card.origin === "stolen" && card.domain === "Combat" && card.decay !== "Voided",
    ) as MemoryCard[];
    if (!gone.length) return [];
    const log = [...this.current.log];
    for (const card of gone) this.write(log, "released", card, "Buông xuống cùng thanh kiếm");
    this.set({
      active: this.current.active.map((card) => (card && gone.includes(card) ? null : card)),
      // Nothing burned, so an anchor on one of them comes back to the hand.
      anchors: this.current.anchors + gone.filter((card) => card.pinned).length,
      log,
    });
    return gone;
  }

  /** Spend the World-Anchor on a card, or take it back before it has been used. */
  togglePin(id: string): boolean {
    const card = this.find(id);
    if (!card || card.decay === "Voided") return false;
    if (!card.pinned && this.current.anchors < 1) return false;
    const pinned = !card.pinned;
    const log = [...this.current.log];
    this.write(log, pinned ? "anchored" : "released", card, pinned ? "Được giữ qua lần đốt kế tiếp" : "Gỡ neo");
    this.map((c) => (c.id === id ? { ...c, pinned } : c));
    this.set({ anchors: this.current.anchors + (pinned ? -1 : 1), log });
    this.events.emit("pin", { card: this.find(id)!, pinned });
    return true;
  }

  reset(): void {
    this.current = initialState();
    this.events.emit("change", this.current);
  }

  exportMarkdown(extra: string[] = []): string {
    const icon: Record<LogKind, string> = {
      given: "Trao",
      stolen: "Đoạt",
      purged: "Đốt",
      decayed: "Phai",
      anchored: "Neo",
      released: "Gỡ",
      returned: "Trả",
    };
    const row = (card: MemoryCard | null, i: number) =>
      card
        ? tr`| ${i + 1} | ${card.name} | ${DOMAIN_LABEL[card.domain]} | ${stateLabel(card)}${card.pinned ? " (neo)" : ""} |`
        : tr`| ${i + 1} | (trống) | | |`;
    return [
      "# Kẻ Đánh Cắp Ký Ức: Sổ Ký Ức",
      "",
      ...extra,
      ...(extra.length ? [""] : []),
      "## Bộ ký ức",
      "",
      "| Ô | Ký ức | Loại | Trạng thái |",
      "| --- | --- | --- | --- |",
      ...[...this.current.active, ...this.current.passive].map(row),
      "",
      "## Dòng ghi chép",
      "",
      ...(this.current.log.length
        ? this.current.log.map(
            (e) => tr`- \`${formatTime(e.time)}\` **${icon[e.kind]}** ${e.cardName} (${DOMAIN_LABEL[e.domain]}): ${e.note}`,
          )
        : ["Chưa mất gì, cũng chưa lấy gì."]),
      "",
    ]
      .map((line) => t(line))
      .join("\n");
  }

  /** Where a stolen memory would go, -1 for nowhere. `ash` are cards that will have burned by then. */
  slotFor(id: string, ash: ReadonlySet<string> = NOTHING): number {
    if (!STOLEN_DECAY[this.burns(id) + (ash.has(id) ? 1 : 0)]) return -1;
    const { active } = this.current;
    const gone = (card: MemoryCard | null) => card !== null && (card.decay === "Voided" || ash.has(card.id));
    const order = [
      () => active.findIndex((card) => card?.id === id),
      () => active.indexOf(null),
      () => active.findIndex((card) => gone(card) && card!.domain !== "Bond"),
      () => this.oldestFragment(),
      () => active.findIndex(gone),
    ];
    for (const look of order) {
      const slot = look();
      if (slot >= 0) return slot;
    }
    return -1;
  }

  /** Slot of the stolen Combat fragment that was taken longest ago, anchored ones excepted. */
  private oldestFragment(): number {
    const { active, log } = this.current;
    let slot = -1;
    let oldest = Infinity;
    active.forEach((card, i) => {
      if (card?.origin !== "stolen" || card.domain !== "Combat" || card.pinned) return;
      const taken = log.findLast((e) => e.kind === "stolen" && e.cardId === card.id)?.seq ?? 0;
      if (taken < oldest) [slot, oldest] = [i, taken];
    });
    return slot;
  }

  private write(log: LogEntry[], kind: LogKind, card: MemoryCard, note: string): void {
    log.push({
      seq: log.length + 1,
      time: this.clock(),
      kind,
      cardId: card.id,
      cardName: card.name,
      domain: card.domain,
      decay: card.decay,
      note,
    });
  }

  private map(fn: (card: MemoryCard) => MemoryCard): void {
    const apply = (slots: readonly (MemoryCard | null)[]) => slots.map((card) => (card ? fn(card) : null));
    this.current = { ...this.current, active: apply(this.current.active), passive: apply(this.current.passive) };
  }

  private set(patch: Partial<MemoryState>): void {
    this.current = { ...this.current, ...patch };
    this.events.emit("change", this.current);
  }
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
