import { useEffect, useState } from "react";
import logo from "@/assets/logo-512.webp.asset.json";
import animation from "@/assets/loading-logo.mp4.asset.json";

/**
 * "Loading" animation: the logo animation, looping and silent (like a GIF, but a small video:
 * ~68 KB instead of several MB). The still logo is shown first and whenever the video can't
 * play (slow network, unsupported browser, or the user asked the phone for less motion).
 */
export function LoadingLogo({ size = 144, label = "Carregando", priority = false }: { size?: number; label?: string; priority?: boolean }) {
  const [reduceMotion, setReduceMotion] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    setReduceMotion(mq.matches);
    const fn = (e: MediaQueryListEvent) => setReduceMotion(e.matches);
    mq.addEventListener?.("change", fn);
    return () => mq.removeEventListener?.("change", fn);
  }, []);

  const [saveData, setSaveData] = useState(true);
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    setSaveData(connection?.saveData === true || connection?.effectiveType === "2g" || connection?.effectiveType === "slow-2g");
  }, []);
  const showVideo = !reduceMotion && !saveData && !failed;

  return (
    <div
      role="status"
      aria-label={label}
      className="relative inline-block rounded-full overflow-hidden"
      style={{ width: size, height: size }}
    >
      <img
        src={logo.url}
        alt=""
        width={size}
        height={size}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        draggable={false}
        className="absolute inset-0 h-full w-full select-none"
      />
      {showVideo && (
        <video
          aria-hidden="true"
          autoPlay
          loop
          muted
          playsInline
          preload="none"
          disablePictureInPicture
          onPlaying={() => setPlaying(true)}
          onError={() => setFailed(true)}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${playing ? "opacity-100" : "opacity-0"}`}
        >
          <source src={animation.url} type="video/mp4" />
        </video>
      )}
    </div>
  );
}
