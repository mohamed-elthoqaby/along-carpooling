"use client";

import Link from "next/link";
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowUpDown,
  CarFront,
  Clock,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import {
  AlongMap,
  MapPointItem,
  RouteArcItem,
} from "@/components/map/AlongMap";
import { RideCard, RideCardData } from "@/components/ui/RideCard";
import { FilterSheet, FilterState } from "@/components/ui/FilterSheet";
import { RideDetailPanel } from "@/components/map/RideDetailPanel";
import {
  ActiveTripDrawer,
  LiveBookingData,
} from "@/components/map/ActiveTripDrawer";
import {
  DriverActiveDrawer,
  DriverLivePayload,
} from "@/components/map/DriverActiveDrawer";
import { PublishRideDrawer } from "@/components/map/PublishRideDrawer";
import { MyRidesDrawer } from "@/components/map/MyRidesDrawer";
import { useAppShell } from "@/components/shell/AppShell";
import { useDirection } from "@/components/shell/DirectionContext";
import {
  formatCurrency,
  normalizePlaceSearchQuery,
  routeArrow,
  translatePlaceName,
} from "@/lib/i18n";

interface NearbyRide extends RideCardData {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
}

interface SavedRoute {
  id: string;
  originName: string;
  destName: string;
}

const CITY_PRESETS = [
  { name: "Zagazig", lat: 30.5877, lng: 31.502 },
  { name: "New Cairo", lat: 30.0074, lng: 31.4913 },
  { name: "Cairo", lat: 30.0444, lng: 31.2357 },
  { name: "Alexandria", lat: 31.2194, lng: 29.9416 },
];

const DEFAULT_QUICK_ROUTES: SavedRoute[] = [
  { id: "qr-1", originName: "Zagazig", destName: "Cairo" },
  { id: "qr-2", originName: "New Cairo", destName: "Smart Village" },
  { id: "qr-3", originName: "Alexandria", destName: "Cairo" },
];

type SheetSnap = "collapsed" | "half" | "expanded";

function getSnapOffsetPx(snap: SheetSnap, viewportH: number): number {
  if (snap === "expanded") return 0;
  if (snap === "half") return Math.round(viewportH * 0.34);
  return Math.round(viewportH * 0.56);
}

export function MapHomeWorkspace() {
  const { user } = useAppShell();
  const { lang, t, toggleDirection } = useDirection();

  // Map & H3 Search State
  const [lat, setLat] = useState(30.5877);
  const [lng, setLng] = useState(31.502);
  const [pickupLabel, setPickupLabel] = useState("Zagazig");
  const [isUserGps, setIsUserGps] = useState(false);
  const [gpsToast, setGpsToast] = useState("");
  const [locatingGps, setLocatingGps] = useState(false);
  const [recenterNonce, setRecenterNonce] = useState(0);
  const [ringSize, setRingSize] = useState(3);
  const [useSpatialFilter, setUseSpatialFilter] = useState(false);

  // Search Form State
  const [originQuery, setOriginQuery] = useState("");
  const [destQuery, setDestQuery] = useState("");
  const [date, setDate] = useState("");

  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState<FilterState>({
    minHour: 0,
    maxHour: 23,
    amenities: [],
    verifiedOnly: false,
    sort: "earliest",
    includeFull: true,
  });

  const [rides, setRides] = useState<NearbyRide[]>([]);
  const [savedSearches, setSavedSearches] = useState<SavedRoute[]>([]);
  const [workspaceMode, setWorkspaceMode] = useState<
    "explore" | "ride" | "publish" | "driver" | "trip" | "rides"
  >("explore");
  const [selectedRideId, setSelectedRideId] = useState<string | null>(null);
  const [activeBookingId, setActiveBookingId] = useState<string | null>(null);
  const [activeDriverRideId, setActiveDriverRideId] = useState<string | null>(
    null
  );
  const [activeLiveBooking, setActiveLiveBooking] =
    useState<LiveBookingData | null>(null);
  const [driverLiveData, setDriverLiveData] =
    useState<DriverLivePayload | null>(null);
  const [publishOriginLat, setPublishOriginLat] = useState(30.5877);
  const [publishOriginLng, setPublishOriginLng] = useState(31.502);
  const [publishDestLat, setPublishDestLat] = useState(30.0626);
  const [publishDestLng, setPublishDestLng] = useState(31.2469);
  const [publishPickMode, setPublishPickMode] = useState<"origin" | "dest">(
    "origin"
  );
  const dismissedActiveRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [activeBooking, setActiveBooking] = useState<{
    id: string;
    status: string;
    ride: { originName: string; destName: string; status: string };
  } | null>(null);
  const [activeDriverRide, setActiveDriverRide] = useState<{
    id: string;
    originName: string;
    destName: string;
    status: string;
  } | null>(null);

  // Mobile Draggable Bottom Sheet State (60fps GPU translate3d via direct DOM ref)
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>("collapsed");
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const dragStartYRef = useRef(0);
  const dragStartOffsetRef = useRef(0);
  const currentOffsetRef = useRef(0);

  const applySheetTransform = useCallback(
    (snap: SheetSnap, animate = true) => {
      const el = sheetRef.current;
      if (!el) return;
      const vh = typeof window !== "undefined" ? window.innerHeight : 800;
      const offset = getSnapOffsetPx(snap, vh);
      currentOffsetRef.current = offset;
      el.style.transition = animate
        ? "transform 250ms cubic-bezier(0.22, 1, 0.36, 1)"
        : "none";
      el.style.transform = `translate3d(0, ${offset}px, 0)`;
      el.style.paddingBottom = `${offset}px`;
    },
    []
  );

  useEffect(() => {
    applySheetTransform(sheetSnap, true);
  }, [sheetSnap, applySheetTransform]);

  useEffect(() => {
    const onResize = () => applySheetTransform(sheetSnap, false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [sheetSnap, applySheetTransform]);

  const fetchRides = useCallback(
    async (opts?: {
      overrideOrigin?: string;
      overrideDest?: string;
      spatial?: boolean;
      customLat?: number;
      customLng?: number;
      customRing?: number;
    }) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        const o =
          opts?.overrideOrigin !== undefined ? opts.overrideOrigin : originQuery;
        const d =
          opts?.overrideDest !== undefined ? opts.overrideDest : destQuery;
        const spatial =
          opts?.spatial !== undefined ? opts.spatial : useSpatialFilter;

        if (spatial) {
          params.set("lat", String(opts?.customLat ?? lat));
          params.set("lng", String(opts?.customLng ?? lng));
          params.set("k", String(opts?.customRing ?? ringSize));
        }
        if (o.trim()) params.set("origin", normalizePlaceSearchQuery(o));
        if (d.trim()) params.set("dest", normalizePlaceSearchQuery(d));
        if (date) params.set("date", date);
        params.set("minHour", String(filters.minHour));
        params.set("maxHour", String(filters.maxHour));
        if (filters.amenities.length > 0) {
          params.set("amenities", filters.amenities.join(","));
        }
        if (filters.verifiedOnly) params.set("verifiedOnly", "true");
        if (filters.includeFull) params.set("includeFull", "true");
        params.set("sort", filters.sort);

        const res = await fetch(`/api/rides/nearby?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          setRides(data.rides ?? []);
        }
      } finally {
        setLoading(false);
      }
    },
    [originQuery, destQuery, useSpatialFilter, lat, lng, ringSize, date, filters]
  );

  const syncUrl = useCallback((url: string) => {
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", url);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("along:mode-change", {
          detail: { mode: workspaceMode },
        })
      );
    }
  }, [workspaceMode]);

  const openExplore = useCallback(() => {
    setWorkspaceMode("explore");
    setSelectedRideId(null);
    setActiveBookingId(null);
    setActiveLiveBooking(null);
    setActiveDriverRideId(null);
    setDriverLiveData(null);
    syncUrl("/");
  }, [syncUrl]);

  const openRideInDrawer = useCallback(
    (rideId: string) => {
      setWorkspaceMode("ride");
      setSelectedRideId(rideId);
      setActiveBookingId(null);
      setActiveLiveBooking(null);
      setActiveDriverRideId(null);
      setDriverLiveData(null);
      setSheetSnap("half");
      syncUrl(`/?rideId=${encodeURIComponent(rideId)}`);
    },
    [syncUrl]
  );

  const openPublishInDrawer = useCallback(() => {
    setWorkspaceMode("publish");
    setSelectedRideId(null);
    setActiveBookingId(null);
    setActiveLiveBooking(null);
    setActiveDriverRideId(null);
    setDriverLiveData(null);
    setSheetSnap("half");
    syncUrl("/?mode=publish");
  }, [syncUrl]);

  const openMyRidesInDrawer = useCallback(() => {
    setWorkspaceMode("rides");
    setSelectedRideId(null);
    setActiveBookingId(null);
    setActiveLiveBooking(null);
    setActiveDriverRideId(null);
    setDriverLiveData(null);
    setSheetSnap("half");
    syncUrl("/?mode=rides");
  }, [syncUrl]);

  const openDriverInDrawer = useCallback(
    (rideId: string) => {
      dismissedActiveRef.current = false;
      setWorkspaceMode("driver");
      setActiveDriverRideId(rideId);
      setSelectedRideId(null);
      setActiveBookingId(null);
      setActiveLiveBooking(null);
      setSheetSnap("half");
      syncUrl(`/?driverRideId=${encodeURIComponent(rideId)}`);
    },
    [syncUrl]
  );

  const openBookingInDrawer = useCallback(
    (bookingId: string) => {
      dismissedActiveRef.current = false;
      setWorkspaceMode("trip");
      setSelectedRideId(null);
      setActiveDriverRideId(null);
      setDriverLiveData(null);
      setActiveBookingId(bookingId);
      setSheetSnap("half");
      syncUrl(`/?bookingId=${encodeURIComponent(bookingId)}`);
    },
    [syncUrl]
  );

  const closeBookingDrawer = useCallback(
    (clearActiveBookingState = false) => {
      setWorkspaceMode("explore");
      setActiveBookingId(null);
      setActiveLiveBooking(null);
      if (clearActiveBookingState) {
        setActiveBooking(null);
      }
      syncUrl("/");
    },
    [syncUrl]
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlDriverRideId = params.get("driverRideId");
      const urlBookingId = params.get("bookingId");
      const urlRideId = params.get("rideId");
      const urlMode = params.get("mode");
      if (urlDriverRideId) {
        openDriverInDrawer(urlDriverRideId);
      } else if (urlBookingId) {
        openBookingInDrawer(urlBookingId);
      } else if (urlRideId) {
        openRideInDrawer(urlRideId);
      } else if (urlMode === "publish") {
        openPublishInDrawer();
      } else if (urlMode === "rides") {
        openMyRidesInDrawer();
      }
    }
    fetchRides({ spatial: false });
    fetch("/api/saved-searches")
      .then((r) => (r.ok ? r.json() : { savedSearches: [] }))
      .then((d) => setSavedSearches(d.savedSearches ?? []))
      .catch(() => {});

    const onModeEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ mode?: string }>).detail;
      if (detail?.mode === "publish") openPublishInDrawer();
      else if (detail?.mode === "rides") openMyRidesInDrawer();
      else if (detail?.mode === "explore") {
        dismissedActiveRef.current = true;
        openExplore();
      }
    };
    window.addEventListener("along:workspace-mode", onModeEvent);
    return () => {
      window.removeEventListener("along:workspace-mode", onModeEvent);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user) {
      setActiveBooking(null);
      setActiveDriverRide(null);
      return;
    }
    let cancelled = false;
    const hasExplicitUrlParam =
      typeof window !== "undefined" &&
      Boolean(
        new URLSearchParams(window.location.search).get("bookingId") ||
          new URLSearchParams(window.location.search).get("driverRideId") ||
          new URLSearchParams(window.location.search).get("rideId") ||
          new URLSearchParams(window.location.search).get("mode")
      );

    fetch("/api/bookings/my-bookings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d?.bookings) return;
        const found = (d.bookings as Array<{
          id: string;
          status: string;
          ride: { originName: string; destName: string; status: string };
        }>).find(
          (b) =>
            ["PENDING", "COUNTER_OFFERED", "CONFIRMED"].includes(b.status) &&
            b.ride?.status === "OPEN"
        );
        setActiveBooking(found ?? null);
        if (found && !dismissedActiveRef.current && !hasExplicitUrlParam) {
          openBookingInDrawer(found.id);
        }
      })
      .catch(() => {});

    fetch("/api/rides/my-rides", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d?.rides) return;
        const found = (d.rides as Array<{
          id: string;
          originName: string;
          destName: string;
          status: string;
        }>).find((r) => r.status === "OPEN");
        setActiveDriverRide(found ?? null);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleMapClick = useCallback(
    (clickLat: number, clickLng: number) => {
      if (workspaceMode === "publish") {
        if (publishPickMode === "origin") {
          setPublishOriginLat(clickLat);
          setPublishOriginLng(clickLng);
        } else {
          setPublishDestLat(clickLat);
          setPublishDestLng(clickLng);
        }
        return;
      }
      if (workspaceMode === "driver" || workspaceMode === "trip") {
        return;
      }
      setSelectedRideId(null);
      setWorkspaceMode("explore");
      setIsUserGps(false);
      setLat(clickLat);
      setLng(clickLng);
      setPickupLabel(`${clickLat.toFixed(3)}, ${clickLng.toFixed(3)}`);
      setOriginQuery("");
      setDestQuery("");
      setUseSpatialFilter(true);
      fetchRides({
        overrideOrigin: "",
        overrideDest: "",
        spatial: true,
        customLat: clickLat,
        customLng: clickLng,
      });
    },
    [fetchRides, workspaceMode, publishPickMode]
  );

  function showGpsNotice(message: string) {
    setGpsToast(message);
    setTimeout(() => {
      setGpsToast((curr) => (curr === message ? "" : curr));
    }, 5500);
  }

  function handleLocateMe() {
    if (typeof window === "undefined") return;

    const isLocalhost =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";

    if (!window.isSecureContext && !isLocalhost) {
      showGpsNotice(t.mapHome.gpsHttpsNotice);
      return;
    }

    if (!navigator.geolocation) {
      showGpsNotice(t.mapHome.gpsUnsupported);
      return;
    }

    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setSelectedRideId(null);
        setIsUserGps(true);
        setLat(nextLat);
        setLng(nextLng);
        setPickupLabel(`My Location (${nextLat.toFixed(3)}, ${nextLng.toFixed(3)})`);
        setOriginQuery("");
        setDestQuery("");
        setUseSpatialFilter(true);
        setRecenterNonce((n) => n + 1);
        fetchRides({
          overrideOrigin: "",
          overrideDest: "",
          spatial: true,
          customLat: nextLat,
          customLng: nextLng,
        });
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          showGpsNotice(t.mapHome.gpsDenied);
        } else {
          showGpsNotice(t.mapHome.gpsTimeout);
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function selectCityPreset(city: (typeof CITY_PRESETS)[number]) {
    setSelectedRideId(null);
    setIsUserGps(false);
    setLat(city.lat);
    setLng(city.lng);
    setPickupLabel(city.name);
    setOriginQuery("");
    setDestQuery("");
    setUseSpatialFilter(true);
    setRecenterNonce((n) => n + 1);
    fetchRides({
      overrideOrigin: "",
      overrideDest: "",
      spatial: true,
      customLat: city.lat,
      customLng: city.lng,
    });
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    setSelectedRideId(null);
    setUseSpatialFilter(false);
    fetchRides({ spatial: false });
    setSheetSnap("half");

    if (originQuery.trim() && destQuery.trim()) {
      fetch("/api/saved-searches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originName: originQuery.trim(),
          destName: destQuery.trim(),
        }),
      }).catch(() => {});
    }
  }

  function applyQuickRoute(route: SavedRoute) {
    setSelectedRideId(null);
    setOriginQuery(route.originName);
    setDestQuery(route.destName);
    setUseSpatialFilter(false);
    setSheetSnap("half");
    fetchRides({
      overrideOrigin: route.originName,
      overrideDest: route.destName,
      spatial: false,
    });
  }

  const selectRide = useCallback(
    (ride: NearbyRide) => {
      openRideInDrawer(ride.id);
      setLat(ride.originLat);
      setLng(ride.originLng);
      setPickupLabel(ride.originName);
      setSheetSnap("half");
    },
    [openRideInDrawer]
  );

  // 60fps GPU Pointer Drag Handlers (ZERO React setState during drag)
  function onHandlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.stopPropagation();
    const el = sheetRef.current;
    if (!el) return;
    draggingRef.current = true;
    dragStartYRef.current = e.clientY;
    dragStartOffsetRef.current = currentOffsetRef.current;
    el.style.transition = "none";
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onHandlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current || !sheetRef.current) return;
    e.stopPropagation();
    const vh = window.innerHeight;
    const maxOffset = getSnapOffsetPx(
      selectedRideId ? "half" : "collapsed",
      vh
    );
    const delta = e.clientY - dragStartYRef.current;
    const nextOffset = Math.max(
      0,
      Math.min(maxOffset, dragStartOffsetRef.current + delta)
    );
    currentOffsetRef.current = nextOffset;
    sheetRef.current.style.transform = `translate3d(0, ${nextOffset}px, 0)`;
  }

  function onHandlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    e.stopPropagation();
    draggingRef.current = false;
    const vh = window.innerHeight;
    const delta = e.clientY - dragStartYRef.current;

    // Tap (tiny movement) cycles snap state without dropping an active ride selection
    if (Math.abs(delta) < 8) {
      if (selectedRideId) {
        setSheetSnap((prev) => (prev === "expanded" ? "half" : "expanded"));
      } else {
        setSheetSnap((prev) =>
          prev === "collapsed" ? "half" : prev === "half" ? "expanded" : "collapsed"
        );
      }
      return;
    }

    // Snap to closest detent (allow collapsing to peek at map when viewing live trip)
    const candidates: Array<{ snap: SheetSnap; px: number }> =
      selectedRideId && !activeBookingId
        ? [
            { snap: "expanded", px: getSnapOffsetPx("expanded", vh) },
            { snap: "half", px: getSnapOffsetPx("half", vh) },
          ]
        : [
            { snap: "expanded", px: getSnapOffsetPx("expanded", vh) },
            { snap: "half", px: getSnapOffsetPx("half", vh) },
            { snap: "collapsed", px: getSnapOffsetPx("collapsed", vh) },
          ];
    let best = candidates[0];
    for (const c of candidates) {
      if (
        Math.abs(currentOffsetRef.current - c.px) <
        Math.abs(currentOffsetRef.current - best.px)
      ) {
        best = c;
      }
    }
    setSheetSnap(best.snap);
    applySheetTransform(best.snap, true);
  }

  const selectedRide = useMemo(
    () => rides.find((r) => r.id === selectedRideId) ?? null,
    [rides, selectedRideId]
  );

  // Memoize map props so bottom sheet state changes NEVER re-render AlongMap
  const mapCenter = useMemo<[number, number]>(() => [lat, lng], [lat, lng]);

  const points = useMemo<MapPointItem[]>(() => {
    if (workspaceMode === "publish") {
      return [
        {
          id: "pub-origin",
          lat: publishOriginLat,
          lng: publishOriginLng,
          label: lang === "ar" ? "نقطة الانطلاق" : "Origin",
          kind: "passenger",
        },
        {
          id: "pub-dest",
          lat: publishDestLat,
          lng: publishDestLng,
          label: lang === "ar" ? "الوجهة" : "Destination",
          kind: "offer",
        },
      ];
    }

    if (workspaceMode === "driver" && driverLiveData) {
      const { ride, pendingOffers, confirmedPassengers } = driverLiveData;
      const pts: MapPointItem[] = [
        {
          id: "driver-self-car",
          lat: ride.driverLat ?? ride.originLat,
          lng: ride.driverLng ?? ride.originLng,
          label: t.driverLive.myCarPin,
          kind: "car",
        },
      ];
      for (const offer of pendingOffers) {
        pts.push({
          id: `drv-offer-${offer.id}`,
          lat: offer.pickupLat ?? ride.originLat,
          lng: offer.pickupLng ?? ride.originLng,
          label: `${offer.passenger.name} • ${offer.offeredPrice ?? ride.price} ${t.rideCard.perSeat}`,
          priceLabel: `${offer.passenger.name} • ${offer.offeredPrice ?? ride.price} ${t.rideCard.perSeat}`,
          kind: "offer",
        });
      }
      for (const p of confirmedPassengers) {
        pts.push({
          id: `drv-pax-${p.id}`,
          lat: p.pickupLat ?? ride.originLat,
          lng: p.pickupLng ?? ride.originLng,
          label: `${p.passenger.name} • ${p.agreedPrice ?? ride.price} ${t.rideCard.perSeat}`,
          kind: "passenger",
        });
      }
      return pts;
    }

    if (workspaceMode === "trip" && activeBookingId && activeLiveBooking) {
      const livePts: MapPointItem[] = [
        {
          id: "active-trip-pickup",
          lat: activeLiveBooking.pickupLat ?? activeLiveBooking.ride.originLat,
          lng: activeLiveBooking.pickupLng ?? activeLiveBooking.ride.originLng,
          label: activeLiveBooking.pickupName || t.liveTrip.myPickupPin,
          kind: "passenger",
          pulse:
            activeLiveBooking.status === "PENDING" ||
            activeLiveBooking.status === "COUNTER_OFFERED",
        },
      ];
      if (
        activeLiveBooking.ride.driverLat != null &&
        activeLiveBooking.ride.driverLng != null
      ) {
        livePts.push({
          id: "active-trip-driver-car",
          lat: activeLiveBooking.ride.driverLat,
          lng: activeLiveBooking.ride.driverLng,
          label: t.liveTrip.liveMapCarLabel,
          kind: "car",
        });
      }
      return livePts;
    }

    return [
      {
        id: "pickup-center",
        lat,
        lng,
        label: translatePlaceName(isUserGps ? "You" : "Pickup", lang),
        kind: "center",
      },
      ...rides.map((r) => ({
        id: r.id,
        lat: r.originLat,
        lng: r.originLng,
        label: `${translatePlaceName(r.originName, lang)} ${routeArrow(lang)} ${translatePlaceName(r.destName, lang)}`,
        priceLabel: formatCurrency(r.price, lang),
        selected: selectedRideId === r.id,
        kind: "ride" as const,
        onClick: () => selectRide(r),
      })),
    ];
  }, [
    workspaceMode,
    publishOriginLat,
    publishOriginLng,
    publishDestLat,
    publishDestLng,
    driverLiveData,
    activeBookingId,
    activeLiveBooking,
    lat,
    lng,
    isUserGps,
    rides,
    selectedRideId,
    selectRide,
    lang,
    t.driverLive.myCarPin,
    t.rideCard.perSeat,
    t.liveTrip.myPickupPin,
    t.liveTrip.liveMapCarLabel,
  ]);

  const selectedRoute = useMemo<RouteArcItem | null>(
    () =>
      workspaceMode === "publish"
        ? {
            id: "publish-preview",
            originLat: publishOriginLat,
            originLng: publishOriginLng,
            destLat: publishDestLat,
            destLng: publishDestLng,
          }
        : workspaceMode === "driver" && driverLiveData
        ? {
            id: driverLiveData.ride.id,
            originLat: driverLiveData.ride.originLat,
            originLng: driverLiveData.ride.originLng,
            destLat: driverLiveData.ride.destLat,
            destLng: driverLiveData.ride.destLng,
          }
        : workspaceMode === "trip" && activeBookingId && activeLiveBooking
        ? {
            id: activeLiveBooking.ride.id,
            originLat: activeLiveBooking.ride.originLat,
            originLng: activeLiveBooking.ride.originLng,
            destLat: activeLiveBooking.ride.destLat,
            destLng: activeLiveBooking.ride.destLng,
          }
        : selectedRide
        ? {
            id: selectedRide.id,
            originLat: selectedRide.originLat,
            originLng: selectedRide.originLng,
            destLat: selectedRide.destLat,
            destLng: selectedRide.destLng,
          }
        : null,
    [
      workspaceMode,
      publishOriginLat,
      publishOriginLng,
      publishDestLat,
      publishDestLng,
      driverLiveData,
      activeBookingId,
      activeLiveBooking,
      selectedRide,
    ]
  );

  const quickRoutes =
    savedSearches.length > 0 ? savedSearches : DEFAULT_QUICK_ROUTES;

  return (
    <div className="relative flex h-full w-full overflow-hidden">
      {/* ===================================================================== */}
      {/* DESKTOP ZONE 1: Start Side Panel (w-[380px], independent scroll)      */}
      {/* ===================================================================== */}
      <section className="relative z-10 hidden h-full w-[380px] shrink-0 flex-col border-e border-[#DCE3EE] bg-white lg:flex">
        <div className="border-b border-[#DCE3EE] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h1 className="text-[18px] font-extrabold tracking-[-0.01em] text-[#050412]">
                {t.mapHome.findRideTitle}
              </h1>
              <p className="text-xs text-[#5E6878]">
                {t.mapHome.findRideSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFilterOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3EE] bg-[#F7F9FC] px-3 py-1.5 text-xs font-semibold text-[#050412] hover:border-[#1E90FF] hover:text-[#1E90FF]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#1E90FF]" />
              {t.mapHome.filtersBtn}
            </button>
          </div>

          <form onSubmit={handleSearchSubmit} className="space-y-2.5">
            <div className="relative space-y-2">
              <div className="flex items-center gap-2 rounded-[12px] border border-[#DCE3EE] bg-[#F7F9FC] px-3 py-2 focus-within:border-[#1E90FF] focus-within:bg-white">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-[#1E90FF]" />
                <input
                  type="text"
                  value={originQuery}
                  onChange={(e) => setOriginQuery(e.target.value)}
                  placeholder={t.mapHome.fromPlaceholder}
                  className="w-full bg-transparent text-sm font-medium focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setOriginQuery(destQuery);
                  setDestQuery(originQuery);
                }}
                aria-label={t.mapHome.swapAria}
                className="absolute end-3 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-[#DCE3EE] bg-white text-[#1E90FF] shadow-xs hover:bg-[#EBF5FF]"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
              </button>

              <div className="flex items-center gap-2 rounded-[12px] border border-[#DCE3EE] bg-[#F7F9FC] px-3 py-2 focus-within:border-[#1E90FF] focus-within:bg-white">
                <MapPin className="h-4 w-4 shrink-0 text-[#1E90FF]" />
                <input
                  type="text"
                  value={destQuery}
                  onChange={(e) => setDestQuery(e.target.value)}
                  placeholder={t.mapHome.toPlaceholder}
                  className="w-full bg-transparent text-sm font-medium focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-[10px] border border-[#DCE3EE] bg-[#F7F9FC] px-2.5 py-1.5 text-xs font-medium"
              />
              <select
                value={ringSize}
                onChange={(e) => {
                  const nextK = Number(e.target.value);
                  setRingSize(nextK);
                  setUseSpatialFilter(true);
                  fetchRides({ spatial: true, customRing: nextK });
                }}
                className="rounded-[10px] border border-[#DCE3EE] bg-[#F7F9FC] px-2 py-1.5 text-xs font-medium"
              >
                <option value={1}>{t.mapHome.h3Radius(5)}</option>
                <option value={2}>{t.mapHome.h3Radius(10)}</option>
                <option value={3}>{t.mapHome.h3Radius(16)}</option>
                <option value={4}>{t.mapHome.h3Radius(25)}</option>
              </select>
              <button
                type="submit"
                className="along-btn-primary inline-flex items-center justify-center gap-1 py-1.5 text-xs"
              >
                <Search className="h-3.5 w-3.5" />
                {t.mapHome.searchBtn}
              </button>
            </div>
          </form>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {quickRoutes.slice(0, 3).map((route) => (
              <button
                key={route.id}
                type="button"
                onClick={() => applyQuickRoute(route)}
                className="inline-flex items-center gap-1 rounded-full bg-[#E9EEF5] px-2.5 py-1 text-[11px] font-semibold text-[#050412] hover:bg-[#EBF5FF] hover:text-[#1E90FF]"
              >
                <Clock className="h-3 w-3 text-[#5E6878]" />
                {translatePlaceName(route.originName, lang)} {routeArrow(lang)}{" "}
                {translatePlaceName(route.destName, lang)}
              </button>
            ))}
          </div>
        </div>

        <div className="no-scrollbar flex-1 space-y-3 overflow-y-auto overflow-x-hidden bg-[#F7F9FC] py-3.5 ps-3.5 pe-4">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-[#5E6878]">
              {loading
                ? t.mapHome.searching
                : t.mapHome.ridesAvailable(rides.length)}
            </span>
            {(useSpatialFilter || originQuery || destQuery) && (
              <button
                type="button"
                onClick={() => {
                  setOriginQuery("");
                  setDestQuery("");
                  setUseSpatialFilter(false);
                  fetchRides({
                    overrideOrigin: "",
                    overrideDest: "",
                    spatial: false,
                  });
                }}
                className="text-xs font-semibold text-[#1E90FF] hover:underline"
              >
                {t.mapHome.showAll}
              </button>
            )}
          </div>

          {rides.length === 0 && !loading ? (
            <div className="along-card p-6 text-center text-sm text-[#5E6878]">
              {t.mapHome.noRidesDesktop}{" "}
              <strong className="text-[#050412]">{t.mapHome.showAll}</strong>.
            </div>
          ) : (
            rides.map((ride) => (
              <RideCard
                key={ride.id}
                ride={ride}
                selected={selectedRideId === ride.id}
                onSelect={() => selectRide(ride)}
              />
            ))
          )}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* STATIONARY ISOLATED MAP LAYER (fixed inset-0 z-0 mobile; flex-1 desk) */}
      {/* ===================================================================== */}
      <div className="fixed inset-0 z-0 lg:relative lg:inset-auto lg:h-full lg:flex-1">
        <AlongMap
          center={mapCenter}
          zoom={10}
          recenterNonce={recenterNonce}
          points={points}
          selectedRoute={selectedRoute}
          onMapClick={handleMapClick}
          routeBottomPadding={
            workspaceMode !== "explore" &&
            typeof window !== "undefined" &&
            window.innerWidth < 1024
              ? 320
              : 80
          }
          borderless
        />

        {/* Unified Non-Overlapping Top Map Bar (Clean Floating Pills) */}
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2">
          {/* Start: Sign In pill when logged out (or spacer on mobile to keep Pickup centered) */}
          <div className="flex shrink-0 items-center gap-1.5">
            {!user ? (
              <>
                <Link
                  href="/login"
                  className="pointer-events-auto rounded-full border border-[#DCE3EE] bg-white/95 px-3 py-2 text-xs font-bold text-[#050412] shadow-md backdrop-blur transition hover:bg-white"
                >
                  {t.nav.signIn}
                </Link>
                <Link
                  href="/register"
                  className="pointer-events-auto hidden rounded-full bg-[#1E90FF] px-3.5 py-2 text-xs font-bold text-white shadow-[0_4px_14px_rgba(30,144,255,0.35)] transition hover:bg-[#1574D6] sm:inline-flex"
                >
                  {t.nav.register}
                </Link>
              </>
            ) : (
              <div className="w-10 lg:hidden" aria-hidden="true" />
            )}
          </div>

          {/* Center: Pickup Point Pill (flex-1 + truncate so it NEVER collides) */}
          <div className="flex min-w-0 flex-1 justify-center">
            <button
              type="button"
              onClick={() => setSheetSnap("half")}
              className="pointer-events-auto flex max-w-[54vw] items-center gap-2 rounded-2xl bg-white/95 px-3.5 py-2 text-xs font-bold text-[#050412] shadow-md backdrop-blur transition hover:bg-white sm:max-w-xs"
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#1E90FF]" />
              <span className="truncate">
                {t.mapHome.pickupPrefix} {translatePlaceName(pickupLabel, lang)}
              </span>
            </button>
          </div>

          {/* End: Floating EN/AR Language Toggle (mobile/tablet) */}
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={toggleDirection}
              title={t.nav.switchLangTitle}
              className="pointer-events-auto rounded-full border border-[#DCE3EE] bg-white/95 px-3 py-2 text-xs font-extrabold text-[#050412] shadow-md backdrop-blur transition hover:border-[#1E90FF] hover:text-[#1E90FF] lg:hidden"
            >
              {t.nav.toggleBadge}
            </button>
          </div>
        </div>

        {/* Desktop Floating City Presets Bar */}
        <div className="absolute bottom-10 start-4 z-10 hidden flex-wrap gap-1.5 lg:flex">
          {CITY_PRESETS.map((city) => (
            <button
              key={city.name}
              type="button"
              onClick={() => selectCityPreset(city)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold shadow-sm transition ${
                pickupLabel === city.name
                  ? "bg-[#1E90FF] text-white"
                  : "bg-white/95 text-[#050412] hover:bg-white"
              }`}
            >
              {translatePlaceName(city.name, lang)}
            </button>
          ))}
        </div>

        {/* GPS / Secure-Context Toast Banner */}
        {gpsToast && (
          <div className="pointer-events-auto absolute inset-x-4 top-16 z-30 mx-auto max-w-md rounded-2xl border border-[#DCE3EE] bg-[#050412] px-4 py-2.5 text-center text-xs font-semibold text-white shadow-lg">
            {gpsToast}
          </div>
        )}

        {/* Active Live Trip / Driver Ride Sticky Floating Banners */}
        {(activeDriverRide || activeBooking) && (
          <div className="pointer-events-none absolute inset-x-4 top-16 z-20 flex flex-col items-center gap-2 lg:top-4">
            {activeDriverRide &&
              (workspaceMode !== "driver" ||
                activeDriverRideId !== activeDriverRide.id) && (
                <button
                  type="button"
                  onClick={() => openDriverInDrawer(activeDriverRide.id)}
                  className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-full bg-[#050412] px-4 py-2 text-xs font-bold text-white shadow-lg ring-1 ring-white/15 transition hover:bg-[#1E293B]"
                >
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#22C55E]" />
                  <CarFront className="h-3.5 w-3.5 text-[#8DCCFF]" />
                  <span className="truncate">
                    {t.liveTrip.activeDriverBanner}:{" "}
                    {translatePlaceName(activeDriverRide.originName, lang)}{" "}
                    {routeArrow(lang)}{" "}
                    {translatePlaceName(activeDriverRide.destName, lang)}
                  </span>
                </button>
              )}
            {activeBooking &&
              (workspaceMode !== "trip" ||
                activeBookingId !== activeBooking.id) && (
              <button
                type="button"
                onClick={() => openBookingInDrawer(activeBooking.id)}
                className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-full bg-[#1E90FF] px-4 py-2 text-xs font-bold text-white shadow-lg ring-1 ring-white/20 transition hover:bg-[#1878D8]"
              >
                <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                <Navigation className="h-3.5 w-3.5" />
                <span className="truncate">
                  {t.liveTrip.activeTripBanner}:{" "}
                  {translatePlaceName(activeBooking.ride.originName, lang)}{" "}
                  {routeArrow(lang)}{" "}
                  {translatePlaceName(activeBooking.ride.destName, lang)}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Floating Locate Me / Recenter Button */}
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locatingGps}
          title={t.mapHome.locateTitle}
          aria-label={t.mapHome.locateTitle}
          className={`absolute bottom-[35dvh] end-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#1E90FF] shadow-md transition hover:bg-[#EBF5FF] active:scale-95 lg:bottom-24 lg:end-3 ${
            locatingGps ? "animate-pulse" : ""
          }`}
        >
          <LocateFixed className="h-5 w-5" />
        </button>
      </div>

      {/* ===================================================================== */}
      {/* DESKTOP ZONE 3: End Side Panel (w-[380px], docks for any active mode) */}
      {/* ===================================================================== */}
      {workspaceMode !== "explore" && (
        <aside className="relative z-10 hidden h-full w-[380px] shrink-0 border-s border-[#DCE3EE] bg-white lg:block">
          {workspaceMode === "publish" ? (
            <PublishRideDrawer
              originLat={publishOriginLat}
              originLng={publishOriginLng}
              destLat={publishDestLat}
              destLng={publishDestLng}
              pickMode={publishPickMode}
              onPickModeChange={setPublishPickMode}
              onPublished={(rideId) => {
                fetchRides();
                openDriverInDrawer(rideId);
              }}
              onClose={openExplore}
            />
          ) : workspaceMode === "driver" && activeDriverRideId ? (
            <DriverActiveDrawer
              rideId={activeDriverRideId}
              onClose={() => {
                dismissedActiveRef.current = true;
                openExplore();
              }}
              onRideCancelled={() => {
                dismissedActiveRef.current = true;
                setActiveDriverRide(null);
                openExplore();
                fetchRides({ spatial: false });
              }}
              onLiveUpdate={setDriverLiveData}
              onFocusPin={(pLat, pLng) => {
                setLat(pLat);
                setLng(pLng);
                setRecenterNonce((n) => n + 1);
              }}
            />
          ) : workspaceMode === "trip" && activeBookingId ? (
            <ActiveTripDrawer
              bookingId={activeBookingId}
              onClose={() => {
                dismissedActiveRef.current = true;
                closeBookingDrawer(false);
              }}
              onResetToExplore={() => {
                dismissedActiveRef.current = true;
                closeBookingDrawer(true);
                fetchRides();
              }}
              onLiveUpdate={setActiveLiveBooking}
            />
          ) : workspaceMode === "rides" ? (
            <MyRidesDrawer
              onClose={openExplore}
              onOpenTrip={openBookingInDrawer}
              onOpenDriver={openDriverInDrawer}
              onOpenRide={openRideInDrawer}
              onOpenPublish={openPublishInDrawer}
            />
          ) : (
            selectedRideId && (
              <RideDetailPanel
                rideId={selectedRideId}
                defaultPickupLat={lat}
                defaultPickupLng={lng}
                defaultPickupName={pickupLabel}
                onClose={openExplore}
                onBooked={(bookingId) => {
                  fetchRides();
                  if (bookingId) openBookingInDrawer(bookingId);
                }}
              />
            )
          )}
        </aside>
      )}

      {/* ===================================================================== */}
      {/* MOBILE DECOUPLED 60FPS BOTTOM SHEET LAYER (fixed z-20 pointer-none)   */}
      {/* ===================================================================== */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 lg:hidden">
        <div
          ref={sheetRef}
          style={{
            transform: `translate3d(0, ${
              sheetSnap === "expanded"
                ? "0px"
                : sheetSnap === "half"
                ? "34dvh"
                : "56dvh"
            }, 0)`,
            paddingBottom:
              sheetSnap === "expanded"
                ? "0px"
                : sheetSnap === "half"
                ? "34dvh"
                : "56dvh",
          }}
          className="pointer-events-auto flex h-[88dvh] flex-col rounded-t-3xl bg-white shadow-[0_-8px_32px_rgba(5,4,18,0.14)] will-change-transform"
        >
          {/* Isolated Touch Drag Handle Bar */}
          <div
            onPointerDown={onHandlePointerDown}
            onPointerMove={onHandlePointerMove}
            onPointerUp={onHandlePointerUp}
            onPointerCancel={onHandlePointerUp}
            className="flex cursor-grab touch-none select-none flex-col items-center pb-2.5 pt-3 active:cursor-grabbing"
          >
            <div className="h-1 w-10 rounded-full bg-[#DCE3EE]" />
          </div>

          {workspaceMode === "publish" ? (
            <div className="min-h-0 flex-1 overflow-hidden">
              <PublishRideDrawer
                originLat={publishOriginLat}
                originLng={publishOriginLng}
                destLat={publishDestLat}
                destLng={publishDestLng}
                pickMode={publishPickMode}
                onPickModeChange={setPublishPickMode}
                onPublished={(rideId) => {
                  fetchRides();
                  openDriverInDrawer(rideId);
                }}
                onClose={() => {
                  openExplore();
                  setSheetSnap("half");
                }}
              />
            </div>
          ) : workspaceMode === "driver" && activeDriverRideId ? (
            <div className="min-h-0 flex-1 overflow-hidden">
              <DriverActiveDrawer
                rideId={activeDriverRideId}
                onClose={() => {
                  dismissedActiveRef.current = true;
                  openExplore();
                  setSheetSnap("half");
                }}
                onRideCancelled={() => {
                  dismissedActiveRef.current = true;
                  setActiveDriverRide(null);
                  openExplore();
                  setSheetSnap("half");
                  fetchRides({ spatial: false });
                }}
                onLiveUpdate={setDriverLiveData}
                onFocusPin={(pLat, pLng) => {
                  setLat(pLat);
                  setLng(pLng);
                  setRecenterNonce((n) => n + 1);
                }}
              />
            </div>
          ) : workspaceMode === "trip" && activeBookingId ? (
            <div className="min-h-0 flex-1 overflow-hidden">
              <ActiveTripDrawer
                bookingId={activeBookingId}
                onClose={() => {
                  dismissedActiveRef.current = true;
                  closeBookingDrawer(false);
                  setSheetSnap("half");
                }}
                onResetToExplore={() => {
                  dismissedActiveRef.current = true;
                  closeBookingDrawer(true);
                  setSheetSnap("half");
                  fetchRides();
                }}
                onLiveUpdate={setActiveLiveBooking}
              />
            </div>
          ) : workspaceMode === "rides" ? (
            <div className="min-h-0 flex-1 overflow-hidden">
              <MyRidesDrawer
                onClose={() => {
                  openExplore();
                  setSheetSnap("half");
                }}
                onOpenTrip={openBookingInDrawer}
                onOpenDriver={openDriverInDrawer}
                onOpenRide={openRideInDrawer}
                onOpenPublish={openPublishInDrawer}
              />
            </div>
          ) : workspaceMode === "ride" && selectedRideId ? (
            <div className="min-h-0 flex-1 overflow-hidden">
              <RideDetailPanel
                rideId={selectedRideId}
                defaultPickupLat={lat}
                defaultPickupLng={lng}
                defaultPickupName={pickupLabel}
                onClose={() => {
                  openExplore();
                  setSheetSnap("half");
                }}
                onBooked={(bookingId) => {
                  fetchRides();
                  if (bookingId) openBookingInDrawer(bookingId);
                }}
              />
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col px-4 pb-4">
              <form onSubmit={handleSearchSubmit} className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <div
                    onClick={() =>
                      sheetSnap === "collapsed" && setSheetSnap("half")
                    }
                    className="flex flex-1 items-center gap-2 rounded-[14px] border border-[#DCE3EE] bg-[#F7F9FC] px-3.5 py-2.5"
                  >
                    <Search className="h-4 w-4 text-[#1E90FF]" />
                    <input
                      type="text"
                      value={destQuery}
                      onChange={(e) => setDestQuery(e.target.value)}
                      placeholder={t.mapHome.toPlaceholder}
                      className="w-full bg-transparent text-sm font-semibold text-[#050412] placeholder-[#8E98A8] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setFilterOpen(true)}
                    aria-label={t.mapHome.filtersBtn}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-[#DCE3EE] bg-white text-[#1E90FF]"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </button>
                </div>

                {sheetSnap !== "collapsed" && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={originQuery}
                      onChange={(e) => setOriginQuery(e.target.value)}
                      placeholder={t.mapHome.pickupCityPlaceholder}
                      className="rounded-[12px] border border-[#DCE3EE] bg-[#F7F9FC] px-3 py-2 text-xs font-medium"
                    />
                    <button
                      type="submit"
                      className="along-btn-primary py-2 text-xs"
                    >
                      {t.mapHome.findRidesCount(rides.length)}
                    </button>
                  </div>
                )}
              </form>

              {/* Quick City & Route Pills */}
              <div className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto pb-1">
                {CITY_PRESETS.map((city) => (
                  <button
                    key={city.name}
                    type="button"
                    onClick={() => {
                      selectCityPreset(city);
                      setSheetSnap("half");
                    }}
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                      pickupLabel === city.name
                        ? "bg-[#1E90FF] text-white"
                        : "bg-[#E9EEF5] text-[#050412]"
                    }`}
                  >
                    {translatePlaceName(city.name, lang)}
                  </button>
                ))}
                {quickRoutes.slice(0, 2).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => applyQuickRoute(r)}
                    className="shrink-0 rounded-full border border-[#DCE3EE] bg-white px-3 py-1 text-xs font-semibold text-[#5E6878]"
                  >
                    {translatePlaceName(r.originName, lang)} {routeArrow(lang)}{" "}
                    {translatePlaceName(r.destName, lang)}
                  </button>
                ))}
              </div>

              {/* Scrollable Matching Ride Cards (overscroll-contain prevents drag conflict) */}
              <div
                onScroll={(e) => {
                  if (
                    sheetSnap === "collapsed" &&
                    e.currentTarget.scrollTop > 12
                  ) {
                    setSheetSnap("half");
                  }
                }}
                className="no-scrollbar mt-3 flex-1 space-y-2.5 overflow-y-auto overscroll-contain pb-24"
              >
                {rides.length === 0 && !loading ? (
                  <p className="py-6 text-center text-xs text-[#5E6878]">
                    {t.mapHome.noRidesMobile}
                  </p>
                ) : (
                  rides.map((ride) => (
                    <RideCard
                      key={ride.id}
                      ride={ride}
                      selected={selectedRideId === ride.id}
                      onSelect={() => selectRide(ride)}
                    />
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <FilterSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        onChange={setFilters}
        onApply={() => fetchRides()}
      />
    </div>
  );
}
