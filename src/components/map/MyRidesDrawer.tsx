"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  CarFront,
  Clock,
  Navigation,
  Plus,
} from "lucide-react";
import { useDirection } from "@/components/shell/DirectionContext";
import {
  formatCurrency,
  routeArrow,
  translateBookingStatus,
  translatePlaceName,
  translateRideStatus,
  translateStandbyStatus,
} from "@/lib/i18n";

interface BookingRow {
  id: string;
  seatsRequested: number;
  totalFare: number;
  status: string;
  ride: {
    id: string;
    originName: string;
    destName: string;
    departureTime: string;
    status: string;
    driver: { name: string };
  };
}

interface PublishedRow {
  id: string;
  originName: string;
  destName: string;
  departureTime: string;
  availableSeats: number;
  totalSeats: number;
  price: number;
  status: string;
  bookings: Array<{ id: string; status: string }>;
}

interface StandbyRow {
  id: string;
  status: string;
  ride: {
    id: string;
    originName: string;
    destName: string;
    departureTime: string;
    price: number;
  };
}

interface MyRidesDrawerProps {
  onClose: () => void;
  onOpenTrip: (bookingId: string) => void;
  onOpenDriver: (rideId: string) => void;
  onOpenRide: (rideId: string) => void;
  onOpenPublish: () => void;
}

export function MyRidesDrawer({
  onClose,
  onOpenTrip,
  onOpenDriver,
  onOpenRide,
  onOpenPublish,
}: MyRidesDrawerProps) {
  const router = useRouter();
  const { lang, t } = useDirection();
  const locale = lang === "ar" ? "ar-EG" : "en-US";

  const [tab, setTab] = useState<"booked" | "published" | "standby" | "past">(
    "booked"
  );
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [published, setPublished] = useState<PublishedRow[]>([]);
  const [standby, setStandby] = useState<StandbyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, rRes] = await Promise.all([
        fetch("/api/bookings/my-bookings", { cache: "no-store" }),
        fetch("/api/rides/my-rides", { cache: "no-store" }),
      ]);
      if (bRes.status === 401) {
        router.push("/login");
        return;
      }
      if (bRes.ok) {
        const bData = await bRes.json();
        setBookings(bData.bookings ?? []);
        setStandby(bData.standbyRequests ?? []);
      }
      if (rRes.ok) {
        const rData = await rRes.json();
        setPublished(rData.rides ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCancelBookingFromList(bookingId: string) {
    setCancellingId(bookingId);
    try {
      const res = await fetch(`/api/bookings/${bookingId}/cancel`, {
        method: "POST",
      });
      if (res.ok) {
        setConfirmCancelId(null);
        await loadAll();
      }
    } finally {
      setCancellingId(null);
    }
  }

  const activeBookings = bookings.filter(
    (b) =>
      b.ride.status === "OPEN" &&
      ["PENDING", "COUNTER_OFFERED", "CONFIRMED"].includes(b.status)
  );
  const activePublished = published.filter((r) => r.status === "OPEN");
  const pastBookings = bookings.filter(
    (b) =>
      b.ride.status !== "OPEN" ||
      ["CANCELLED", "REJECTED"].includes(b.status)
  );
  const pastPublished = published.filter((r) => r.status !== "OPEN");

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#DCE3EE] px-4 py-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-full bg-[#E9EEF5] px-3 py-1.5 text-xs font-bold text-[#050412] transition hover:bg-[#DCE3EE]"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t.rideDetail.backToRides}
        </button>
        <span className="text-sm font-extrabold text-[#050412]">
          {t.nav.yourRides}
        </span>
      </div>

      {/* Tabs */}
      <div className="border-b border-[#DCE3EE] px-3 py-2">
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#E9EEF5] p-1 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setTab("booked")}
            className={`rounded-lg py-1.5 transition ${
              tab === "booked" ? "bg-white text-[#050412] shadow-sm" : "text-[#5E6878]"
            }`}
          >
            {lang === "ar" ? "حجوزاتي" : "Booked"} ({activeBookings.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("published")}
            className={`rounded-lg py-1.5 transition ${
              tab === "published" ? "bg-white text-[#050412] shadow-sm" : "text-[#5E6878]"
            }`}
          >
            {lang === "ar" ? "رحلاتي" : "Driver"} ({activePublished.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("standby")}
            className={`rounded-lg py-1.5 transition ${
              tab === "standby" ? "bg-white text-[#050412] shadow-sm" : "text-[#5E6878]"
            }`}
          >
            {lang === "ar" ? "انتظار" : "Standby"} ({standby.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("past")}
            className={`rounded-lg py-1.5 transition ${
              tab === "past" ? "bg-white text-[#050412] shadow-sm" : "text-[#5E6878]"
            }`}
          >
            {lang === "ar" ? "سابقة" : "Past"}
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="no-scrollbar flex-1 space-y-3 overflow-y-auto p-4 pb-24 lg:pb-6">
        {loading ? (
          <p className="py-8 text-center text-xs text-[#5E6878]">
            {t.liveTrip.loading}
          </p>
        ) : tab === "booked" ? (
          activeBookings.length === 0 ? (
            <div className="rounded-[14px] border border-[#DCE3EE] p-6 text-center text-xs text-[#5E6878]">
              {lang === "ar"
                ? "لا توجد حجوزات نشطة حالياً."
                : "No active booked trips yet."}
            </div>
          ) : (
            activeBookings.map((b) => (
              <div
                key={b.id}
                className="w-full space-y-2 rounded-[14px] border border-[#DCE3EE] bg-white p-3.5 transition hover:border-[#1E90FF]"
              >
                <button
                  type="button"
                  onClick={() => onOpenTrip(b.id)}
                  className="w-full space-y-1.5 text-start"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF5FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#1E90FF]">
                      <Navigation className="h-3 w-3" />
                      {translateBookingStatus(b.status, lang)}
                    </span>
                    <span className="text-xs font-extrabold text-[#1E90FF]">
                      {formatCurrency(b.totalFare, lang)}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-[#050412]">
                    {translatePlaceName(b.ride.originName, lang)}{" "}
                    {routeArrow(lang)}{" "}
                    {translatePlaceName(b.ride.destName, lang)}
                  </p>
                  <p className="flex items-center gap-1 text-[11px] text-[#5E6878]">
                    <Clock className="h-3 w-3" />
                    {new Date(b.ride.departureTime).toLocaleString(locale, {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    • {b.ride.driver.name}
                  </p>
                </button>

                {confirmCancelId !== b.id ? (
                  <button
                    type="button"
                    onClick={() => setConfirmCancelId(b.id)}
                    className="w-full rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] py-1.5 text-[11px] font-bold text-[#DC2626] hover:bg-[#FEE2E2]"
                  >
                    {lang === "ar" ? "إلغاء الحجز" : "Cancel Booking"}
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 rounded-[10px] bg-[#FEF2F2] p-1.5">
                    <button
                      type="button"
                      disabled={cancellingId === b.id}
                      onClick={() => handleCancelBookingFromList(b.id)}
                      className="flex-1 rounded-[8px] bg-[#DC2626] py-1 text-[11px] font-bold text-white disabled:opacity-50"
                    >
                      {lang === "ar" ? "تأكيد الإلغاء" : "Confirm Cancel"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmCancelId(null)}
                      className="flex-1 rounded-[8px] bg-white py-1 text-[11px] font-bold text-[#050412] ring-1 ring-[#DCE3EE]"
                    >
                      {lang === "ar" ? "تراجع" : "Back"}
                    </button>
                  </div>
                )}
              </div>
            ))
          )
        ) : tab === "published" ? (
          activePublished.length === 0 ? (
            <div className="space-y-3 rounded-[14px] border border-[#DCE3EE] p-6 text-center">
              <p className="text-xs text-[#5E6878]">
                {lang === "ar"
                  ? "لم تنشر أي رحلة نشطة بعد."
                  : "No active published rides yet."}
              </p>
              <button
                type="button"
                onClick={onOpenPublish}
                className="along-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.nav.publish}
              </button>
            </div>
          ) : (
            activePublished.map((r) => {
              const pendingCount = r.bookings.filter(
                (b) => b.status === "PENDING" || b.status === "COUNTER_OFFERED"
              ).length;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onOpenDriver(r.id)}
                  className="w-full space-y-1.5 rounded-[14px] border border-[#DCE3EE] bg-white p-3.5 text-start transition hover:border-[#1E90FF]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#050412] px-2.5 py-0.5 text-[10px] font-bold text-white">
                      <CarFront className="h-3 w-3 text-[#8DCCFF]" />
                      {t.driverLive.modeBadge}
                    </span>
                    <span className="text-xs font-extrabold text-[#1E90FF]">
                      {formatCurrency(r.price, lang)}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-[#050412]">
                    {translatePlaceName(r.originName, lang)} {routeArrow(lang)}{" "}
                    {translatePlaceName(r.destName, lang)}
                  </p>
                  <p className="text-[11px] text-[#5E6878]">
                    {t.rideCard.seatsLeft(r.availableSeats)}
                    {pendingCount > 0 && (
                      <span className="ms-2 rounded-full bg-[#FEF3C7] px-2 py-0.5 font-bold text-[#92400E]">
                        {pendingCount}{" "}
                        {lang === "ar" ? "طلبات جديدة" : "pending offers"}
                      </span>
                    )}
                  </p>
                </button>
              );
            })
          )
        ) : tab === "standby" ? (
          standby.length === 0 ? (
            <div className="rounded-[14px] border border-[#DCE3EE] p-6 text-center text-xs text-[#5E6878]">
              {lang === "ar"
                ? "لا توجد طلبات قائمة انتظار."
                : "No standby requests."}
            </div>
          ) : (
            standby.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onOpenRide(s.ride.id)}
                className="w-full space-y-1 rounded-[14px] border border-[#DCE3EE] bg-white p-3.5 text-start transition hover:border-[#1E90FF]"
              >
                <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
                  {translateStandbyStatus(s.status, lang)}
                </span>
                <p className="text-sm font-bold text-[#050412]">
                  {translatePlaceName(s.ride.originName, lang)}{" "}
                  {routeArrow(lang)}{" "}
                  {translatePlaceName(s.ride.destName, lang)}
                </p>
              </button>
            ))
          )
        ) : (
          <div className="space-y-2.5">
            {pastBookings.length === 0 && pastPublished.length === 0 ? (
              <div className="rounded-[14px] border border-[#DCE3EE] p-6 text-center text-xs text-[#5E6878]">
                {lang === "ar" ? "لا توجد رحلات سابقة." : "No past rides yet."}
              </div>
            ) : (
              <>
                {pastBookings.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onOpenTrip(b.id)}
                    className="w-full space-y-1 rounded-[14px] border border-[#DCE3EE] bg-[#F8FAFC] p-3 text-start"
                  >
                    <span className="text-[10px] font-bold text-[#5E6878]">
                      {translateBookingStatus(b.status, lang)}
                    </span>
                    <p className="text-xs font-bold text-[#050412]">
                      {translatePlaceName(b.ride.originName, lang)}{" "}
                      {routeArrow(lang)}{" "}
                      {translatePlaceName(b.ride.destName, lang)}
                    </p>
                  </button>
                ))}
                {pastPublished.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onOpenDriver(r.id)}
                    className="w-full space-y-1 rounded-[14px] border border-[#DCE3EE] bg-[#F8FAFC] p-3 text-start"
                  >
                    <span className="text-[10px] font-bold text-[#5E6878]">
                      {translateRideStatus(r.status, lang)}
                    </span>
                    <p className="text-xs font-bold text-[#050412]">
                      {translatePlaceName(r.originName, lang)} {routeArrow(lang)}{" "}
                      {translatePlaceName(r.destName, lang)}
                    </p>
                  </button>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
