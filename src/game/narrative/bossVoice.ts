import type { SkillId } from "../types";

export type BossMoment = "swallow" | "torn" | "burned" | "called" | "read" | "cut" | "begs" | "sheds" | "charred" | "calls" | "given" | "dying";

export interface BossFacts {
  /** The skill in the memory he has just taken. */
  skill?: SkillId;
  worldLost?: number;
  /** The master has already fallen. */
  mentorDown?: boolean;
  /** The master answered his name with "both of you". */
  answered?: boolean;
  /** How often he has read his own name, this time included. */
  reading?: number;
  /** How whole the name was that he got, 0..1. */
  kept?: number;
  /** How many memories have been burned by hand to win this fight. */
  fires?: number;
  /** He asked for a name and was cut down for it. */
  refused?: boolean;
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

/** He reads worse every time. */
const READINGS = ["Kẻ... Nuốt... Tên. Phải. Là ta.", "Kẻ Nuốt Tên. Ta vừa đọc rồi, phải không?", "Kẻ Nuốt... Ai đọc hộ ta với.", "Có chữ nào ta không nhận ra."];

/** The Name Eater speaks when a memory goes into him, comes out of him or burns there, and when he has to look up who he is. */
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
    case "read":
      return READINGS[Math.min(facts.reading ?? 1, READINGS.length) - 1]!;
    case "cut":
      return "Ta đang đọc dở...";
    case "begs":
      return "Đừng... Cho ta một cái tên. Một cái thôi.";
    case "calls":
      return "......, ơi.";
    case "charred":
      return (facts.fires ?? 1) >= 3 ? "Còn một thứ nữa thôi. Rồi ngươi đứng vào chỗ ta." : "Phải rồi. Ngày ấy ta cũng làm thế này.";
    case "sheds":
      return "Rụng hết đi. Toàn tên người khác.";
    case "given":
      return (facts.kept ?? 1) >= 1 ? "Vô Trần... Sư phụ. Con về trễ." : "Vô... Vô gì? Thôi. Chừng ấy cũng đủ ấm.";
    case "dying":
      if (facts.refused) return "Ừ. Giữ lấy. Đừng làm như ta.";
      if (facts.mentorDown) return "Sư phụ đâu?";
      if (facts.answered) return "Người nói... cả hai đứa.";
      if ((facts.worldLost ?? 0) >= 2) return "Trắng quá... Tuyết rơi rồi à?";
      return "Tuyết Hành. À. Hóa ra là tên ta.";
  }
}
