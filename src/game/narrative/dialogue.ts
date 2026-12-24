import type { Allegiance, Domain } from "../types";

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
  | "defeated";

/** Facts a line can ask about. Every field that is present must match. */
export interface LineCondition {
  allegiance?: Allegiance | Allegiance[];
  /** Domain of the memory that was just burned. */
  burned?: Domain;
  burnedCard?: string;
  /** World memories already burned: [min, max]. */
  worldLost?: [number, number];
  /** Has any Combat memory been burned in this run? */
  combatLost?: boolean;
  bossDown?: boolean;
}

export interface Choice {
  id: string;
  label: string;
  /** Line spoken when picked; without it the conversation ends. */
  goto?: string;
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
}

const LEAVE: Choice = { id: "leave", label: "Bow and leave" };

/**
 * The Mentor's whole script. Lines get shorter and darker as World memories go; hints exist only
 * while he is an Ally and no Combat memory has been burned.
 */
export const DIALOGUE: DialogueLine[] = [
  // Opening
  {
    id: "start",
    trigger: "start",
    text: "You are back. And dusk still has its colour. Come here, child, before they arrive.",
  },

  // Talking to an Ally
  {
    id: "ally-greet",
    trigger: "talk",
    when: { allegiance: "Ally", combatLost: false, worldLost: [0, 0] },
    priority: 5,
    text: "The Name Eater kills no one. It only takes away the reasons people have to go on living. What do you want to ask?",
    choices: [
      { id: "parry", label: "Teach me to parry", goto: "ally-parry" },
      { id: "enemy", label: "Who is the Name Eater?", goto: "ally-enemy" },
      { id: "anchor", label: "What does the anchor do?", goto: "ally-anchor" },
      LEAVE,
    ],
  },
  {
    id: "ally-parry",
    trigger: null,
    text: "Wait until the blade flashes, then parry. While it staggers, steal the move. What you steal, it can never use again.",
    choices: [{ id: "enemy", label: "Who is the Name Eater?", goto: "ally-enemy" }, LEAVE],
  },
  {
    id: "ally-enemy",
    trigger: null,
    text: "A student of mine, once. It burned every memory to win a single fight, then forgot who it was fighting for.",
    choices: [{ id: "parry", label: "Teach me to parry", goto: "ally-parry" }, LEAVE],
  },
  {
    id: "ally-anchor",
    trigger: null,
    text: "You have one anchor. Put it on the memory you cannot bear to lose. It will hold through one fire, and no more.",
    choices: [{ id: "parry", label: "Teach me to parry", goto: "ally-parry" }, LEAVE],
  },
  {
    id: "ally-combat-lost",
    trigger: "talk",
    when: { allegiance: "Ally", combatLost: true, worldLost: [0, 0] },
    priority: 5,
    text: "Your hands have forgotten what I taught them. I will not call out again. A reminder only helps those who remember.",
    choices: [LEAVE],
  },
  {
    id: "ally-world-1",
    trigger: "talk",
    when: { allegiance: "Ally", worldLost: [1, 1] },
    priority: 6,
    text: "The sky is paler. Do you see? It is not the sky. It is you.",
    choices: [LEAVE],
  },
  {
    id: "ally-world-2",
    trigger: "talk",
    when: { allegiance: "Ally", worldLost: [2, 2] },
    priority: 7,
    text: "So little colour. Soon I will not know this place.",
    choices: [LEAVE],
  },
  { id: "ally-world-3", trigger: "talk", when: { allegiance: "Ally", worldLost: [3, 9] }, priority: 8, text: "Dark.", choices: [LEAVE] },

  // Talking to a Stranger
  {
    id: "stranger-greet",
    trigger: "talk",
    when: { allegiance: "Stranger", worldLost: [0, 1] },
    priority: 5,
    text: "What did you call me? I know no one who carries that sword. Step back.",
    choices: [
      { id: "plead", label: "You taught me to hold it", goto: "stranger-plead" },
      LEAVE,
    ],
  },
  { id: "stranger-plead", trigger: null, text: "Then the man who taught you must be very sad. I am not.", choices: [LEAVE] },
  {
    id: "stranger-dark",
    trigger: "talk",
    when: { allegiance: "Stranger", worldLost: [2, 9] },
    priority: 6,
    text: "Stay away from the lantern.",
    choices: [LEAVE],
  },
  { id: "hostile-talk", trigger: "talk", when: { allegiance: "Hostile" }, priority: 5, text: "No more words.", choices: [LEAVE] },

  // Reactions to a purge
  {
    id: "purge-combat",
    trigger: "purge",
    when: { allegiance: "Ally", burned: "Combat" },
    priority: 5,
    text: "You just burned what took me ten years to teach. From now on, watch the blade yourself.",
  },
  {
    id: "purge-combat-dark",
    trigger: "purge",
    when: { allegiance: "Ally", burned: "Combat", worldLost: [2, 9] },
    priority: 6,
    text: "Another cut gone. Enough.",
  },
  {
    id: "purge-world-1",
    trigger: "purge",
    when: { allegiance: "Ally", burned: "World", worldLost: [0, 1] },
    priority: 5,
    text: "The colour of the sky... You threw away a whole mountain for one more breath.",
  },
  {
    id: "purge-world-2",
    trigger: "purge",
    when: { allegiance: "Ally", burned: "World", worldLost: [2, 2] },
    priority: 6,
    text: "So faint. Are you still there, child?",
  },
  { id: "purge-world-3", trigger: "purge", when: { allegiance: "Ally", burned: "World", worldLost: [3, 9] }, priority: 7, text: "..." },
  {
    id: "purge-stranger",
    trigger: "purge",
    when: { allegiance: "Stranger", burned: "Combat" },
    priority: 5,
    text: "A man who burns himself. How frightening.",
  },

  // Allegiance changes
  {
    id: "turn-stranger-name",
    trigger: "turnStranger",
    when: { burnedCard: "ten-su-phu" },
    priority: 6,
    text: "You... what did you just call me? No. You called me nothing. Who are you?",
  },
  {
    id: "turn-stranger-oath",
    trigger: "turnStranger",
    when: { burnedCard: "loi-the" },
    priority: 6,
    text: "The oath has gone out. So that sword has no reason left to spare me. Stay where you are.",
  },
  { id: "turn-stranger", trigger: "turnStranger", priority: 1, text: "Do I know you?" },
  {
    id: "turn-hostile",
    trigger: "turnHostile",
    when: { worldLost: [0, 1] },
    priority: 2,
    text: "No name, and a sword from my own school. I know your kind. I taught one, once.",
  },
  { id: "turn-hostile-dark", trigger: "turnHostile", when: { worldLost: [2, 9] }, priority: 3, text: "One more eater of names." },
  { id: "engage-boss", trigger: "engage", when: { bossDown: false }, priority: 2, text: "Two demons. I will put you both to rest." },
  { id: "engage-after", trigger: "engage", when: { bossDown: true }, priority: 2, text: "It is dead. Now you." },
  { id: "defeated", trigger: "defeated", text: "The lantern... keep the lantern lit. Whoever you are." },

  // Story beats
  { id: "steal-ally", trigger: "steal", when: { allegiance: "Ally", worldLost: [0, 1] }, priority: 2, text: "You have taken its move. Be careful: other people's memories are heavy." },
  { id: "wave-ally", trigger: "waveClear", when: { allegiance: "Ally", worldLost: [0, 1] }, priority: 2, text: "Quiet now. Something under the gate is reading your name aloud. Do not answer." },
  { id: "wave-dark", trigger: "waveClear", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 3, text: "It is coming." },
  { id: "boss-ally", trigger: "bossIntro", when: { allegiance: "Ally", worldLost: [0, 1] }, priority: 2, text: "Snowstep... no. It no longer answers to that name. End it, child." },
  { id: "boss-stranger", trigger: "bossIntro", when: { allegiance: "Stranger" }, priority: 2, text: "You two look so much alike." },
  { id: "down-ally", trigger: "bossDown", when: { allegiance: "Ally", worldLost: [0, 1] }, priority: 2, text: "Do you hear? The names are flying home. Yours too. Let us go home, child." },
  { id: "down-ally-dark", trigger: "bossDown", when: { allegiance: "Ally", worldLost: [2, 9] }, priority: 3, text: "It is over. Give me your hand. I will lead you home. You do not need to see the way." },
];
