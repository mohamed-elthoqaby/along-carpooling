"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useDirection } from "@/components/shell/DirectionContext";

export default function RideDetailRedirectPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { t } = useDirection();

  useEffect(() => {
    if (id) {
      router.replace(`/?rideId=${encodeURIComponent(id)}`);
    } else {
      router.replace("/");
    }
  }, [id, router]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6 text-sm font-medium text-[#5E6878]">
      {t.liveTrip.loading}
    </div>
  );
}
