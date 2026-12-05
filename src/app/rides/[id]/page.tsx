"use client";

import { useParams, useRouter } from "next/navigation";
import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Clock,
  Crosshair,
  MapPin,
  MessageCircle,
  Radio,
  Star,
  Zap,
} from "lucide-react";
import { AlongMap } from "@/components/map/AlongMap";
import { useAppShell } from "@/components/shell/AppShell";
import { useDirection } from "@/components/shell/DirectionContext";
import {
  formatLuggageFit,
  routeArrow,
  translateAmenity,
  translateApiError,
  translateLuggageSize,
  translatePlaceName,
  translateReviewTag,
  translateRideStatus,
} from "@/lib/i18n";
import type { LuggageFitResult, LuggageSizeType } from "@/lib/luggage";

interface RideDetail {
  id: string;
  originName: string;
  originLat: number;
  originLng: number;
  destName: string;
  destLat: number;
  destLng: number;
  departureTime: string;
  estimatedArrivalTime: string | null;
  totalSeats: number;
  availableSeats: number;
  price: number;
  instantBooking: boolean;
  liveLocationSharingEnabled: boolean;
  maxLuggageUnits: number;
  usedLuggageUnits: number;
  standbyCount: number;
  amenities: string[];
  status: "OPEN" | "COMPLETED" | "CANCELLED";
  driverAverageRating: number | null;
  driverReviewCount: number;
  vehicle: {
    make: string;
    model: string;
    year: number;
    color: string;
    plateNumber: string;
    trunkDescription: string;
    maxLuggageUnits: number;
  } | null;
  driver: {
    id: string;
    name: string;
    phone: string;
    bio: string;
    kycStatus: string;
    reviewsReceived: Array<{
      id: string;
      rating: number;
      tags: string[];
      comment: string;
      createdAt: string;
      reviewer: { id: string; name: string };
    }>;
  };
  reviews?: Array<{
    id: string;
    reviewerId: string;
    rating: number;
    tags: string[];
    comment: string;
    reviewer: { id: string; name: string };
  }>;
}

const LUGGAGE_SIZES: LuggageSizeType[] = ["NONE", "SMALL", "MEDIUM", "LARGE"];

const REVIEW_TAGS = [
  "Punctual",
  "Clean Car",
  "Safe Driving",
  "Friendly",
  "Comfortable",
];

function RideDetailsContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAppShell();
  const { lang, t } = useDirection();
  const locale = lang === "ar" ? "ar-EG" : "en-US";

  const [ride, setRide] = useState<RideDetail | null>(null);
  const [seatsInput, setSeatsInput] = useState("1");
  const [luggageSize, setLuggageSize] = useState<LuggageSizeType>("SMALL");
  const [luggageFit, setLuggageFit] = useState<LuggageFitResult | null>(null);

  const [bookingMsg, setBookingMsg] = useState("");
  const [bookingErr, setBookingErr] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [offeredPrice, setOfferedPrice] = useState<number | null>(null);
  const [pickupName, setPickupName] = useState("");
  const [pickupLat, setPickupLat] = useState<number | null>(null);
  const [pickupLng, setPickupLng] = useState<number | null>(null);
  const [locatingPickup, setLocatingPickup] = useState(false);

  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>(["Punctual"]);
  const [comment, setComment] = useState("");
  const [reviewMsg, setReviewMsg] = useState("");
  const [reviewErr, setReviewErr] = useState("");
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);

  const parsedSeats = Number(seatsInput);
  const validSeats =
    seatsInput.trim() !== "" &&
    Number.isInteger(parsedSeats) &&
    parsedSeats >= 1
      ? parsedSeats
      : null;
  const seatsRequested = validSeats ?? 1;

  const loadRide = useCallback(async () => {
    const res = await fetch(`/api/rides/${id}`);
    if (res.ok) {
      const data = await res.json();
      setRide(data.ride);
      setOfferedPrice(data.ride?.price ?? null);
    }
  }, [id]);

  useEffect(() => {
    loadRide();
  }, [loadRide]);

  // Live Smart Luggage Fit Check with AbortController & valid seat guard
  useEffect(() => {
    if (!ride || validSeats === null) return;
    const controller = new AbortController();

    fetch(`/api/rides/${id}/luggage-check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ luggageSize, seatsRequested: validSeats }),
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!controller.signal.aborted && data?.fit) {
          setLuggageFit(data.fit);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [id, ride, luggageSize, validSeats]);

  function handleUseMyPickupGps() {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    setLocatingPickup(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPickupLat(pos.coords.latitude);
        setPickupLng(pos.coords.longitude);
        if (!pickupName.trim()) {
          setPickupName(lang === "ar" ? "موقعي الحالي (GPS)" : "My current GPS location");
        }
        setLocatingPickup(false);
      },
      () => {
        setLocatingPickup(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  async function handleBook(e: FormEvent) {
    e.preventDefault();
    setBookingErr("");
    setBookingMsg("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rideId: id,
          seatsRequested,
          luggageSize,
          ...(offeredPrice && offeredPrice > 0 ? { offeredPrice } : {}),
          ...(pickupName.trim() ? { pickupName: pickupName.trim() } : {}),
          ...(pickupLat != null && pickupLng != null ? { pickupLat, pickupLng } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        setBookingErr(translateApiError(data.error || "Booking failed", lang));
        return;
      }
      router.push(`/?bookingId=${data.booking.id}`);
    } catch {
      setBookingErr(t.rideDetail.networkErr);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoinStandby() {
    setBookingErr("");
    setBookingMsg("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/standby", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rideId: id, seatsRequested, luggageSize }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        setBookingErr(
          translateApiError(data.error || "Could not join standby queue", lang)
        );
        return;
      }
      setBookingMsg(t.rideDetail.standbyJoinedMsg);
      loadRide();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOpenChat() {
    const res = await fetch("/api/chats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rideId: id }),
    });
    if (res.status === 401) {
      router.push("/login");
      return;
    }
    if (res.ok) {
      const data = await res.json();
      router.push(`/chat?roomId=${data.room.id}`);
    }
  }

  async function handleReview(e: FormEvent) {
    e.preventDefault();
    setReviewErr("");
    setReviewMsg("");
    setSubmittingReview(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rideId: id,
          rating,
          tags: selectedTags,
          comment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          setReviewSubmitted(true);
        }
        setReviewErr(
          translateApiError(data.error || "Could not submit review", lang)
        );
        return;
      }
      setReviewSubmitted(true);
      setReviewMsg(t.rideDetail.reviewPublishedMsg);
      setComment("");
      await loadRide();
    } finally {
      setSubmittingReview(false);
    }
  }

  if (!ride) {
    return (
      <p className="py-10 text-center text-sm text-[#5E6878]">
        {t.rideDetail.loading}
      </p>
    );
  }

  const isFull = ride.availableSeats <= 0;
  const hasAlreadyReviewed =
    reviewSubmitted ||
    Boolean(
      user &&
        (ride.reviews?.some(
          (r) => r.reviewerId === user.id || r.reviewer?.id === user.id
        ) ||
          ride.driver.reviewsReceived.some((r) => r.reviewer?.id === user.id))
    );

  const luggageHints: Record<LuggageSizeType, string> = {
    NONE: t.rideDetail.luggageNoneHint,
    SMALL: t.rideDetail.luggageSmallHint,
    MEDIUM: t.rideDetail.luggageMediumHint,
    LARGE: t.rideDetail.luggageLargeHint,
  };

  const localizedFit = luggageFit ? formatLuggageFit(luggageFit, lang) : null;

  return (
    <div className="space-y-6">
      {/* Header Summary Card */}
      <div className="along-card flex flex-wrap items-start justify-between gap-4 p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#E9EEF5] px-2.5 py-0.5 text-xs font-semibold text-[#050412]">
              {translateRideStatus(ride.status, lang)}
            </span>
            {ride.instantBooking && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF5FF] px-2.5 py-0.5 text-xs font-semibold text-[#1E90FF]">
                <Zap className="h-3 w-3" /> {t.rideDetail.instantBadge}
              </span>
            )}
            {ride.liveLocationSharingEnabled && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-semibold text-[#16A34A]">
                <Radio className="h-3 w-3" /> {t.rideDetail.liveEtaBadge}
              </span>
            )}
          </div>
          <h1 className="mt-3 text-[22px] font-bold text-[#050412]">
            {translatePlaceName(ride.originName, lang)} {routeArrow(lang)}{" "}
            {translatePlaceName(ride.destName, lang)}
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-[#5E6878]">
            <Clock className="h-4 w-4 text-[#1E90FF]" />
            {t.rideDetail.departurePrefix}{" "}
            {new Date(ride.departureTime).toLocaleString(locale)}
          </p>
          {ride.amenities.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {ride.amenities.map((a) => (
                <span
                  key={a}
                  className="rounded-full bg-[#E9EEF5] px-3 py-1 text-xs font-medium text-[#050412]"
                >
                  {translateAmenity(a, lang)}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="text-end">
          <p className="text-2xl font-extrabold text-[#050412]">
            {ride.price}{" "}
            <span className="text-sm font-semibold text-[#5E6878]">
              {t.rideDetail.perSeatLabel}
            </span>
          </p>
          <p className="mt-1 text-sm font-semibold text-[#1E90FF]">
            {isFull
              ? t.rideDetail.fullStandbyCount(ride.standbyCount)
              : t.rideDetail.seatsAvailableOf(
                  ride.availableSeats,
                  ride.totalSeats
                )}
          </p>
        </div>
      </div>

      {/* Map + Driver / Booking */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <AlongMap
            center={[ride.originLat, ride.originLng]}
            zoom={9}
            points={[
              {
                id: "origin",
                lat: ride.originLat,
                lng: ride.originLng,
                label: translatePlaceName(ride.originName, lang),
                kind: "origin",
              },
              {
                id: "dest",
                lat: ride.destLat,
                lng: ride.destLng,
                label: translatePlaceName(ride.destName, lang),
                kind: "dest",
              },
            ]}
            selectedRoute={{
              id: ride.id,
              originLat: ride.originLat,
              originLng: ride.originLng,
              destLat: ride.destLat,
              destLng: ride.destLng,
            }}
            heightClass="h-80"
          />

          {/* Driver & Vehicle Info */}
          <div className="along-card space-y-3 p-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="text-base font-bold text-[#050412]">
                    {ride.driver.name}
                  </h2>
                  {ride.driver.kycStatus === "VERIFIED" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF5FF] px-2 py-0.5 text-[11px] font-semibold text-[#1E90FF]">
                      <BadgeCheck className="h-3.5 w-3.5" />{" "}
                      {t.rideDetail.verifiedId}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-[#5E6878]">
                  <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                  {ride.driverAverageRating !== null
                    ? t.rideDetail.reviewsCount(
                        ride.driverAverageRating,
                        ride.driverReviewCount
                      )
                    : t.rideDetail.newDriverOnAlong}
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenChat}
                className="along-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <MessageCircle className="h-4 w-4" />
                {t.rideDetail.chatBtn}
              </button>
            </div>

            {ride.driver.bio && (
              <p className="text-sm text-[#5E6878]">{ride.driver.bio}</p>
            )}

            {ride.vehicle && (
              <div className="rounded-[12px] bg-[#E9EEF5] p-3 text-xs text-[#050412]">
                <p className="font-semibold">
                  {ride.vehicle.color} {ride.vehicle.make} {ride.vehicle.model} (
                  {ride.vehicle.year}) • {ride.vehicle.plateNumber}
                </p>
                <p className="mt-1 text-[#5E6878]">
                  {t.rideDetail.trunkPrefix} {ride.vehicle.trunkDescription}{" "}
                  {t.rideDetail.trunkCapacityUsed(
                    ride.maxLuggageUnits,
                    ride.usedLuggageUnits
                  )}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Luggage Fit Check + Booking / Standby */}
        <div className="space-y-5">
          {ride.status === "OPEN" && (
            <form onSubmit={handleBook} className="along-card space-y-4 p-5">
              <h2 className="text-[18px] font-bold text-[#050412]">
                {isFull
                  ? t.rideDetail.joinStandbyTitle
                  : t.rideDetail.selectSeatsLuggage}
              </h2>

              {bookingErr && (
                <div className="rounded-[12px] bg-[#FEE2E2] p-3 text-sm font-medium text-[#DC2626]">
                  {bookingErr}
                </div>
              )}
              {bookingMsg && (
                <div className="rounded-[12px] bg-[#DCFCE7] p-3 text-sm font-medium text-[#16A34A]">
                  {bookingMsg}
                </div>
              )}

              {/* Seats */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5E6878]">
                  {t.rideDetail.seatsNeeded}
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, ride.availableSeats || 3)}
                  value={seatsInput}
                  onChange={(e) => setSeatsInput(e.target.value)}
                  onBlur={() => {
                    const maxAllowed = Math.max(1, ride.availableSeats || 3);
                    const clamped = Math.min(
                      maxAllowed,
                      Math.max(1, Math.trunc(Number(seatsInput)) || 1)
                    );
                    setSeatsInput(String(clamped));
                  }}
                  className="mt-1 w-28 rounded-[12px] border border-[#DCE3EE] px-3 py-2 text-sm font-semibold"
                />
              </div>

              {/* Selectable Luggage Cards */}
              <div>
                <label className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5E6878]">
                  <Briefcase className="h-3.5 w-3.5 text-[#1E90FF]" />
                  {t.rideDetail.luggageTitle}
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {LUGGAGE_SIZES.map((size) => {
                    const active = luggageSize === size;
                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setLuggageSize(size)}
                        className={`rounded-[12px] border p-3 text-start transition ${
                          active
                            ? "border-[#1E90FF] bg-[#EBF5FF]"
                            : "border-[#DCE3EE] bg-white hover:bg-[#F7F9FC]"
                        }`}
                      >
                        <p className="text-sm font-bold text-[#050412]">
                          {translateLuggageSize(size, lang)}
                        </p>
                        <p className="text-[11px] text-[#5E6878]">
                          {luggageHints[size]}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Smart Fit Banner */}
              {luggageFit && localizedFit && (
                <div
                  className={`flex items-start gap-2.5 rounded-[12px] p-3 text-xs font-medium ${
                    luggageFit.status === "FITS_COMFORTABLY"
                      ? "bg-[#DCFCE7] text-[#16A34A]"
                      : luggageFit.status === "TIGHT_FIT"
                      ? "bg-[#FEF3C7] text-[#D97706]"
                      : "bg-[#FEE2E2] text-[#DC2626]"
                  }`}
                >
                  {luggageFit.status === "FITS_COMFORTABLY" ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  )}
                  <div>
                    <p className="font-bold">{localizedFit.title}</p>
                    <p className="mt-0.5">{localizedFit.message}</p>
                  </div>
                </div>
              )}

              {/* inDrive Fare Offer & Optional Pickup Pin */}
              <div className="space-y-3 rounded-[14px] border border-[#DCE3EE] bg-[#F8FAFC] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#050412]">{t.liveTrip.offerFareTitle}</p>
                    <p className="text-[11px] text-[#5E6878]">{t.liveTrip.offerFareHint}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setOfferedPrice((p) => Math.max(10, (p ?? ride.price) - 5))
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#DCE3EE] bg-white text-sm font-bold text-[#050412] hover:bg-[#E9EEF5]"
                    >
                      -5
                    </button>
                    <span className="min-w-[72px] text-center text-sm font-extrabold text-[#1E90FF]">
                      {offeredPrice ?? ride.price} {t.rideCard.perSeat}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setOfferedPrice((p) => (p ?? ride.price) + 5)
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#DCE3EE] bg-white text-sm font-bold text-[#050412] hover:bg-[#E9EEF5]"
                    >
                      +5
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <MapPin className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-[#5E6878]" />
                    <input
                      type="text"
                      value={pickupName}
                      onChange={(e) => setPickupName(e.target.value)}
                      placeholder={t.liveTrip.pickupNotePlaceholder}
                      className="w-full rounded-[10px] border border-[#DCE3EE] bg-white py-2 pe-3 ps-8 text-xs text-[#050412] placeholder:text-[#94A3B8] focus:border-[#1E90FF] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleUseMyPickupGps}
                    disabled={locatingPickup}
                    className="inline-flex shrink-0 items-center gap-1 rounded-[10px] border border-[#DCE3EE] bg-white px-3 py-2 text-xs font-semibold text-[#050412] hover:bg-[#E9EEF5]"
                  >
                    <Crosshair className="h-3.5 w-3.5 text-[#1E90FF]" />
                    {t.liveTrip.useMyGpsBtn}
                  </button>
                </div>
              </div>

              {/* Action CTAs */}
              {!isFull ? (
                <div className="space-y-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={
                      submitting || luggageFit?.status === "EXCEEDS_CAPACITY"
                    }
                    className="along-btn-primary w-full py-3 text-[15px] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting
                      ? t.rideDetail.processing
                      : luggageFit?.status === "EXCEEDS_CAPACITY"
                      ? t.rideDetail.exceedsTrunkBtn
                      : ride.instantBooking && (offeredPrice ?? ride.price) === ride.price
                      ? t.rideDetail.instantBookCta((offeredPrice ?? ride.price) * seatsRequested)
                      : t.rideDetail.requestSeatCta(
                          (offeredPrice ?? ride.price) * seatsRequested
                        )}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleJoinStandby}
                    className="along-btn-secondary w-full py-2.5 text-sm"
                  >
                    {t.rideDetail.orJoinStandby}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleJoinStandby}
                  className="along-btn-primary w-full py-3 text-[15px]"
                >
                  {submitting
                    ? t.rideDetail.joiningQueue
                    : t.rideDetail.joinStandbyFree}
                </button>
              )}
            </form>
          )}

          {/* Review Form / Confirmation on Completed Rides */}
          {ride.status === "COMPLETED" &&
            (hasAlreadyReviewed ? (
              <div className="along-card flex items-start gap-3 border border-[#86EFAC] bg-[#DCFCE7]/60 p-5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
                <div>
                  <h2 className="text-base font-bold text-[#050412]">
                    {t.rideDetail.reviewSubmittedTitle}
                  </h2>
                  <p className="mt-1 text-sm text-[#166534]">
                    {reviewMsg || t.rideDetail.reviewAlreadyRecorded}
                  </p>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleReview}
                className="along-card space-y-4 p-5"
              >
                <h2 className="text-[18px] font-bold text-[#050412]">
                  {t.rideDetail.rateTripTitle}
                </h2>
                {reviewErr && (
                  <div className="rounded-[12px] bg-[#FEE2E2] p-2.5 text-sm text-[#DC2626]">
                    {reviewErr}
                  </div>
                )}

                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      className={`rounded-lg border px-3 py-1.5 text-sm font-bold ${
                        rating >= n
                          ? "border-[#F59E0B] bg-[#FEF3C7] text-[#D97706]"
                          : "border-[#DCE3EE] text-[#5E6878]"
                      }`}
                    >
                      {n}★
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  {REVIEW_TAGS.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setSelectedTags((prev) =>
                            active
                              ? prev.filter((tItem) => tItem !== tag)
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
                  required
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={t.rideDetail.reviewPlaceholder}
                  className="w-full rounded-[12px] border border-[#DCE3EE] p-3 text-sm focus:border-[#1E90FF] focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={submittingReview}
                  className="along-btn-primary w-full py-2.5 text-sm"
                >
                  {submittingReview
                    ? t.rideDetail.submittingReview
                    : t.rideDetail.submitReviewBtn}
                </button>
              </form>
            ))}
        </div>
      </div>

      {/* Reviews List */}
      <div className="along-card p-6">
        <h2 className="text-[18px] font-bold text-[#050412]">
          {t.rideDetail.driverReviewsTitle(ride.driver.reviewsReceived.length)}
        </h2>
        {ride.driver.reviewsReceived.length === 0 ? (
          <p className="mt-2 text-sm text-[#5E6878]">
            {t.rideDetail.noReviewsYet}
          </p>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {ride.driver.reviewsReceived.map((rev) => (
              <div
                key={rev.id}
                className="rounded-[12px] border border-[#DCE3EE] bg-[#F7F9FC] p-4"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#050412]">
                    {rev.reviewer.name}
                  </span>
                  <span className="font-bold text-[#F59E0B]">
                    {rev.rating} / 5 ★
                  </span>
                </div>
                {rev.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {rev.tags.map((tagItem) => (
                      <span
                        key={tagItem}
                        className="rounded-full bg-[#EBF5FF] px-2 py-0.5 text-[10px] font-semibold text-[#1E90FF]"
                      >
                        {translateReviewTag(tagItem, lang)}
                      </span>
                    ))}
                  </div>
                )}
                <p className="mt-2 text-sm text-[#5E6878]">{rev.comment}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function RideDetailsPage() {
  return (
    <Suspense
      fallback={
        <p className="py-10 text-center text-sm text-[#5E6878]">
          جاري تحميل تفاصيل الرحلة...
        </p>
      }
    >
      <RideDetailsContent />
    </Suspense>
  );
}
