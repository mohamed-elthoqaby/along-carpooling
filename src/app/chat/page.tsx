"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  MessageCircle,
  Send,
} from "lucide-react";
import { useAppShell } from "@/components/shell/AppShell";
import { useDirection } from "@/components/shell/DirectionContext";
import { routeArrow, translatePlaceName } from "@/lib/i18n";

interface ChatUser {
  id: string;
  name: string;
  kycStatus: string;
}

interface ChatRoomItem {
  id: string;
  rideId: string;
  driverId: string;
  passengerId: string;
  unreadCount: number;
  ride: {
    id: string;
    originName: string;
    destName: string;
    departureTime: string;
    status: string;
  };
  driver: ChatUser;
  passenger: ChatUser;
  messages: Array<{
    id: string;
    body: string;
    isSystem: boolean;
    createdAt: string;
    senderId: string | null;
  }>;
}

interface ChatMessageItem {
  id: string;
  roomId: string;
  senderId: string | null;
  body: string;
  isSystem: boolean;
  readAt: string | null;
  createdAt: string;
  sender: { id: string; name: string } | null;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function ChatWorkspaceInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRoomId = searchParams.get("roomId");
  const initialRideId = searchParams.get("rideId");
  const initialUserId = searchParams.get("userId");

  const { user } = useAppShell();
  const { lang, t } = useDirection();
  const locale = lang === "ar" ? "ar-EG" : "en-US";

  const [rooms, setRooms] = useState<ChatRoomItem[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(
    initialRoomId
  );
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [text, setText] = useState("");
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [viewportStyle, setViewportStyle] = useState<{
    height: number;
    top: number;
  } | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(0);
  const baseViewportHeightRef = useRef<number>(0);

  const loadRooms = useCallback(
    async (allowDesktopAutoSelect = false) => {
      try {
        const res = await fetch("/api/chats", { cache: "no-store" });
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        const list: ChatRoomItem[] = data.rooms ?? [];
        setRooms(list);

        // Only auto-select first room on Desktop (>= 1024px) — NEVER on Mobile
        if (
          allowDesktopAutoSelect &&
          !initialRoomId &&
          list.length > 0 &&
          typeof window !== "undefined" &&
          window.innerWidth >= 1024
        ) {
          setSelectedRoomId((curr) => curr ?? list[0].id);
        }
      } finally {
        setLoadingRooms(false);
      }
    },
    [initialRoomId, router]
  );

  // If navigated with ?rideId=...&userId=..., ensure room exists and open it
  useEffect(() => {
    if (!initialRideId || initialRoomId) return;
    fetch("/api/chats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rideId: initialRideId,
        ...(initialUserId ? { passengerId: initialUserId } : {}),
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.room?.id) {
          setSelectedRoomId(d.room.id);
          if (typeof window !== "undefined") {
            window.history.replaceState(
              null,
              "",
              `/chat?roomId=${encodeURIComponent(d.room.id)}`
            );
          }
          loadRooms(false);
        }
      })
      .catch(() => {});
  }, [initialRideId, initialRoomId, initialUserId, loadRooms]);

  useEffect(() => {
    loadRooms(true);
    const timer = setInterval(() => loadRooms(false), 6000);
    return () => clearInterval(timer);
  }, [loadRooms]);

  const loadMessages = useCallback(
    async (roomId: string, showSpinner = false) => {
      if (showSpinner) setLoadingMessages(true);
      try {
        const res = await fetch(
          `/api/chats/${roomId}/messages?markRead=true`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = await res.json();
        setMessages(data.messages ?? []);
        setRooms((prev) =>
          prev.map((r) => (r.id === roomId ? { ...r, unreadCount: 0 } : r))
        );
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("along:unread-updated"));
        }
      } finally {
        if (showSpinner) setLoadingMessages(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!selectedRoomId) {
      setMessages([]);
      prevMsgCountRef.current = 0;
      return;
    }
    loadMessages(selectedRoomId, true);
    const timer = setInterval(() => loadMessages(selectedRoomId, false), 3000);
    return () => clearInterval(timer);
  }, [selectedRoomId, loadMessages]);

  useEffect(() => {
    if (messages.length > prevMsgCountRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length]);

  // Bind mobile active chat overlay to window.visualViewport so soft keyboard
  // never pushes header/messages off-screen
  useEffect(() => {
    if (typeof window === "undefined" || !selectedRoomId) {
      setViewportStyle(null);
      setKeyboardOpen(false);
      return;
    }

    const isMobile = () => window.innerWidth < 1024;
    if (!isMobile()) {
      setViewportStyle(null);
      setKeyboardOpen(false);
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    baseViewportHeightRef.current =
      window.visualViewport?.height ?? window.innerHeight;

    const updateViewport = () => {
      if (!isMobile()) {
        setViewportStyle(null);
        setKeyboardOpen(false);
        return;
      }
      const vv = window.visualViewport;
      if (!vv) return;
      const height = Math.round(vv.height);
      const top = Math.round(vv.offsetTop);
      setViewportStyle({ height, top });

      if (height > baseViewportHeightRef.current) {
        baseViewportHeightRef.current = height;
      }
      const kbOpen = baseViewportHeightRef.current - height > 120;
      setKeyboardOpen(kbOpen);

      if (kbOpen) {
        window.scrollTo(0, 0);
        requestAnimationFrame(() => {
          messagesEndRef.current?.scrollIntoView({
            behavior: "auto",
            block: "end",
          });
        });
      }
    };

    updateViewport();
    window.visualViewport?.addEventListener("resize", updateViewport);
    window.visualViewport?.addEventListener("scroll", updateViewport);
    window.addEventListener("resize", updateViewport);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.visualViewport?.removeEventListener("resize", updateViewport);
      window.visualViewport?.removeEventListener("scroll", updateViewport);
      window.removeEventListener("resize", updateViewport);
    };
  }, [selectedRoomId]);

  function handleSelectRoom(roomId: string) {
    setSelectedRoomId(roomId);
    setRooms((prev) =>
      prev.map((r) => (r.id === roomId ? { ...r, unreadCount: 0 } : r))
    );
    if (typeof window !== "undefined") {
      window.history.replaceState(
        null,
        "",
        `/chat?roomId=${encodeURIComponent(roomId)}`
      );
    }
    // Explicitly mark read and notify nav badge immediately
    fetch(`/api/chats/${roomId}/read`, { method: "POST" })
      .then(() => {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("along:unread-updated"));
        }
      })
      .catch(() => {});
  }

  function handleBackToList() {
    setSelectedRoomId(null);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/chat");
    }
    loadRooms(false);
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!selectedRoomId || !text.trim() || sending) return;
    const body = text.trim();
    setSending(true);
    try {
      const res = await fetch(`/api/chats/${selectedRoomId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (res.ok) {
        setText("");
        await loadMessages(selectedRoomId, false);
        loadRooms(false);
      }
    } finally {
      setSending(false);
    }
  }

  const activeRoom = rooms.find((r) => r.id === selectedRoomId) ?? null;
  const activeOther = activeRoom
    ? user?.id === activeRoom.driverId
      ? activeRoom.passenger
      : activeRoom.driver
    : null;

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#F8FAFC]">
      {/* =================================================================== */}
      {/* CONVERSATIONS LIST (Full screen on mobile when no room selected;    */}
      {/* fixed-width sidebar on desktop >= 1024px)                           */}
      {/* =================================================================== */}
      <aside
        className={`${
          selectedRoomId ? "hidden lg:flex" : "flex"
        } h-full w-full shrink-0 flex-col border-e border-[#DCE3EE] bg-white lg:w-[360px] xl:w-[380px]`}
      >
        {/* Sticky Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#DCE3EE] px-5 py-4">
          <div>
            <h1 className="text-lg font-extrabold text-[#050412]">
              {lang === "ar" ? "محادثات الرحلات" : "Trip Messages"}
            </h1>
            <p className="text-xs text-[#5E6878]">
              {lang === "ar"
                ? `${rooms.length} محادثة`
                : `${rooms.length} conversation${rooms.length === 1 ? "" : "s"}`}
            </p>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EBF5FF] text-[#1E90FF]">
            <MessageCircle className="h-5 w-5" />
          </div>
        </div>

        {/* Scrollable Rooms List */}
        <div className="no-scrollbar flex-1 overflow-y-auto pb-24 lg:pb-4">
          {loadingRooms ? (
            <div className="p-6 text-center text-xs font-medium text-[#5E6878]">
              {t.liveTrip.loading}
            </div>
          ) : rooms.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 p-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E9EEF5] text-[#5E6878]">
                <MessageCircle className="h-6 w-6" />
              </div>
              <p className="text-sm font-bold text-[#050412]">
                {lang === "ar" ? "لا توجد محادثات بعد" : "No conversations yet"}
              </p>
              <p className="text-xs text-[#5E6878]">
                {lang === "ar"
                  ? "ابدأ محادثة من تفاصيل أي رحلة للتواصل مع السائق أو الركاب."
                  : "Start a chat from any ride or active trip to message your driver or passengers."}
              </p>
            </div>
          ) : (
            rooms.map((room) => {
              const other =
                user?.id === room.driverId ? room.passenger : room.driver;
              const lastMsg = room.messages[0];
              const isSelected = room.id === selectedRoomId;
              const hasUnread = room.unreadCount > 0;

              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => handleSelectRoom(room.id)}
                  className={`flex w-full items-center gap-3 border-b border-[#E9EEF5] px-4 py-3.5 text-start transition ${
                    isSelected
                      ? "bg-[#EBF5FF]"
                      : hasUnread
                      ? "bg-[#EBF5FF]/60 hover:bg-[#EBF5FF]"
                      : "bg-white hover:bg-[#F7F9FC]"
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#050412] text-xs font-extrabold text-white">
                    {getInitials(other.name)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1">
                        <span
                          className={`truncate text-sm text-[#050412] ${
                            hasUnread ? "font-extrabold" : "font-bold"
                          }`}
                        >
                          {other.name}
                        </span>
                        {other.kycStatus === "VERIFIED" && (
                          <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[#1E90FF]" />
                        )}
                      </div>
                      {lastMsg && (
                        <span className="shrink-0 text-[10px] font-semibold text-[#5E6878]">
                          {new Date(lastMsg.createdAt).toLocaleTimeString(
                            locale,
                            { hour: "2-digit", minute: "2-digit" }
                          )}
                        </span>
                      )}
                    </div>

                    <p className="mt-0.5 truncate text-[11px] font-semibold text-[#1E90FF]">
                      {translatePlaceName(room.ride.originName, lang)}{" "}
                      {routeArrow(lang)}{" "}
                      {translatePlaceName(room.ride.destName, lang)}
                    </p>

                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p
                        className={`truncate text-xs ${
                          hasUnread
                            ? "font-bold text-[#050412]"
                            : "text-[#5E6878]"
                        }`}
                      >
                        {lastMsg
                          ? lastMsg.body
                          : lang === "ar"
                          ? "لا توجد رسائل بعد"
                          : "No messages yet"}
                      </p>

                      {hasUnread && (
                        <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#1E90FF] px-1.5 text-[10px] font-extrabold text-white">
                          {room.unreadCount > 9 ? "9+" : room.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* =================================================================== */}
      {/* ACTIVE CHAT THREAD                                                  */}
      {/* Mobile: fixed inset-0 z-50 h-[100dvh] covering bottom dock          */}
      {/* Desktop: flex-1 h-full docked beside sidebar                        */}
      {/* =================================================================== */}
      {selectedRoomId && activeRoom && activeOther ? (
        <section
          style={
            viewportStyle
              ? {
                  height: `${viewportStyle.height}px`,
                  top: `${viewportStyle.top}px`,
                }
              : undefined
          }
          className="fixed inset-x-0 top-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F8FAFC] lg:static lg:z-auto lg:h-full lg:flex-1"
        >
          {/* Sticky Thread Header */}
          <header className="flex shrink-0 items-center gap-3 border-b border-[#DCE3EE] bg-white px-4 py-3 shadow-xs lg:px-6">
            <button
              type="button"
              onClick={handleBackToList}
              aria-label={lang === "ar" ? "العودة للمحادثات" : "Back to chats"}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E9EEF5] text-[#050412] transition hover:bg-[#DCE3EE] lg:hidden"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            </button>

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1E90FF] text-xs font-extrabold text-white">
              {getInitials(activeOther.name)}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <h2 className="truncate text-sm font-extrabold text-[#050412]">
                  {activeOther.name}
                </h2>
                {activeOther.kycStatus === "VERIFIED" && (
                  <BadgeCheck className="h-4 w-4 shrink-0 text-[#1E90FF]" />
                )}
              </div>
              <p className="truncate text-xs text-[#5E6878]">
                {translatePlaceName(activeRoom.ride.originName, lang)}{" "}
                {routeArrow(lang)}{" "}
                {translatePlaceName(activeRoom.ride.destName, lang)}
                {" • "}
                {new Date(activeRoom.ride.departureTime).toLocaleDateString(
                  locale,
                  { month: "short", day: "numeric" }
                )}
              </p>
            </div>
          </header>

          {/* Scrollable Messages Area */}
          <div className="no-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 lg:px-6">
            {loadingMessages && messages.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#5E6878]">
                {t.liveTrip.loading}
              </p>
            ) : messages.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#5E6878]">
                {lang === "ar"
                  ? "ابدأ المحادثة الآن لتنسيق نقطة الالتقاء."
                  : "Send a message to coordinate your pickup spot."}
              </div>
            ) : (
              messages.map((m) => {
                if (m.isSystem || !m.senderId) {
                  return (
                    <div key={m.id} className="flex justify-center">
                      <span className="rounded-full bg-[#E9EEF5] px-3 py-1 text-[11px] font-semibold text-[#5E6878]">
                        {m.body}
                      </span>
                    </div>
                  );
                }

                const isMine = m.senderId === user?.id;
                return (
                  <div
                    key={m.id}
                    className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-xs lg:max-w-[65%] ${
                        isMine
                          ? "rounded-ee-sm bg-[#1E90FF] text-white"
                          : "rounded-es-sm border border-[#DCE3EE] bg-white text-[#050412]"
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words leading-relaxed">
                        {m.body}
                      </p>
                      <p
                        className={`mt-1 text-[10px] ${
                          isMine ? "text-white/80" : "text-[#8E98A8]"
                        }`}
                      >
                        {new Date(m.createdAt).toLocaleTimeString(locale, {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Sticky Bottom Composer */}
          <form
            onSubmit={handleSend}
            className={`flex shrink-0 items-center gap-2 border-t border-[#DCE3EE] bg-white px-4 pt-3 lg:p-4 ${
              keyboardOpen
                ? "pb-2.5"
                : "pb-[max(10px,env(safe-area-inset-bottom))]"
            }`}
          >
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onFocus={() => {
                if (typeof window !== "undefined") {
                  window.scrollTo(0, 0);
                  setTimeout(() => {
                    messagesEndRef.current?.scrollIntoView({
                      behavior: "auto",
                      block: "end",
                    });
                  }, 120);
                }
              }}
              placeholder={
                lang === "ar" ? "اكتب رسالتك هنا..." : "Type a message..."
              }
              className="flex-1 rounded-full border border-[#DCE3EE] bg-[#F7F9FC] px-4 py-2.5 text-base text-[#050412] placeholder:text-[#8E98A8] focus:border-[#1E90FF] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={!text.trim() || sending}
              aria-label={lang === "ar" ? "إرسال" : "Send"}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1E90FF] text-white shadow-sm transition hover:bg-[#1574D6] active:scale-95 disabled:opacity-40"
            >
              <Send className="h-4 w-4 rtl:-scale-x-100" />
            </button>
          </form>
        </section>
      ) : (
        /* Desktop Empty Thread Placeholder (hidden on mobile) */
        <section className="hidden flex-1 flex-col items-center justify-center bg-[#F8FAFC] p-8 text-center lg:flex">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#EBF5FF] text-[#1E90FF]">
            <MessageCircle className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-base font-extrabold text-[#050412]">
            {lang === "ar" ? "اختر محادثة للبدء" : "Select a conversation"}
          </h2>
          <p className="mt-1 max-w-xs text-xs text-[#5E6878]">
            {lang === "ar"
              ? "اختر أي رحلة من القائمة الجانبية لعرض الرسائل والتواصل المباشر."
              : "Pick a trip conversation from the sidebar to coordinate your pickup."}
          </p>
        </section>
      )}
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full w-full items-center justify-center text-sm text-[#5E6878]">
          ...
        </div>
      }
    >
      <ChatWorkspaceInner />
    </Suspense>
  );
}
