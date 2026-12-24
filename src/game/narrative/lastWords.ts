/** The nameless soldiers were somebody. Each still holds on to one thing. */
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

/** The other half of each sentence. Only somebody who got his memory back can finish it. */
const WHOLE = [
  "Cây hồng... trước sân, bên giếng. Ta về đây.",
  "Cơm nguội mất rồi. Ta phải về thôi.",
  "À, thì ra nhớ là thế này. Cảm ơn ngươi.",
  "Thạch. Anh ta tên Thạch.",
  "Mẹ ta. Sáng nào mẹ cũng phải gọi hai lần.",
  "Ngươi trả à? Chưa ai trả lại bao giờ.",
];

export function lastWords(n: number): string {
  return WORDS[n % WORDS.length]!;
}

export function wholeWords(n: number): string {
  return WHOLE[n % WHOLE.length]!;
}
