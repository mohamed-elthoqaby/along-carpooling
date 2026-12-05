"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  CarFront,
  Check,
  CheckCircle2,
  Crosshair,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Play,
  Radio,
  Star,
  X,
} from "lucide-react";
import { useDirection } from "@/components/shell/DirectionContext";
import {
  routeArrow,
  translateApiError,
  translateBookingStatus,
  translateLuggageSize,
  translatePickupStage,
  translatePlaceName,
  translateRideStatus,
} from "@/lib/i18n";

export interface DriverBookingItem {
  id: string;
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
  status: string;
  createdAt: string;
  passenger: {
    id: string;
    name: string;
    phone: string;
    kycStatus: string;
    averageRating: number | null;
    reviewCount: number;
  };
}

export interface DriverLiveRide {
  id: string;
  originName: string;
  originLat: number;
  originLng: number;
  destName: string;
  destLat: number;
  destLng: number;
  departureTime: string;
  totalSeats: number;
  availableSeats: number;
  price: number;
  status: string;
  liveLocationSharingEnabled: boolean;
  driverLat: number | null;
  driverLng: number | null;
  driverHeading: number | null;
  driverLocationUpdatedAt: string | null;
}

export interface DriverLivePayload {
  ride: DriverLiveRide;
  pendingOffers: DriverBookingItem[];
  confirmedPassengers: DriverBookingItem[];
}

interface DriverActiveDrawerProps {
  rideId: string;
  onClose: () => void;
  onLiveUpdate?: (payload: DriverLivePayload | null) => void;
  onFocusPin?: (lat: number, lng: number) => void;
}

export function DriverActiveDrawer({
  rideId,
  onClose,
  onLiveUpdate,
  onFocusPin,
}: DriverActiveDrawerProps) {
  const router = useRouter();
  const { lang, t } = useDirection();

  const [ride, setRide] = useState<DriverLiveRide | null>(null);
  const [pendingOffers, setPendingOffers] = useState<DriverBookingItem[]>([]);
  const [confirmedPassengers, setConfirmedPassengers] = useState<
    DriverBookingItem[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"offers" | "passengers">("offers");
  const [counterInputs, setCounterInputs] = useState<Record<string, string>>({});
  const [openCounterId, setOpenCounterId] = useState<string | null>(null);
  const [confirmCancelRide, setConfirmCancelRide] = useState(false);
  const [confirmCancelPaxId, setConfirmCancelPaxId] = useState<string | null>(
    null
  );
  const [simStep, setSimStep] = useState(0);
  const lastGpsPushRef = useRef<number>(0);

  const loadDriverLive = useCallback(async () => {
    try {
      const res = await fetch(`/api/rides/${rideId}/driver-live`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(translateApiError(data.error || "Failed to load ride", lang));
        onLiveUpdate?.(null);
        return;
      }
      setRide(data.ride);
      setPendingOffers(data.pendingOffers ?? []);
      setConfirmedPassengers(data.confirmedPassengers ?? []);
      onLiveUpdate?.({
        ride: data.ride,
        pendingOffers: data.pendingOffers ?? [],
        confirmedPassengers: data.confirmedPassengers ?? [],
      });
      setError("");
    } catch {
      setError(t.rideDetail.networkErr);
    } finally {
      setLoading(false);
    }
  }, [lang, onLiveUpdate, rideId, router, t.rideDetail.networkErr]);

  useEffect(() => {
    loadDriverLive();
    const timer = setInterval(loadDriverLive, 3000);
    return () => clearInterval(timer);
  }, [loadDriverLive]);

  const pushDriverLocation = useCallback(
    async (lat: number, lng: number, heading?: number) => {
      await fetch(`/api/rides/${rideId}/location`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat,
          lng,
          ...(heading != null && !Number.isNaN(heading) ? { heading } : {}),
        }),
      });
      await loadDriverLive();
    },
    [loadDriverLive, rideId]
  );

  // Throttled geolocation watchPosition (every 4s) when live sharing is enabled
  useEffect(() => {
    if (
      !ride?.liveLocationSharingEnabled ||
      ride.status !== "OPEN" ||
      typeof navigator === "undefined" ||
      !navigator.geolocation
    ) {
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastGpsPushRef.current < 4000) return;
        lastGpsPushRef.current = now;
        pushDriverLocation(
          pos.coords.latitude,
          pos.coords.longitude,
          pos.coords.heading ?? undefined
        ).catch(() => {});
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 3000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [ride?.liveLocationSharingEnabled, ride?.status, pushDriverLocation]);

  async function handleToggleGpsSharing() {
    if (!ride) return;
    setBusyId("gps-toggle");
    try {
      await fetch(`/api/rides/${ride.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          liveLocationSharingEnabled: !ride.liveLocationSharingEnabled,
        }),
      });
      await loadDriverLive();
    } finally {
      setBusyId(null);
    }
  }

  function handlePingGpsNow() {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        pushDriverLocation(
          pos.coords.latitude,
          pos.coords.longitude,
          pos.coords.heading ?? undefined
        ).catch(() => {});
      },
      () => {}
    );
  }

  async function handleSimulateMove() {
    if (!ride) return;
    const nextStep = (simStep + 1) % 7;
    setSimStep(nextStep);
    const ratio = (nextStep + 1) / 7;
    const lat = ride.originLat + (ride.destLat - ride.originLat) * ratio;
    const lng = ride.originLng + (ride.destLng - ride.originLng) * ratio;
    setBusyId("sim-gps");
    try {
      await pushDriverLocation(lat, lng, 0);
    } finally {
      setBusyId(null);
    }
  }

  async function handleOfferAction(
    bookingId: string,
    action: "ACCEPT" | "COUNTER_OFFER" | "REJECT"
  ) {
    setBusyId(bookingId);
    setError("");
    try {
      const counterVal = Number(counterInputs[bookingId]);
      const res = await fetch(`/api/bookings/${bookingId}/respond`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(action === "COUNTER_OFFER"
            ? { counterOfferPrice: counterVal }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(translateApiError(data.error || "Action failed", lang));
        return;
      }
      if (action === "COUNTER_OFFER") setOpenCounterId(null);
      await loadDriverLive();
    } finally {
      setBusyId(null);
    }
  }

  async function handlePickupStage(
    bookingId: string,
    stage: "EN_ROUTE" | "ARRIVED" | "BOARDED" | "COMPLETED"
  ) {
    setBusyId(bookingId);
    setError("");
    try {
      const res = await fetch(`/api/bookings/${bookingId}/pickup-stage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(translateApiError(data.error || "Stage update failed", lang));
        return;
      }
      await loadDriverLive();
    } finally {
      setBusyId(null);
    }
  }

  async function handleOpenChat(passengerId: string) {
    if (!ride) return;
    try {
      const res = await fetch("/api/chats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rideId: ride.id, otherUserId: passengerId }),
      });
      if (res.ok) {
        const data = await res.json();
        router.push(`/chat?roomId=${data.room.id}`);
        return;
      }
    } catch {
      // Fallback
    }
    router.push("/chat");
  }

  async function handleStartHeading() {
    if (!ride) return;
    setBusyId("trip-cta");
    try {
      if (!ride.liveLocationSharingEnabled) {
        await fetch(`/api/rides/${ride.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ liveLocationSharingEnabled: true }),
        });
      }
      for (const p of confirmedPassengers) {
        if (p.pickupStage === "WAITING") {
          await fetch(`/api/bookings/${p.id}/pickup-stage`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ stage: "EN_ROUTE" }),
          });
        }
      }
      await loadDriverLive();
    } finally {
      setBusyId(null);
    }
  }

  async function handleCompleteRide() {
    if (!ride) return;
    setBusyId("trip-cta");
    try {
      const res = await fetch(`/api/rides/${ride.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "COMPLETED" }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(translateApiError(data.error || "Failed to complete ride", lang));
      } else {
        await loadDriverLive();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancelRide() {
    if (!ride) return;
    setBusyId("cancel-ride");
    setError("");
    try {
      const res = await fetch(`/api/rides/${ride.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CANCELLED" }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(translateApiError(data.error || "Failed to cancel ride", lang));
      } else {
        setConfirmCancelRide(false);
        await loadDriverLive();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancelPassengerBooking(bookingId: string) {
    setBusyId(bookingId);
    setError("");
    try {
      const res = await fetch(`/api/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CANCELLED" }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(translateApiError(data.error || "Failed to cancel booking", lang));
      } else {
        setConfirmCancelPaxId(null);
        await loadDriverLive();
      }
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-sm font-medium text-[#5E6878]">
        {t.liveTrip.loading}
      </div>
    );
  }

  if (!ride) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm font-semibold text-[#DC2626]">
          {error || (lang === "ar" ? "الرحلة غير موجودة" : "Ride not found")}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="along-btn-primary px-5 py-2.5 text-sm"
        >
          {t.driverLive.backToExplore}
        </button>
      </div>
    );
  }

  const hasWaitingPassengers = confirmedPassengers.some(
    (p) => p.pickupStage === "WAITING"
  );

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
          {t.driverLive.backToExplore}
        </button>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#050412] px-3 py-1 text-xs font-bold text-white">
          <CarFront className="h-3.5 w-3.5 text-[#8DCCFF]" />
          {t.driverLive.modeBadge}
        </span>
      </div>

      {/* Scrollable Body (pb-24 clears mobile liquid-glass dock) */}
      <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto p-4 pb-24 lg:pb-6">
        {/* Prominent Base Price + Route Card */}
        <div className="space-y-2.5 rounded-[14px] border border-[#DCE3EE] bg-[#F8FAFC] p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-[#050412]">
                {translatePlaceName(ride.originName, lang)} {routeArrow(lang)}{" "}
                {translatePlaceName(ride.destName, lang)}
              </h2>
              <p className="mt-1 text-[11px] font-semibold text-[#5E6878]">
                {t.rideCard.seatsLeft(ride.availableSeats)} •{" "}
                {translateRideStatus(ride.status, lang)}
              </p>
            </div>
          </div>

          {/* Highlighted Driver Base Price Badge */}
          <div className="flex items-center justify-between rounded-[12px] bg-[#EBF5FF] px-3.5 py-2 ring-1 ring-[#1E90FF]/20">
            <span className="text-xs font-bold text-[#050412]">
              {lang === "ar" ? "سعرك المحدد:" : "Your Base Price:"}
            </span>
            <span className="text-sm font-extrabold text-[#1E90FF]">
              {ride.price} {t.rideCard.perSeat} /{" "}
              {lang === "ar" ? "مقعد" : "seat"}
            </span>
          </div>

          {/* Live GPS Controls */}
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <button
              type="button"
              disabled={busyId === "gps-toggle"}
              onClick={handleToggleGpsSharing}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                ride.liveLocationSharingEnabled
                  ? "bg-[#DCFCE7] text-[#166534]"
                  : "bg-[#E9EEF5] text-[#5E6878]"
              }`}
            >
              <Radio
                className={`h-3 w-3 ${
                  ride.liveLocationSharingEnabled ? "animate-pulse" : ""
                }`}
              />
              {t.driverLive.shareGpsLabel}
            </button>
            <button
              type="button"
              onClick={handlePingGpsNow}
              className="inline-flex items-center gap-1 rounded-full border border-[#DCE3EE] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#050412] hover:bg-[#E9EEF5]"
            >
              <Crosshair className="h-3 w-3 text-[#1E90FF]" />
              {t.driverLive.pingGpsBtn}
            </button>
            <button
              type="button"
              disabled={busyId === "sim-gps"}
              onClick={handleSimulateMove}
              className="inline-flex items-center gap-1 rounded-full border border-[#DCE3EE] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#050412] hover:bg-[#E9EEF5]"
            >
              <Navigation className="h-3 w-3 text-[#1E90FF]" />
              {t.driverLive.simulateMoveBtn}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-[12px] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]">
            {error}
          </div>
        )}

        {/* Tabs: Incoming Offers | Confirmed Passengers */}
        <div className="flex gap-1.5 rounded-xl bg-[#E9EEF5] p-1">
          <button
            type="button"
            onClick={() => setActiveTab("offers")}
            className={`flex-1 rounded-lg py-2 text-xs font-extrabold transition ${
              activeTab === "offers"
                ? "bg-white text-[#050412] shadow-sm"
                : "text-[#5E6878]"
            }`}
          >
            {t.driverLive.offersTab(pendingOffers.length)}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("passengers")}
            className={`flex-1 rounded-lg py-2 text-xs font-extrabold transition ${
              activeTab === "passengers"
                ? "bg-white text-[#050412] shadow-sm"
                : "text-[#5E6878]"
            }`}
          >
            {t.driverLive.passengersTab(confirmedPassengers.length)}
          </button>
        </div>

        {/* Tab 1: Incoming Offers */}
        {activeTab === "offers" && (
          <div className="space-y-3">
            {pendingOffers.length === 0 ? (
              <div className="rounded-[14px] border border-[#DCE3EE] p-5 text-center text-xs font-medium text-[#5E6878]">
                {t.driverLive.noOffers}
              </div>
            ) : (
              pendingOffers.map((offer) => {
                const offered = offer.offeredPrice ?? ride.price;
                const priceDiffers = offered !== ride.price;
                return (
                  <div
                    key={offer.id}
                    onClick={() =>
                      onFocusPin?.(
                        offer.pickupLat ?? ride.originLat,
                        offer.pickupLng ?? ride.originLng
                      )
                    }
                    className="cursor-pointer space-y-2.5 rounded-[14px] border border-[#DCE3EE] bg-white p-3.5 shadow-sm transition hover:border-[#1E90FF]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1">
                          <span className="text-sm font-extrabold text-[#050412]">
                            {offer.passenger.name}
                          </span>
                          {offer.passenger.kycStatus === "VERIFIED" && (
                            <BadgeCheck className="h-4 w-4 text-[#1E90FF]" />
                          )}
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#D97706]">
                            <Star className="h-3 w-3 fill-current" />
                            {offer.passenger.averageRating ?? t.rideCard.newDriver}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#5E6878]">
                          {offer.seatsRequested} {lang === "ar" ? "مقعد" : "seat"} •{" "}
                          {translateLuggageSize(offer.luggageSize, lang)}
                        </p>
                        {offer.pickupName && (
                          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#050412]">
                            <MapPin className="h-3 w-3 text-[#1E90FF]" />
                            {offer.pickupName}
                          </p>
                        )}
                      </div>
                      <span className="rounded-full bg-[#E9EEF5] px-2.5 py-0.5 text-[10px] font-bold text-[#5E6878]">
                        {translateBookingStatus(offer.status, lang)}
                      </span>
                    </div>

                    {/* Side-by-side price comparison */}
                    <div className="grid grid-cols-2 gap-2 rounded-[10px] bg-[#F8FAFC] p-2 text-center">
                      <div>
                        <p className="text-[10px] font-semibold text-[#5E6878]">
                          {lang === "ar" ? "عرض الراكب" : "Passenger Offer"}
                        </p>
                        <p
                          className={`text-sm font-extrabold ${
                            priceDiffers ? "text-[#D97706]" : "text-[#16A34A]"
                          }`}
                        >
                          {offered} {t.rideCard.perSeat}
                        </p>
                      </div>
                      <div className="border-s border-[#DCE3EE]">
                        <p className="text-[10px] font-semibold text-[#5E6878]">
                          {lang === "ar" ? "سعرك المحدد" : "Your Base Price"}
                        </p>
                        <p className="text-sm font-extrabold text-[#1E90FF]">
                          {ride.price} {t.rideCard.perSeat}
                        </p>
                      </div>
                    </div>

                    {offer.status === "COUNTER_OFFERED" ? (
                      <p className="rounded-[10px] bg-[#FEF3C7] px-3 py-1.5 text-xs font-semibold text-[#92400E]">
                        {t.liveTrip.counterTitle}: {offer.counterOfferPrice}{" "}
                        {t.rideCard.perSeat}
                      </p>
                    ) : (
                      <>
                        <div
                          className="flex flex-wrap gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            disabled={busyId === offer.id}
                            onClick={() => handleOfferAction(offer.id, "ACCEPT")}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-[10px] bg-[#16A34A] px-2.5 py-2 text-xs font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {t.driverLive.acceptBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenCounterId((curr) =>
                                curr === offer.id ? null : offer.id
                              )
                            }
                            className="along-btn-secondary px-3 py-2 text-xs"
                          >
                            {t.driverLive.counterBtn}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === offer.id}
                            onClick={() => handleOfferAction(offer.id, "REJECT")}
                            className="inline-flex items-center gap-1 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-2 text-xs font-bold text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            {t.driverLive.rejectBtn}
                          </button>
                        </div>

                        {openCounterId === offer.id && (
                          <div
                            className="flex items-center gap-2 border-t border-[#DCE3EE] pt-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="number"
                              min={10}
                              value={counterInputs[offer.id] ?? ""}
                              onChange={(e) =>
                                setCounterInputs((prev) => ({
                                  ...prev,
                                  [offer.id]: e.target.value,
                                }))
                              }
                              placeholder={`${ride.price}`}
                              className="w-24 rounded-[10px] border border-[#DCE3EE] px-2.5 py-1.5 text-xs font-bold focus:border-[#1E90FF] focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={
                                busyId === offer.id ||
                                !counterInputs[offer.id] ||
                                Number(counterInputs[offer.id]) <= 0
                              }
                              onClick={() =>
                                handleOfferAction(offer.id, "COUNTER_OFFER")
                              }
                              className="along-btn-primary px-3.5 py-1.5 text-xs disabled:opacity-50"
                            >
                              {t.driverLive.sendCounterBtn}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Tab 2: Confirmed Passengers */}
        {activeTab === "passengers" && (
          <div className="space-y-3">
            {confirmedPassengers.length === 0 ? (
              <div className="rounded-[14px] border border-[#DCE3EE] p-5 text-center text-xs font-medium text-[#5E6878]">
                {t.driverLive.noPassengers}
              </div>
            ) : (
              confirmedPassengers.map((p) => (
                <div
                  key={p.id}
                  onClick={() =>
                    onFocusPin?.(
                      p.pickupLat ?? ride.originLat,
                      p.pickupLng ?? ride.originLng
                    )
                  }
                  className="cursor-pointer space-y-2.5 rounded-[14px] border border-[#DCE3EE] bg-white p-3.5 shadow-sm transition hover:border-[#1E90FF]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-extrabold text-[#050412]">
                          {p.passenger.name}
                        </span>
                        <span className="rounded-full bg-[#EBF5FF] px-2 py-0.5 text-[10px] font-bold text-[#1E90FF]">
                          {translatePickupStage(p.pickupStage, lang)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#16A34A]">
                        {lang === "ar"
                          ? `تم الاتفاق على: ${p.agreedPrice ?? ride.price} ج.م`
                          : `Agreed: ${p.agreedPrice ?? ride.price} EGP`}{" "}
                        • {p.seatsRequested} {lang === "ar" ? "مقعد" : "seat"}
                      </p>
                      {p.pickupName && (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#5E6878]">
                          <MapPin className="h-3 w-3 text-[#1E90FF]" />
                          {p.pickupName}
                        </p>
                      )}
                    </div>

                    <div
                      className="flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {p.passenger.phone && (
                        <a
                          href={`tel:${p.passenger.phone}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE3EE] bg-white text-[#1E90FF] hover:bg-[#E9EEF5]"
                          title={p.passenger.phone}
                        >
                          <Phone className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenChat(p.passenger.id)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#E9EEF5] px-2.5 py-1.5 text-[11px] font-bold text-[#050412] hover:bg-[#DCE3EE]"
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-[#1E90FF]" />
                        {t.rideDetail.chatBtn}
                      </button>
                    </div>
                  </div>

                  {p.pickupStage === "PASSENGER_COMING" && (
                    <div className="flex items-center gap-2 rounded-[10px] bg-[#DCFCE7] px-3 py-1.5 text-xs font-extrabold text-[#166534]">
                      <CheckCircle2 className="h-4 w-4 animate-bounce" />
                      {t.driverLive.passengerComingBadge}
                    </div>
                  )}

                  {ride.status === "OPEN" && (
                    <div
                      className="space-y-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex gap-2">
                        {(p.pickupStage === "WAITING" ||
                          p.pickupStage === "EN_ROUTE") && (
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => handlePickupStage(p.id, "ARRIVED")}
                            className="along-btn-primary flex-1 py-2 text-xs disabled:opacity-50"
                          >
                            {t.driverLive.arrivedBtn}
                          </button>
                        )}
                        {(p.pickupStage === "ARRIVED" ||
                          p.pickupStage === "PASSENGER_COMING") && (
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => handlePickupStage(p.id, "BOARDED")}
                            className="flex-1 rounded-[10px] bg-[#16A34A] py-2 text-xs font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
                          >
                            {t.driverLive.pickedUpBtn}
                          </button>
                        )}
                        {confirmCancelPaxId !== p.id && (
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => setConfirmCancelPaxId(p.id)}
                            className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-bold text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-50"
                          >
                            {lang === "ar" ? "إلغاء" : "Cancel"}
                          </button>
                        )}
                      </div>
                      {confirmCancelPaxId === p.id && (
                        <div className="flex items-center gap-2 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] p-2">
                          <span className="flex-1 text-[11px] font-bold text-[#991B1B]">
                            {lang === "ar"
                              ? "إلغاء حجز هذا الراكب؟"
                              : "Cancel this passenger's booking?"}
                          </span>
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => handleCancelPassengerBooking(p.id)}
                            className="rounded-[8px] bg-[#DC2626] px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            {lang === "ar" ? "تأكيد" : "Confirm"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelPaxId(null)}
                            className="rounded-[8px] bg-white px-2.5 py-1 text-[11px] font-bold text-[#050412] ring-1 ring-[#DCE3EE]"
                          >
                            {lang === "ar" ? "تراجع" : "Back"}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Bottom Trip Lifecycle CTAs */}
        {ride.status === "OPEN" ? (
          <div className="flex flex-col gap-2 pt-1">
            {hasWaitingPassengers && (
              <button
                type="button"
                disabled={busyId === "trip-cta"}
                onClick={handleStartHeading}
                className="along-btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-xs font-extrabold disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                {t.driverLive.startHeadingBtn}
              </button>
            )}
            <button
              type="button"
              disabled={busyId === "trip-cta"}
              onClick={handleCompleteRide}
              className="flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#050412] py-2.5 text-xs font-extrabold text-white hover:bg-[#1E293B] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
              {t.driverLive.completeTripBtn}
            </button>

            {!confirmCancelRide ? (
              <button
                type="button"
                disabled={busyId === "cancel-ride"}
                onClick={() => setConfirmCancelRide(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] py-2.5 text-xs font-bold text-[#DC2626] transition hover:bg-[#FEE2E2] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
                {lang === "ar" ? "إلغاء الرحلة بالكامل" : "Cancel Entire Trip"}
              </button>
            ) : (
              <div className="space-y-2 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-center">
                <p className="text-xs font-bold text-[#991B1B]">
                  {lang === "ar"
                    ? "هل أنت متأكد من إلغاء هذه الرحلة لجميع الركاب؟"
                    : "Are you sure you want to cancel this trip for all passengers?"}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busyId === "cancel-ride"}
                    onClick={handleCancelRide}
                    className="flex-1 rounded-[10px] bg-[#DC2626] py-2 text-xs font-bold text-white hover:bg-[#B91C1C] disabled:opacity-50"
                  >
                    {lang === "ar" ? "تأكيد الإلغاء" : "Confirm Cancel"}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === "cancel-ride"}
                    onClick={() => setConfirmCancelRide(false)}
                    className="flex-1 rounded-[10px] border border-[#DCE3EE] bg-white py-2 text-xs font-bold text-[#050412] hover:bg-[#E9EEF5]"
                  >
                    {lang === "ar" ? "تراجع" : "Keep Trip"}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2 rounded-[14px] border border-[#DCE3EE] bg-[#F8FAFC] p-4 text-center">
            <p className="text-xs font-extrabold text-[#050412]">
              {translateRideStatus(ride.status, lang)}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="along-btn-primary w-full py-2 text-xs"
            >
              {t.driverLive.backToExplore}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
