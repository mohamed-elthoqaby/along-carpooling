"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useDirection } from "@/components/shell/DirectionContext";

export default function TripRedirectPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const router = useRouter();
  const { t } = useDirection();

  useEffect(() => {
    if (bookingId) {
      router.replace(`/?bookingId=${encodeURIComponent(bookingId)}`);
    } else {
      router.replace("/");
    }
  }, [bookingId, router]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6 text-sm font-medium text-[#5E6878]">
      {t.liveTrip.loading}
    </div>
  );
}
