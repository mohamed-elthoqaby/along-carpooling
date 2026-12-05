"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  CarFront,
  CheckCircle2,
  Clock,
  MessageCircle,
  Navigation,
  Phone,
  Radio,
  Star,
  XCircle,
} from "lucide-react";
import { AlongMap, MapPointItem } from "@/components/map/AlongMap";
import { useDirection } from "@/components/shell/DirectionContext";
import {
  routeArrow,
  translateApiError,
  translateBookingStatus,
  translatePickupStage,
  translatePlaceName,
  translateReviewTag,
} from "@/lib/i18n";

interface LiveBookingData {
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

export default function PassengerLiveTripPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const router = useRouter();
  const { lang, t } = useDirection();

  const [booking, setBooking] = useState<LiveBookingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(translateApiError(data.error || "Failed to load trip", lang));
        return;
      }
      setBooking(data.booking);
      setError("");
    } catch {
      setError(t.rideDetail.networkErr);
    } finally {
      setLoading(false);
    }
  }, [bookingId, lang, router, t.rideDetail.networkErr]);

  useEffect(() => {
    loadLive();
    const timer = setInterval(loadLive, 3000);
    return () => clearInterval(timer);
  }, [loadLive]);

  async function handleCancelBooking() {
    if (!booking) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/bookings/${booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CANCELLED" }),
      });
      if (!res.ok) {
        const d = await res.json();
        setError(translateApiError(d.error || "Cancel failed", lang));
      } else {
        await loadLive();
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

  const mapPoints = useMemo<MapPointItem[]>(() => {
    if (!booking) return [];
    const pts: MapPointItem[] = [];
    if (
      booking.ride.driverLat != null &&
      booking.ride.driverLng != null
    ) {
      pts.push({
        id: "driver-car",
        lat: booking.ride.driverLat,
        lng: booking.ride.driverLng,
        label: t.liveTrip.liveMapCarLabel,
        kind: "car",
      });
    }
    const pLat = booking.pickupLat ?? booking.ride.originLat;
    const pLng = booking.pickupLng ?? booking.ride.originLng;
    pts.push({
      id: "my-pickup",
      lat: pLat,
      lng: pLng,
      label: booking.pickupName || t.liveTrip.myPickupPin,
      kind: "passenger",
    });
    return pts;
  }, [booking, t.liveTrip.liveMapCarLabel, t.liveTrip.myPickupPin]);

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center text-sm text-[#5E6878]">
        {t.liveTrip.loading}
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="along-card p-6 text-center">
          <p className="text-sm font-semibold text-[#DC2626]">
            {error || (lang === "ar" ? "الرحلة غير موجودة" : "Trip not found")}
          </p>
          <Link href="/" className="along-btn-primary mt-4 inline-flex px-5 py-2.5 text-sm">
            {t.rideDetail.backToRides}
          </Link>
        </div>
      </div>
    );
  }

  const isTripCompleted =
    booking.ride.status === "COMPLETED" || booking.pickupStage === "COMPLETED";
  const isTerminal =
    booking.status === "CANCELLED" || booking.status === "REJECTED";
  const agreedSeatPrice =
    booking.agreedPrice ?? booking.offeredPrice ?? booking.ride.price;

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 pb-28">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3EE] bg-white px-3.5 py-1.5 text-xs font-bold text-[#050412] hover:bg-[#E9EEF5]"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t.rideDetail.backToRides}
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF5FF] px-3 py-1 text-xs font-bold text-[#1E90FF]">
          <Radio className="h-3.5 w-3.5 animate-pulse" />
          {translateBookingStatus(booking.status, lang)}
        </span>
      </div>

      {/* Route Summary Header */}
      <div className="along-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-extrabold text-[#050412]">
              {translatePlaceName(booking.ride.originName, lang)}{" "}
              {routeArrow(lang)}{" "}
              {translatePlaceName(booking.ride.destName, lang)}
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#5E6878]">
              <Clock className="h-3.5 w-3.5" />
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
            <p className="text-xl font-extrabold text-[#1E90FF]">
              {booking.status === "CONFIRMED"
                ? booking.totalFare
                : agreedSeatPrice * booking.seatsRequested}{" "}
              {t.rideCard.perSeat}
            </p>
            <p className="text-[11px] font-semibold text-[#5E6878]">
              {t.liveTrip.yourOfferLabel}: {agreedSeatPrice} {t.rideCard.perSeat}/
              {lang === "ar" ? "مقعد" : "seat"}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-[12px] bg-[#FEE2E2] px-4 py-2.5 text-xs font-semibold text-[#DC2626]">
          {error}
        </div>
      )}

      {/* 1. PENDING STATE */}
      {booking.status === "PENDING" && !isTripCompleted && (
        <div className="along-card space-y-4 p-6 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#EBF5FF] text-[#1E90FF]">
            <Radio className="h-8 w-8 animate-ping" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-[#050412]">
              {t.liveTrip.waitingTitle}
            </h2>
            <p className="mt-1 text-sm text-[#5E6878]">
              {t.liveTrip.waitingSubtitle}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2 text-xs font-bold text-[#050412] ring-1 ring-[#DCE3EE]">
            {t.liveTrip.yourOfferLabel}:{" "}
            <span className="text-[#1E90FF]">
              {booking.offeredPrice ?? booking.ride.price} {t.rideCard.perSeat}
            </span>
          </div>
          <div>
            <button
              type="button"
              disabled={busy}
              onClick={handleCancelBooking}
              className="rounded-full border border-[#FECACA] bg-[#FEF2F2] px-5 py-2 text-xs font-bold text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-50"
            >
              {t.liveTrip.cancelRequestBtn}
            </button>
          </div>
        </div>
      )}

      {/* 2. COUNTER_OFFERED STATE (inDrive Negotiation) */}
      {booking.status === "COUNTER_OFFERED" && !isTripCompleted && (
        <div className="along-card space-y-4 border-2 border-[#1E90FF] p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-[#050412]">
                {t.liveTrip.counterTitle}
              </h2>
              <p className="mt-0.5 text-xs text-[#5E6878]">
                {t.liveTrip.counterSubtitle}
              </p>
            </div>
            <span className="rounded-2xl bg-[#EBF5FF] px-3.5 py-2 text-lg font-extrabold text-[#1E90FF]">
              {booking.counterOfferPrice} {t.rideCard.perSeat}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleCounterAction("ACCEPT")}
              className="along-btn-primary flex-1 py-2.5 text-sm disabled:opacity-50"
            >
              {t.liveTrip.acceptCounterBtn(
                booking.counterOfferPrice ?? booking.ride.price
              )}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleCounterAction("DECLINE")}
              className="rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-sm font-bold text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-50"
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
              className="flex-1 rounded-[12px] border border-[#DCE3EE] px-3 py-2 text-sm font-semibold focus:border-[#1E90FF] focus:outline-none"
            />
            <button
              type="button"
              disabled={busy || !reofferInput || Number(reofferInput) <= 0}
              onClick={() => handleCounterAction("REOFFER")}
              className="along-btn-secondary px-4 py-2 text-xs disabled:opacity-50"
            >
              {t.liveTrip.sendNewOfferBtn}
            </button>
          </div>
        </div>
      )}

      {/* 3. CONFIRMED LIVE TRIP STATE */}
      {booking.status === "CONFIRMED" && !isTripCompleted && (
        <>
          {/* Pickup Stage Banner */}
          {booking.pickupStage === "ARRIVED" ? (
            <div className="rounded-[18px] border-2 border-[#16A34A] bg-[#DCFCE7] p-5 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-extrabold text-[#166534]">
                    {t.liveTrip.driverArrivedTitle}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#15803D]">
                    {t.liveTrip.driverArrivedDesc}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleImComing}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#16A34A] px-6 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-[#15803D] active:scale-95 disabled:opacity-50"
                >
                  <Navigation className="h-4 w-4" />
                  {t.liveTrip.imComingBtn}
                </button>
              </div>
            </div>
          ) : booking.pickupStage === "PASSENGER_COMING" ? (
            <div className="flex items-center gap-2.5 rounded-[14px] bg-[#DCFCE7] px-4 py-3 text-xs font-bold text-[#166534]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {t.liveTrip.comingNotifiedMsg}
            </div>
          ) : booking.pickupStage === "BOARDED" ? (
            <div className="flex items-center gap-2.5 rounded-[14px] bg-[#EBF5FF] px-4 py-3 text-xs font-bold text-[#1E90FF]">
              <CarFront className="h-4 w-4 shrink-0" />
              {t.liveTrip.boardedTitle}
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-[14px] bg-[#EBF5FF] px-4 py-3 text-xs font-bold text-[#1E90FF]">
              <span className="flex items-center gap-2">
                <CarFront className="h-4 w-4" />
                {t.liveTrip.driverOnTheWay}
              </span>
              <span>{translatePickupStage(booking.pickupStage, lang)}</span>
            </div>
          )}

          {/* Live Map */}
          <div className="along-card overflow-hidden p-0">
            <div className="h-[320px] w-full">
              <AlongMap
                center={[
                  booking.ride.driverLat ??
                    booking.pickupLat ??
                    booking.ride.originLat,
                  booking.ride.driverLng ??
                    booking.pickupLng ??
                    booking.ride.originLng,
                ]}
                zoom={12}
                heightClass="h-[320px]"
                points={mapPoints}
                selectedRoute={{
                  id: booking.ride.id,
                  originLat: booking.ride.originLat,
                  originLng: booking.ride.originLng,
                  destLat: booking.ride.destLat,
                  destLng: booking.ride.destLng,
                }}
              />
            </div>
          </div>

          {/* Driver & Vehicle Card */}
          <div className="along-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EBF5FF] text-base font-extrabold text-[#1E90FF]">
                  {booking.ride.driver.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-extrabold text-[#050412]">
                      {booking.ride.driver.name}
                    </span>
                    {booking.ride.driver.kycStatus === "VERIFIED" && (
                      <BadgeCheck className="h-4 w-4 text-[#1E90FF]" />
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-[#5E6878]">
                    <span className="inline-flex items-center gap-0.5 font-semibold text-[#D97706]">
                      <Star className="h-3.5 w-3.5 fill-current" />
                      {booking.ride.driver.averageRating ?? t.rideCard.newDriver}
                    </span>
                    {booking.ride.vehicle && (
                      <span>
                        • {booking.ride.vehicle.color}{" "}
                        {booking.ride.vehicle.make}{" "}
                        {booking.ride.vehicle.model} (
                        {booking.ride.vehicle.plateNumber})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {booking.ride.driver.phone && (
                  <a
                    href={`tel:${booking.ride.driver.phone}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3EE] bg-white px-3.5 py-2 text-xs font-bold text-[#050412] hover:bg-[#E9EEF5]"
                  >
                    <Phone className="h-3.5 w-3.5 text-[#1E90FF]" />
                    <span dir="ltr">{booking.ride.driver.phone}</span>
                  </a>
                )}
                <Link
                  href={`/messages?rideId=${booking.ride.id}&userId=${booking.ride.driver.id}`}
                  className="along-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  {t.rideDetail.chatBtn}
                </Link>
              </div>
            </div>
          </div>
        </>
      )}

      {/* 4. COMPLETED STATE + REVIEW */}
      {isTripCompleted && (
        <div className="along-card space-y-4 p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#DCFCE7] text-[#16A34A]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#050412]">
                {t.liveTrip.completedTitle}
              </h2>
              <p className="text-xs text-[#5E6878]">
                {booking.totalFare} {t.rideCard.perSeat}
              </p>
            </div>
          </div>

          {!booking.hasReviewed && !reviewSubmitted && (
            <form
              onSubmit={handleSubmitReview}
              className="space-y-3 border-t border-[#DCE3EE] pt-4"
            >
              <p className="text-sm font-bold text-[#050412]">
                {t.rideDetail.rateTripTitle}
              </p>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1"
                  >
                    <Star
                      className={`h-6 w-6 ${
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
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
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
                className="w-full rounded-[12px] border border-[#DCE3EE] p-2.5 text-sm focus:border-[#1E90FF] focus:outline-none"
              />
              {reviewErr && (
                <p className="text-xs font-semibold text-[#DC2626]">
                  {reviewErr}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="along-btn-primary px-5 py-2.5 text-sm"
              >
                {t.rideDetail.submitReviewBtn}
              </button>
            </form>
          )}
          {(booking.hasReviewed || reviewSubmitted) && (
            <p className="text-xs font-semibold text-[#16A34A]">
              {t.rideDetail.reviewPublishedMsg}
            </p>
          )}
        </div>
      )}

      {/* 5. CANCELLED / REJECTED STATE */}
      {isTerminal && !isTripCompleted && (
        <div className="along-card space-y-3 p-6 text-center">
          <XCircle className="mx-auto h-10 w-10 text-[#DC2626]" />
          <h2 className="text-base font-extrabold text-[#050412]">
            {translateBookingStatus(booking.status, lang)}
          </h2>
          <Link
            href="/"
            className="along-btn-primary inline-flex px-5 py-2.5 text-sm"
          >
            {t.rideDetail.backToRides}
          </Link>
        </div>
      )}
    </div>
  );
}
