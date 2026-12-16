import type { ReactNode } from "react";
import { BottomNav } from "./BottomNav";
import { APP_VERSION, APP_VERSION_LABEL } from "@/lib/version";

export function AppShell({ children, hideNav = false }: { children: ReactNode; hideNav?: boolean }) {
  return (
    <div className="relative min-h-[100dvh] mx-auto max-w-md bg-background text-foreground sm:border-x sm:border-border sm:shadow-altar">
      <div className={hideNav ? "" : "pb-[78px]"}>
        {children}
        {/* version stamp: font size 6, at the end of every screen */}
        <div
          id="app-version"
          data-version={APP_VERSION}
          aria-hidden="true"
          className="text-center text-muted-foreground/70 select-none pointer-events-none"
          style={{ fontSize: "6px", lineHeight: 1.3, padding: "4px 0 2px" }}
        >
          {APP_VERSION_LABEL}
        </div>
      </div>
      {!hideNav && <BottomNav />}
    </div>
  );
}

export function ScreenHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border">
      <div className="flex items-center justify-between px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-3">
        <div>
          <h1 className="font-display text-2xl text-gold leading-tight">{title}</h1>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
        {right}
      </div>
      <div className="divider-gold" />
    </header>
  );
}
