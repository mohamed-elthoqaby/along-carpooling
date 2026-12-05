import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const updateLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  heading: z.number().min(0).max(360).optional(),
  liveLocationSharingEnabled: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateLocationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid coordinates" },
        { status: 400 }
      );
    }

    const ride = await prisma.ride.findUnique({ where: { id } });
    if (!ride) {
      return NextResponse.json({ error: "Ride not found" }, { status: 404 });
    }
    if (ride.driverId !== session.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const updated = await prisma.ride.update({
      where: { id },
      data: {
        driverLat: parsed.data.lat,
        driverLng: parsed.data.lng,
        driverHeading: parsed.data.heading ?? ride.driverHeading,
        driverLocationUpdatedAt: new Date(),
        ...(typeof parsed.data.liveLocationSharingEnabled === "boolean"
          ? {
              liveLocationSharingEnabled:
                parsed.data.liveLocationSharingEnabled,
            }
          : {}),
      },
      select: {
        id: true,
        driverLat: true,
        driverLng: true,
        driverHeading: true,
        driverLocationUpdatedAt: true,
        liveLocationSharingEnabled: true,
      },
    });

    return NextResponse.json({ location: updated });
  } catch {
    return NextResponse.json(
      { error: "Failed to update driver location" },
      { status: 500 }
    );
  }
}
