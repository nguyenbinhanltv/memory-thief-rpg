/**
 * The nameless soldiers were somebody. Each still holds on to one thing, unless it was taken from him:
 * whoever was robbed has nothing left to say.
 */
const WORDS = [
  "Nhà ta có cây hồng. Còn tên ta thì...",
  "Hình như có người đang đợi cơm.",
  "Ngươi còn nhớ mình à? Thích thật.",
  "Ta đi lính thay anh. Anh ta tên gì ấy nhỉ?",
  "Ai từng gọi ta dậy mỗi sáng?",
  "Đừng đọc tên ta. Để ta giữ nó.",
];

export function lastWords(n: number, robbed: boolean): string {
  return robbed ? "..." : WORDS[n % WORDS.length]!;
}
