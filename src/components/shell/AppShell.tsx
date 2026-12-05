"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarCheck,
  LogIn,
  LogOut,
  MapPin,
  MessageCircle,
  Plus,
  Shield,
  User,
  UserPlus,
} from "lucide-react";
import { AlongLogo } from "@/components/ui/AlongLogo";
import { translateRole } from "@/lib/i18n";
import { useDirection } from "./DirectionContext";

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  role: "PASSENGER" | "DRIVER" | "USER" | "ADMIN";
  kycStatus?: "UNVERIFIED" | "PENDING" | "VERIFIED";
  stats?: {
    averageRating: number | null;
    totalReviews: number;
  };
}

interface ShellContextValue {
  user: ShellUser | null;
  logout: () => Promise<void>;
}

const ShellContext = createContext<ShellContextValue>({
  user: null,
  logout: async () => {},
});

export function useAppShell() {
  return useContext(ShellContext);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, t, toggleDirection } = useDirection();

  const [user, setUser] = useState<ShellUser | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [currentMode, setCurrentMode] = useState<string>("explore");

  const isMapHome = pathname === "/";
  const isFullViewportRoute = isMapHome || pathname.startsWith("/chat");
  const hideMobileDock = pathname === "/login" || pathname === "/register";

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncFromUrl = () => {
      if (window.location.pathname !== "/") {
        setCurrentMode("explore");
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const urlMode = params.get("mode");
      if (urlMode === "rides") setCurrentMode("rides");
      else if (urlMode === "publish") setCurrentMode("publish");
      else if (params.get("driverRideId")) setCurrentMode("driver");
      else if (params.get("bookingId")) setCurrentMode("trip");
      else if (params.get("rideId")) setCurrentMode("ride");
      else setCurrentMode("explore");
    };

    const onModeChange = (ev: Event) => {
      const mode = (ev as CustomEvent<{ mode?: string }>).detail?.mode;
      if (mode) setCurrentMode(mode);
    };

    syncFromUrl();
    window.addEventListener("along:mode-change", onModeChange);
    window.addEventListener("along:workspace-mode", onModeChange);
    window.addEventListener("popstate", syncFromUrl);
    return () => {
      window.removeEventListener("along:mode-change", onModeChange);
      window.removeEventListener("along:workspace-mode", onModeChange);
      window.removeEventListener("popstate", syncFromUrl);
    };
  }, [pathname]);

  useEffect(() => {
    let active = true;
    const loadUser = () => {
      fetch("/api/auth/me")
        .then((res) => (res.ok ? res.json() : { user: null }))
        .then((data) => {
          if (active) setUser(data.user ?? null);
        })
        .catch(() => {
          if (active) setUser(null);
        });
    };
    loadUser();
    window.addEventListener("along:auth-changed", loadUser);
    return () => {
      active = false;
      window.removeEventListener("along:auth-changed", loadUser);
    };
  }, [pathname]);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    let cancelled = false;
    async function fetchUnread() {
      try {
        const res = await fetch("/api/chats/unread-count", {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled) {
          setUnreadCount(Number(data.unreadCount) || 0);
        }
      } catch {
        // Ignore transient network errors
      }
    }

    fetchUnread();
    const timer = setInterval(fetchUnread, 10_000);
    window.addEventListener("along:unread-updated", fetchUnread);
    window.addEventListener("focus", fetchUnread);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("along:unread-updated", fetchUnread);
      window.removeEventListener("focus", fetchUnread);
    };
  }, [user]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    window.dispatchEvent(new Event("along:auth-changed"));
    router.push("/login");
    router.refresh();
  }

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const isRidesActive =
    (pathname === "/" && currentMode === "rides") ||
    isActive("/rides") ||
    isActive("/dashboard");
  const isPublishActive =
    (pathname === "/" && currentMode === "publish") || isActive("/publish");
  const isExploreActive =
    pathname === "/" && currentMode !== "rides" && currentMode !== "publish";

  function handleWorkspaceNav(
    e: React.MouseEvent<HTMLAnchorElement>,
    mode: "explore" | "rides" | "publish"
  ) {
    if (pathname === "/") {
      e.preventDefault();
      setCurrentMode(mode);
      window.dispatchEvent(
        new CustomEvent("along:workspace-mode", { detail: { mode } })
      );
    }
  }

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((p) => p[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "AL";

  return (
    <ShellContext.Provider
      value={{
        user,
        logout: handleLogout,
      }}
    >
      <div className="flex h-[100dvh] w-screen overflow-hidden bg-[#F7F9FC] text-[#050412]">
        {/* DESKTOP (>= 1024px): Slim Start-Edge Icon Sidebar Rail (w-[72px]) */}
        <aside className="hidden h-full w-[72px] shrink-0 flex-col items-center justify-between border-e border-[#DCE3EE] bg-white py-4 lg:flex">
          {/* Top Brand Mark */}
          <Link
            href="/"
            title={`Along — ${t.brand.tagline}`}
            className="transition hover:scale-105"
          >
            <AlongLogo size={40} showWordmark={false} />
          </Link>

          {/* Middle Vertical Icon Stack */}
          <nav
            aria-label="Primary rail navigation"
            className="flex flex-col items-center gap-2.5"
          >
            <Link
              href="/"
              onClick={(e) => handleWorkspaceNav(e, "explore")}
              title={t.nav.explore}
              className={`flex h-11 w-11 items-center justify-center rounded-xl transition ${
                isExploreActive
                  ? "bg-[#EBF5FF] text-[#1E90FF]"
                  : "text-[#5E6878] hover:bg-[#E9EEF5] hover:text-[#050412]"
              }`}
            >
              <MapPin className="h-5 w-5" />
            </Link>

            <Link
              href="/?mode=rides"
              onClick={(e) => handleWorkspaceNav(e, "rides")}
              title={t.nav.yourRides}
              className={`flex h-11 w-11 items-center justify-center rounded-xl transition ${
                isRidesActive
                  ? "bg-[#EBF5FF] text-[#1E90FF]"
                  : "text-[#5E6878] hover:bg-[#E9EEF5] hover:text-[#050412]"
              }`}
            >
              <CalendarCheck className="h-5 w-5" />
            </Link>

            <Link
              href="/?mode=publish"
              onClick={(e) => handleWorkspaceNav(e, "publish")}
              title={t.nav.publish}
              className={`my-1 flex h-12 w-12 items-center justify-center rounded-full bg-[#1E90FF] text-white shadow-[0_6px_20px_rgba(30,144,255,0.3)] transition hover:bg-[#1574D6] active:scale-95 ${
                isPublishActive ? "ring-4 ring-[#1E90FF]/25" : ""
              }`}
            >
              <Plus className="h-6 w-6" strokeWidth={2.5} />
            </Link>

            <Link
              href="/chat"
              title={t.nav.chat}
              className={`relative flex h-11 w-11 items-center justify-center rounded-xl transition ${
                isActive("/chat")
                  ? "bg-[#EBF5FF] text-[#1E90FF]"
                  : "text-[#5E6878] hover:bg-[#E9EEF5] hover:text-[#050412]"
              }`}
            >
              <MessageCircle className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -end-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white shadow-xs">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>

            <Link
              href="/profile"
              title={t.nav.profile}
              className={`flex h-11 w-11 items-center justify-center rounded-xl transition ${
                isActive("/profile")
                  ? "bg-[#EBF5FF] text-[#1E90FF]"
                  : "text-[#5E6878] hover:bg-[#E9EEF5] hover:text-[#050412]"
              }`}
            >
              <User className="h-5 w-5" />
            </Link>

            {user?.role === "ADMIN" && (
              <Link
                href="/admin"
                title={t.nav.admin}
                className={`flex h-11 w-11 items-center justify-center rounded-xl transition ${
                  isActive("/admin")
                    ? "bg-[#EBF5FF] text-[#1E90FF]"
                    : "text-[#5E6878] hover:bg-[#E9EEF5] hover:text-[#050412]"
                }`}
              >
                <Shield className="h-5 w-5" />
              </Link>
            )}
          </nav>

          {/* Bottom Utility Controls: EN/AR Toggle + Auth Buttons or User Avatar */}
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={toggleDirection}
              title={t.nav.switchLangTitle}
              className="flex h-9 w-11 items-center justify-center rounded-lg border border-[#DCE3EE] bg-[#F7F9FC] text-[11px] font-extrabold text-[#050412] hover:border-[#1E90FF] hover:text-[#1E90FF]"
            >
              {t.nav.toggleBadge}
            </button>

            {user ? (
              <>
                <Link
                  href="/profile"
                  title={`${user.name} (${translateRole(user.role, lang)})`}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#050412] text-xs font-bold text-white"
                >
                  {initials}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  title={t.nav.logout}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#5E6878] hover:bg-[#FEE2E2] hover:text-[#DC2626]"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  title={t.nav.signIn}
                  className={`flex flex-col items-center justify-center rounded-xl px-1.5 py-1.5 text-center text-[10px] font-bold transition ${
                    isActive("/login")
                      ? "bg-[#1E90FF] text-white"
                      : "bg-[#EBF5FF] text-[#1E90FF] hover:bg-[#1E90FF] hover:text-white"
                  }`}
                >
                  <LogIn className="h-4 w-4" />
                  <span className="mt-0.5 leading-tight">{t.nav.signIn}</span>
                </Link>
                <Link
                  href="/register"
                  title={t.nav.join}
                  className={`flex flex-col items-center justify-center rounded-xl px-1.5 py-1.5 text-center text-[10px] font-bold transition ${
                    isActive("/register")
                      ? "bg-[#1E90FF] text-white"
                      : "bg-[#050412] text-white hover:opacity-90"
                  }`}
                >
                  <UserPlus className="h-4 w-4" />
                  <span className="mt-0.5 leading-tight">{t.nav.join}</span>
                </Link>
              </>
            )}
          </div>
        </aside>

        {/* MAIN VIEWPORT AREA */}
        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Compact Mobile Header on secondary routes */}
          {!isMapHome && (
            <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#DCE3EE] bg-white px-4 lg:hidden">
              <Link href="/">
                <AlongLogo size={28} showWordmark />
              </Link>
              <div className="flex items-center gap-1.5">
                {!user && (
                  <Link
                    href="/login"
                    className="rounded-lg bg-[#1E90FF] px-2.5 py-1.5 text-xs font-bold text-white"
                  >
                    {t.nav.signIn}
                  </Link>
                )}
                <button
                  type="button"
                  onClick={toggleDirection}
                  className="rounded-lg border border-[#DCE3EE] px-2.5 py-1 text-xs font-bold text-[#050412]"
                >
                  {t.nav.toggleBadge}
                </button>
              </div>
            </header>
          )}

          {isFullViewportRoute ? (
            <main className="relative h-full w-full flex-1 overflow-hidden">
              {children}
            </main>
          ) : (
            <main
              className={`flex-1 overflow-y-auto px-4 pt-6 sm:px-6 lg:px-8 lg:pb-6 ${
                hideMobileDock ? "pb-6" : "pb-24"
              }`}
            >
              <div className="mx-auto w-full max-w-5xl">{children}</div>
            </main>
          )}
        </div>
      </div>

      {/* MOBILE & TABLET (< 1024px): Floating Horizontal Liquid-Glass Pill Dock */}
      {!hideMobileDock && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(12px,env(safe-area-inset-bottom))] lg:hidden">
          <nav
            aria-label={t.nav.explore}
            className="liquid-glass-dock pointer-events-auto flex h-[64px] w-full max-w-[360px] items-center justify-between rounded-full border border-white/70 px-2 ring-1 ring-[#050412]/8"
          >
            {/* 1. Explore / Map */}
            <Link
              href="/"
              onClick={(e) => handleWorkspaceNav(e, "explore")}
              aria-label={t.nav.explore}
              title={t.nav.explore}
              className={`flex items-center justify-center rounded-full px-3.5 py-2 transition-all active:scale-95 ${
                isExploreActive
                  ? "bg-[#1E90FF]/14 text-[#1E90FF] ring-1 ring-[#1E90FF]/20"
                  : "text-[#5E6878] hover:text-[#050412]"
              }`}
            >
              <MapPin className="h-5 w-5" />
            </Link>

            {/* 2. Your Rides */}
            <Link
              href="/?mode=rides"
              onClick={(e) => handleWorkspaceNav(e, "rides")}
              aria-label={t.nav.yourRides}
              title={t.nav.yourRides}
              className={`flex items-center justify-center rounded-full px-3.5 py-2 transition-all active:scale-95 ${
                isRidesActive
                  ? "bg-[#1E90FF]/14 text-[#1E90FF] ring-1 ring-[#1E90FF]/20"
                  : "text-[#5E6878] hover:text-[#050412]"
              }`}
            >
              <CalendarCheck className="h-5 w-5" />
            </Link>

            {/* 3. Publish (+) — Center Circular Brand Action */}
            <Link
              href="/?mode=publish"
              onClick={(e) => handleWorkspaceNav(e, "publish")}
              aria-label={t.nav.publish}
              title={t.nav.publish}
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1E90FF] text-white shadow-[0_6px_16px_rgba(30,144,255,0.38)] transition-all hover:bg-[#1574D6] active:scale-95 ${
                isPublishActive ? "ring-4 ring-[#1E90FF]/25" : ""
              }`}
            >
              <Plus className="h-6 w-6" strokeWidth={2.5} />
            </Link>

            {/* 4. Chat */}
            <Link
              href="/chat"
              aria-label={t.nav.chat}
              title={t.nav.chat}
              className={`relative flex items-center justify-center rounded-full px-3.5 py-2 transition-all active:scale-95 ${
                isActive("/chat")
                  ? "bg-[#1E90FF]/14 text-[#1E90FF] ring-1 ring-[#1E90FF]/20"
                  : "text-[#5E6878] hover:text-[#050412]"
              }`}
            >
              <MessageCircle className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute top-0.5 end-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white shadow-xs">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>

            {/* 5. Profile (routes guests cleanly to /login) */}
            <Link
              href={user ? "/profile" : "/login"}
              aria-label={t.nav.profile}
              title={t.nav.profile}
              className={`flex items-center justify-center rounded-full px-3.5 py-2 transition-all active:scale-95 ${
                isActive("/profile")
                  ? "bg-[#1E90FF]/14 text-[#1E90FF] ring-1 ring-[#1E90FF]/20"
                  : "text-[#5E6878] hover:text-[#050412]"
              }`}
            >
              <User className="h-5 w-5" />
            </Link>
          </nav>
        </div>
      )}
    </ShellContext.Provider>
  );
}
