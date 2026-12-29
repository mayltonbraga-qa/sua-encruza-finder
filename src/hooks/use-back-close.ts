import { useEffect, useRef } from "react";

// While a sheet is open the history has one extra entry, so "voltar" (the button or the gesture on
// a phone) closes the sheet instead of leaving the screen.

const isSheetEntry = () => !!(window.history.state as { sheet?: boolean } | null)?.sheet;
let leaving: ReturnType<typeof setTimeout> | null = null;

/** "Voltar" calls onClose for as long as the component is on screen. */
export function useBackClose(onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    if (leaving) clearTimeout(leaving);
    leaving = null;
    if (!isSheetEntry()) {
      // Straight from the prototype: the router listens to window.history.pushState, and this is not a new page.
      History.prototype.pushState.call(window.history, { ...window.history.state, sheet: true }, "");
    }
    const onPop = () => { if (!isSheetEntry()) close.current(); };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      // Closed another way: take the extra entry out. Later, because React may mount this again at once,
      // and because a new page may be the reason for closing.
      leaving = setTimeout(() => {
        leaving = null;
        if (isSheetEntry()) window.history.back();
      }, 0);
    };
  }, []);
}

/** Leaving for another page from a sheet: that page takes the place of the extra entry. */
export const onSheetEntry = () => typeof window !== "undefined" && isSheetEntry();
