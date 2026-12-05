import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const ride = await prisma.ride.findUnique({
    where: { id },
    include: {
      vehicle: true,
      bookings: {
        orderBy: { createdAt: "desc" },
        include: {
          passenger: {
            select: {
              id: true,
              name: true,
              phone: true,
              kycStatus: true,
              reviewsReceived: { select: { rating: true } },
            },
          },
        },
      },
    },
  });

  if (!ride) {
    return NextResponse.json({ error: "Ride not found" }, { status: 404 });
  }
  if (ride.driverId !== session.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const formatBooking = (b: (typeof ride.bookings)[number]) => {
    const ratings = b.passenger.reviewsReceived;
    const avg =
      ratings.length > 0
        ? Number(
            (
              ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length
            ).toFixed(1)
          )
        : null;
    return {
      id: b.id,
      seatsRequested: b.seatsRequested,
      luggageSize: b.luggageSize,
      totalFare: b.totalFare,
      offeredPrice: b.offeredPrice,
      counterOfferPrice: b.counterOfferPrice,
      agreedPrice: b.agreedPrice,
      pickupName: b.pickupName,
      pickupLat: b.pickupLat,
      pickupLng: b.pickupLng,
      pickupStage: b.pickupStage,
      arrivedAt: b.arrivedAt,
      passengerComingAt: b.passengerComingAt,
      status: b.status,
      createdAt: b.createdAt,
      passenger: {
        id: b.passenger.id,
        name: b.passenger.name,
        phone: b.passenger.phone,
        kycStatus: b.passenger.kycStatus,
        averageRating: avg,
        reviewCount: ratings.length,
      },
    };
  };

  const pendingOffers = ride.bookings
    .filter((b) => b.status === "PENDING" || b.status === "COUNTER_OFFERED")
    .map(formatBooking);

  const confirmedPassengers = ride.bookings
    .filter((b) => b.status === "CONFIRMED")
    .map(formatBooking);

  return NextResponse.json({
    ride: {
      id: ride.id,
      originName: ride.originName,
      originLat: ride.originLat,
      originLng: ride.originLng,
      destName: ride.destName,
      destLat: ride.destLat,
      destLng: ride.destLng,
      departureTime: ride.departureTime,
      totalSeats: ride.totalSeats,
      availableSeats: ride.availableSeats,
      price: ride.price,
      instantBooking: ride.instantBooking,
      liveLocationSharingEnabled: ride.liveLocationSharingEnabled,
      driverLat: ride.driverLat,
      driverLng: ride.driverLng,
      driverHeading: ride.driverHeading,
      driverLocationUpdatedAt: ride.driverLocationUpdatedAt,
      status: ride.status,
      vehicle: ride.vehicle,
    },
    pendingOffers,
    confirmedPassengers,
  }, {
    headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
  });
}
