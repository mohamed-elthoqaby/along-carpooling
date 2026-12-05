import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { respondToCounterOffer } from "@/services/booking.service";
import { ServiceError } from "@/services/ride.service";

const counterResponseSchema = z.object({
  action: z.enum(["ACCEPT", "DECLINE", "REOFFER"]),
  revisedOfferedPrice: z.number().min(0).optional(),
});

export async function POST(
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
    const parsed = counterResponseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid counter response" },
        { status: 400 }
      );
    }

    const booking = await respondToCounterOffer(
      session.userId,
      id,
      parsed.data.action,
      parsed.data.revisedOfferedPrice,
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
      { error: "Failed to respond to counter-offer" },
      { status: 500 }
    );
  }
}
