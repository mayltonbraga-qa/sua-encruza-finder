import { useEffect, useState } from "react";
import { isIosDevice } from "./pwa-utils";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// The browser fires `beforeinstallprompt` once, early. We keep it at module level so the
// install button can use it later, even if the user opens Perfil long after the page loaded.
let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
let started = false;
const subscribers = new Set<() => void>();
const notify = () => subscribers.forEach((fn) => fn());

function isStandalone(): boolean {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  // The Lovable editor shows the app inside an iframe: never register there.
  if (window.self !== window.top) return;
  // Only in the published build (not in `npm run dev`).
  if (!import.meta.env.PROD) return;
  const register = () => navigator.serviceWorker.register("/sw.js").catch(() => {});
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

/** Call once, on the client, after the app mounted. Safe to call again. */
export function initPwa() {
  if (started || typeof window === "undefined") return;
  started = true;
  installed = isStandalone();
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
    notify();
  });
  registerServiceWorker();
}

export function useInstall() {
  const [, force] = useState(0);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    initPwa();
    setIos(isIosDevice(navigator.userAgent, navigator.maxTouchPoints));
    const fn = () => force((n) => n + 1);
    subscribers.add(fn);
    fn(); // pick up state captured before this component mounted
    return () => {
      subscribers.delete(fn);
    };
  }, []);

  const install = async () => {
    if (!deferred) return;
    const ev = deferred;
    deferred = null;
    notify();
    await ev.prompt();
    await ev.userChoice.catch(() => {});
  };

  return { installed, canPrompt: deferred !== null, ios, install };
}
