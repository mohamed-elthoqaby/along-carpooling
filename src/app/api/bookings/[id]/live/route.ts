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
  const booking = await prisma.booking.findUnique({
    where: { id },
    include: {
      ride: {
        include: {
          vehicle: true,
          driver: {
            select: {
              id: true,
              name: true,
              phone: true,
              kycStatus: true,
              reviewsReceived: { select: { rating: true } },
            },
          },
          reviews: {
            where: { reviewerId: session.userId },
            select: { id: true, rating: true },
          },
        },
      },
    },
  });

  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }
  if (
    booking.passengerId !== session.userId &&
    booking.ride.driverId !== session.userId
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const ratings = booking.ride.driver.reviewsReceived;
  const driverAverageRating =
    ratings.length > 0
      ? Number(
          (
            ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length
          ).toFixed(1)
        )
      : null;

  const shareLocation = Boolean(booking.ride.liveLocationSharingEnabled);

  return NextResponse.json({
    booking: {
      id: booking.id,
      rideId: booking.rideId,
      passengerId: booking.passengerId,
      seatsRequested: booking.seatsRequested,
      luggageSize: booking.luggageSize,
      totalFare: booking.totalFare,
      offeredPrice: booking.offeredPrice,
      counterOfferPrice: booking.counterOfferPrice,
      agreedPrice: booking.agreedPrice,
      pickupName: booking.pickupName,
      pickupLat: booking.pickupLat,
      pickupLng: booking.pickupLng,
      pickupStage: booking.pickupStage,
      arrivedAt: booking.arrivedAt,
      passengerComingAt: booking.passengerComingAt,
      paymentStatus: booking.paymentStatus,
      status: booking.status,
      createdAt: booking.createdAt,
      hasReviewed: booking.ride.reviews.length > 0,
      ride: {
        id: booking.ride.id,
        originName: booking.ride.originName,
        originLat: booking.ride.originLat,
        originLng: booking.ride.originLng,
        destName: booking.ride.destName,
        destLat: booking.ride.destLat,
        destLng: booking.ride.destLng,
        departureTime: booking.ride.departureTime,
        price: booking.ride.price,
        totalSeats: booking.ride.totalSeats,
        availableSeats: booking.ride.availableSeats,
        status: booking.ride.status,
        liveLocationSharingEnabled: shareLocation,
        driverLat: shareLocation ? booking.ride.driverLat : null,
        driverLng: shareLocation ? booking.ride.driverLng : null,
        driverHeading: shareLocation ? booking.ride.driverHeading : null,
        driverLocationUpdatedAt: shareLocation
          ? booking.ride.driverLocationUpdatedAt
          : null,
        vehicle: booking.ride.vehicle,
        driver: {
          id: booking.ride.driver.id,
          name: booking.ride.driver.name,
          phone: booking.ride.driver.phone,
          kycStatus: booking.ride.driver.kycStatus,
          averageRating: driverAverageRating,
          reviewCount: ratings.length,
        },
      },
    },
  }, {
    headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
  });
}
