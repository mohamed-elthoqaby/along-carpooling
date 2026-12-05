"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { AlongMap, MapPointItem } from "@/components/map/AlongMap";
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

interface DriverBookingItem {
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

interface DriverLiveRide {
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

export default function DriverActiveRidePage() {
  const { rideId } = useParams<{ rideId: string }>();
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
        return;
      }
      setRide(data.ride);
      setPendingOffers(data.pendingOffers ?? []);
      setConfirmedPassengers(data.confirmedPassengers ?? []);
      setError("");
    } catch {
      setError(t.rideDetail.networkErr);
    } finally {
      setLoading(false);
    }
  }, [lang, rideId, router, t.rideDetail.networkErr]);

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

  const mapPoints = useMemo<MapPointItem[]>(() => {
    if (!ride) return [];
    const pts: MapPointItem[] = [
      {
        id: "driver-car",
        lat: ride.driverLat ?? ride.originLat,
        lng: ride.driverLng ?? ride.originLng,
        label: t.driverLive.myCarPin,
        kind: "car",
      },
    ];
    for (const offer of pendingOffers) {
      pts.push({
        id: `offer-${offer.id}`,
        lat: offer.pickupLat ?? ride.originLat,
        lng: offer.pickupLng ?? ride.originLng,
        label: `${offer.passenger.name} (${offer.offeredPrice ?? ride.price} ${t.rideCard.perSeat})`,
        kind: "offer",
      });
    }
    for (const p of confirmedPassengers) {
      pts.push({
        id: `pax-${p.id}`,
        lat: p.pickupLat ?? ride.originLat,
        lng: p.pickupLng ?? ride.originLng,
        label: p.pickupName || p.passenger.name,
        kind: "passenger",
      });
    }
    return pts;
  }, [
    ride,
    pendingOffers,
    confirmedPassengers,
    t.driverLive.myCarPin,
    t.rideCard.perSeat,
  ]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-center text-sm text-[#5E6878]">
        {t.liveTrip.loading}
      </div>
    );
  }

  if (!ride) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="along-card p-6 text-center">
          <p className="text-sm font-semibold text-[#DC2626]">
            {error || (lang === "ar" ? "الرحلة غير موجودة" : "Ride not found")}
          </p>
          <Link
            href="/"
            className="along-btn-primary mt-4 inline-flex px-5 py-2.5 text-sm"
          >
            {t.driverLive.backToExplore}
          </Link>
        </div>
      </div>
    );
  }

  const hasWaitingPassengers = confirmedPassengers.some(
    (p) => p.pickupStage === "WAITING"
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 pb-28">
      {/* Top Driver Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3EE] bg-white px-3.5 py-1.5 text-xs font-bold text-[#050412] hover:bg-[#E9EEF5]"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            {t.driverLive.backToExplore}
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#050412] px-3 py-1 text-xs font-bold text-white">
            <CarFront className="h-3.5 w-3.5 text-[#8DCCFF]" />
            {t.driverLive.modeBadge}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#EBF5FF] px-3 py-1 text-xs font-bold text-[#1E90FF]">
            {t.rideCard.seatsLeft(ride.availableSeats)}
          </span>
          <span className="rounded-full bg-[#E9EEF5] px-3 py-1 text-xs font-bold text-[#050412]">
            {translateRideStatus(ride.status, lang)}
          </span>
        </div>
      </div>

      {/* Route + GPS Sharing Card */}
      <div className="along-card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold text-[#050412]">
              {translatePlaceName(ride.originName, lang)} {routeArrow(lang)}{" "}
              {translatePlaceName(ride.destName, lang)}
            </h1>
            <p className="mt-0.5 text-xs text-[#5E6878]">
              {ride.price} {t.rideCard.perSeat}/{lang === "ar" ? "مقعد" : "seat"}
            </p>
          </div>

          <button
            type="button"
            disabled={busyId === "gps-toggle"}
            onClick={handleToggleGpsSharing}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition ${
              ride.liveLocationSharingEnabled
                ? "bg-[#DCFCE7] text-[#166534]"
                : "bg-[#E9EEF5] text-[#5E6878]"
            }`}
          >
            <Radio
              className={`h-3.5 w-3.5 ${
                ride.liveLocationSharingEnabled ? "animate-pulse" : ""
              }`}
            />
            {t.driverLive.shareGpsLabel}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handlePingGpsNow}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3EE] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#050412] hover:bg-[#E9EEF5]"
          >
            <Crosshair className="h-3.5 w-3.5 text-[#1E90FF]" />
            {t.driverLive.pingGpsBtn}
          </button>
          <button
            type="button"
            disabled={busyId === "sim-gps"}
            onClick={handleSimulateMove}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3EE] bg-[#F8FAFC] px-3.5 py-1.5 text-xs font-semibold text-[#050412] hover:bg-[#E9EEF5]"
          >
            <Navigation className="h-3.5 w-3.5 text-[#1E90FF]" />
            {t.driverLive.simulateMoveBtn}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-[12px] bg-[#FEE2E2] px-4 py-2.5 text-xs font-semibold text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Live Map */}
      <div className="along-card overflow-hidden p-0">
        <div className="h-[300px] w-full">
          <AlongMap
            center={[ride.driverLat ?? ride.originLat, ride.driverLng ?? ride.originLng]}
            zoom={11}
            heightClass="h-[300px]"
            points={mapPoints}
            selectedRoute={{
              id: ride.id,
              originLat: ride.originLat,
              originLng: ride.originLng,
              destLat: ride.destLat,
              destLng: ride.destLng,
            }}
          />
        </div>
      </div>

      {/* Tabs: Incoming Offers | Confirmed Passengers */}
      <div className="flex gap-2 rounded-2xl bg-[#E9EEF5] p-1">
        <button
          type="button"
          onClick={() => setActiveTab("offers")}
          className={`flex-1 rounded-xl py-2.5 text-xs font-extrabold transition ${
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
          className={`flex-1 rounded-xl py-2.5 text-xs font-extrabold transition ${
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
            <div className="along-card p-6 text-center text-sm text-[#5E6878]">
              {t.driverLive.noOffers}
            </div>
          ) : (
            pendingOffers.map((offer) => (
              <div key={offer.id} className="along-card space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-extrabold text-[#050412]">
                        {offer.passenger.name}
                      </span>
                      {offer.passenger.kycStatus === "VERIFIED" && (
                        <BadgeCheck className="h-4 w-4 text-[#1E90FF]" />
                      )}
                      <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#D97706]">
                        <Star className="h-3.5 w-3.5 fill-current" />
                        {offer.passenger.averageRating ?? t.rideCard.newDriver}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#5E6878]">
                      {offer.seatsRequested} {lang === "ar" ? "مقعد" : "seat"} •{" "}
                      {translateLuggageSize(offer.luggageSize, lang)}
                      {offer.pickupName && (
                        <span className="ms-2 inline-flex items-center gap-1 font-semibold text-[#050412]">
                          <MapPin className="h-3 w-3 text-[#1E90FF]" />
                          {offer.pickupName}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="text-end">
                    <span className="inline-block rounded-full bg-[#EBF5FF] px-3 py-1 text-sm font-extrabold text-[#1E90FF]">
                      {t.driverLive.offeredFare}:{" "}
                      {offer.offeredPrice ?? ride.price} {t.rideCard.perSeat}
                    </span>
                    <p className="mt-1 text-[11px] text-[#5E6878]">
                      {t.driverLive.baseFare}: {ride.price} {t.rideCard.perSeat} •{" "}
                      {translateBookingStatus(offer.status, lang)}
                    </p>
                  </div>
                </div>

                {offer.status === "COUNTER_OFFERED" ? (
                  <p className="rounded-[10px] bg-[#FEF3C7] px-3 py-2 text-xs font-semibold text-[#92400E]">
                    {t.liveTrip.counterTitle}: {offer.counterOfferPrice}{" "}
                    {t.rideCard.perSeat}
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === offer.id}
                        onClick={() => handleOfferAction(offer.id, "ACCEPT")}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-[#16A34A] px-3 py-2 text-xs font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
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
                        className="along-btn-secondary px-4 py-2 text-xs"
                      >
                        {t.driverLive.counterBtn}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === offer.id}
                        onClick={() => handleOfferAction(offer.id, "REJECT")}
                        className="inline-flex items-center gap-1 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-bold text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        {t.driverLive.rejectBtn}
                      </button>
                    </div>

                    {openCounterId === offer.id && (
                      <div className="flex items-center gap-2 border-t border-[#DCE3EE] pt-2.5">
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
                          className="w-28 rounded-[10px] border border-[#DCE3EE] px-3 py-1.5 text-sm font-bold focus:border-[#1E90FF] focus:outline-none"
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
                          className="along-btn-primary px-4 py-1.5 text-xs disabled:opacity-50"
                        >
                          {t.driverLive.sendCounterBtn}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 2: Confirmed Passengers */}
      {activeTab === "passengers" && (
        <div className="space-y-3">
          {confirmedPassengers.length === 0 ? (
            <div className="along-card p-6 text-center text-sm text-[#5E6878]">
              {t.driverLive.noPassengers}
            </div>
          ) : (
            confirmedPassengers.map((p) => (
              <div key={p.id} className="along-card space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-[#050412]">
                        {p.passenger.name}
                      </span>
                      <span className="rounded-full bg-[#EBF5FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1E90FF]">
                        {translatePickupStage(p.pickupStage, lang)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#5E6878]">
                      {p.seatsRequested} {lang === "ar" ? "مقعد" : "seat"} • {p.totalFare}{" "}
                      {t.rideCard.perSeat}
                      {p.pickupName && (
                        <span className="ms-2 inline-flex items-center gap-1 font-semibold text-[#050412]">
                          <MapPin className="h-3 w-3 text-[#1E90FF]" />
                          {p.pickupName}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {p.passenger.phone && (
                      <a
                        href={`tel:${p.passenger.phone}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#DCE3EE] bg-white px-3 py-1.5 text-xs font-bold text-[#050412] hover:bg-[#E9EEF5]"
                      >
                        <Phone className="h-3.5 w-3.5 text-[#1E90FF]" />
                        <span dir="ltr">{p.passenger.phone}</span>
                      </a>
                    )}
                    <Link
                      href={`/messages?rideId=${ride.id}&userId=${p.passenger.id}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#E9EEF5] px-3 py-1.5 text-xs font-bold text-[#050412] hover:bg-[#DCE3EE]"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-[#1E90FF]" />
                      {t.rideDetail.chatBtn}
                    </Link>
                  </div>
                </div>

                {p.pickupStage === "PASSENGER_COMING" && (
                  <div className="flex items-center gap-2 rounded-[10px] bg-[#DCFCE7] px-3 py-2 text-xs font-extrabold text-[#166534]">
                    <CheckCircle2 className="h-4 w-4 animate-bounce" />
                    {t.driverLive.passengerComingBadge}
                  </div>
                )}

                {ride.status === "OPEN" && (
                  <div className="flex flex-wrap gap-2">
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
                        className="flex-1 rounded-[12px] bg-[#16A34A] py-2 text-xs font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
                      >
                        {t.driverLive.pickedUpBtn}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Bottom Trip Lifecycle CTA */}
      {ride.status === "OPEN" && (
        <div className="along-card flex flex-wrap items-center justify-between gap-3 p-4">
          {hasWaitingPassengers && (
            <button
              type="button"
              disabled={busyId === "trip-cta"}
              onClick={handleStartHeading}
              className="along-btn-primary inline-flex flex-1 items-center justify-center gap-2 py-3 text-sm disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {t.driverLive.startHeadingBtn}
            </button>
          )}
          <button
            type="button"
            disabled={busyId === "trip-cta"}
            onClick={handleCompleteRide}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-[14px] bg-[#050412] px-5 py-3 text-sm font-bold text-white hover:bg-[#1E293B] disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
            {t.driverLive.completeTripBtn}
          </button>
        </div>
      )}
    </div>
  );
}
