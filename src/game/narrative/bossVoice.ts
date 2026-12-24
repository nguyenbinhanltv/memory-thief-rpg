import type { SkillId } from "../types";

export type BossMoment = "swallow" | "torn" | "burned" | "called" | "dying";

export interface BossFacts {
  /** The skill in the memory he has just taken. */
  skill?: SkillId;
  worldLost?: number;
  /** The master has already fallen. */
  mentorDown?: boolean;
  /** The master answered his name with "both of you". */
  answered?: boolean;
}

/** He was a pupil once, so every memory he eats tastes of something. */
const TASTES: Record<SkillId, string> = {
  nhat_thiem: "Một sáng tuyết... Ta cũng từng có một sáng như thế.",
  nguyet_luan: "Nửa vầng trăng. Nửa kia ta nuốt lâu rồi.",
  ta_duong: "Ấm. Màu này gọi là gì?",
  goi_ten: "Vô Trần. Ta gọi tên này trước ngươi.",
  thich_hon: "Đứa này ta nuốt rồi. Sao còn sót?",
  van_danh: "Trả đây. Của ta.",
  thon_danh: "Trả đây. Của ta.",
};

/** The Name Eater speaks only when a memory goes into him, comes out of him, or burns there. */
export function bossSays(moment: BossMoment, facts: BossFacts = {}): string {
  switch (moment) {
    case "swallow":
      return TASTES[facts.skill ?? "van_danh"];
    case "torn":
      return "Khoan. Ta vừa mới nhớ ra.";
    case "burned":
      return "Nóng... Sư phụ, nóng.";
    case "called":
      return "Sư... phụ?";
    case "dying":
      if (facts.mentorDown) return "Sư phụ đâu?";
      if (facts.answered) return "Người nói... cả hai đứa.";
      if ((facts.worldLost ?? 0) >= 2) return "Trắng quá... Tuyết rơi rồi à?";
      return "Tuyết Hành. À. Hóa ra là tên ta.";
  }
}
