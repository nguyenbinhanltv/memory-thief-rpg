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

/** The same six, once they are carried down the mountain by somebody who never lived them. */
const CARRIED = [
  "Ngươi nhớ nhà mình có một cây hồng. Mà ngươi được nhặt về từ bãi tha ma.",
  "Chiều nào ngươi cũng thấy phải về, vì có người đợi cơm. Không ai đợi cả.",
  "Có lúc ngươi thấy ghen với chính mình, như một người đứng ngoài nhìn vào.",
  "Ngươi nhớ mình có một người anh, và đã đi lính thay anh. Chuyện ấy chưa từng xảy ra với ngươi.",
  "Sáng nào ngươi cũng đợi một giọng gọi dậy. Đó không phải giọng của người cầm đèn.",
  "Trên đầu lưỡi ngươi có một cái tên. Không phải của ngươi, cũng không phải của ai ngươi quen.",
];

export function carriedWords(n: number): string {
  return CARRIED[n % CARRIED.length]!;
}

export function lastWords(n: number, robbed: boolean): string {
  return robbed ? "..." : WORDS[n % WORDS.length]!;
}
