"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CarFront,
  Check,
  MapPin,
  Radio,
} from "lucide-react";
import { ALL_AMENITIES } from "@/components/ui/FilterSheet";
import { useDirection } from "@/components/shell/DirectionContext";
import {
  translateAmenity,
  translateApiError,
} from "@/lib/i18n";

interface VehicleItem {
  id: string;
  make: string;
  model: string;
  year: number;
  color: string;
  plateNumber: string;
  maxPassengerSeats: number;
  trunkDescription: string;
  maxLuggageUnits: number;
}

interface PublishRideDrawerProps {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  pickMode: "origin" | "dest";
  onPickModeChange: (mode: "origin" | "dest") => void;
  onPublished: (rideId: string) => void;
  onClose: () => void;
}

export function PublishRideDrawer({
  originLat,
  originLng,
  destLat,
  destLng,
  pickMode,
  onPickModeChange,
  onPublished,
  onClose,
}: PublishRideDrawerProps) {
  const router = useRouter();
  const { lang, t } = useDirection();

  const [originName, setOriginName] = useState("Zagazig University Gate");
  const [destName, setDestName] = useState("Cairo - Ramses Square");
  const [departureTime, setDepartureTime] = useState("");
  const [totalSeats, setTotalSeats] = useState(3);
  const [price, setPrice] = useState(95);
  const [instantBooking, setInstantBooking] = useState(false);
  const [liveLocationSharingEnabled, setLiveLocationSharingEnabled] =
    useState(true);
  const [amenities, setAmenities] = useState<string[]>(["AC"]);

  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [vehiclesLoaded, setVehiclesLoaded] = useState(false);
  const [vehicleId, setVehicleId] = useState("");
  const [maxLuggageUnits, setMaxLuggageUnits] = useState(6);

  // Inline quick vehicle registration
  const [newMake, setNewMake] = useState("");
  const [newModel, setNewModel] = useState("");
  const [newYear, setNewYear] = useState(2023);
  const [newColor, setNewColor] = useState("");
  const [newPlate, setNewPlate] = useState("");
  const [newMaxSeats, setNewMaxSeats] = useState(4);
  const [addingVehicle, setAddingVehicle] = useState(false);

  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const future = new Date(Date.now() + 2 * 60 * 60 * 1000);
    future.setMinutes(0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    const localStr = `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(future.getDate())}T${pad(future.getHours())}:${pad(future.getMinutes())}`;
    setDepartureTime(localStr);
  }, []);

  useEffect(() => {
    fetch("/api/vehicles")
      .then((res) => {
        if (res.status === 401) {
          router.push("/login");
          return { vehicles: [] };
        }
        return res.json();
      })
      .then((data) => {
        const list: VehicleItem[] = data.vehicles ?? [];
        setVehicles(list);
        if (list[0]) {
          setVehicleId(list[0].id);
          setMaxLuggageUnits(list[0].maxLuggageUnits);
        }
      })
      .catch(() => {})
      .finally(() => setVehiclesLoaded(true));
  }, [router]);

  const selectedVehicle = vehicles.find((v) => v.id === vehicleId);

  function toggleAmenity(item: string) {
    setAmenities((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  }

  async function handleQuickAddVehicle() {
    if (
      !newMake.trim() ||
      !newModel.trim() ||
      !newColor.trim() ||
      !newPlate.trim()
    ) {
      setError(t.publish.errVehicleFields);
      return;
    }
    setError("");
    setAddingVehicle(true);
    try {
      const res = await fetch("/api/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          make: newMake.trim(),
          model: newModel.trim(),
          year: Number(newYear) || 2023,
          color: newColor.trim(),
          plateNumber: newPlate.trim(),
          maxPassengerSeats: Math.max(1, Number(newMaxSeats) || 4),
          trunkDescription:
            lang === "ar" ? "شنطة سيدان قياسية" : "Standard sedan trunk",
          maxLuggageUnits: 6,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(translateApiError(data.error || "Failed to add vehicle", lang));
        return;
      }
      const created: VehicleItem = data.vehicle;
      setVehicles((prev) => [created, ...prev]);
      setVehicleId(created.id);
      setMaxLuggageUnits(created.maxLuggageUnits);
    } finally {
      setAddingVehicle(false);
    }
  }

  async function handlePublish() {
    setError("");
    if (!originName.trim() || !destName.trim()) {
      setError(t.publish.errOriginDest);
      return;
    }
    const dt = new Date(departureTime);
    if (Number.isNaN(dt.getTime()) || dt.getTime() < Date.now() - 60_000) {
      setError(t.publish.errFutureDate);
      return;
    }
    const maxAllowed = selectedVehicle?.maxPassengerSeats ?? 6;
    if (totalSeats <= 0 || totalSeats > maxAllowed) {
      setError(t.publish.errSeatsRange(maxAllowed));
      return;
    }
    if (price < 0) {
      setError(t.publish.errPriceMin);
      return;
    }

    setSubmitting(true);
    try {
      const finalAmenities = instantBooking
        ? Array.from(new Set([...amenities, "Instant booking"]))
        : amenities.filter((a) => a !== "Instant booking");

      const res = await fetch("/api/rides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vehicleId: vehicleId || undefined,
          originName: originName.trim(),
          originLat,
          originLng,
          destName: destName.trim(),
          destLat,
          destLng,
          departureTime: dt.toISOString(),
          totalSeats: Number(totalSeats),
          price: Number(price),
          instantBooking,
          maxLuggageUnits: Number(maxLuggageUnits),
          liveLocationSharingEnabled,
          amenities: finalAmenities,
        }),
      });
      const data = await res.json();
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) {
        setError(translateApiError(data.error || "Failed to publish ride", lang));
        return;
      }
      onPublished(data.ride.id);
    } finally {
      setSubmitting(false);
    }
  }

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
          {t.publish.title}
        </span>
      </div>

      {/* Scrollable Body */}
      <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto p-4 pb-24 lg:pb-6">
        {error && (
          <div className="rounded-[12px] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]">
            {error}
          </div>
        )}

        {/* Strict Vehicle Gate when user has 0 vehicles */}
        {vehiclesLoaded && vehicles.length === 0 ? (
          <div className="space-y-3 rounded-[16px] border-2 border-[#1E90FF] bg-[#F8FAFC] p-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EBF5FF] text-[#1E90FF]">
                <CarFront className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-[#050412]">
                  {t.liveTrip.vehicleGateTitle}
                </h2>
                <p className="text-[11px] text-[#5E6878]">
                  {t.liveTrip.vehicleGateDesc}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={newMake}
                onChange={(e) => setNewMake(e.target.value)}
                placeholder={lang === "ar" ? "الماركة (مثال: Toyota)" : "Make (e.g. Toyota)"}
                className="rounded-[10px] border border-[#DCE3EE] bg-white px-3 py-2 text-xs font-semibold focus:border-[#1E90FF] focus:outline-none"
              />
              <input
                type="text"
                value={newModel}
                onChange={(e) => setNewModel(e.target.value)}
                placeholder={lang === "ar" ? "الموديل (مثال: Corolla)" : "Model (e.g. Corolla)"}
                className="rounded-[10px] border border-[#DCE3EE] bg-white px-3 py-2 text-xs font-semibold focus:border-[#1E90FF] focus:outline-none"
              />
              <input
                type="number"
                value={newYear}
                onChange={(e) => setNewYear(Number(e.target.value))}
                placeholder={lang === "ar" ? "سنة الصنع" : "Year"}
                className="rounded-[10px] border border-[#DCE3EE] bg-white px-3 py-2 text-xs font-semibold focus:border-[#1E90FF] focus:outline-none"
              />
              <input
                type="text"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                placeholder={lang === "ar" ? "اللون" : "Color"}
                className="rounded-[10px] border border-[#DCE3EE] bg-white px-3 py-2 text-xs font-semibold focus:border-[#1E90FF] focus:outline-none"
              />
              <input
                type="text"
                value={newPlate}
                onChange={(e) => setNewPlate(e.target.value)}
                placeholder={lang === "ar" ? "رقم اللوحة" : "Plate Number"}
                className="rounded-[10px] border border-[#DCE3EE] bg-white px-3 py-2 text-xs font-semibold focus:border-[#1E90FF] focus:outline-none"
              />
              <input
                type="number"
                min={1}
                max={7}
                value={newMaxSeats}
                onChange={(e) => setNewMaxSeats(Number(e.target.value))}
                placeholder={lang === "ar" ? "عدد المقاعد" : "Max Seats"}
                className="rounded-[10px] border border-[#DCE3EE] bg-white px-3 py-2 text-xs font-semibold focus:border-[#1E90FF] focus:outline-none"
              />
            </div>

            <button
              type="button"
              disabled={addingVehicle}
              onClick={handleQuickAddVehicle}
              className="along-btn-primary w-full py-2.5 text-xs disabled:opacity-50"
            >
              {addingVehicle
                ? t.publish.savingVehicle
                : lang === "ar"
                ? "حفظ السيارة والمتابعة"
                : "Save Vehicle & Continue"}
            </button>
          </div>
        ) : (
          <>
            {/* Route & Map Pin Picker */}
            <div className="space-y-2.5 rounded-[14px] border border-[#DCE3EE] bg-[#F8FAFC] p-3.5">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => onPickModeChange("origin")}
                  className={`flex-1 rounded-[10px] py-1.5 text-[11px] font-bold transition ${
                    pickMode === "origin"
                      ? "bg-[#1E90FF] text-white"
                      : "bg-white text-[#5E6878] ring-1 ring-[#DCE3EE]"
                  }`}
                >
                  <MapPin className="me-1 inline h-3 w-3" />
                  {t.publish.pickOriginBtn}
                </button>
                <button
                  type="button"
                  onClick={() => onPickModeChange("dest")}
                  className={`flex-1 rounded-[10px] py-1.5 text-[11px] font-bold transition ${
                    pickMode === "dest"
                      ? "bg-[#050412] text-white"
                      : "bg-white text-[#5E6878] ring-1 ring-[#DCE3EE]"
                  }`}
                >
                  <MapPin className="me-1 inline h-3 w-3" />
                  {t.publish.pickDestBtn}
                </button>
              </div>
              <p className="text-[11px] text-[#5E6878]">
                {lang === "ar"
                  ? "اضغط على الخريطة لتحديد نقطة الانطلاق أو الوصول مباشرة."
                  : "Tap the big map to set your origin or destination pin."}
              </p>

              <div className="space-y-2">
                <input
                  type="text"
                  value={originName}
                  onChange={(e) => setOriginName(e.target.value)}
                  placeholder={t.publish.originLabel}
                  className="w-full rounded-[10px] border border-[#DCE3EE] bg-white px-3 py-2 text-xs font-semibold focus:border-[#1E90FF] focus:outline-none"
                />
                <input
                  type="text"
                  value={destName}
                  onChange={(e) => setDestName(e.target.value)}
                  placeholder={t.publish.destLabel}
                  className="w-full rounded-[10px] border border-[#DCE3EE] bg-white px-3 py-2 text-xs font-semibold focus:border-[#1E90FF] focus:outline-none"
                />
              </div>
            </div>

            {/* Schedule, Seats & Price */}
            <div className="space-y-2.5 rounded-[14px] border border-[#DCE3EE] p-3.5">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#5E6878]">
                  {t.publish.departureDateTime}
                </label>
                <input
                  type="datetime-local"
                  value={departureTime}
                  onChange={(e) => setDepartureTime(e.target.value)}
                  className="w-full rounded-[10px] border border-[#DCE3EE] px-3 py-2 text-xs font-semibold focus:border-[#1E90FF] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#5E6878]">
                    {t.rideDetail.seatsShort}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={selectedVehicle?.maxPassengerSeats ?? 6}
                    value={totalSeats}
                    onChange={(e) => setTotalSeats(Number(e.target.value))}
                    className="w-full rounded-[10px] border border-[#DCE3EE] px-3 py-2 text-sm font-bold focus:border-[#1E90FF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#5E6878]">
                    {lang === "ar" ? "السعر للمقعد (ج.م)" : "Base Price (EGP)"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full rounded-[10px] border border-[#DCE3EE] px-3 py-2 text-sm font-extrabold text-[#1E90FF] focus:border-[#1E90FF] focus:outline-none"
                  />
                </div>
              </div>

              {/* Vehicle Select */}
              {vehicles.length > 0 && (
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#5E6878]">
                    {lang === "ar" ? "السيارة" : "Vehicle"}
                  </label>
                  <select
                    value={vehicleId}
                    onChange={(e) => {
                      const v = vehicles.find((x) => x.id === e.target.value);
                      setVehicleId(e.target.value);
                      if (v) setMaxLuggageUnits(v.maxLuggageUnits);
                    }}
                    className="w-full rounded-[10px] border border-[#DCE3EE] bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.color} {v.make} {v.model} ({v.plateNumber})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Toggles */}
              <div className="space-y-2 pt-1">
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-[10px] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#050412]">
                  <span>
                    {lang === "ar" ? "الحجز الفوري (بدون تفاوض)" : "Instant Booking"}
                  </span>
                  <input
                    type="checkbox"
                    checked={instantBooking}
                    onChange={(e) => setInstantBooking(e.target.checked)}
                    className="h-4 w-4 accent-[#1E90FF]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-[10px] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#050412]">
                  <span className="inline-flex items-center gap-1.5">
                    <Radio className="h-3.5 w-3.5 text-[#1E90FF]" />
                    {t.driverLive.shareGpsLabel}
                  </span>
                  <input
                    type="checkbox"
                    checked={liveLocationSharingEnabled}
                    onChange={(e) =>
                      setLiveLocationSharingEnabled(e.target.checked)
                    }
                    className="h-4 w-4 accent-[#1E90FF]"
                  />
                </label>
              </div>
            </div>

            {/* Amenities */}
            <div className="flex flex-wrap gap-1.5">
              {ALL_AMENITIES.filter((a) => a !== "Instant booking").map((a) => {
                const active = amenities.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAmenity(a)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                      active
                        ? "bg-[#1E90FF] text-white"
                        : "bg-[#E9EEF5] text-[#5E6878]"
                    }`}
                  >
                    {translateAmenity(a, lang)}
                  </button>
                );
              })}
            </div>

            {/* Publish CTA */}
            <button
              type="button"
              disabled={submitting || !vehiclesLoaded}
              onClick={handlePublish}
              className="along-btn-primary flex w-full items-center justify-center gap-2 py-3 text-sm font-extrabold disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              {submitting
                ? t.publish.publishingBtn
                : lang === "ar"
                ? "نشر الرحلة الآن"
                : "Publish Ride Now"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
