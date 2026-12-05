"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  CarFront,
  CheckCircle2,
  Clock,
  MessageCircle,
  Navigation,
  Phone,
  Star,
  XCircle,
} from "lucide-react";
import { useDirection } from "@/components/shell/DirectionContext";
import {
  routeArrow,
  translateApiError,
  translateBookingStatus,
  translatePickupStage,
  translatePlaceName,
  translateReviewTag,
} from "@/lib/i18n";

export interface LiveBookingData {
  id: string;
  rideId: string;
  passengerId: string;
  seatsRequested: number;
  luggageSize: string;
  totalFare: number;
  offeredPrice: number | null;
  counterOfferPrice: number | null;
  agreedPrice: number | null;
  pickupName: string | null;
  pickupLat: number | null;
  pickupLng: number | null;
  pickupStage:
    | "WAITING"
    | "EN_ROUTE"
    | "ARRIVED"
    | "PASSENGER_COMING"
    | "BOARDED"
    | "COMPLETED";
  arrivedAt: string | null;
  passengerComingAt: string | null;
  paymentStatus: string;
  status: string;
  createdAt: string;
  hasReviewed: boolean;
  ride: {
    id: string;
    originName: string;
    originLat: number;
    originLng: number;
    destName: string;
    destLat: number;
    destLng: number;
    departureTime: string;
    price: number;
    totalSeats: number;
    availableSeats: number;
    status: string;
    liveLocationSharingEnabled: boolean;
    driverLat: number | null;
    driverLng: number | null;
    driverHeading: number | null;
    driverLocationUpdatedAt: string | null;
    vehicle: {
      make: string;
      model: string;
      color: string;
      plateNumber: string;
    } | null;
    driver: {
      id: string;
      name: string;
      phone: string;
      kycStatus: string;
      averageRating: number | null;
    };
  };
}

const REVIEW_TAGS = ["Punctual", "Clean Car", "Safe Driver", "Friendly"];

interface ActiveTripDrawerProps {
  bookingId: string;
  onClose: () => void;
  onResetToExplore: () => void;
  onLiveUpdate?: (booking: LiveBookingData | null) => void;
}

export function ActiveTripDrawer({
  bookingId,
  onClose,
  onResetToExplore,
  onLiveUpdate,
}: ActiveTripDrawerProps) {
  const { lang, t } = useDirection();

  const [booking, setBooking] = useState<LiveBookingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const [reofferInput, setReofferInput] = useState("");
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>(["Punctual"]);
  const [comment, setComment] = useState("");
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [reviewErr, setReviewErr] = useState("");

  const loadLive = useCallback(async () => {
    try {
      const res = await fetch(`/api/bookings/${bookingId}/live`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(translateApiError(data.error || "Failed to load trip", lang));
        onLiveUpdate?.(null);
        return;
      }
      setBooking(data.booking);
      onLiveUpdate?.(data.booking);
      setError("");
    } catch {
      setError(t.rideDetail.networkErr);
    } finally {
      setLoading(false);
    }
  }, [bookingId, lang, onLiveUpdate, t.rideDetail.networkErr]);

  useEffect(() => {
    loadLive();
    const timer = setInterval(loadLive, 3000);
    return () => clearInterval(timer);
  }, [loadLive]);

  async function handleCancelBooking() {
    if (!booking) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/bookings/${booking.id}/cancel`, {
        method: "POST",
      });
      if (!res.ok) {
        const d = await res.json();
        setError(translateApiError(d.error || "Cancel failed", lang));
      } else {
        setConfirmCancel(false);
        onResetToExplore();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCounterAction(
    action: "ACCEPT" | "DECLINE" | "REOFFER"
  ) {
    if (!booking) return;
    setBusy(true);
    setError("");
    try {
      const revisedOfferedPrice =
        action === "REOFFER" ? Number(reofferInput) : undefined;
      const res = await fetch(
        `/api/bookings/${booking.id}/counter-response`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            ...(revisedOfferedPrice ? { revisedOfferedPrice } : {}),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(translateApiError(data.error || "Action failed", lang));
        return;
      }
      if (action === "REOFFER") setReofferInput("");
      await loadLive();
    } finally {
      setBusy(false);
    }
  }

  async function handleImComing() {
    if (!booking) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/bookings/${booking.id}/pickup-stage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: "PASSENGER_COMING" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(translateApiError(data.error || "Update failed", lang));
        return;
      }
      await loadLive();
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitReview(e: FormEvent) {
    e.preventDefault();
    if (!booking) return;
    setBusy(true);
    setReviewErr("");
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rideId: booking.ride.id,
          rating,
          tags: selectedTags,
          comment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReviewErr(translateApiError(data.error || "Review failed", lang));
        return;
      }
      setReviewSubmitted(true);
      await loadLive();
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-sm font-medium text-[#5E6878]">
        {t.liveTrip.loading}
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm font-semibold text-[#DC2626]">
          {error || (lang === "ar" ? "الرحلة غير موجودة" : "Trip not found")}
        </p>
        <button
          type="button"
          onClick={onResetToExplore}
          className="along-btn-primary px-5 py-2.5 text-sm"
        >
          {t.rideDetail.backToRides}
        </button>
      </div>
    );
  }

  const isTripCompleted =
    booking.ride.status === "COMPLETED" || booking.pickupStage === "COMPLETED";
  const isRideCancelledByDriver = booking.ride.status === "CANCELLED";
  const isTerminal =
    booking.status === "CANCELLED" ||
    booking.status === "REJECTED" ||
    isRideCancelledByDriver;
  const agreedSeatPrice =
    booking.agreedPrice ?? booking.offeredPrice ?? booking.ride.price;

  const statusPillText =
    booking.status === "CONFIRMED" && booking.pickupStage === "ARRIVED"
      ? lang === "ar"
        ? "السائق وصل!"
        : "Driver Arrived!"
      : translateBookingStatus(booking.status, lang);

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Header inside Drawer */}
      <div className="flex items-center justify-between gap-2 border-b border-[#DCE3EE] px-4 py-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-full bg-[#E9EEF5] px-3 py-1.5 text-xs font-bold text-[#050412] transition hover:bg-[#DCE3EE]"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t.rideDetail.backToRides}
        </button>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
            booking.status === "CONFIRMED" && booking.pickupStage === "ARRIVED"
              ? "bg-[#DCFCE7] text-[#166534]"
              : booking.status === "COUNTER_OFFERED"
              ? "bg-[#FEF3C7] text-[#92400E]"
              : isTerminal
              ? "bg-[#FEE2E2] text-[#DC2626]"
              : "bg-[#EBF5FF] text-[#1E90FF]"
          }`}
        >
          {!isTerminal && !isTripCompleted && (
            <span className="h-2 w-2 animate-pulse rounded-full bg-current" />
          )}
          {statusPillText}
        </span>
      </div>

      {/* Scrollable Body (pb-24 guarantees zero overlap with mobile glass dock) */}
      <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto p-4 pb-24 lg:pb-4">
        {/* Compact Route & Fare Summary */}
        <div className="rounded-[14px] border border-[#DCE3EE] bg-[#F8FAFC] p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-[#050412]">
                {translatePlaceName(booking.ride.originName, lang)}{" "}
                {routeArrow(lang)}{" "}
                {translatePlaceName(booking.ride.destName, lang)}
              </h2>
              <p className="mt-1 flex items-center gap-1 text-[11px] text-[#5E6878]">
                <Clock className="h-3 w-3" />
                {new Date(booking.ride.departureTime).toLocaleString(
                  lang === "ar" ? "ar-EG" : "en-US",
                  {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  }
                )}
                {" • "}
                {booking.seatsRequested} {lang === "ar" ? "مقعد" : "seat"}
              </p>
            </div>
            <div className="text-end">
              <p className="text-base font-extrabold text-[#1E90FF]">
                {booking.status === "CONFIRMED"
                  ? booking.totalFare
                  : agreedSeatPrice * booking.seatsRequested}{" "}
                {t.rideCard.perSeat}
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-[12px] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]">
            {error}
          </div>
        )}

        {/* STATE 1: PENDING (Animated #1E90FF Radar Pulse + Car Icon) */}
        {booking.status === "PENDING" && !isTripCompleted && !isRideCancelledByDriver && (
          <div className="space-y-4 rounded-[16px] border border-[#DCE3EE] bg-white p-5 text-center shadow-sm">
            <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
              <span className="absolute inset-0 animate-ping rounded-full bg-[#1E90FF]/25" />
              <span className="absolute inset-2 animate-pulse rounded-full bg-[#1E90FF]/15" />
              <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[#1E90FF] text-white shadow-md">
                <CarFront className="h-7 w-7" />
              </div>
            </div>

            <div>
              <h3 className="text-base font-extrabold text-[#050412]">
                {t.liveTrip.waitingTitle}
              </h3>
              <p className="mt-1 text-xs text-[#5E6878]">
                {t.liveTrip.waitingSubtitle}
              </p>
            </div>

            <div className="inline-flex items-center gap-2 rounded-full bg-[#EBF5FF] px-4 py-1.5 text-xs font-bold text-[#050412]">
              {t.liveTrip.yourOfferLabel}:{" "}
              <span className="text-[#1E90FF]">
                {booking.offeredPrice ?? booking.ride.price}{" "}
                {t.rideCard.perSeat}
              </span>
            </div>

            <div className="pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handleCancelBooking}
                className="w-full rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] py-2.5 text-xs font-bold text-[#DC2626] transition hover:bg-[#FEE2E2] disabled:opacity-50"
              >
                {t.liveTrip.cancelRequestBtn}
              </button>
            </div>
          </div>
        )}

        {/* STATE 2: COUNTER_OFFERED (inDrive Negotiation) */}
        {booking.status === "COUNTER_OFFERED" && !isTripCompleted && !isRideCancelledByDriver && (
          <div className="space-y-3.5 rounded-[16px] border-2 border-[#1E90FF] bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#050412]">
                  {t.liveTrip.counterTitle}
                </h3>
                <p className="text-[11px] text-[#5E6878]">
                  {t.liveTrip.counterSubtitle}
                </p>
              </div>
              <span className="rounded-xl bg-[#EBF5FF] px-3 py-1.5 text-base font-extrabold text-[#1E90FF]">
                {booking.counterOfferPrice} {t.rideCard.perSeat}
              </span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleCounterAction("ACCEPT")}
                className="along-btn-primary flex-1 py-2.5 text-xs disabled:opacity-50"
              >
                {t.liveTrip.acceptCounterBtn(
                  booking.counterOfferPrice ?? booking.ride.price
                )}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleCounterAction("DECLINE")}
                className="rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-bold text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-50"
              >
                {t.liveTrip.declineCounterBtn}
              </button>
            </div>

            <div className="flex items-center gap-2 border-t border-[#DCE3EE] pt-3">
              <input
                type="number"
                min={10}
                value={reofferInput}
                onChange={(e) => setReofferInput(e.target.value)}
                placeholder={t.liveTrip.newOfferPlaceholder}
                className="flex-1 rounded-[10px] border border-[#DCE3EE] px-3 py-2 text-xs font-semibold focus:border-[#1E90FF] focus:outline-none"
              />
              <button
                type="button"
                disabled={busy || !reofferInput || Number(reofferInput) <= 0}
                onClick={() => handleCounterAction("REOFFER")}
                className="along-btn-secondary px-3.5 py-2 text-xs disabled:opacity-50"
              >
                {t.liveTrip.sendNewOfferBtn}
              </button>
            </div>
          </div>
        )}

        {/* STATE 3: CONFIRMED LIVE TRIP */}
        {booking.status === "CONFIRMED" && !isTripCompleted && !isRideCancelledByDriver && (
          <div className="space-y-3">
            {booking.pickupStage === "ARRIVED" ? (
              <div className="space-y-3 rounded-[16px] border-2 border-[#1E90FF] bg-[#EBF5FF] p-4">
                <div>
                  <h3 className="text-sm font-extrabold text-[#050412]">
                    {t.liveTrip.driverArrivedTitle}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#5E6878]">
                    {t.liveTrip.driverArrivedDesc}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleImComing}
                  className="along-btn-primary flex w-full items-center justify-center gap-2 py-3 text-sm font-extrabold shadow-md disabled:opacity-50"
                >
                  <Navigation className="h-4 w-4" />
                  {t.liveTrip.imComingBtn}
                </button>
              </div>
            ) : booking.pickupStage === "PASSENGER_COMING" ? (
              <div className="flex items-center gap-2 rounded-[12px] bg-[#DCFCE7] px-3.5 py-2.5 text-xs font-bold text-[#166534]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {t.liveTrip.comingNotifiedMsg}
              </div>
            ) : booking.pickupStage === "BOARDED" ? (
              <div className="flex items-center gap-2 rounded-[12px] bg-[#EBF5FF] px-3.5 py-2.5 text-xs font-bold text-[#1E90FF]">
                <CarFront className="h-4 w-4 shrink-0" />
                {t.liveTrip.boardedTitle}
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-[12px] bg-[#EBF5FF] px-3.5 py-2.5 text-xs font-bold text-[#1E90FF]">
                <span className="flex items-center gap-1.5">
                  <CarFront className="h-4 w-4" />
                  {t.liveTrip.driverOnTheWay}
                </span>
                <span>{translatePickupStage(booking.pickupStage, lang)}</span>
              </div>
            )}

            {/* Driver & Vehicle Card */}
            <div className="space-y-3 rounded-[14px] border border-[#DCE3EE] bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EBF5FF] text-xs font-extrabold text-[#1E90FF]">
                    {booking.ride.driver.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-1">
                      <span className="text-sm font-extrabold text-[#050412]">
                        {booking.ride.driver.name}
                      </span>
                      {booking.ride.driver.kycStatus === "VERIFIED" && (
                        <BadgeCheck className="h-4 w-4 text-[#1E90FF]" />
                      )}
                    </div>
                    <p className="text-[11px] text-[#5E6878]">
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[#D97706]">
                        <Star className="h-3 w-3 fill-current" />
                        {booking.ride.driver.averageRating ??
                          t.rideCard.newDriver}
                      </span>
                      {booking.ride.vehicle && (
                        <span>
                          {" "}
                          • {booking.ride.vehicle.color}{" "}
                          {booking.ride.vehicle.make}{" "}
                          {booking.ride.vehicle.model} (
                          {booking.ride.vehicle.plateNumber})
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {booking.ride.driver.phone && (
                  <a
                    href={`tel:${booking.ride.driver.phone}`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-[#DCE3EE] bg-white py-2 text-xs font-bold text-[#050412] hover:bg-[#E9EEF5]"
                  >
                    <Phone className="h-3.5 w-3.5 text-[#1E90FF]" />
                    <span dir="ltr">{booking.ride.driver.phone}</span>
                  </a>
                )}
                <Link
                  href={`/chat?rideId=${booking.ride.id}&userId=${booking.ride.driver.id}`}
                  className="along-btn-primary inline-flex flex-1 items-center justify-center gap-1.5 py-2 text-xs"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  {t.rideDetail.chatBtn}
                </Link>
              </div>
            </div>

            {/* Passenger Cancel Confirmed Trip */}
            {!confirmCancel ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmCancel(true)}
                className="w-full rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] py-2.5 text-xs font-bold text-[#DC2626] transition hover:bg-[#FEE2E2] disabled:opacity-50"
              >
                {lang === "ar" ? "إلغاء الحجز" : "Cancel Booking"}
              </button>
            ) : (
              <div className="space-y-2 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-center">
                <p className="text-xs font-bold text-[#991B1B]">
                  {lang === "ar"
                    ? "هل أنت متأكد من إلغاء حجزك في هذه الرحلة؟"
                    : "Are you sure you want to cancel your trip?"}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      await handleCancelBooking();
                      setConfirmCancel(false);
                    }}
                    className="flex-1 rounded-[10px] bg-[#DC2626] py-2 text-xs font-bold text-white hover:bg-[#B91C1C] disabled:opacity-50"
                  >
                    {lang === "ar" ? "تأكيد الإلغاء" : "Confirm Cancel"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmCancel(false)}
                    className="flex-1 rounded-[10px] border border-[#DCE3EE] bg-white py-2 text-xs font-bold text-[#050412] hover:bg-[#E9EEF5]"
                  >
                    {lang === "ar" ? "تراجع" : "Keep Trip"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STATE 4A: COMPLETED + REVIEW */}
        {isTripCompleted && (
          <div className="space-y-3 rounded-[16px] border border-[#DCE3EE] bg-white p-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#DCFCE7] text-[#16A34A]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#050412]">
                  {t.liveTrip.completedTitle}
                </h3>
                <p className="text-xs text-[#5E6878]">
                  {booking.totalFare} {t.rideCard.perSeat}
                </p>
              </div>
            </div>

            {!booking.hasReviewed && !reviewSubmitted ? (
              <form
                onSubmit={handleSubmitReview}
                className="space-y-3 border-t border-[#DCE3EE] pt-3"
              >
                <p className="text-xs font-bold text-[#050412]">
                  {t.rideDetail.rateTripTitle}
                </p>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="p-0.5"
                    >
                      <Star
                        className={`h-5 w-5 ${
                          star <= rating
                            ? "fill-[#F59E0B] text-[#F59E0B]"
                            : "text-[#CBD5E1]"
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {REVIEW_TAGS.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setSelectedTags((prev) =>
                            prev.includes(tag)
                              ? prev.filter((x) => x !== tag)
                              : [...prev, tag]
                          )
                        }
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          active
                            ? "bg-[#1E90FF] text-white"
                            : "bg-[#E9EEF5] text-[#5E6878]"
                        }`}
                      >
                        {translateReviewTag(tag, lang)}
                      </button>
                    );
                  })}
                </div>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={2}
                  placeholder={t.rideDetail.reviewPlaceholder}
                  className="w-full rounded-[10px] border border-[#DCE3EE] p-2 text-xs focus:border-[#1E90FF] focus:outline-none"
                />
                {reviewErr && (
                  <p className="text-xs font-semibold text-[#DC2626]">
                    {reviewErr}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="along-btn-primary w-full py-2 text-xs"
                >
                  {t.rideDetail.submitReviewBtn}
                </button>
              </form>
            ) : (
              <p className="text-xs font-semibold text-[#16A34A]">
                {t.rideDetail.reviewPublishedMsg}
              </p>
            )}

            <button
              type="button"
              onClick={onResetToExplore}
              className="along-btn-secondary w-full py-2 text-xs"
            >
              {t.rideDetail.backToRides}
            </button>
          </div>
        )}

        {/* STATE 4B: CANCELLED / REJECTED */}
        {isTerminal && !isTripCompleted && (
          <div className="space-y-3 rounded-[16px] border border-[#DCE3EE] bg-white p-5 text-center">
            <XCircle className="mx-auto h-9 w-9 text-[#DC2626]" />
            <h3 className="text-sm font-extrabold text-[#050412]">
              {isRideCancelledByDriver
                ? lang === "ar"
                  ? "تم إلغاء الرحلة من قِبل السائق"
                  : "Trip cancelled by driver"
                : booking.status === "CANCELLED"
                ? lang === "ar"
                  ? "تم إلغاء الحجز"
                  : "Booking cancelled"
                : translateBookingStatus(booking.status, lang)}
            </h3>
            <button
              type="button"
              onClick={onResetToExplore}
              className="along-btn-primary w-full py-2.5 text-xs"
            >
              {t.rideDetail.backToRides}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
