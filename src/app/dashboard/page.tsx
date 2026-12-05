"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useDirection } from "@/components/shell/DirectionContext";

export default function DashboardRedirectPage() {
  const router = useRouter();
  const { t } = useDirection();

  useEffect(() => {
    router.replace("/?mode=rides");
  }, [router]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6 text-sm font-medium text-[#5E6878]">
      {t.liveTrip.loading}
    </div>
  );
}
