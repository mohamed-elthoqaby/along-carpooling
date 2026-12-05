import type { LuggageFitResult, LuggageSizeType } from "@/lib/luggage";

export type Language = "ar" | "en";

const PLACE_TRANSLATIONS_AR: Record<string, string> = {
  "Zagazig University Gate": "الزقازيق - بوابة الجامعة",
  "Cairo - Ramses Square": "القاهرة - ميدان رمسيس",
  "New Cairo - 5th Settlement": "القاهرة الجديدة - التجمع الخامس",
  "Smart Village - 6th of October": "القرية الذكية - 6 أكتوبر",
  "Zagazig - Al-Qawmia": "الزقازيق - القومية",
  "Obour City - Carrefour": "مدينة العبور - كارفور",
  "Alexandria - Sidi Gaber": "الإسكندرية - سيدي جابر",
  "Cairo - Maadi": "القاهرة - المعادي",
  "Zagazig Train Station": "محطة قطار الزقازيق",
  "Cairo - Heliopolis": "القاهرة - مصر الجديدة",
  Zagazig: "الزقازيق",
  "New Cairo": "القاهرة الجديدة",
  Cairo: "القاهرة",
  Alexandria: "الإسكندرية",
  "Smart Village": "القرية الذكية",
  "Obour City": "مدينة العبور",
  Pickup: "نقطة الانطلاق",
  You: "موقعك",
};

export function translatePlaceName(name: string, lang: Language): string {
  if (lang === "en" || !name) return name;
  const trimmed = name.trim();
  if (PLACE_TRANSLATIONS_AR[trimmed]) {
    return PLACE_TRANSLATIONS_AR[trimmed];
  }
  if (trimmed.startsWith("My Location")) {
    return trimmed.replace("My Location", "موقعي الحالي");
  }
  return name;
}

const ARABIC_TO_SEED_QUERY: Array<[string, string]> = [
  ["القاهرة الجديدة", "New Cairo"],
  ["التجمع الخامس", "5th Settlement"],
  ["القرية الذكية", "Smart Village"],
  ["6 أكتوبر", "6th of October"],
  ["مدينة العبور", "Obour"],
  ["العبور", "Obour"],
  ["مصر الجديدة", "Heliopolis"],
  ["ميدان رمسيس", "Ramses"],
  ["رمسيس", "Ramses"],
  ["المعادي", "Maadi"],
  ["سيدي جابر", "Sidi Gaber"],
  ["الإسكندرية", "Alexandria"],
  ["الاسكندرية", "Alexandria"],
  ["القومية", "Al-Qawmia"],
  ["الزقازيق", "Zagazig"],
  ["القاهرة", "Cairo"],
];

export function normalizePlaceSearchQuery(query: string): string {
  const trimmed = query.trim();
  if (!trimmed) return "";
  for (const [arTerm, enTerm] of ARABIC_TO_SEED_QUERY) {
    if (trimmed.includes(arTerm)) {
      return enTerm;
    }
  }
  return trimmed;
}

export function routeArrow(lang: Language): string {
  return lang === "ar" ? "←" : "→";
}

export function formatCurrency(amount: number, lang: Language): string {
  return lang === "ar" ? `${amount} ج.م` : `${amount} EGP`;
}

export function translateRole(role: string, lang: Language): string {
  if (lang === "en") return role;
  const map: Record<string, string> = {
    PASSENGER: "راكب",
    DRIVER: "سائق",
    ADMIN: "مشرف",
    USER: "مستخدم",
  };
  return map[role] ?? role;
}

export function translateRideStatus(status: string, lang: Language): string {
  if (lang === "en") return status;
  const map: Record<string, string> = {
    OPEN: "متاحة",
    COMPLETED: "مكتملة",
    CANCELLED: "ملغاة",
  };
  return map[status] ?? status;
}

export function translateBookingStatus(status: string, lang: Language): string {
  if (lang === "en") return status.replaceAll("_", " ");
  const map: Record<string, string> = {
    PENDING: "قيد المراجعة",
    COUNTER_OFFERED: "عرض سعر مضاد",
    CONFIRMED: "مؤكد",
    REJECTED: "مرفوض",
    CANCELLED: "ملغى",
  };
  return map[status] ?? status;
}

export function translatePickupStage(stage: string, lang: Language): string {
  if (lang === "en") {
    const enMap: Record<string, string> = {
      WAITING: "Waiting",
      EN_ROUTE: "Driver En Route",
      ARRIVED: "Driver Arrived",
      PASSENGER_COMING: "Passenger Coming",
      BOARDED: "On Board",
      COMPLETED: "Completed",
    };
    return enMap[stage] ?? stage;
  }
  const arMap: Record<string, string> = {
    WAITING: "بانتظار الموافقة",
    EN_ROUTE: "السائق في طريقه إليك",
    ARRIVED: "السائق وصل لنقطة الالتقاء",
    PASSENGER_COMING: "الراكب في الطريق إليك",
    BOARDED: "الراكب على متن السيارة",
    COMPLETED: "مكتملة",
  };
  return arMap[stage] ?? stage;
}

export function translateStandbyStatus(status: string, lang: Language): string {
  if (lang === "en") return status;
  const map: Record<string, string> = {
    WAITING: "في قائمة الانتظار",
    OFFERED: "مقعد متاح لك الآن",
    PROMOTED: "تم التأكيد",
    CANCELLED: "ملغى",
    EXPIRED: "منتهي",
  };
  return map[status] ?? status;
}

export function translatePaymentStatus(status: string, lang: Language): string {
  if (lang === "en") return status.replaceAll("_", " ");
  const map: Record<string, string> = {
    NONE: "بدون تحصيل بعد",
    SIMULATED_PAID: "مدفوع (تجريبي)",
    REFUNDED: "مسترد",
  };
  return map[status] ?? status;
}

export function translateKycStatus(status: string, lang: Language): string {
  if (lang === "en") return status;
  const map: Record<string, string> = {
    VERIFIED: "موثّق",
    PENDING: "قيد المراجعة",
    UNVERIFIED: "غير موثّق",
  };
  return map[status] ?? status;
}

export function translateAmenity(amenity: string, lang: Language): string {
  if (lang === "en") return amenity;
  const map: Record<string, string> = {
    AC: "تكييف",
    "Max 2 in back": "مقعدان بالخلف كحد أقصى",
    "Pets allowed": "مسموح بالحيوانات الأليفة",
    "Instant booking": "حجز فوري",
    "Smoking allowed": "مسموح بالتدخين",
  };
  return map[amenity] ?? amenity;
}

export function translateReviewTag(tag: string, lang: Language): string {
  if (lang === "en") return tag;
  const map: Record<string, string> = {
    Punctual: "ملتزم بالمواعيد",
    "Clean Car": "سيارة نظيفة",
    "Safe Driving": "قيادة آمنة",
    Friendly: "ودود",
    Comfortable: "رحلة مريحة",
  };
  return map[tag] ?? tag;
}

export function translateLuggageSize(
  size: LuggageSizeType | string,
  lang: Language
): string {
  if (lang === "en") {
    const enMap: Record<string, string> = {
      NONE: "No Bag",
      SMALL: "Small",
      MEDIUM: "Medium",
      LARGE: "Large",
    };
    return enMap[size] ?? size;
  }
  const arMap: Record<string, string> = {
    NONE: "بدون شنط",
    SMALL: "شنطة صغيرة",
    MEDIUM: "شنطة متوسطة",
    LARGE: "شنطة كبيرة",
  };
  return arMap[size] ?? size;
}

export function formatLuggageFit(
  fit: LuggageFitResult,
  lang: Language
): { title: string; message: string } {
  if (lang === "en") {
    return {
      title: `${fit.status.replaceAll("_", " ")} (${fit.utilizationPct}%)`,
      message: fit.message,
    };
  }

  if (fit.status === "FITS_COMFORTABLY") {
    return {
      title: `تتسع بسهولة (${fit.utilizationPct}%)`,
      message:
        fit.maxUnits <= 0
          ? "بدون شنط — جاهز للرحلة."
          : `الأمتعة تتسع بسهولة (${fit.totalUnits} من ${fit.maxUnits} وحدات مستخدمة في الشنطة).`,
    };
  }

  if (fit.status === "TIGHT_FIT") {
    return {
      title: `المساحة ضيقة (${fit.utilizationPct}%)`,
      message: `المساحة قريبة من الحد الأقصى (${fit.totalUnits} من ${fit.maxUnits} وحدات). يُفضّل التنسيق مع السائق عبر المحادثة.`,
    };
  }

  return {
    title: `تتجاوز سعة الشنطة (${fit.utilizationPct}%)`,
    message:
      fit.maxUnits <= 0
        ? "لا توجد سعة متاحة للشنط في هذه السيارة."
        : `تتجاوز سعة شنطة السيارة (${fit.totalUnits} من ${fit.maxUnits} وحدات). اختر حقيبة أصغر أو تواصل مع السائق.`,
  };
}

export function formatLocalizedOverview(
  input: {
    name: string;
    averageRating: number | null;
    totalReviews: number;
    completedRides: number;
    topTags?: string[];
    isVerified: boolean;
    fallbackOverview: string;
  },
  lang: Language
): string {
  if (lang === "en") return input.fallbackOverview;

  const firstName = input.name.trim().split(/\s+/)[0] || "هذا العضو";
  if (input.totalReviews === 0 && input.completedRides === 0) {
    return `${firstName} عضو جديد على Along${
      input.isVerified ? " بهوية حكومية موثّقة" : ""
    }. أكمل رحلاتك واجمع تقييمات المسافرين لبناء ملخص سمعتك.`;
  }

  const tags = (input.topTags ?? [])
    .slice(0, 3)
    .map((t) => translateReviewTag(t, "ar"));
  const tagsPhrase =
    tags.length > 0 ? ` يُشيد المسافرون بـ: ${tags.join("، ")}.` : "";
  const verifiedPhrase = input.isVerified
    ? " عضو موثّق الهوية الحكومية على Along."
    : "";

  if (input.averageRating !== null) {
    const tripsPart =
      input.completedRides > 0
        ? ` و${input.completedRides} رحلة مشاركة مكتملة`
        : "";
    return `يحافظ ${firstName} على تقييم ${input.averageRating.toFixed(
      1
    )}★ عبر ${input.totalReviews} تقييم${tripsPart}.${tagsPhrase}${verifiedPhrase}`;
  }

  return `أكمل ${firstName} عدد ${input.completedRides} رحلة مشاركة على Along ويبني تقييماته المجتمعية.${tagsPhrase}${verifiedPhrase}`;
}

export function translateApiError(err: string, lang: Language): string {
  if (lang === "en" || !err) return err;
  const map: Record<string, string> = {
    "Invalid email or password": "البريد الإلكتروني أو كلمة المرور غير صحيحة",
    "Email is already registered": "هذا البريد الإلكتروني مسجّل بالفعل",
    "Email is already registered in Supabase Auth": "هذا البريد الإلكتروني مسجّل بالفعل",
    "Account is banned": "تم حظر هذا الحساب من قِبل الإدارة",
    "Not enough available seats": "لا توجد مقاعد كافية متاحة في هذه الرحلة",
    "Drivers cannot book their own rides": "لا يمكن للسائق حجز مقعد في رحلته الخاصة",
    "Ride is not open for booking": "هذه الرحلة لم تعد متاحة للحجز",
    "Ride not found": "لم يتم العثور على الرحلة",
    "You already have an active standby request for this ride": "لديك طلب انتظار نشط بالفعل لهذه الرحلة",
    "You have already reviewed this trip": "لقد قمت بتقييم هذه الرحلة مسبقاً",
    "Only passengers with a confirmed booking can review this ride": "يمكن فقط للركاب ذوي الحجز المؤكد تقييم هذه الرحلة",
    "Reviews can only be submitted for completed rides": "يمكن إرسال التقييم بعد اكتمال الرحلة فقط",
    "Cannot open a chat room with yourself": "لا يمكنك فتح محادثة مع نفسك",
    "Unauthorized": "يرجى تسجيل الدخول أولاً",
  };
  if (map[err]) return map[err];
  if (err.startsWith("Exceeds trunk capacity")) {
    return "الأمتعة المختارة تتجاوز السعة المتبقية لشنطة السيارة.";
  }
  return err;
}

export const translations = {
  ar: {
    brand: {
      tagline: "شارك رحلتك على طريقتك",
      loading: "جاري تحميل Along...",
    },
    nav: {
      explore: "الرئيسية والخريطة",
      yourRides: "رحلاتي",
      publish: "انشر رحلة",
      chat: "المحادثات",
      profile: "الملف الشخصي",
      verificationSafety: "التوثيق والأمان",
      admin: "لوحة الإدارة",
      driverModePublish: "وضع السائق · انشر رحلة",
      signIn: "تسجيل الدخول",
      join: "إنشاء حساب",
      register: "إنشاء حساب",
      logout: "تسجيل الخروج",
      langLabel: "اللغة والاتجاه",
      openMenu: "فتح القائمة",
      closeMenu: "إغلاق القائمة",
      switchLangTitle: "التبديل إلى الإنجليزية (LTR)",
      toggleBadge: "EN",
      drawerLangBadge: "العربية · RTL",
    },
    mapHome: {
      findRideTitle: "ابحث عن رحلة",
      findRideSubtitle: "شارك رحلتك · بحث مكاني ذكي عبر Uber H3",
      filtersBtn: "التصفية",
      fromPlaceholder: "من (نقطة الانطلاق: الزقازيق، القاهرة الجديدة)",
      toPlaceholder: "إلى أين؟ (الوجهة: القاهرة، القرية الذكية)",
      pickupCityPlaceholder: "مدينة الانطلاق",
      swapAria: "تبديل نقطة الانطلاق والوجهة",
      searchBtn: "ابحث",
      findRidesCount: (count: number) => `ابحث عن رحلات (${count})`,
      searching: "جاري البحث...",
      ridesAvailable: (count: number) => `${count} رحلات متاحة`,
      showAll: "عرض الكل",
      noRidesDesktop: "لا توجد رحلات مطابقة لهذا البحث. اختر مدينة أو اضغط",
      noRidesMobile: "لا توجد رحلات مطابقة. اختر مدينة سريعة أو امسح الفلاتر.",
      pickupPrefix: "الانطلاق:",
      locateTitle: "استخدم موقعي الحالي عبر GPS",
      gpsHttpsNotice: "يتطلب تحديد الموقع المباشر اتصال HTTPS أو localhost. اضغط على الخريطة أو اختر مدينة.",
      gpsUnsupported: "المتصفح لا يدعم تحديد الموقع الجغرافي.",
      gpsDenied: "تم رفض إذن الموقع. اسمح بالوصول للموقع أو اضغط على الخريطة لتحديد نقطة الانطلاق.",
      gpsTimeout: "تعذّر تحديد الموقع خلال 10 ثوانٍ. اضغط على الخريطة أو اختر مدينة.",
      h3Radius: (km: number) => `نطاق ~${km} كم`,
      loadingMap: "جاري تحميل خريطة Along...",
      toggleMapTheme: "تبديل مظهر الخريطة (نهاري / ليلي)",
    },
    filters: {
      title: "تصفية النتائج",
      reset: "إعادة ضبط",
      closeAria: "إغلاق التصفية",
      departureWindow: "نافذة وقت التحرك",
      fromHour: "من الساعة",
      toHour: "إلى الساعة",
      sortBy: "ترتيب حسب",
      earliest: "الأبكر انطلاقاً",
      lowestPrice: "الأقل سعراً",
      highestRating: "الأعلى تقييماً",
      verifiedOnly: "سائقون موثّقو الهوية الحكومية فقط",
      includeFull: "إظهار الرحلات المكتملة (لقائمة الانتظار)",
      amenitiesTitle: "مميزات الرحلة",
      applyBtn: "تطبيق التصفية",
    },
    rideCard: {
      estPrefix: "وصول متوقع",
      perSeat: "ج.م",
      fullStandby: "مكتملة (انتظار)",
      seatsLeft: (n: number) =>
        n === 1 ? "مقعد واحد متبقٍ" : n === 2 ? "مقعدان متبقيان" : `${n} مقاعد متبقية`,
      newDriver: "جديد",
      instant: "فوري",
      detailsBtn: "التفاصيل",
      standbyBtn: "انتظار",
      verifiedAria: "هوية موثقة",
    },
    rideDetail: {
      panelTitle: "تفاصيل الرحلة",
      backToRides: "العودة لقائمة الرحلات",
      fullPageTitle: "فتح صفحة الرحلة الكاملة",
      closeAria: "إغلاق التفاصيل",
      loading: "جاري تحميل تفاصيل الرحلة...",
      instantBadge: "حجز فوري",
      liveEtaBadge: "تتبع مباشر للوصول",
      fullStandbyCount: (n: number) => `مكتملة • ${n} في قائمة الانتظار`,
      seatsAvailableOf: (avail: number, total: number) =>
        `${avail} من ${total} مقاعد متاحة`,
      perSeatLabel: "ج.م / للمقعد",
      departurePrefix: "موعد التحرك:",
      verifiedId: "هوية موثقة",
      newDriverOnAlong: "سائق جديد على Along",
      reviewsCount: (avg: number | string, count: number) =>
        `${avg} / 5 (${count} تقييم)`,
      chatBtn: "محادثة",
      trunkPrefix: "الشنطة الخلفية:",
      trunkCapacityUsed: (max: number, used: number) =>
        `(السعة: ${max} وحدات، المستخدم حالياً: ${used} وحدات)`,
      selectSeatsLuggage: "اختر المقاعد وحجم الشنط",
      joinStandbyTitle: "الانضمام إلى قائمة الانتظار",
      seatsNeeded: "عدد المقاعد المطلوبة",
      seatsShort: "المقاعد",
      luggageTitle: "حجم الأمتعة (فحص ذكي لسعة الشنطة)",
      luggageNoneHint: "متعلقات شخصية (0 وحدة)",
      luggageSmallHint: "حقيبة ظهر / يد (1 وحدة)",
      luggageMediumHint: "حقيبة سفر صغيرة (2 وحدة)",
      luggageLargeHint: "حقيبة سفر كبيرة (3 وحدات)",
      totalFare: "الإجمالي",
      processing: "جاري التنفيذ...",
      joiningQueue: "جاري الانضمام...",
      exceedsTrunkBtn: "تتجاوز سعة الشنطة — اختر حقيبة أصغر",
      exceedsTrunkShort: "تتجاوز سعة الشنطة",
      instantBookCta: (fare: number) => `حجز فوري • ${fare} ج.م`,
      requestSeatCta: (fare: number) => `طلب حجز مقعد • ${fare} ج.م`,
      confirmInstantShort: "تأكيد الحجز الفوري",
      requestSeatShort: "طلب حجز المقعد",
      orJoinStandby: "أو انضم لقائمة الانتظار (بدون رسوم)",
      joinStandbyFree: "انضم لقائمة الانتظار (حجز احتياطي مجاني)",
      joinStandbyShort: "انضم لقائمة الانتظار",
      confirmedMsg: "تم تأكيد الحجز الفوري! تم حجز مقعدك وفتح محادثة الرحلة.",
      pendingMsg: "تم إرسال طلب الحجز! بانتظار موافقة السائق.",
      standbyJoinedMsg: "تم الانضمام لقائمة الانتظار! سيصلك عرض فوري في صفحة رحلاتي إذا توفر مقعد.",
      networkErr: "حدث خطأ في الاتصال أثناء الحجز",
      rateTripTitle: "قيّم هذه الرحلة",
      reviewSubmittedTitle: "تم إرسال تقييمك",
      reviewPublishedMsg: "شكراً لك! تم نشر تقييمك لمساعدة مجتمع Along.",
      reviewAlreadyRecorded: "شكراً لك! تم تسجيل تقييمك لهذه الرحلة مسبقاً.",
      reviewPlaceholder: "كيف كانت تجربتك في هذه الرحلة؟",
      submittingReview: "جاري الإرسال...",
      submitReviewBtn: "إرسال التقييم",
      driverReviewsTitle: (n: number) => `تقييمات السائق (${n})`,
      noReviewsYet: "لا توجد تقييمات حتى الآن.",
    },
    publish: {
      title: "انشر رحلة جديدة",
      stepCounter: (step: number, label: string) => `الخطوة ${step} من 7 — ${label}`,
      steps: [
        "المسار",
        "الموعد",
        "المقاعد والسعر",
        "السيارة والشنطة",
        "خصوصية التتبع",
        "مميزات الرحلة",
        "المراجعة والنشر",
      ],
      pickOriginBtn: "تحديد نقطة الانطلاق على الخريطة",
      pickDestBtn: "تحديد الوجهة على الخريطة",
      originLabel: "من (نقطة الانطلاق)",
      destLabel: "إلى (الوجهة)",
      whenDeparting: "متى موعد انطلاق رحلتك؟",
      departureDateTime: "تاريخ ووقت التحرك",
      seatsAndPriceTitle: "عدد المقاعد وسعر المقعد",
      availableSeatsLabel: "المقاعد المتاحة للركاب",
      pricePerSeatLabel: "سعر المقعد الواحد (ج.م)",
      enableInstantTitle: "تفعيل الحجز الفوري التلقائي",
      enableInstantDesc: "يتم تأكيد حجز الركاب تلقائياً دون الحاجة لموافقة يدوية لكل طلب.",
      vehicleTrunkTitle: "السيارة وسعة الشنطة الخلفية",
      quickRegisterTitle: "تسجيل سريع لسيارتك",
      quickRegisterDesc: "أضف بيانات سيارتك الآن ليتمكن الركاب من التعرف عليها.",
      makePlaceholder: "الماركة (مثال: هيونداي)",
      modelPlaceholder: "الموديل (مثال: إلنترا)",
      colorPlaceholder: "اللون (مثال: فضي)",
      platePlaceholder: "رقم اللوحة (مثال: س ج أ 4821)",
      savingVehicle: "جاري حفظ السيارة...",
      saveSelectVehicle: "حفظ واختيار السيارة",
      maxSeatsInfo: (seats: number, trunk: string, units: number) =>
        `الحد الأقصى ${seats} مقاعد • الشنطة: ${trunk} (${units} وحدات)`,
      maxLuggageLabel: "أقصى سعة للشنط بالوحدات (صغيرة=1، متوسطة=2، كبيرة=3)",
      livePrivacyTitle: "مشاركة الموقع المباشر والخصوصية",
      livePrivacyToggleTitle: "مشاركة الموقع المباشر ووقت الوصول المتوقع مع الركاب المؤكدين",
      livePrivacyToggleDesc: "اختياري تماماً. عند الإيقاف، يظهر للركاب وقت ومكان الانطلاق المجدول فقط.",
      amenitiesTitle: "مميزات الرحلة",
      reviewPublishTitle: "مراجعة البيانات ونشر الرحلة",
      departureSummary: "موعد التحرك:",
      seatsSummary: "المقاعد:",
      priceSummary: "السعر:",
      trunkSummary: "سعة الشنطة:",
      unitsWord: "وحدات",
      instantSummary: "الحجز الفوري:",
      liveEtaSummary: "تتبع الوصول المباشر:",
      yes: "نعم",
      no: "لا (بموافقة السائق)",
      on: "مفعّل",
      off: "متوقف",
      backBtn: "السابق",
      nextBtn: "التالي",
      publishingBtn: "جاري النشر...",
      publishRideBtn: "تأكيد ونشر الرحلة",
      errOriginDest: "يرجى إدخال نقطة الانطلاق والوجهة.",
      errFutureDate: "يجب أن يكون موعد التحرك في المستقبل.",
      errSeatsRange: (max: number) => `يجب أن يكون عدد المقاعد بين 1 و ${max}.`,
      errPriceMin: "يجب أن يكون السعر 0 أو أكثر.",
      errVehicleFields: "يرجى إدخال الماركة والموديل واللون ورقم اللوحة.",
    },
    dashboard: {
      loading: "جاري تحميل رحلاتك...",
      title: "رحلاتي",
      subtitle: "إدارة مقاعدك المحجوزة، عروض قائمة الانتظار، والرحلات التي نشرتها.",
      bookedMode: "حجوزاتي كراكب",
      publishedMode: "رحلاتي المنشورة",
      upcomingTab: "القادمة",
      standbyTab: (n: number) => `قائمة الانتظار (${n})`,
      pastTab: "السابقة",
      cancelledTab: "الملغاة",
      noStandby: "لا توجد طلبات انتظار نشطة حالياً. يمكنك الانضمام لقائمة الانتظار في أي رحلة مكتملة.",
      claimSeatNow: "احجز المقعد المعروض الآن",
      leaveQueue: "مغادرة القائمة",
      noBookings: "لا توجد حجوزات في هذا القسم.",
      paymentPrefix: "الدفع:",
      driverPrefix: "السائق:",
      chatBtn: "محادثة",
      cancelBookingBtn: "إلغاء الحجز",
      rateDriverBtn: "تقييم السائق",
      liveEtaBanner: "مشاركة الموقع المباشر للسائق مفعّلة لهذه الرحلة.",
      noPublished: "لا توجد رحلات منشورة في هذا القسم.",
      publishCta: "انشر رحلة جديدة",
      seatsLeftOf: (avail: number, total: number) => `${avail}/${total} مقاعد متبقية`,
      completeBtn: "إنهاء الرحلة",
      cancelRideBtn: "إلغاء الرحلة",
      bookingsAndStandbyHeader: (bCount: number, sCount: number) =>
        `الحجوزات (${bCount}) • قائمة الانتظار (${sCount})`,
      approveBtn: "موافقة",
      rejectBtn: "رفض",
      seatsWord: (n: number) => `${n} مقعد`,
      bagWord: "حقيبة",
      cancelledPromotedMsg: "تم إلغاء الحجز واسترداد المبلغ، وتم إرسال عرض المقعد تلقائياً للراكب التالي في قائمة الانتظار!",
      bookingMarkedMsg: (statusLabel: string) => `تم تحديث حالة الحجز إلى: ${statusLabel}.`,
      standbyAcceptedMsg: "تم قبول عرض الانتظار! مقعدك الآن مؤكّد.",
      standbyCancelledMsg: "تم إلغاء طلب الانتظار.",
    },
    auth: {
      welcomeBack: "أهلاً بعودتك",
      loginSubtitle: "سجّل دخولك بالبريد الإلكتروني للبحث عن الرحلات أو الحجز أو نشر رحلتك.",
      emailLabel: "البريد الإلكتروني",
      passwordLabel: "كلمة المرور",
      passwordPlaceholder: "أدخل كلمة المرور",
      signingIn: "جاري تسجيل الدخول...",
      signInBtn: "تسجيل الدخول",
      newToAlong: "مستخدم جديد على Along؟",
      createAccountLink: "إنشاء حساب جديد",
      registerTitle: "إنشاء حساب في Along",
      registerSubtitle: "اختر الطريقة التي ترغب في استخدام Along بها.",
      registeringAs: "أرغب في التسجيل كـ",
      passengerTitle: "راكب",
      passengerDesc: "أريد البحث عن رحلات وحجز مقاعد في طريقي",
      driverTitle: "سائق",
      driverDesc: "لدي سيارة وأريد نشر رحلات ومشاركة التكلفة",
      fullNameLabel: "الاسم الكامل",
      fullNamePlaceholder: "اسمك الثلاثي أو الثنائي",
      phoneLabel: "رقم الهاتف المحمول",
      minPasswordPlaceholder: "6 أحرف على الأقل",
      bioLabel: "نبذة مختصرة (اختياري)",
      bioPlaceholder: "مسافر يومياً، ملتزم بالمواعيد وودود",
      creatingAccount: "جاري إنشاء الحساب...",
      registerAsDriverBtn: "التسجيل كسائق",
      registerAsPassengerBtn: "التسجيل كراكب",
      alreadyHaveAccount: "لديك حساب بالفعل؟",
      networkErr: "حدث خطأ في الشبكة، يرجى المحاولة مرة أخرى.",
    },
    chat: {
      loading: "جاري تحميل المحادثات...",
      title: "محادثات الرحلات",
      subtitle: "تواصل مباشر بين السائق والراكب لتنسيق نقطة الالتقاء.",
      conversationsCount: (n: number) => `المحادثات (${n})`,
      noChatsLeft: "لا توجد محادثات بعد. احجز مقعداً أو راسل السائق من صفحة أي رحلة.",
      departurePrefix: "موعد التحرك:",
      writePlaceholder: "اكتب رسالتك هنا...",
      sendBtn: "إرسال",
      noActiveTitle: "لا توجد محادثات نشطة بعد",
      selectTitle: "اختر محادثة",
      noActiveDesc: "احجز مقعداً أو اضغط على زر محادثة في صفحة تفاصيل الرحلة لبدء التنسيق مع السائق.",
      selectDesc: "اختر محادثة من القائمة الجانبية لعرض الرسائل والرد عليها.",
    },
    profile: {
      loading: "جاري تحميل الملف الشخصي...",
      verifiedBadge: "موثّق",
      ridesCompleted: "رحلات مكتملة",
      ratingLabel: (n: number) => `التقييم (${n})`,
      reliabilityLabel: "الالتزام بالمواعيد",
      aiOverviewTitle: "ملخص السمعة المجتمعية",
      verificationTitle: "قائمة التحقق والتوثيق",
      emailConfirmed: "البريد الإلكتروني مؤكّد",
      phoneAdded: "رقم الهاتف مضاف",
      govIdStatus: (statusLabel: string) => `الهوية الحكومية: ${statusLabel}`,
      submitKycTitle: "تقديم طلب توثيق الهوية الحكومية",
      kycSubmittedMsg: "تم إرسال طلب التوثيق بنجاح! ستقوم الإدارة بمراجعته قريباً.",
      kycIdPlaceholder: "الرقم القومي أو رقم رخصة القيادة",
      kycNotePlaceholder: "ملاحظة إضافية للتوثيق (اختياري)",
      submitKycBtn: "إرسال للمراجعة والتوثيق",
      wantToDriveTitle: "هل ترغب في القيادة ونشر رحلات؟",
      wantToDriveDesc: "أضف بيانات سيارتك وسعة الشنطة في أي وقت لبدء عرض المقاعد.",
      registerVehicleBtn: "تسجيل سيارة",
      myVehiclesTitle: (n: number) => `سياراتي وسعة الشنطة (${n})`,
      hideBtn: "إخفاء",
      plateMaxSeats: (plate: string, seats: number) =>
        `لوحة: ${plate} • بحد أقصى ${seats} مقاعد`,
      trunkSpecLine: (desc: string, units: number) =>
        `الشنطة: ${desc} (${units} وحدات)`,
      registerVehicleFormTitle: "تسجيل سيارة جديدة (لنشر الرحلات)",
      vehicleAddedMsg: "تم تسجيل السيارة بنجاح! يمكنك الآن اختيارها عند نشر رحلة.",
      makePlaceholder: "الماركة (هيونداي)",
      modelPlaceholder: "الموديل (إلنترا)",
      yearPlaceholder: "سنة الصنع",
      colorPlaceholder: "اللون",
      platePlaceholder: "رقم اللوحة",
      maxSeatsPlaceholder: "أقصى مقاعد",
      trunkDescPlaceholder: "وصف الشنطة الخلفية",
      maxLuggagePlaceholder: "وحدات الشنطة",
      addVehicleBtn: "إضافة السيارة",
      communityReviewsTitle: (n: number) => `تقييمات المسافرين (${n})`,
      noReviews: "لا توجد تقييمات حتى الآن.",
    },
    admin: {
      loading: "جاري تحميل لوحة الإدارة...",
      accessDenied: "غير مصرح بالوصول: تتطلب هذه الصفحة صلاحية مشرف (Admin).",
      loadError: "تعذّر تحميل بيانات لوحة الإدارة",
      title: "لوحة تحكم إدارة Along",
      subtitle: "إحصائيات المنصة، مراجعة وتوثيق الهوية (KYC)، إدارة المستخدمين، والإشراف على الرحلات.",
      statsTab: "نظامي وإحصائيات",
      usersTab: (n: number) => `المستخدمون والتوثيق (${n})`,
      ridesTab: (n: number) => `الرحلات (${n})`,
      totalUsers: "إجمالي المستخدمين",
      totalRides: "إجمالي الرحلات",
      totalBookings: "إجمالي الحجوزات",
      colUser: "المستخدم",
      colRole: "الدور",
      colKyc: "حالة التوثيق",
      colAccount: "حالة الحساب",
      colActions: "الإجراءات",
      idPrefix: "رقم الهوية:",
      bannedBadge: "محظور",
      activeBadge: "نشط",
      approveKycBtn: "قبول التوثيق",
      rejectKycBtn: "رفض التوثيق",
      banBtn: "حظر",
      unbanBtn: "فك الحظر",
      colRoute: "المسار",
      colDriver: "السائق",
      colPrice: "السعر",
      colStatus: "الحالة",
      deleteBtn: "حذف",
    },
    liveTrip: {
      loading: "جاري تحميل حالة الرحلة المباشرة...",
      offerFareTitle: "اقترح السعر لكل مقعد (inDrive)",
      offerFareHint: "السعر المقترح يمر بموافقة السائق؛ السعر الأساسي يحجز فوراً إذا كان مفعّلاً.",
      pickupNotePlaceholder: "نقطة الالتقاء على الطريق (اختياري)",
      useMyGpsBtn: "تحديد موقعي",
      activeTripBanner: "لديك رحلة نشطة الآن — متابعة الرحلة المباشرة",
      activeDriverBanner: "وضع السائق: لديك رحلة نشطة — فتح لوحة القيادة",
      waitingTitle: "بانتظار رد السائق...",
      waitingSubtitle: "تم إرسال عرضك للسائق. يتم تحديث الحالة تلقائياً كل 3 ثوانٍ.",
      yourOfferLabel: "عرضك المقترح:",
      cancelRequestBtn: "إلغاء الطلب",
      counterTitle: "عرض السائق سعراً جديداً",
      counterSubtitle: "يمكنك قبول السعر الجديد أو إرسال عرض سعر آخر.",
      acceptCounterBtn: (price: number) => `قبول ${price} ج.م`,
      sendNewOfferBtn: "إرسال عرض جديد",
      newOfferPlaceholder: "السعر الجديد (ج.م)",
      declineCounterBtn: "رفض وإلغاء",
      driverOnTheWay: "السائق في طريقه إليك",
      driverArrivedTitle: "السائق وصل وفي انتظارك!",
      driverArrivedDesc: "توجّه إلى نقطة الالتقاء واضغط زر أنا جاي لإبلاغ السائق.",
      imComingBtn: "أنا جاي!",
      comingNotifiedMsg: "تم إبلاغ السائق أنك في الطريق ✓",
      boardedTitle: "رحلة سعيدة! أنت الآن على متن السيارة",
      completedTitle: "تم إنهاء الرحلة بنجاح",
      liveMapCarLabel: "سيارة السائق",
      myPickupPin: "نقطة التقاءك",
      vehicleGateTitle: "سجّل سيارتك أولاً لنشر الرحلات",
      vehicleGateDesc: "يمكنك حجز الرحلات كراكب في أي وقت، ولنشر رحلة كسائق أضف بيانات سيارتك لمرة واحدة.",
    },
    driverLive: {
      modeBadge: "وضع السائق • رحلة نشطة",
      backToExplore: "استكشاف كراكب",
      shareGpsLabel: "مشاركة موقعي المباشر",
      pingGpsBtn: "تحديث موقعي الآن",
      simulateMoveBtn: "تحريك تجريبي على المسار",
      offersTab: (n: number) => `طلبات وعروض الأسعار (${n})`,
      passengersTab: (n: number) => `الركاب المؤكدين (${n})`,
      noOffers: "لا توجد طلبات أو عروض أسعار حالياً.",
      noPassengers: "لا يوجد ركاب مؤكدون حتى الآن.",
      offeredFare: "السعر المعروض:",
      baseFare: "السعر الأساسي:",
      acceptBtn: "قبول",
      counterBtn: "عرض سعر",
      sendCounterBtn: "إرسال",
      rejectBtn: "رفض",
      arrivedBtn: "وصلت",
      pickedUpBtn: "ركب",
      passengerComingBadge: "الراكب: أنا جاي!",
      startHeadingBtn: "بدء التحرك لنقطة الالتقاء",
      startTripBtn: "بدء الرحلة",
      completeTripBtn: "إنهاء الرحلة",
      myCarPin: "موقعي الحالي",
    },
  },
  en: {
    brand: {
      tagline: "Carpool your way.",
      loading: "Loading Along...",
    },
    nav: {
      explore: "Explore Rides",
      yourRides: "Your Rides & History",
      publish: "Publish Ride",
      chat: "Messages & Chat",
      profile: "Profile",
      verificationSafety: "Verification & Safety",
      admin: "Admin Panel",
      driverModePublish: "Driver Mode · Publish Ride",
      signIn: "Sign In",
      join: "Join",
      register: "Register",
      logout: "Logout",
      langLabel: "Language & Direction",
      openMenu: "Open menu",
      closeMenu: "Close menu",
      switchLangTitle: "Switch to Arabic (RTL)",
      toggleBadge: "AR",
      drawerLangBadge: "EN · LTR",
    },
    mapHome: {
      findRideTitle: "Find a Ride",
      findRideSubtitle: "Carpool your way · Uber H3 nearby search",
      filtersBtn: "Filters",
      fromPlaceholder: "From (e.g. Zagazig, New Cairo)",
      toPlaceholder: "Where to? (e.g. Cairo, Smart Village)",
      pickupCityPlaceholder: "Pickup city",
      swapAria: "Swap locations",
      searchBtn: "Search",
      findRidesCount: (count: number) => `Find Rides (${count})`,
      searching: "Searching...",
      ridesAvailable: (count: number) => `${count} Rides Available`,
      showAll: "Show all",
      noRidesDesktop: "No rides match this search. Tap a city pill or",
      noRidesMobile: "No rides found. Tap a city pill or clear filters.",
      pickupPrefix: "Pickup:",
      locateTitle: "Use My Real GPS Location",
      gpsHttpsNotice: "Live GPS requires HTTPS or localhost. On HTTP LAN, tap the map or a city pill to set your pickup.",
      gpsUnsupported: "Geolocation is not supported by this browser.",
      gpsDenied: "Location permission denied. Allow location access or tap the map to set pickup.",
      gpsTimeout: "Could not get GPS fix within 10s. Tap the map or select a city pill.",
      h3Radius: (km: number) => `H3 ~${km}km`,
      loadingMap: "Loading Along Map...",
      toggleMapTheme: "Toggle map style",
    },
    filters: {
      title: "Filters",
      reset: "Reset",
      closeAria: "Close filters",
      departureWindow: "Departure Time Window",
      fromHour: "From Hour",
      toHour: "To Hour",
      sortBy: "Sort by",
      earliest: "Earliest",
      lowestPrice: "Lowest Price",
      highestRating: "Top Rated",
      verifiedOnly: "Verified Government ID drivers only",
      includeFull: "Include full rides (for Standby Queue)",
      amenitiesTitle: "Ride Amenities",
      applyBtn: "Apply Filters",
    },
    rideCard: {
      estPrefix: "Est.",
      perSeat: "EGP",
      fullStandby: "Full (Standby)",
      seatsLeft: (n: number) => `${n} seat${n > 1 ? "s" : ""} left`,
      newDriver: "New",
      instant: "Instant",
      detailsBtn: "Details",
      standbyBtn: "Standby",
      verifiedAria: "Verified ID",
    },
    rideDetail: {
      panelTitle: "Ride Details",
      backToRides: "Back to rides",
      fullPageTitle: "Full ride page",
      closeAria: "Close details",
      loading: "Loading ride details...",
      instantBadge: "Instant Booking",
      liveEtaBadge: "Live ETA Enabled",
      fullStandbyCount: (n: number) => `Full • ${n} on Standby`,
      seatsAvailableOf: (avail: number, total: number) =>
        `${avail} of ${total} seats available`,
      perSeatLabel: "EGP / seat",
      departurePrefix: "Departure:",
      verifiedId: "Verified ID",
      newDriverOnAlong: "New driver on Along",
      reviewsCount: (avg: number | string, count: number) =>
        `${avg} / 5 (${count} reviews)`,
      chatBtn: "Chat",
      trunkPrefix: "Trunk:",
      trunkCapacityUsed: (max: number, used: number) =>
        `(Capacity: ${max} units, Currently used: ${used} units)`,
      selectSeatsLuggage: "Select Seats & Luggage",
      joinStandbyTitle: "Join Standby Queue",
      seatsNeeded: "Seats Needed",
      seatsShort: "Seats",
      luggageTitle: "Luggage Size (Smart Trunk Fit Check)",
      luggageNoneHint: "Personal item only (0u)",
      luggageSmallHint: "Backpack / tote (1u)",
      luggageMediumHint: "Carry-on (2u)",
      luggageLargeHint: "Checked bag (3u)",
      totalFare: "Total Fare",
      processing: "Processing...",
      joiningQueue: "Joining Queue...",
      exceedsTrunkBtn: "Exceeds Trunk Capacity — Choose Smaller Bag",
      exceedsTrunkShort: "Exceeds Trunk Capacity",
      instantBookCta: (fare: number) => `Instant Book • ${fare} EGP`,
      requestSeatCta: (fare: number) => `Request Seat • ${fare} EGP`,
      confirmInstantShort: "Confirm Instant Seat",
      requestSeatShort: "Request Seat",
      orJoinStandby: "Or Join Standby Queue (No Charge)",
      joinStandbyFree: "Join Standby Queue (Free Backup)",
      joinStandbyShort: "Join Standby Queue",
      confirmedMsg: "Instant Booking Confirmed! Simulated payment completed & trip chat opened.",
      pendingMsg: "Booking request submitted! Waiting for driver approval.",
      standbyJoinedMsg: "Joined Standby Queue (WAITING). If a seat opens, you'll receive an offer in Your Rides!",
      networkErr: "Network error while booking",
      rateTripTitle: "Rate This Trip",
      reviewSubmittedTitle: "Review Submitted",
      reviewPublishedMsg: "Review published! Thank you for helping the Along community.",
      reviewAlreadyRecorded: "Thank you! Your trip feedback has already been recorded for this ride.",
      reviewPlaceholder: "How was the ride?",
      submittingReview: "Submitting...",
      submitReviewBtn: "Submit Review",
      driverReviewsTitle: (n: number) => `Driver Reviews (${n})`,
      noReviewsYet: "No reviews yet.",
    },
    publish: {
      title: "Publish a Ride",
      stepCounter: (step: number, label: string) => `Step ${step} of 7 — ${label}`,
      steps: [
        "Route",
        "Schedule",
        "Seats & Price",
        "Vehicle & Trunk",
        "Live Privacy",
        "Amenities",
        "Review",
      ],
      pickOriginBtn: "Pick Origin on Map",
      pickDestBtn: "Pick Destination on Map",
      originLabel: "Origin Name",
      destLabel: "Destination Name",
      whenDeparting: "When are you departing?",
      departureDateTime: "Departure Date & Time",
      seatsAndPriceTitle: "Seats & Per-Seat Price",
      availableSeatsLabel: "Available Seats",
      pricePerSeatLabel: "Price per Seat (EGP)",
      enableInstantTitle: "Enable Instant Booking",
      enableInstantDesc: "Passengers are confirmed automatically without manual approval.",
      vehicleTrunkTitle: "Vehicle & Trunk Capacity",
      quickRegisterTitle: "Quick-Register Your Vehicle",
      quickRegisterDesc: "Add your car right here so passengers know what to look for.",
      makePlaceholder: "Make (e.g. Hyundai)",
      modelPlaceholder: "Model (e.g. Elantra)",
      colorPlaceholder: "Color (e.g. Silver)",
      platePlaceholder: "Plate Number",
      savingVehicle: "Saving Vehicle...",
      saveSelectVehicle: "Save & Select Vehicle",
      maxSeatsInfo: (seats: number, trunk: string, units: number) =>
        `Max ${seats} seats • Trunk: ${trunk} (${units} units)`,
      maxLuggageLabel: "Max Luggage Units (Small=1, Medium=2, Large=3)",
      livePrivacyTitle: "Live Tracking & ETA Privacy",
      livePrivacyToggleTitle: "Share Live Location & ETA with confirmed passengers",
      livePrivacyToggleDesc: "Strictly opt-in. When disabled, passengers only see scheduled pickup time and trip status.",
      amenitiesTitle: "Ride Amenities",
      reviewPublishTitle: "Review & Publish",
      departureSummary: "Departure:",
      seatsSummary: "Seats:",
      priceSummary: "Price:",
      trunkSummary: "Trunk:",
      unitsWord: "units",
      instantSummary: "Instant Booking:",
      liveEtaSummary: "Live ETA Sharing:",
      yes: "Yes",
      no: "No",
      on: "On",
      off: "Off",
      backBtn: "Back",
      nextBtn: "Next",
      publishingBtn: "Publishing...",
      publishRideBtn: "Publish Ride",
      errOriginDest: "Please enter both origin and destination names.",
      errFutureDate: "Departure time must be in the future.",
      errSeatsRange: (max: number) => `Seats must be between 1 and ${max}.`,
      errPriceMin: "Price must be 0 or greater.",
      errVehicleFields: "Please fill make, model, color, and plate number.",
    },
    dashboard: {
      loading: "Loading Your Rides...",
      title: "Your Rides",
      subtitle: "Manage booked trips, standby offers, and published rides.",
      bookedMode: "Booked",
      publishedMode: "Published",
      upcomingTab: "Upcoming",
      standbyTab: (n: number) => `Standby (${n})`,
      pastTab: "Past",
      cancelledTab: "Cancelled",
      noStandby: "No active standby requests. You can join a Standby Queue on any full or alternative ride.",
      claimSeatNow: "Claim Seat Now",
      leaveQueue: "Leave Queue",
      noBookings: "No bookings in this category.",
      paymentPrefix: "Payment:",
      driverPrefix: "Driver:",
      chatBtn: "Chat",
      cancelBookingBtn: "Cancel Booking",
      rateDriverBtn: "Rate Driver",
      liveEtaBanner: "Driver live ETA sharing is enabled for this trip.",
      noPublished: "No published rides in this tab.",
      publishCta: "Publish a Ride",
      seatsLeftOf: (avail: number, total: number) => `${avail}/${total} seats left`,
      completeBtn: "Complete",
      cancelRideBtn: "Cancel",
      bookingsAndStandbyHeader: (bCount: number, sCount: number) =>
        `Bookings (${bCount}) • Standby Queue (${sCount})`,
      approveBtn: "Approve",
      rejectBtn: "Reject",
      seatsWord: (n: number) => `${n} seat(s)`,
      bagWord: "bag",
      cancelledPromotedMsg: "Booking cancelled & refunded. Next passenger in Standby Queue was automatically offered the seat!",
      bookingMarkedMsg: (statusLabel: string) => `Booking marked as ${statusLabel}.`,
      standbyAcceptedMsg: "Standby offer accepted! Your seat is now CONFIRMED.",
      standbyCancelledMsg: "Standby request cancelled.",
    },
    auth: {
      welcomeBack: "Welcome back",
      loginSubtitle: "Sign in with your email to search, book, or publish rides.",
      emailLabel: "Email",
      passwordLabel: "Password",
      passwordPlaceholder: "Enter your password",
      signingIn: "Signing in...",
      signInBtn: "Sign In",
      newToAlong: "New to Along?",
      createAccountLink: "Create an account",
      registerTitle: "Create your Along account",
      registerSubtitle: "Choose how you want to use Along.",
      registeringAs: "I am registering as",
      passengerTitle: "Passenger",
      passengerDesc: "I want to find & book rides anywhere",
      driverTitle: "Driver",
      driverDesc: "I have a car & want to publish rides",
      fullNameLabel: "Full Name",
      fullNamePlaceholder: "Your full name",
      phoneLabel: "Phone Number",
      minPasswordPlaceholder: "Minimum 6 characters",
      bioLabel: "Short Bio (Optional)",
      bioPlaceholder: "Daily commuter, punctual & friendly",
      creatingAccount: "Creating account...",
      registerAsDriverBtn: "Register as Driver",
      registerAsPassengerBtn: "Register as Passenger",
      alreadyHaveAccount: "Already have an account?",
      networkErr: "Network error, please try again.",
    },
    chat: {
      loading: "Loading messages...",
      title: "Trip Messages",
      subtitle: "1-to-1 trip coordination between drivers and passengers.",
      conversationsCount: (n: number) => `Conversations (${n})`,
      noChatsLeft: "No trip chats yet. Book a seat or message a driver from any ride page.",
      departurePrefix: "Departure:",
      writePlaceholder: "Write a message...",
      sendBtn: "Send",
      noActiveTitle: "No active conversations yet",
      selectTitle: "Select a conversation",
      noActiveDesc: "Book a ride or click Chat on any ride details page to start coordinating pickup details.",
      selectDesc: "Choose a trip thread on the left to view and send messages.",
    },
    profile: {
      loading: "Loading profile...",
      verifiedBadge: "Verified",
      ridesCompleted: "Rides Completed",
      ratingLabel: (n: number) => `Rating (${n})`,
      reliabilityLabel: "Reliability",
      aiOverviewTitle: "AI Overview",
      verificationTitle: "Verification Checklist",
      emailConfirmed: "Email Confirmed",
      phoneAdded: "Phone Added",
      govIdStatus: (statusLabel: string) => `Government ID: ${statusLabel}`,
      submitKycTitle: "Submit Government ID Verification",
      kycSubmittedMsg: "Verification request submitted! Admin will review shortly.",
      kycIdPlaceholder: "National ID / Driver License Number",
      kycNotePlaceholder: "Optional verification note",
      submitKycBtn: "Submit for Admin Verification",
      wantToDriveTitle: "Want to drive & publish rides?",
      wantToDriveDesc: "Add a vehicle and trunk specs anytime to start offering seats.",
      registerVehicleBtn: "Register a Vehicle",
      myVehiclesTitle: (n: number) => `My Vehicles & Trunk Specs (${n})`,
      hideBtn: "Hide",
      plateMaxSeats: (plate: string, seats: number) =>
        `Plate: ${plate} • Max ${seats} seats`,
      trunkSpecLine: (desc: string, units: number) =>
        `Trunk: ${desc} (${units} units)`,
      registerVehicleFormTitle: "Register a Vehicle (to publish rides)",
      vehicleAddedMsg: "Vehicle registered! You can now select it when publishing rides.",
      makePlaceholder: "Make (Hyundai)",
      modelPlaceholder: "Model (Elantra)",
      yearPlaceholder: "Year",
      colorPlaceholder: "Color",
      platePlaceholder: "Plate Number",
      maxSeatsPlaceholder: "Max Seats",
      trunkDescPlaceholder: "Trunk Description",
      maxLuggagePlaceholder: "Max Luggage Units",
      addVehicleBtn: "Add Vehicle",
      communityReviewsTitle: (n: number) => `Community Reviews (${n})`,
      noReviews: "No reviews yet.",
    },
    admin: {
      loading: "Loading admin panel...",
      accessDenied: "Access Denied: Admin role required.",
      loadError: "Failed to load admin data",
      title: "Along Admin Console",
      subtitle: "Platform metrics, KYC ID verification approval, user moderation, and ride oversight.",
      statsTab: "Overview Stats",
      usersTab: (n: number) => `Users & KYC (${n})`,
      ridesTab: (n: number) => `Rides (${n})`,
      totalUsers: "Total Users",
      totalRides: "Total Rides",
      totalBookings: "Total Bookings",
      colUser: "User",
      colRole: "Role",
      colKyc: "KYC Status",
      colAccount: "Account",
      colActions: "Actions",
      idPrefix: "ID:",
      bannedBadge: "Banned",
      activeBadge: "Active",
      approveKycBtn: "Approve KYC",
      rejectKycBtn: "Reject KYC",
      banBtn: "Ban",
      unbanBtn: "Unban",
      colRoute: "Route",
      colDriver: "Driver",
      colPrice: "Price",
      colStatus: "Status",
      deleteBtn: "Delete",
    },
    liveTrip: {
      loading: "Loading live trip status...",
      offerFareTitle: "Offer Your Fare per Seat (inDrive)",
      offerFareHint: "Custom fare offers require driver approval; base fare books instantly if enabled.",
      pickupNotePlaceholder: "Pickup landmark along route (optional)",
      useMyGpsBtn: "Use GPS",
      activeTripBanner: "You have an active trip — Open Live Trip",
      activeDriverBanner: "Driver Mode: Active Published Ride — Open Live View",
      waitingTitle: "Waiting for driver approval...",
      waitingSubtitle: "Your offer has been sent to the driver. Updating automatically every 3s.",
      yourOfferLabel: "Your offered fare:",
      cancelRequestBtn: "Cancel Request",
      counterTitle: "Driver proposed a counter-offer",
      counterSubtitle: "Accept the driver's price or send a revised offer.",
      acceptCounterBtn: (price: number) => `Accept ${price} EGP`,
      sendNewOfferBtn: "Send New Offer",
      newOfferPlaceholder: "New fare (EGP)",
      declineCounterBtn: "Decline & Cancel",
      driverOnTheWay: "Driver is on the way",
      driverArrivedTitle: "Driver has arrived!",
      driverArrivedDesc: "Head to your pickup point and tap I'm Coming to alert the driver.",
      imComingBtn: "I'm Coming!",
      comingNotifiedMsg: "Driver notified you're coming ✓",
      boardedTitle: "Have a great trip! You're on board",
      completedTitle: "Trip Completed",
      liveMapCarLabel: "Driver Car",
      myPickupPin: "Your Pickup",
      vehicleGateTitle: "Register your car first to publish rides",
      vehicleGateDesc: "You can browse and book rides anytime. Add your vehicle once to unlock publishing.",
    },
    driverLive: {
      modeBadge: "Driver Mode • Active Ride",
      backToExplore: "Explore as Passenger",
      shareGpsLabel: "Share Live GPS",
      pingGpsBtn: "Ping GPS",
      simulateMoveBtn: "Simulate Next Point",
      offersTab: (n: number) => `Incoming Offers (${n})`,
      passengersTab: (n: number) => `Confirmed Passengers (${n})`,
      noOffers: "No pending offers or requests yet.",
      noPassengers: "No confirmed passengers yet.",
      offeredFare: "Offered Fare:",
      baseFare: "Base Fare:",
      acceptBtn: "Accept",
      counterBtn: "Counter-Offer",
      sendCounterBtn: "Send",
      rejectBtn: "Reject",
      arrivedBtn: "I've Arrived",
      pickedUpBtn: "Picked Up",
      passengerComingBadge: "Passenger is coming!",
      startHeadingBtn: "Start Heading to Pickup",
      startTripBtn: "Start Trip",
      completeTripBtn: "Complete Trip",
      myCarPin: "My Car",
    },
  },
} as const;

export type Dictionary = (typeof translations)[Language];
