import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { updateBookingPickupStage } from "@/services/booking.service";
import { ServiceError } from "@/services/ride.service";

const pickupStageSchema = z.object({
  stage: z.enum([
    "WAITING",
    "EN_ROUTE",
    "ARRIVED",
    "PASSENGER_COMING",
    "BOARDED",
    "COMPLETED",
  ]),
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
    const parsed = pickupStageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid pickup stage" },
        { status: 400 }
      );
    }

    const booking = await updateBookingPickupStage(
      session.userId,
      id,
      parsed.data.stage,
      prisma
    );
    return NextResponse.json({ booking });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Failed to update pickup stage" },
      { status: 500 }
    );
  }
}
