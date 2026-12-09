// The Sua Encruza logo (two crossed tridents in a circle). Files live in /public.
export function Logo({ size = 48 }: { size?: number }) {
  return (
    <img
      src={size > 96 ? "/logo-512.png" : "/logo-192.png"}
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
