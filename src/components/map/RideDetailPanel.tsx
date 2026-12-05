"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Clock,
  Crosshair,
  ExternalLink,
  MapPin,
  MessageCircle,
  Radio,
  Star,
  X,
  Zap,
} from "lucide-react";
import { useDirection } from "@/components/shell/DirectionContext";
import {
  formatLuggageFit,
  routeArrow,
  translateAmenity,
  translateApiError,
  translateLuggageSize,
  translatePlaceName,
} from "@/lib/i18n";
import type { LuggageFitResult, LuggageSizeType } from "@/lib/luggage";

interface RideDetailData {
  id: string;
  originName: string;
  originLat?: number;
  originLng?: number;
  destName: string;
  departureTime: string;
  totalSeats: number;
  availableSeats: number;
  price: number;
  instantBooking: boolean;
  liveLocationSharingEnabled: boolean;
  maxLuggageUnits: number;
  usedLuggageUnits: number;
  standbyCount: number;
  amenities: string[];
  status: string;
  driverAverageRating: number | null;
  driverReviewCount: number;
  vehicle: {
    make: string;
    model: string;
    year: number;
    color: string;
    plateNumber: string;
    trunkDescription: string;
  } | null;
  driver: {
    id: string;
    name: string;
    kycStatus: string;
    bio: string;
  };
}

const LUGGAGE_TIERS: Array<{ size: LuggageSizeType; units: number }> = [
  { size: "NONE", units: 0 },
  { size: "SMALL", units: 1 },
  { size: "MEDIUM", units: 2 },
  { size: "LARGE", units: 3 },
];

interface RideDetailPanelProps {
  rideId: string;
  defaultPickupLat?: number;
  defaultPickupLng?: number;
  defaultPickupName?: string;
  onClose: () => void;
  onBooked?: (bookingId?: string) => void;
}

export function RideDetailPanel({
  rideId,
  defaultPickupLat,
  defaultPickupLng,
  defaultPickupName,
  onClose,
  onBooked,
}: RideDetailPanelProps) {
  const router = useRouter();
  const { lang, isRTL, t } = useDirection();
  const locale = lang === "ar" ? "ar-EG" : "en-US";

  const [ride, setRide] = useState<RideDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [seatsInput, setSeatsInput] = useState("1");
  const [luggageSize, setLuggageSize] = useState<LuggageSizeType>("SMALL");
  const [fit, setFit] = useState<LuggageFitResult | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [offeredPrice, setOfferedPrice] = useState<number | null>(null);
  const [pickupName, setPickupName] = useState("");
  const [pickupLat, setPickupLat] = useState<number | null>(null);
  const [pickupLng, setPickupLng] = useState<number | null>(null);
  const [locatingPickup, setLocatingPickup] = useState(false);

  const parsedSeats = Number(seatsInput);
  const validSeats =
    seatsInput.trim() !== "" &&
    Number.isInteger(parsedSeats) &&
    parsedSeats >= 1
      ? parsedSeats
      : null;
  const seatsRequested = validSeats ?? 1;

  const loadRide = useCallback(async () => {
    setLoading(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch(`/api/rides/${rideId}`);
      if (res.ok) {
        const data = await res.json();
        setRide(data.ride);
        setOfferedPrice(data.ride?.price ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, [rideId]);

  useEffect(() => {
    loadRide();
  }, [loadRide]);

  useEffect(() => {
    if (!ride || validSeats === null) return;
    const controller = new AbortController();

    fetch(`/api/rides/${rideId}/luggage-check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ luggageSize, seatsRequested: validSeats }),
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!controller.signal.aborted && d?.fit) {
          setFit(d.fit);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [rideId, ride, luggageSize, validSeats]);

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

  async function handleBook() {
    setErr("");
    setMsg("");
    setSubmitting(true);
    try {
      const finalPickupLat =
        pickupLat ?? defaultPickupLat ?? ride?.originLat ?? undefined;
      const finalPickupLng =
        pickupLng ?? defaultPickupLng ?? ride?.originLng ?? undefined;
      const finalPickupName =
        pickupName.trim() || defaultPickupName || ride?.originName || undefined;

      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rideId,
          seatsRequested,
          luggageSize,
          ...(offeredPrice && offeredPrice > 0 ? { offeredPrice } : {}),
          ...(finalPickupName ? { pickupName: finalPickupName } : {}),
          ...(finalPickupLat != null && finalPickupLng != null
            ? { pickupLat: finalPickupLat, pickupLng: finalPickupLng }
            : {}),
        }),
      });
      const data = await res.json();
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) {
        setErr(translateApiError(data.error || "Booking failed", lang));
        return;
      }
      onBooked?.(data.booking.id);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStandby() {
    setErr("");
    setMsg("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/standby", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rideId, seatsRequested, luggageSize }),
      });
      const data = await res.json();
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) {
        setErr(translateApiError(data.error || "Could not join standby", lang));
        return;
      }
      setMsg(t.rideDetail.standbyJoinedMsg);
      loadRide();
      onBooked?.();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOpenChat() {
    setErr("");
    const res = await fetch("/api/chats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rideId }),
    });
    if (res.status === 401) {
      router.push("/login");
      return;
    }
    const data = await res.json();
    if (!res.ok) {
      setErr(translateApiError(data.error || "Could not open chat", lang));
      return;
    }
    router.push(`/chat?roomId=${data.room.id}`);
  }

  if (loading || !ride) {
    return (
      <div className="flex h-full flex-col justify-between p-4">
        <div className="space-y-3">
          <div className="h-6 w-2/3 animate-pulse rounded bg-[#E9EEF5]" />
          <div className="h-24 animate-pulse rounded-[12px] bg-[#E9EEF5]" />
          <div className="h-24 animate-pulse rounded-[12px] bg-[#E9EEF5]" />
        </div>
      </div>
    );
  }

  const isFull = ride.availableSeats <= 0;
  const localizedFit = fit ? formatLuggageFit(fit, lang) : null;

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#DCE3EE] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label={t.rideDetail.backToRides}
            title={t.rideDetail.backToRides}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F7F9FC] text-[#050412] hover:bg-[#E9EEF5] lg:hidden"
          >
            <ArrowLeft className={`h-4 w-4 ${isRTL ? "rotate-180" : ""}`} />
          </button>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#1E90FF]">
              {t.rideDetail.panelTitle}
            </p>
            <p className="truncate text-sm font-bold text-[#050412]">
              {translatePlaceName(ride.originName, lang)} {routeArrow(lang)}{" "}
              {translatePlaceName(ride.destName, lang)}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Link
            href={`/rides/${ride.id}`}
            title={t.rideDetail.fullPageTitle}
            className="rounded-full p-1.5 text-[#5E6878] hover:bg-[#E9EEF5]"
          >
            <ExternalLink className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.rideDetail.closeAria}
            className="rounded-full p-1.5 text-[#5E6878] hover:bg-[#E9EEF5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
        {/* Status & Schedule */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {ride.instantBooking && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF5FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E90FF]">
                <Zap className="h-3 w-3" /> {t.rideCard.instant}
              </span>
            )}
            {ride.liveLocationSharingEnabled && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#16A34A]">
                <Radio className="h-3 w-3" /> {t.rideDetail.liveEtaBadge}
              </span>
            )}
            <span className="rounded-full bg-[#E9EEF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#050412]">
              {isFull
                ? t.rideDetail.fullStandbyCount(ride.standbyCount)
                : t.rideDetail.seatsAvailableOf(
                    ride.availableSeats,
                    ride.totalSeats
                  )}
            </span>
          </div>

          <p className="flex items-center gap-1.5 text-xs font-medium text-[#5E6878]">
            <Clock className="h-3.5 w-3.5 text-[#1E90FF]" />
            {new Date(ride.departureTime).toLocaleString(locale)}
          </p>
        </div>

        {/* Driver Card */}
        <div className="rounded-[14px] border border-[#DCE3EE] bg-[#F7F9FC] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1">
                <span className="text-sm font-bold text-[#050412]">
                  {ride.driver.name}
                </span>
                {ride.driver.kycStatus === "VERIFIED" && (
                  <BadgeCheck className="h-4 w-4 text-[#1E90FF]" />
                )}
              </div>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-[#5E6878]">
                <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                <span className="font-semibold text-[#050412]">
                  {ride.driverAverageRating !== null
                    ? ride.driverAverageRating.toFixed(1)
                    : t.rideCard.newDriver}
                </span>
                <span>({ride.driverReviewCount})</span>
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenChat}
              className="along-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              {t.rideDetail.chatBtn}
            </button>
          </div>

          {ride.vehicle && (
            <p className="mt-2.5 border-t border-[#DCE3EE] pt-2 text-xs text-[#5E6878]">
              <strong className="text-[#050412]">
                {ride.vehicle.color} {ride.vehicle.make} {ride.vehicle.model}
              </strong>{" "}
              • {ride.vehicle.plateNumber}
              <br />
              {t.rideDetail.trunkPrefix} {ride.vehicle.trunkDescription}
            </p>
          )}
        </div>

        {/* Amenities */}
        {ride.amenities.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {ride.amenities.map((a) => (
              <span
                key={a}
                className="rounded-full bg-[#E9EEF5] px-2.5 py-1 text-[11px] font-semibold text-[#5E6878]"
              >
                {translateAmenity(a, lang)}
              </span>
            ))}
          </div>
        )}

        {/* Seats & Smart Luggage Fit Check */}
        <div className="space-y-3 rounded-[14px] border border-[#DCE3EE] p-3.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-[#050412]">
              {t.rideDetail.seatsShort}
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
              className="w-20 rounded-[10px] border border-[#DCE3EE] px-2.5 py-1 text-center text-sm font-bold"
            />
          </div>

          <div>
            <p className="mb-1.5 flex items-center gap-1 text-xs font-bold text-[#050412]">
              <Briefcase className="h-3.5 w-3.5 text-[#1E90FF]" />
              {t.rideDetail.luggageTitle}
            </p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {LUGGAGE_TIERS.map((tier) => {
                const active = luggageSize === tier.size;
                return (
                  <button
                    key={tier.size}
                    type="button"
                    onClick={() => setLuggageSize(tier.size)}
                    className={`rounded-[10px] border px-2 py-2 text-center text-xs font-semibold transition ${
                      active
                        ? "border-[#1E90FF] bg-[#EBF5FF] text-[#1E90FF]"
                        : "border-[#DCE3EE] bg-white text-[#5E6878]"
                    }`}
                  >
                    <div>{translateLuggageSize(tier.size, lang)}</div>
                    <div className="text-[10px] opacity-80">
                      {lang === "ar" ? `${tier.units} وحدة` : `${tier.units}u`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {fit && localizedFit && (
            <div
              className={`flex items-start gap-2 rounded-[10px] p-2.5 text-xs font-medium ${
                fit.status === "FITS_COMFORTABLY"
                  ? "bg-[#DCFCE7] text-[#16A34A]"
                  : fit.status === "TIGHT_FIT"
                  ? "bg-[#FEF3C7] text-[#D97706]"
                  : "bg-[#FEE2E2] text-[#DC2626]"
              }`}
            >
              {fit.status === "FITS_COMFORTABLY" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <div>
                <p className="font-bold">{localizedFit.title}</p>
                <p>{localizedFit.message}</p>
              </div>
            </div>
          )}

          {/* inDrive Fare Offer & Optional Pickup Pin */}
          <div className="space-y-2.5 border-t border-[#DCE3EE] pt-3">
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
                <span className="min-w-[68px] text-center text-sm font-extrabold text-[#1E90FF]">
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

            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <MapPin className="pointer-events-none absolute top-1/2 start-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#5E6878]" />
                <input
                  type="text"
                  value={pickupName}
                  onChange={(e) => setPickupName(e.target.value)}
                  placeholder={t.liveTrip.pickupNotePlaceholder}
                  className="w-full rounded-[10px] border border-[#DCE3EE] bg-white py-1.5 pe-2.5 ps-8 text-xs text-[#050412] placeholder:text-[#94A3B8] focus:border-[#1E90FF] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleUseMyPickupGps}
                disabled={locatingPickup}
                className="inline-flex shrink-0 items-center gap-1 rounded-[10px] border border-[#DCE3EE] bg-[#E9EEF5] px-2.5 py-1.5 text-[11px] font-semibold text-[#050412] hover:bg-[#DCE3EE]"
              >
                <Crosshair className="h-3.5 w-3.5 text-[#1E90FF]" />
                {t.liveTrip.useMyGpsBtn}
              </button>
            </div>
          </div>
        </div>

        {err && (
          <div className="rounded-[12px] bg-[#FEE2E2] p-3 text-xs font-semibold text-[#DC2626]">
            {err}
          </div>
        )}
        {msg && (
          <div className="rounded-[12px] bg-[#DCFCE7] p-3 text-xs font-semibold text-[#16A34A]">
            {msg}
          </div>
        )}
      </div>

      {/* Sticky Bottom Action Bar (extra mobile clearance above floating liquid-glass dock) */}
      <div className="border-t border-[#DCE3EE] bg-white px-3.5 pt-3.5 pb-24 lg:pb-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase text-[#5E6878]">
              {t.rideDetail.totalFare}
            </p>
            <p className="text-lg font-extrabold text-[#050412]">
              {(offeredPrice ?? ride.price) * seatsRequested}{" "}
              <span className="text-xs font-semibold text-[#5E6878]">
                {t.rideCard.perSeat}
              </span>
            </p>
          </div>

          {!isFull ? (
            <button
              type="button"
              disabled={submitting || fit?.status === "EXCEEDS_CAPACITY"}
              onClick={handleBook}
              className="along-btn-primary flex-1 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? t.rideDetail.processing
                : fit?.status === "EXCEEDS_CAPACITY"
                ? t.rideDetail.exceedsTrunkShort
                : ride.instantBooking
                ? t.rideDetail.confirmInstantShort
                : t.rideDetail.requestSeatShort}
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleStandby}
              className="along-btn-primary flex-1 py-3 text-sm"
            >
              {submitting
                ? t.rideDetail.joiningQueue
                : t.rideDetail.joinStandbyShort}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
