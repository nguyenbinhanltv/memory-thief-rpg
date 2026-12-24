/** The site that shows the game inside a frame. The server lets no other site do it. */
const SITE = "https://alandev.io.vn";

export const framed = window.parent !== window;

/** Ask the page around the game to close it. */
export function leaveFrame(): void {
  window.parent.postMessage("leave-game", SITE);
}
