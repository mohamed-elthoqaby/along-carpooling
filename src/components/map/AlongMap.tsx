"use client";

import { memo } from "react";
import dynamic from "next/dynamic";
import type {
  AlongMapProps,
  MapPointItem,
  RouteArcItem,
} from "./AlongMapInner";

export type { AlongMapProps, MapPointItem, RouteArcItem };

const DynamicAlongMap = dynamic(() => import("./AlongMapInner"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#E9EEF5] text-sm font-medium text-[#5E6878]">
      جاري تحميل خريطة Along...
    </div>
  ),
});

export const AlongMap = memo(function AlongMap(props: AlongMapProps) {
  const { borderless = false, heightClass = "h-96" } = props;
  return (
    <div
      className={`relative w-full overflow-hidden ${
        borderless
          ? "h-full"
          : `rounded-[16px] border border-[#DCE3EE] shadow-[0_2px_8px_rgba(5,4,18,0.06)] ${heightClass}`
      }`}
    >
      <DynamicAlongMap {...props} />
    </div>
  );
});
