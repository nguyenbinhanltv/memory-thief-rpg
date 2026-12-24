import type { Allegiance, BondKind, Domain } from "../types";
import type { PleaAnswer } from "../combat/CombatSystem";
import type { EndingId } from "./endings";

export type Trigger =
  | "start"
  | "talk"
  | "purge"
  | "steal"
  | "waveClear"
  | "bossIntro"
  | "bossDown"
  | "turnStranger"
  | "turnHostile"
  | "engage"
  | "hollow"
  | "called"
  | "calledBoth"
  | "borrowed"
  | "pin"
  | "recite"
  | "plea"
  | "given"
  | "sign"
  | "way"
  | "water"
  | "emptied"
  | "returned"
  | "answered"
  | "unanswered"
  | "myName"
  | "known"
  | "echo"
  | "bossHalf"
  | "frayed"
  | "reach"
  | "defeated";

/** Facts a line can ask about. Every field that is present must match. */
export interface LineCondition {
  allegiance?: Allegiance | Allegiance[];
  /** Domain of the memory that was just burned. */
  burned?: Domain;
  burnedCard?: string;
  /** Was the burned card the ronin's own, or stolen? */
  origin?: "own" | "stolen";
  /** The Mentor's own lessons burned so far: [min, max]. */
  lessons?: [number, number];
  /** World memories already burned: [min, max]. */
  worldLost?: [number, number];
  /** Memories of his own the ronin has lost, which is also how many letters have fallen from the gate: [min, max]. */
  lost?: [number, number];
  /** Has any Combat memory been burned in this run? */
  combatLost?: boolean;
  bossDown?: boolean;
  /** The Mentor whose memory of the ronin was stolen. Lines without this field are not his. */
  hollow?: boolean;
  /** Times the ronin has parried the hostile Mentor: [min, max]. */
  echoes?: [number, number];
  /** Moves stolen in this run: [min, max]. */
  thefts?: [number, number];
  /** Does the pond memory still hold anything? Wounds close by themselves only while it does. */
  pond?: boolean;
  /** Has the evening burned? The pond may still show it. */
  duskLost?: boolean;
  /** The Mentor recognised the ronin and the sword was lowered. */
  known?: boolean;
  /** Domain of the memory the ronin has just anchored, or the card itself. */
  pinned?: Domain;
  pinnedCard?: string;
  /** How the run before this one ended. */
  last?: EndingId;
  /** Does the ronin still hold his name? */
  name?: boolean;
  /** The memory was burned by choice, and it was this many times: [min, max]. */
  willing?: [number, number];
  /** The ronin held this Bond over the fire for a while, and then burned something else. */
  weighed?: BondKind;
  /** How the boss's question for a name was answered. */
  plea?: PleaAnswer;
  /** Has the ronin answered when something called him by his name? */
  answered?: boolean;
}

export interface Choice {
  id: string;
  label: string;
  /** Line spoken when picked; without it the conversation ends. */
  goto?: string;
  /** Or: whatever he has to say about this now. */
  about?: Trigger;
}

export interface DialogueLine {
  id: string;
  /** `null`: only reachable through a choice. */
  trigger: Trigger | null;
  when?: LineCondition;
  text: string;
  /** Higher wins; more specific lines carry higher numbers. */
  priority?: number;
  choices?: Choice[];
  /** A question: once it is answered it is not asked again in this run. */
  once?: true;
}

const LEAVE: Choice = { id: "leave", label: "Cúi đầu, rời đi" };
/** Asked only while no World memory has burned, so he is always there. */
const MOON: Choice = { id: "moon", label: "Ai ngồi trên trăng thế ạ?", goto: "ally-moon" };
const SIGN: Choice = { id: "sign", label: "Biển trên cổng mất chữ rồi", about: "sign" };

/**
 * The Mentor's whole script. Lines get shorter and darker as World memories go; hints exist only
 * while he is an Ally and no Combat memory has been burned.
 */
export const DIALOGUE: DialogueLine[] = [
  // Opening
  {
    id: "start",
    trigger: "start",
    text: "Con về rồi. Hoàng hôn Thanh Vân vẫn còn màu cũ, may thay. Lại đây, trước khi chúng kéo tới.",
  },

  // He sees what the ronin cannot bear to lose
  { id: "pin-name", trigger: "pin", when: { allegiance: "Ally", pinnedCard: "ten-su-phu", worldLost: [0, 1] }, priority: 6, text: "Con neo tên ta à? Nặng đấy. Đừng vì nó mà quên hết những thứ khác." },
  { id: "pin-oath", trigger: "pin", when: { allegiance: "Ally", pinnedCard: "loi-the", worldLost: [0, 1] }, priority: 6, text: "Lời ấy con hứa hồi mới cao tới chuôi kiếm. Ta tưởng con quên lâu rồi." },
  { id: "pin-world", trigger: "pin", when: { allegiance: "Ally", pinned: "World", worldLost: [0, 1] }, priority: 4, text: "Giữ lại một góc trời cũng được. Người ta cần chỗ đứng thì mới nhớ nổi." },
  { id: "pin-lesson", trigger: "pin", when: { allegiance: "Ally", pinned: "Combat", origin: "own", worldLost: [0, 1] }, priority: 4, text: "Con giữ đường kiếm. Ừ, phải sống đã, rồi hẵng tính chuyện nhớ." },
  { id: "pin-stolen", trigger: "pin", when: { allegiance: "Ally", pinned: "Combat", origin: "stolen", worldLost: [0, 1] }, priority: 4, text: "Con neo đồ của người ta. Thế đồ của con thì ai giữ?" },
  { id: "pin-dark", trigger: "pin", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 3, text: "Giữ chặt vào." },
  { id: "pin-stranger", trigger: "pin", when: { allegiance: "Stranger" }, priority: 2, text: "Ghim chặt thế. Sợ mất cái gì à?" },
  { id: "pin-hostile", trigger: "pin", when: { allegiance: "Hostile" }, priority: 2, text: "Neo cũng không giữ nổi ngươi đâu." },
  { id: "pin-hollow", trigger: "pin", when: { hollow: true }, priority: 3, text: "Cái gì mà quý thế?" },

  // Something of the last run is still in the air
  { id: "start-given", trigger: "start", when: { last: "given" }, priority: 5, text: "Con về rồi. Đêm qua ta mơ có người gọi tên ta, giọng không phải của con. Lại đây, trước khi chúng kéo tới." },
  { id: "start-remembered", trigger: "start", when: { last: "remembered" }, priority: 5, text: "Con về rồi. Lần này con nhớ cả đường. Hoàng hôn vẫn còn màu cũ. Lại đây, trước khi chúng kéo tới." },
  { id: "start-known", trigger: "start", when: { last: "known" }, priority: 5, text: "Con về rồi. Ta nhớ cả phần con, không nặng lắm đâu. Lại đây, trước khi chúng kéo tới." },
  { id: "start-no-self", trigger: "start", when: { last: "no-self" }, priority: 5, text: "Ai đấy? À. Con đây mà. Ta cứ ngỡ chỗ này để trống lâu rồi. Lại đây, trước khi chúng kéo tới." },
  { id: "start-thief", trigger: "start", when: { last: "thief" }, priority: 5, text: "Lạ thật. Sáng nay ta quên mất một điều, mà không nhớ là điều gì. Con về rồi đấy à? Lại đây." },
  { id: "start-fragment", trigger: "start", when: { last: "fragment" }, priority: 5, text: "Con về rồi. Ta vừa gọi tên con, hình như không ai thưa. Lại đây, trước khi chúng kéo tới." },

  // Talking to an Ally
  {
    id: "ally-greet",
    trigger: "talk",
    when: { allegiance: "Ally", combatLost: false, worldLost: [0, 0] },
    priority: 5,
    text: "Kẻ Nuốt Tên không giết ai cả. Nó chỉ lấy đi lý do để người ta sống tiếp. Con muốn hỏi gì?",
    choices: [
      { id: "parry", label: "Dạy con đỡ đòn", goto: "ally-parry" },
      { id: "enemy", label: "Kẻ Nuốt Tên là ai?", goto: "ally-enemy" },
      { id: "anchor", label: "Neo ký ức dùng thế nào?", goto: "ally-anchor" },
      LEAVE,
    ],
  },
  {
    id: "ally-parry",
    trigger: null,
    text: "Đợi lưỡi đao lóe sáng rồi hãy đỡ [K]. Khi nó khựng lại, đoạt lấy đòn của nó bằng [E]. Đòn con lấy rồi, nó không dùng được nữa.",
    choices: [{ id: "enemy", label: "Kẻ Nuốt Tên là ai?", goto: "ally-enemy" }, LEAVE],
  },
  {
    id: "ally-enemy",
    trigger: null,
    text: "Từng là một đệ tử của ta. Nó đốt hết ký ức để thắng một trận, rồi quên mất mình thắng vì ai.",
    choices: [{ id: "parry", label: "Dạy con đỡ đòn", goto: "ally-parry" }, { ...SIGN, label: "Biển trên cổng viết gì?" }, MOON, LEAVE],
  },
  {
    id: "ally-anchor",
    trigger: null,
    text: "Con chỉ có một Neo. Ghim nó vào điều con không thể mất. Nó giữ được đúng một lần đốt.",
    choices: [{ id: "parry", label: "Dạy con đỡ đòn", goto: "ally-parry" }, MOON, LEAVE],
  },
  {
    id: "ally-combat-lost",
    trigger: "talk",
    when: { allegiance: "Ally", combatLost: true, worldLost: [0, 0] },
    priority: 5,
    text: "Tay con quên đường kiếm ta dạy rồi. Ta không nhắc nữa. Lời nhắc chỉ có ích cho người còn nhớ.",
    choices: [SIGN, LEAVE],
  },
  {
    id: "ally-world-1",
    trigger: "talk",
    when: { allegiance: "Ally", worldLost: [1, 1] },
    priority: 6,
    text: "Trời nhạt đi, con thấy không? Không phải trời. Là con.",
    choices: [SIGN, LEAVE],
  },
  {
    id: "ally-world-2",
    trigger: "talk",
    when: { allegiance: "Ally", worldLost: [2, 2] },
    priority: 7,
    text: "Ít màu quá. Ta sắp không nhận ra chỗ này.",
    choices: [SIGN, LEAVE],
  },
  { id: "ally-world-3", trigger: "talk", when: { allegiance: "Ally", worldLost: [3, 9] }, priority: 8, text: "Trắng hết rồi.", choices: [SIGN, LEAVE] },

  // Talking to an Ally once the boss is dead
  {
    id: "after-greet",
    trigger: "talk",
    when: { allegiance: "Ally", bossDown: true, combatLost: false, worldLost: [0, 0] },
    priority: 10,
    text: "Nó từng đứng đúng chỗ con đang đứng, hỏi ta đúng câu con sắp hỏi.",
    choices: [
      { id: "name", label: "Tên ấy là người đặt cho nó à?", goto: "after-name" },
      { id: "fear", label: "Con có thành như nó không?", goto: "after-fear" },
      LEAVE,
    ],
  },
  { id: "after-name", trigger: null, text: "Tuyết Hành. Ta đặt vào một sáng tuyết. Từ giờ con giữ giúp ta.", choices: [LEAVE] },
  { id: "after-fear", trigger: null, text: "Mỗi lần con đốt thứ của chính mình, ta đều đếm. Hôm nay ta chưa phải đếm lần nào.", choices: [LEAVE] },
  {
    id: "after-combat",
    trigger: "talk",
    when: { allegiance: "Ally", bossDown: true, combatLost: true, worldLost: [0, 0] },
    priority: 10,
    text: "Về thôi. Ta dạy lại từ đầu. Mười năm nữa cũng được.",
    choices: [SIGN, LEAVE],
  },
  {
    id: "after-world",
    trigger: "talk",
    when: { allegiance: "Ally", bossDown: true, worldLost: [1, 2] },
    priority: 10,
    text: "Nắm lấy tay áo ta. Đường xuống núi không còn như con nhớ đâu.",
    choices: [SIGN, LEAVE],
  },
  { id: "after-white", trigger: "talk", when: { allegiance: "Ally", bossDown: true, worldLost: [3, 9] }, priority: 10, text: "Đi thôi, con.", choices: [SIGN, LEAVE] },

  // The board over the gate: a letter falls with every memory the ronin loses, see plaque.ts
  { id: "sign-whole", trigger: "sign", when: { lost: [0, 0] }, text: "Thanh Vân. Mây xanh. Tám chữ cái, sáng nào ta cũng đếm lại.", choices: [LEAVE] },
  { id: "sign-few", trigger: "sign", when: { lost: [1, 3] }, text: "Mỗi lần con quên một điều, nó rụng một chữ. Ta chưa sơn lại, sợ con về không nhận ra cổng.", choices: [LEAVE] },
  { id: "sign-than", trigger: "sign", when: { lost: [4, 4] }, text: "Giờ nó đọc là THAN. Than củi, hay than thở, ta chưa nghĩ ra.", choices: [LEAVE] },
  { id: "sign-han", trigger: "sign", when: { lost: [5, 5] }, text: "Rụng thêm một chữ nữa thì còn chữ AN. Ta đọc trước rồi.", choices: [LEAVE] },
  { id: "sign-an", trigger: "sign", when: { lost: [6, 6] }, text: "Chỉ còn chữ AN. Thôi, thế cũng được.", choices: [LEAVE] },
  { id: "sign-blank", trigger: "sign", when: { lost: [7, 9] }, text: "Trống trơn. Mà con vẫn về đúng cổng. Lạ thật.", choices: [LEAVE] },

  // His first pupil asks for a name, and gets one or not
  { id: "plea-ally", trigger: "plea", when: { allegiance: "Ally", worldLost: [0, 1] }, priority: 2, text: "Nó xin con đấy. Cho hay không, ta không trách." },
  { id: "plea-ally-dark", trigger: "plea", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 2, text: "Nó xin đấy." },
  { id: "given-ally", trigger: "given", when: { worldLost: [0, 1] }, priority: 2, text: "Tuyết Hành đấy à. Vào đây cho ấm." },
  { id: "given-dark", trigger: "given", when: { worldLost: [2, 9] }, priority: 2, text: "Tuyết Hành đấy à." },
  {
    id: "given-talk",
    trigger: "talk",
    when: { bossDown: true, plea: "given" },
    priority: 14,
    text: "Nó nhớ ra ta rồi, còn con thì quên. Ta có hai đứa học trò, mà chưa lúc nào đủ cả hai.",
    choices: [{ id: "who", label: "Con từng biết người à?", goto: "given-who" }, SIGN, LEAVE],
  },
  // At the gate, before the way down
  { id: "ally-moon", trigger: null, text: "Chú Cuội. Chú ngồi đợi dưới gốc đa, lâu đến nỗi quên mất mình đợi gì. Con đừng ngồi lâu thế.", choices: [LEAVE] },
  { id: "way-ally", trigger: "way", when: { allegiance: "Ally", worldLost: [0, 1] }, priority: 1, text: "Bậc thứ ba hay trơn. Hồi bé con ngã ở đó hoài." },
  { id: "way-dark", trigger: "way", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 1, text: "Bậc thứ ba. Trơn đấy." },
  { id: "way-known", trigger: "way", when: { known: true }, priority: 2, text: "Ta từng nhặt được một đứa bé. Đường còn dài, con muốn nghe không?" },
  { id: "way-given", trigger: "way", when: { plea: "given" }, priority: 3, text: "Ba người. Lâu lắm ta mới lại đếm tới ba." },
  { id: "given-who", trigger: null, text: "Biết. Con gọi tên ta nghe hay lắm. Thôi, để nó gọi thay một lúc.", choices: [SIGN, LEAVE] },
  // It had his name in its mouth, and gives it back when it falls
  { id: "answered", trigger: "answered", when: { allegiance: "Ally" }, text: "Ta bảo đừng thưa mà. Giờ nó biết tên con rồi." },
  { id: "unanswered", trigger: "unanswered", when: { allegiance: "Ally" }, text: "Giỏi. Nó không biết tên con." },
  { id: "down-named", trigger: "bossDown", when: { allegiance: "Ally", answered: true, worldLost: [0, 1] }, priority: 10, text: "Vãn Quy. Nó trả tên con lại rồi đấy. Ta đặt thế để con lúc nào cũng biết đường về." },
  { id: "down-named-dark", trigger: "bossDown", when: { allegiance: "Ally", answered: true, worldLost: [2, 9] }, priority: 10, text: "Vãn Quy. Đi thôi." },
  { id: "down-refused", trigger: "bossDown", when: { allegiance: "Ally", plea: "refused", worldLost: [0, 1] }, priority: 9, text: "Con giữ tên ta lại. Không sao. Ngày trước nó xin ở lại, ta cũng không cho." },
  { id: "down-waited", trigger: "bossDown", when: { allegiance: "Ally", plea: "waited", worldLost: [0, 1] }, priority: 9, text: "Con chỉ đứng đợi, và nó tự nhớ ra. Ta chưa từng nghĩ tới cách ấy." },

  // He asks about what burned. The ronin cannot know. Whoever holds the keys may still remember the card.
  {
    id: "ask-nhat-thiem",
    trigger: "talk",
    once: true,
    when: { allegiance: "Ally", bossDown: true, worldLost: [0, 1], burnedCard: "nhat-thiem" },
    priority: 11,
    text: "Sáng đầu tiên ta dạy con Nhất Thiểm, trời thế nào, con nhớ không?",
    choices: [{ id: "wrong", label: "Nắng gắt", goto: "ask-wrong" }, { id: "right", label: "Tuyết rơi", goto: "ask-right" }, { id: "honest", label: "Con không nhớ", goto: "told-nhat-thiem" }, LEAVE],
  },
  { id: "told-nhat-thiem", trigger: null, text: "Tuyết rơi. Con run cầm cập mà không chịu về. Ta kể lại rồi đấy, giữ lấy.", choices: [SIGN, LEAVE] },
  {
    id: "ask-nguyet-luan",
    trigger: "talk",
    once: true,
    when: { allegiance: "Ally", bossDown: true, worldLost: [0, 1], burnedCard: "nguyet-luan" },
    priority: 11,
    text: "Đêm chém được Nguyệt Luân, con kể với ta con thấy gì trên lưỡi kiếm?",
    choices: [{ id: "right", label: "Vầng trăng vỡ làm đôi", goto: "ask-right" }, { id: "wrong", label: "Mặt của chính con", goto: "ask-wrong" }, { id: "honest", label: "Con không nhớ", goto: "told-nguyet-luan" }, LEAVE],
  },
  { id: "told-nguyet-luan", trigger: null, text: "Trăng vỡ làm đôi. Con cười suốt đêm, đòi ghép lại cho ta.", choices: [SIGN, LEAVE] },
  {
    id: "ask-hoang-hon",
    trigger: "talk",
    once: true,
    when: { allegiance: "Ally", bossDown: true, worldLost: [0, 1], burnedCard: "hoang-hon" },
    priority: 11,
    text: "Màu trời con mang theo bấy lâu, là của ngày nào?",
    choices: [{ id: "wrong", label: "Ngày con lên núi", goto: "ask-wrong" }, { id: "right", label: "Ngày con rời núi", goto: "ask-right" }, { id: "honest", label: "Con không nhớ", goto: "told-hoang-hon" }, LEAVE],
  },
  { id: "told-hoang-hon", trigger: null, text: "Ngày con rời núi. Con ngoái lại bảy lần. Ta đứng đếm.", choices: [SIGN, LEAVE] },
  {
    id: "ask-den-long",
    trigger: "talk",
    once: true,
    when: { allegiance: "Ally", bossDown: true, worldLost: [0, 1], burnedCard: "den-long" },
    priority: 11,
    text: "Đêm hội năm ấy có bao nhiêu ngọn đèn?",
    choices: [{ id: "right", label: "Một ngàn", goto: "ask-right" }, { id: "wrong", label: "Một trăm", goto: "ask-wrong" }, { id: "honest", label: "Con không nhớ", goto: "told-den-long" }, LEAVE],
  },
  { id: "told-den-long", trigger: null, text: "Một ngàn. Ngọn nào con cũng đòi thổi. Ta nắm tay con suốt đêm vì sợ lạc.", choices: [SIGN, LEAVE] },
  {
    id: "ask-ho-soi-trang",
    trigger: "talk",
    once: true,
    when: { allegiance: "Ally", bossDown: true, worldLost: [0, 1], burnedCard: "ho-soi-trang" },
    priority: 11,
    text: "Hồi bé con hay cúi xuống mặt hồ. Con tìm gì ở đó?",
    choices: [{ id: "wrong", label: "Tìm trăng", goto: "ask-wrong" }, { id: "right", label: "Tìm khuôn mặt mình", goto: "ask-right" }, { id: "honest", label: "Con không nhớ", goto: "told-ho-soi-trang" }, LEAVE],
  },
  { id: "told-ho-soi-trang", trigger: null, text: "Khuôn mặt con. Con sợ sáng dậy nó đổi khác. Nó chưa từng đổi.", choices: [SIGN, LEAVE] },
  { id: "ask-right", trigger: null, text: "Đúng. Nhưng mắt con không sáng lên. Con đọc lại thôi, có phải nhớ đâu.", choices: [SIGN, LEAVE] },
  { id: "ask-wrong", trigger: null, text: "Không phải. Thôi, không sao. Ta nhớ là được.", choices: [SIGN, LEAVE] },

  // Talking to a Stranger
  {
    id: "stranger-greet",
    trigger: "talk",
    when: { allegiance: "Stranger", worldLost: [0, 1] },
    priority: 5,
    text: "Ngươi gọi ta là gì cơ? Ta không quen ai mang thanh kiếm ấy. Lùi lại.",
    choices: [
      { id: "plead", label: "Người đã dạy con cầm kiếm", goto: "stranger-plead" },
      LEAVE,
    ],
  },
  { id: "stranger-plead", trigger: null, text: "Người dạy ngươi hẳn đang buồn lắm. Ta thì không.", choices: [LEAVE] },
  {
    id: "stranger-dark",
    trigger: "talk",
    when: { allegiance: "Stranger", worldLost: [2, 9] },
    priority: 6,
    text: "Đừng lại gần đèn.",
    choices: [LEAVE],
  },
  { id: "hostile-talk", trigger: "talk", when: { allegiance: "Hostile" }, priority: 5, text: "Hết lời rồi.", choices: [LEAVE] },

  // Reactions to a purge
  {
    id: "purge-combat",
    trigger: "purge",
    when: { allegiance: "Ally", burned: "Combat", origin: "own", lessons: [1, 1] },
    priority: 5,
    text: "Con vừa đốt thứ ta mất mười năm để dạy. Từ giờ tự mình mà nhìn đòn.",
  },
  {
    id: "purge-combat-last",
    trigger: "purge",
    when: { allegiance: "Ally", burned: "Combat", origin: "own", lessons: [2, 9] },
    priority: 5,
    text: "Vậy là hết thứ ta dạy. Con còn chém bằng gì?",
  },
  {
    id: "purge-combat-stolen",
    trigger: "purge",
    when: { allegiance: "Ally", burned: "Combat", origin: "stolen", worldLost: [0, 1] },
    priority: 6,
    text: "Thứ ấy chưa bao giờ là của con. Để nó về.",
  },
  {
    id: "purge-combat-stolen-willing",
    trigger: "purge",
    when: { allegiance: "Ally", burned: "Combat", origin: "stolen", willing: [0, 99], worldLost: [0, 1] },
    priority: 7,
    text: "Thứ ấy chưa bao giờ là của con. Giờ cũng chẳng còn là của ai.",
  },
  {
    id: "purge-combat-stolen-dark",
    trigger: "purge",
    when: { allegiance: "Ally", burned: "Combat", origin: "stolen", worldLost: [2, 9] },
    priority: 6,
    text: "Của người ta.",
  },
  {
    id: "purge-combat-dark-1",
    trigger: "purge",
    when: { allegiance: "Ally", burned: "Combat", origin: "own", lessons: [1, 1], worldLost: [2, 9] },
    priority: 6,
    text: "Giờ tới đường kiếm.",
  },
  {
    id: "purge-combat-dark",
    trigger: "purge",
    when: { allegiance: "Ally", burned: "Combat", origin: "own", lessons: [2, 9], worldLost: [2, 9] },
    priority: 6,
    text: "Lại một đường kiếm nữa. Thôi.",
  },
  {
    id: "purge-world-1",
    trigger: "purge",
    when: { allegiance: "Ally", burned: "World", worldLost: [0, 1] },
    priority: 5,
    text: "Màu trời... con vừa ném đi cả một ngọn núi để giữ hơi thở.",
  },
  {
    id: "purge-world-pond",
    trigger: "purge",
    when: { allegiance: "Ally", burnedCard: "ho-soi-trang", worldLost: [0, 1] },
    priority: 6,
    text: "Mặt hồ trống rồi. Con có cúi xuống, nó cũng không trả lại ai.",
  },
  {
    id: "purge-world-lamp",
    trigger: "purge",
    when: { allegiance: "Ally", burnedCard: "den-long", worldLost: [0, 1] },
    priority: 6,
    text: "Đêm hội ấy ta nắm tay con, sợ lạc giữa ngàn đèn. Giờ thì lạc thật.",
  },
  {
    id: "purge-world-2",
    trigger: "purge",
    when: { allegiance: "Ally", burned: "World", worldLost: [2, 2] },
    priority: 6,
    text: "Mờ quá. Con còn ở đó không?",
  },
  // What he thinks of a robbed soldier, and of one who has it back
  { id: "emptied", trigger: "emptied", when: { allegiance: "Ally" }, text: "Con lấy đòn của nó, lấy luôn cả lý do nó đứng đây." },
  { id: "returned", trigger: "returned", when: { allegiance: "Ally" }, text: "Con trả lại. Tuyết Hành chưa từng trả ai cái gì." },
  { id: "purge-pond-last", trigger: "purge", when: { allegiance: "Ally", burnedCard: "ho-soi-trang", duskLost: true, worldLost: [2, 2] }, priority: 8, text: "Buổi chiều cuối cùng nằm dưới đó. Con vừa tát cạn nó." },
  { id: "water-keeps", trigger: "water", when: { allegiance: "Ally", pond: true, duskLost: true }, text: "Trời mất màu rồi. Nhưng cúi xuống đi con: dưới nước vẫn còn buổi chiều ấy." },
  { id: "purge-world-3", trigger: "purge", when: { allegiance: "Ally", burned: "World", worldLost: [3, 9] }, priority: 7, text: "..." },
  {
    id: "purge-stranger",
    trigger: "purge",
    when: { allegiance: "Stranger", burned: "Combat" },
    priority: 5,
    text: "Một kẻ tự đốt mình. Đáng sợ thật.",
  },

  // He saw what the ronin was holding over the fire.
  { id: "weighed-name", trigger: "purge", when: { allegiance: "Ally", known: false, weighed: "name", worldLost: [0, 1] }, priority: 10, text: "Con cầm tên ta lên, ngắm một lúc, rồi đặt xuống. Ta thấy cả đấy." },
  { id: "weighed-name-dark", trigger: "purge", when: { allegiance: "Ally", known: false, weighed: "name", worldLost: [2, 9] }, priority: 10, text: "Con vừa định đốt ta." },
  { id: "weighed-oath", trigger: "purge", when: { allegiance: "Ally", known: false, weighed: "oath", worldLost: [0, 1] }, priority: 10, text: "Lời thề ấy, con cân thử rồi phải không? Hồi đó con giữ nó bằng cả hai tay." },
  { id: "weighed-oath-dark", trigger: "purge", when: { allegiance: "Ally", known: false, weighed: "oath", worldLost: [2, 9] }, priority: 10, text: "Suýt nữa thì đốt lời thề nhỉ." },
  { id: "weighed-stranger", trigger: "purge", when: { allegiance: "Stranger", weighed: "name" }, priority: 10, text: "Ngươi nhìn tờ giấy ấy rồi nhìn ta. Trên đó viết tên ai?" },
  { id: "purge-willing", trigger: "purge", when: { allegiance: "Ally", origin: "own", willing: [1, 1] }, priority: 9, text: "Tuyết Hành cũng bắt đầu như thế." },
  { id: "purge-willing-2", trigger: "purge", when: { allegiance: "Ally", origin: "own", willing: [2, 2] }, priority: 9, text: "Giờ con không cần ngã mới đốt nữa." },
  { id: "purge-willing-world", trigger: "purge", when: { allegiance: "Ally", burned: "World", origin: "own", willing: [3, 9], worldLost: [0, 1] }, priority: 9, text: "Màu trời... con vừa ném đi cả một ngọn núi, mà chẳng ai ép con." },
  { id: "purge-willing-hostile", trigger: "purge", when: { allegiance: "Hostile", willing: [0, 9] }, priority: 9, text: "Thấy chưa. Chẳng ai ép ngươi cả." },
  { id: "purge-stranger-world", trigger: "purge", when: { allegiance: "Stranger", burned: "World", worldLost: [0, 1] }, priority: 5, text: "Trời vừa nhạt đi. Ngươi làm, phải không?" },
  { id: "purge-stranger-world-dark", trigger: "purge", when: { allegiance: "Stranger", burned: "World", worldLost: [2, 9] }, priority: 5, text: "Lại nhạt nữa." },
  { id: "purge-hostile-combat", trigger: "purge", when: { allegiance: "Hostile", burned: "Combat" }, priority: 5, text: "Kiếm còn chẳng nhớ, ngươi lấy gì đỡ ta?" },
  { id: "purge-hostile-world", trigger: "purge", when: { allegiance: "Hostile", burned: "World", worldLost: [0, 1] }, priority: 5, text: "Đốt cả trời để thở thêm một hơi. Nó ngày xưa cũng thế." },
  { id: "purge-hostile-world-dark", trigger: "purge", when: { allegiance: "Hostile", burned: "World", worldLost: [2, 9] }, priority: 5, text: "Đốt nữa đi." },
  { id: "purge-hostile-bond", trigger: "purge", when: { allegiance: "Hostile", burned: "Bond" }, priority: 5, text: "Mắt ngươi trống rồi. Vậy cũng đỡ đau." },

  // Allegiance changes
  {
    id: "turn-stranger-name",
    trigger: "turnStranger",
    when: { burnedCard: "ten-su-phu" },
    priority: 6,
    text: "Ngươi... vừa gọi ta là gì? Không. Ngươi chẳng gọi gì cả. Ngươi là ai?",
  },
  {
    id: "turn-stranger-oath",
    trigger: "turnStranger",
    when: { burnedCard: "loi-the" },
    priority: 6,
    text: "Lời thề tắt rồi. Vậy thanh kiếm kia không còn lý do gì để tha cho ta. Đứng yên đó.",
  },
  { id: "turn-stranger", trigger: "turnStranger", priority: 1, text: "Ta có quen ngươi không?" },
  {
    id: "turn-hostile",
    trigger: "turnHostile",
    when: { worldLost: [0, 1] },
    priority: 2,
    text: "Kẻ không tên, cầm kiếm của môn phái ta. Ta biết loại đó. Ta từng dạy ra một đứa.",
  },
  { id: "turn-hostile-dark", trigger: "turnHostile", when: { worldLost: [2, 9] }, priority: 3, text: "Thêm một kẻ nuốt tên." },
  { id: "engage-boss", trigger: "engage", when: { bossDown: false }, priority: 2, text: "Hai con quỷ. Ta tiễn cả hai." },
  { id: "engage-after", trigger: "engage", when: { bossDown: true }, priority: 2, text: "Nó chết rồi. Còn ngươi." },
  // Every guard he meets is one he taught. The last line is the only place a hostile Mentor says "con".
  { id: "echo-1", trigger: "echo", when: { echoes: [1, 1], worldLost: [0, 1] }, priority: 2, text: "Thế đỡ ấy... ai dạy ngươi?" },
  { id: "echo-2", trigger: "echo", when: { echoes: [2, 2], worldLost: [0, 1] }, priority: 2, text: "Cổ tay hạ thấp, mắt không chớp. Ta chỉ dạy một người như thế." },
  { id: "echo-3", trigger: "echo", when: { echoes: [3, 3], worldLost: [0, 1] }, priority: 2, text: "Đừng đỡ nữa. Ta sắp nhớ ra rồi." },
  { id: "echo-1-dark", trigger: "echo", when: { echoes: [1, 1], worldLost: [2, 9] }, priority: 2, text: "Thế đỡ ấy..." },
  { id: "echo-3-dark", trigger: "echo", when: { echoes: [3, 3], worldLost: [2, 9] }, priority: 2, text: "Đừng." },
  { id: "defeated", trigger: "defeated", text: "Đèn... giữ lấy đèn. Dù ngươi là ai." },
  { id: "defeated-dark", trigger: "defeated", when: { echoes: [0, 2], worldLost: [2, 9] }, priority: 3, text: "Đèn..." },
  { id: "defeated-known", trigger: "defeated", when: { echoes: [3, 99], worldLost: [0, 1] }, priority: 5, text: "À... là con. Cầm lấy đèn. Xuống núi nhớ thắp." },
  { id: "defeated-known-dark", trigger: "defeated", when: { echoes: [3, 99], worldLost: [2, 9] }, priority: 6, text: "À... là con." },

  // After the ronin stole himself back out of the Mentor's head
  { id: "hollow", trigger: "hollow", when: { hollow: true }, priority: 2, text: "Ta... đang cầm đèn cho ai?" },
  { id: "hollow-dark", trigger: "hollow", when: { hollow: true, worldLost: [2, 9] }, priority: 3, text: "Đèn này. Của ai." },
  {
    id: "hollow-talk",
    trigger: "talk",
    when: { hollow: true, worldLost: [0, 1] },
    priority: 5,
    text: "Người trẻ, sao nhìn ta như thế? Chắc ngươi nhận lầm rồi. Thôi, đứng gần đèn cho ấm.",
    choices: [
      { id: "tell", label: "Con là đồ nhi của người", goto: "hollow-told" },
      { id: "sorry", label: "Con xin lỗi", goto: "hollow-sorry" },
      LEAVE,
    ],
  },
  { id: "hollow-told", trigger: null, text: "Vậy hẳn ta từng là người tốt. Kể ta nghe đi, đường xuống núi còn dài.", choices: [LEAVE] },
  { id: "hollow-sorry", trigger: null, text: "Vì chuyện gì? Ngươi đã làm gì ta đâu.", choices: [LEAVE] },
  { id: "hollow-talk-dark", trigger: "talk", when: { hollow: true, worldLost: [2, 9] }, priority: 6, text: "Ấm không?", choices: [LEAVE] },
  { id: "hollow-down", trigger: "bossDown", when: { hollow: true }, priority: 4, text: "Nhiều tên bay quá. Không cái nào của ta." },

  // The sword is down: he remembers for both of them
  { id: "known", trigger: "known", when: { known: true, worldLost: [0, 1] }, priority: 2, text: "Là con. Ta nhận ra rồi. Con quên ta cũng được, ta nhớ cho cả hai." },
  { id: "known-oath", trigger: "known", when: { known: true, name: true, worldLost: [0, 1] }, priority: 4, text: "Là con. Ta nhận ra rồi. Con quên lời thề cũng được, ta nhớ cho cả hai." },
  { id: "known-dark", trigger: "known", when: { known: true, worldLost: [2, 9] }, priority: 3, text: "Là con. Đứng gần đèn." },
  {
    id: "known-talk",
    trigger: "talk",
    when: { known: true, worldLost: [0, 1] },
    priority: 12,
    text: "Con nhìn ta như nhìn người qua đường. Không sao. Hồi ta mới nhặt con về, con cũng nhìn thế.",
    choices: [{ id: "name", label: "Con tên là gì?", about: "myName" }, SIGN, LEAVE],
  },
  { id: "known-talk-oath", trigger: "talk", when: { known: true, name: true, worldLost: [0, 1] }, priority: 13, text: "Con còn gọi được tên ta mà quên mình đã hứa gì. Không sao. Ta nhớ.", choices: [SIGN, LEAVE] },
  { id: "known-name-read", trigger: "myName", when: { known: true, answered: true }, priority: 1, text: "Vãn Quy. Nó đọc cho con nghe rồi đấy thôi.", choices: [LEAVE] },
  { id: "known-name", trigger: "myName", when: { known: true }, text: "Xuống tới chân núi ta nói. Phải có gì cho con đi theo chứ.", choices: [LEAVE] },
  { id: "known-talk-dark", trigger: "talk", when: { known: true, worldLost: [2, 9] }, priority: 12, text: "Đi theo đèn.", choices: [SIGN, LEAVE] },
  { id: "known-purge-name", trigger: "purge", when: { known: true, burnedCard: "ten-su-phu" }, priority: 13, text: "Quên nốt tên ta rồi à. Để ta nhớ giùm." },
  { id: "known-purge", trigger: "purge", when: { known: true, burned: "Bond" }, priority: 12, text: "Quên nốt câu ấy rồi à. Để ta nhớ giùm." },

  // Gọi Tên Người: the ronin shouts his name in the middle of a fight
  { id: "called-ally", trigger: "called", when: { allegiance: "Ally", worldLost: [0, 0] }, priority: 2, text: "Ta đây, con." },
  { id: "called-ally-1", trigger: "called", when: { allegiance: "Ally", worldLost: [1, 1] }, priority: 2, text: "Ta đây." },
  { id: "called-ally-dark", trigger: "called", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 2, text: "Ừ." },
  { id: "called-stranger", trigger: "called", when: { allegiance: "Stranger", worldLost: [0, 1] }, priority: 2, text: "Tên ấy... ngươi nghe được ở đâu?" },
  { id: "called-stranger-dark", trigger: "called", when: { allegiance: "Stranger", worldLost: [2, 9] }, priority: 2, text: "Đừng gọi." },
  { id: "called-hostile", trigger: "called", when: { allegiance: "Hostile", worldLost: [0, 1] }, priority: 2, text: "Đừng gọi ta bằng tên ấy. Ngươi không có quyền." },
  { id: "called-hostile-dark", trigger: "called", when: { allegiance: "Hostile", worldLost: [2, 9] }, priority: 2, text: "Im." },
  // The boss was his pupil, and he heard it too
  { id: "both-ally", trigger: "calledBoth", when: { allegiance: "Ally", worldLost: [0, 1] }, priority: 2, text: "Ta đây. Cả hai đứa." },
  { id: "both-ally-dark", trigger: "calledBoth", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 2, text: "Ừ. Cả hai đứa." },
  { id: "both-stranger", trigger: "calledBoth", when: { allegiance: "Stranger" }, priority: 2, text: "Sao nó cũng quay lại? Hai ngươi gọi ai?" },
  { id: "both-hostile", trigger: "calledBoth", when: { allegiance: "Hostile" }, priority: 2, text: "Im. Nó nghe thấy rồi." },
  { id: "both-hollow", trigger: "calledBoth", when: { hollow: true }, priority: 3, text: "Hai đứa gọi chung một tên. Chắc người ấy tốt lắm." },
  // The boss has to look up who he is
  { id: "recite-ally", trigger: "recite", when: { allegiance: "Ally", worldLost: [0, 1] }, priority: 2, text: "Nó lùi ra để đọc lại tên mình. Đừng để nó đọc hết!" },
  { id: "recite-ally-dark", trigger: "recite", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 2, text: "Đừng để nó đọc." },
  { id: "recite-stranger", trigger: "recite", when: { allegiance: "Stranger" }, priority: 2, text: "Đến tên mình nó cũng phải đọc lại. Ngươi thì sao?" },
  { id: "recite-hostile", trigger: "recite", when: { allegiance: "Hostile" }, priority: 2, text: "Đọc đi. Rồi ngươi cũng phải làm thế thôi." },
  { id: "recite-hollow", trigger: "recite", when: { hollow: true }, priority: 3, text: "Nó lẩm nhẩm gì thế? Nghe quen quen." },
  // The first time the boss uses one of his lessons
  { id: "borrowed-ally", trigger: "borrowed", when: { allegiance: "Ally", worldLost: [0, 1] }, priority: 2, text: "Thế ấy ta dạy con, không dạy nó. Đỡ lấy, rồi đòi lại!" },
  { id: "borrowed-ally-dark", trigger: "borrowed", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 2, text: "Của con đấy. Đòi lại." },
  { id: "borrowed-stranger", trigger: "borrowed", when: { allegiance: "Stranger" }, priority: 2, text: "Thế kiếm ấy... ta từng dạy cho ai đó." },
  { id: "borrowed-hostile", trigger: "borrowed", when: { allegiance: "Hostile" }, priority: 2, text: "Đến kiếm của ngươi cũng bỏ ngươi mà đi." },
  { id: "called-hollow", trigger: "called", when: { hollow: true }, priority: 3, text: "Tên đẹp đấy. Của ai vậy?" },

  // The ronin is about to break
  { id: "frayed-ally", trigger: "frayed", when: { allegiance: "Ally", pond: true, worldLost: [0, 1] }, priority: 3, text: "Mép mắt con đen lại rồi. Lùi ra mà thở, mặt hồ còn đó." },
  { id: "frayed-ally-dry", trigger: "frayed", when: { allegiance: "Ally", pond: false, worldLost: [0, 1] }, priority: 3, text: "Mép mắt con đen lại, mà hồ thì trống. Đừng để trúng nữa." },
  { id: "frayed-ally-dark", trigger: "frayed", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 3, text: "Đen rồi. Lùi." },
  { id: "frayed-stranger", trigger: "frayed", when: { allegiance: "Stranger" }, priority: 3, text: "Ngươi sắp phải đốt thêm một thứ nữa." },
  { id: "frayed-hostile", trigger: "frayed", when: { allegiance: "Hostile" }, priority: 3, text: "Thêm một nhát nữa thôi." },
  { id: "frayed-hollow", trigger: "frayed", when: { hollow: true }, priority: 3, text: "Mắt người trẻ sao tối thế?" },

  // The hand still goes for a skill that was burned
  { id: "reach-ally", trigger: "reach", when: { allegiance: "Ally", worldLost: [0, 1] }, priority: 3, text: "Tay con vừa tìm một thứ không còn ở đó." },
  { id: "reach-ally-dark", trigger: "reach", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 3, text: "Không còn đâu." },
  { id: "reach-stranger", trigger: "reach", when: { allegiance: "Stranger" }, priority: 3, text: "Ngươi vung tay vào khoảng không. Quên gì rồi à?" },
  { id: "reach-hostile", trigger: "reach", when: { allegiance: "Hostile" }, priority: 3, text: "Quên rồi thì đứng yên." },

  // Story beats
  { id: "steal-ally-2", trigger: "steal", when: { allegiance: "Ally", worldLost: [0, 1], thefts: [2, 2] }, priority: 2, text: "Thêm một đòn nữa. Nhớ chừa chỗ cho chính con." },
  { id: "steal-ally-3", trigger: "steal", when: { allegiance: "Ally", worldLost: [0, 1], thefts: [3, 3] }, priority: 2, text: "Con bắt đầu chém giống nó rồi đấy." },
  { id: "steal-ally-dark-1", trigger: "steal", when: { allegiance: "Ally", worldLost: [2, 9], thefts: [1, 1] }, priority: 2, text: "Của người khác đấy." },
  { id: "steal-ally-dark", trigger: "steal", when: { allegiance: "Ally", worldLost: [2, 9], thefts: [2, 2] }, priority: 2, text: "Lại của người khác." },
  { id: "steal-stranger", trigger: "steal", when: { allegiance: "Stranger", thefts: [1, 2] }, priority: 2, text: "Ngươi ăn cắp cũng khéo như nó." },
  { id: "boss-ally-dark", trigger: "bossIntro", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 2, text: "Nó đó." },
  { id: "steal-ally", trigger: "steal", when: { allegiance: "Ally", worldLost: [0, 1], thefts: [0, 1] }, priority: 2, text: "Con lấy được đòn của nó rồi. Cẩn thận, ký ức của kẻ khác nặng lắm." },
  { id: "wave-ally", trigger: "waveClear", when: { allegiance: "Ally", worldLost: [0, 1] }, priority: 2, text: "Lặng rồi. Dưới cổng núi có thứ đang đọc tên con. Đừng thưa." },
  { id: "wave-dark", trigger: "waveClear", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 3, text: "Nó tới. Đừng thưa." },
  { id: "boss-ally", trigger: "bossIntro", when: { allegiance: "Ally", worldLost: [0, 1] }, priority: 2, text: "Tuyết Hành... không, nó không còn thưa cái tên ấy nữa. Kết thúc cho nó đi." },
  { id: "boss-stranger", trigger: "bossIntro", when: { allegiance: "Stranger" }, priority: 2, text: "Các ngươi trông giống nhau quá." },
  { id: "half-ally", trigger: "bossHalf", when: { allegiance: "Ally", worldLost: [0, 1] }, priority: 2, text: "Nửa cái tên rụng rồi. Giờ nó giật ký ức của con mà vá vào. Đừng để trúng đòn." },
  { id: "half-answered", trigger: "bossHalf", when: { allegiance: "Ally", answered: true, worldLost: [0, 1] }, priority: 3, text: "Nửa cái tên rụng rồi mà nó vẫn đói. Đừng để trúng đòn." },
  { id: "half-ally-dark", trigger: "bossHalf", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 2, text: "Nó đói." },
  { id: "half-stranger", trigger: "bossHalf", when: { allegiance: "Stranger" }, priority: 2, text: "Nó nhìn ngươi như nhìn bữa ăn." },
  { id: "half-hostile", trigger: "bossHalf", when: { allegiance: "Hostile" }, priority: 2, text: "Nó vá mình bằng ngươi. Hai kẻ rách như nhau." },
  { id: "half-hollow", trigger: "bossHalf", when: { hollow: true }, priority: 3, text: "Con vật kia đang khóc, phải không?" },
  { id: "down-stranger", trigger: "bossDown", when: { allegiance: "Stranger", worldLost: [0, 1] }, priority: 2, text: "Nó từng gọi ta là sư phụ. Ngươi cũng định gọi thế, phải không?" },
  { id: "down-stranger-dark", trigger: "bossDown", when: { allegiance: "Stranger", worldLost: [2, 9] }, priority: 2, text: "Nó im rồi. Ngươi là ai?" },
  { id: "down-hostile", trigger: "bossDown", when: { allegiance: "Hostile", worldLost: [0, 1] }, priority: 2, text: "Tuyết Hành nằm xuống rồi. Giờ tới ngươi." },
  { id: "down-hostile-dark", trigger: "bossDown", when: { allegiance: "Hostile", worldLost: [2, 9] }, priority: 2, text: "Còn ngươi." },
  { id: "down-ally", trigger: "bossDown", when: { allegiance: "Ally", worldLost: [0, 1] }, priority: 2, text: "Nghe không? Những cái tên đang bay về. Cả tên con nữa. Về thôi, đồ nhi." },
  { id: "down-ally-dark", trigger: "bossDown", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 3, text: "Xong rồi. Đưa tay đây. Ta dắt con về, con không cần thấy đường." },
];
