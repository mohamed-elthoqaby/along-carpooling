import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { respondToBooking } from "@/services/booking.service";
import { ServiceError } from "@/services/ride.service";

const respondSchema = z.object({
  action: z.enum(["ACCEPT", "COUNTER_OFFER", "REJECT"]),
  counterOfferPrice: z.number().min(0).optional(),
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
    const parsed = respondSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid response payload" },
        { status: 400 }
      );
    }

    const mappedAction =
      parsed.data.action === "ACCEPT"
        ? "CONFIRMED"
        : parsed.data.action === "REJECT"
        ? "REJECTED"
        : "COUNTER_OFFER";

    const booking = await respondToBooking(
      session.userId,
      id,
      mappedAction,
      prisma,
      parsed.data.counterOfferPrice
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
      { error: "Failed to respond to booking" },
      { status: 500 }
    );
  }
}
