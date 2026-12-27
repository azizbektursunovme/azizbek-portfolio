let held = 0;

/**
 * Keeps the page behind from scrolling for as long as somebody needs that: the
 * menu, an opened card, the flight. They may begin and end in any order; the
 * page moves again when the last of them has let go. Returns the letting go.
 */
export function holdPage(): () => void {
  if (!held++) document.documentElement.style.overflow = "hidden";
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (!--held) document.documentElement.style.overflow = "";
  };
}
