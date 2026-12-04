import { NextRequest, NextResponse } from "next/server";
import { BookingStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  evaluateLuggageFit,
  getLuggageUnits,
  LuggageSizeType,
} from "@/lib/luggage";

const luggageSizeSchema = z.enum(["NONE", "SMALL", "MEDIUM", "LARGE"]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();

    const parsedSize = luggageSizeSchema.safeParse(body?.luggageSize);
    if (!parsedSize.success) {
      return NextResponse.json(
        { error: "Invalid luggage size" },
        { status: 400 }
      );
    }

    const rawSeats = body?.seatsRequested;
    let seatsRequested = 1;
    if (rawSeats !== undefined && rawSeats !== null && rawSeats !== "") {
      const numericSeats = Number(rawSeats);
      if (!Number.isInteger(numericSeats) || numericSeats < 1) {
        return NextResponse.json(
          { error: "Seats requested must be at least 1" },
          { status: 400 }
        );
      }
      seatsRequested = numericSeats;
    }

    const ride = await prisma.ride.findUnique({
      where: { id },
      include: {
        bookings: {
          where: { status: BookingStatus.CONFIRMED },
          select: { luggageUnits: true },
        },
      },
    });

    if (!ride) {
      return NextResponse.json({ error: "Ride not found" }, { status: 404 });
    }

    const usedUnits = ride.bookings.reduce(
      (sum, b) => sum + (b.luggageUnits ?? 0),
      0
    );
    const requestedUnits =
      getLuggageUnits(parsedSize.data as LuggageSizeType) * seatsRequested;

    const fit = evaluateLuggageFit(
      usedUnits,
      requestedUnits,
      ride.maxLuggageUnits
    );

    return NextResponse.json({ fit });
  } catch (error) {
    console.error("Luggage check error:", error);
    return NextResponse.json(
      { error: "Failed to evaluate luggage fit" },
      { status: 500 }
    );
  }
}
