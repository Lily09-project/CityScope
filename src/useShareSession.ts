import { useEffect, useState } from "react";
import type { Share } from "./share.ts";

// Only explicit shares or leaving an unresolved review reset private inputs.
export function useShareSession(readShare: () => Share | null) {
  const [session, setSession] = useState(() => ({
    share: readShare(),
    key: 0,
  }));
  useEffect(() => {
    const change = () => {
      const share = readShare();
      if (share || document.querySelector(".review"))
        setSession((prev) => ({ key: prev.key + 1, share }));
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, [readShare]);
  return session;
}
