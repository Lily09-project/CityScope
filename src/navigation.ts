// Returns to the place where each visited page was left. The browser cannot do this
// alone, because a page is still being filled in when its address changes.
const store = "CityScope-scroll";
const read = (): Record<string, number> => {
  try {
    return JSON.parse(sessionStorage.getItem(store) || "{}");
  } catch {
    return {};
  }
};
const spots = read();
let here = "",
  settling = 0;

function settle(y: number) {
  const id = ++settling,
    end = performance.now() + 5000;
  let since = 0,
    height = 0;
  const step = (now: number) => {
    if (id !== settling) return;
    const tall = document.documentElement.scrollHeight;
    if (Math.abs(scrollY - y) > 1 || tall !== height) {
      height = tall;
      since = now;
      scrollTo({ top: y, behavior: "instant" });
    }
    // Late content can still move things, so hold on until the page is quiet.
    if (now - since > 500 || now > end) settling = 0;
    else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function arrive() {
  const known = history.state?.spot as string | undefined;
  here = known ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
  if (!known) history.replaceState({ ...history.state, spot: here }, "");
  const y = known ? (spots[known] ?? 0) : 0;
  scrollTo({ top: 0, behavior: "instant" });
  if (y) settle(y);
  else settling = 0;
}
export function rememberScroll() {
  history.scrollRestoration = "manual";
  arrive();
  addEventListener("popstate", arrive);
  addEventListener(
    "scroll",
    () => {
      if (!settling) spots[here] = Math.round(scrollY);
    },
    { passive: true },
  );
  // Whoever starts reading or scrolling takes over.
  for (const type of ["wheel", "touchstart", "pointerdown", "keydown"])
    addEventListener(type, () => (settling = 0), { passive: true });
  addEventListener("pagehide", () => {
    try {
      const recent = Object.entries(spots).slice(-50);
      sessionStorage.setItem(store, JSON.stringify(Object.fromEntries(recent)));
    } catch {
      // Private browsing can block storage.
    }
  });
}
