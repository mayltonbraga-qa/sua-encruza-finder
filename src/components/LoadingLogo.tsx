import { useEffect, useState } from "react";

/**
 * "Loading" animation: the logo animation, looping and silent (like a GIF, but a small video:
 * ~200 KB instead of several MB). The still logo is shown first and whenever the video can't
 * play (slow network, unsupported browser, or the user asked the phone for less motion).
 */
export function LoadingLogo({ size = 144, label = "Carregando" }: { size?: number; label?: string }) {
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

  const showVideo = !reduceMotion && !failed;

  return (
    <div
      role="status"
      aria-label={label}
      className="relative inline-block rounded-full overflow-hidden"
      style={{ width: size, height: size }}
    >
      <img
        src="/logo-512.png"
        alt=""
        width={size}
        height={size}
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
          preload="auto"
          disablePictureInPicture
          onPlaying={() => setPlaying(true)}
          onError={() => setFailed(true)}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${playing ? "opacity-100" : "opacity-0"}`}
        >
          <source src="/loading.webm" type="video/webm" />
          <source src="/loading.mp4" type="video/mp4" />
        </video>
      )}
    </div>
  );
}
