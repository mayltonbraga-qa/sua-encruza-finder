import smallLogo from "@/assets/logo-192.webp.asset.json";
import largeLogo from "@/assets/logo-512.webp.asset.json";

// Responsive, CDN-hosted copies of the supplied Sua Encruza logo.
export function Logo({ size = 48 }: { size?: number }) {
  return (
    <img
      src={size > 96 ? largeLogo.url : smallLogo.url}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      decoding="async"
      draggable={false}
      className="rounded-full select-none"
      style={{ width: size, height: size }}
    />
  );
}
