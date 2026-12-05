"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useDirection } from "@/components/shell/DirectionContext";

export default function DriverRideRedirectPage() {
  const { rideId } = useParams<{ rideId: string }>();
  const router = useRouter();
  const { t } = useDirection();

  useEffect(() => {
    if (rideId) {
      router.replace(`/?driverRideId=${encodeURIComponent(rideId)}`);
    } else {
      router.replace("/?mode=rides");
    }
  }, [rideId, router]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6 text-sm font-medium text-[#5E6878]">
      {t.liveTrip.loading}
    </div>
  );
}
