import {
  BookingStatus,
  LuggageSize,
  PaymentStatus,
  PrismaClient,
  RideStatus,
  StandbyStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  evaluateLuggageFit,
  getLuggageUnits,
  LuggageSizeType,
} from "@/lib/luggage";
import { ServiceError } from "@/services/ride.service";

interface LockedRideRow {
  id: string;
  driverId: string;
  availableSeats: number;
  price: number;
  status: RideStatus;
  instantBooking: boolean;
  maxLuggageUnits?: number;
}

async function lockRideForUpdate(
  tx: Omit<
    PrismaClient,
    "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
  >,
  rideId: string
): Promise<LockedRideRow | null> {
  if (typeof (tx as PrismaClient).$queryRaw === "function") {
    const rows = await (tx as PrismaClient).$queryRaw<LockedRideRow[]>`
      SELECT "id", "driverId", "availableSeats", "price", "status", "instantBooking", "maxLuggageUnits"
      FROM "Ride"
      WHERE "id" = ${rideId}
      FOR UPDATE
    `;
    return rows[0] ?? null;
  }
  const ride = await tx.ride.findUnique({ where: { id: rideId } });
  if (!ride) return null;
  return {
    id: ride.id,
    driverId: ride.driverId,
    availableSeats: ride.availableSeats,
    price: ride.price,
    status: ride.status,
    instantBooking: ride.instantBooking,
    maxLuggageUnits: ride.maxLuggageUnits,
  };
}

async function getConfirmedLuggageUnits(
  tx: Omit<
    PrismaClient,
    "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
  >,
  rideId: string
): Promise<number> {
  if (!tx.booking || typeof tx.booking.findMany !== "function") return 0;
  const confirmed = await tx.booking.findMany({
    where: { rideId, status: BookingStatus.CONFIRMED },
    select: { luggageUnits: true },
  });
  return confirmed.reduce((sum, b) => sum + (b.luggageUnits ?? 0), 0);
}

async function ensureTripChatRoom(
  tx: Omit<
    PrismaClient,
    "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
  >,
  rideId: string,
  driverId: string,
  passengerId: string,
  systemMessage?: string
) {
  if (!tx.chatRoom || typeof tx.chatRoom.upsert !== "function") return;
  const room = await tx.chatRoom.upsert({
    where: {
      rideId_driverId_passengerId: { rideId, driverId, passengerId },
    },
    update: {},
    create: { rideId, driverId, passengerId },
  });

  if (systemMessage && tx.chatMessage) {
    await tx.chatMessage.create({
      data: {
        roomId: room.id,
        senderId: null,
        body: systemMessage,
        isSystem: true,
      },
    });
  }
}

async function promoteNextStandby(
  tx: Omit<
    PrismaClient,
    "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
  >,
  rideId: string,
  availableSeatsAfterRestore: number
) {
  if (!tx.standbyRequest || typeof tx.standbyRequest.findFirst !== "function") {
    return null;
  }
  const nextWaiting = await tx.standbyRequest.findFirst({
    where: {
      rideId,
      status: StandbyStatus.WAITING,
      seatsRequested: { lte: availableSeatsAfterRestore },
    },
    orderBy: { createdAt: "asc" },
  });

  if (!nextWaiting) return null;

  return tx.standbyRequest.update({
    where: { id: nextWaiting.id },
    data: {
      status: StandbyStatus.OFFERED,
      offerExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
    },
  });
}

export interface RequestBookingOptions {
  offeredPrice?: number;
  pickupName?: string;
  pickupLat?: number;
  pickupLng?: number;
}

export async function requestBooking(
  passengerId: string,
  rideId: string,
  seatsRequested: number,
  luggageSize: LuggageSizeType = "NONE",
  db: PrismaClient = prisma,
  options: RequestBookingOptions = {}
) {
  if (!Number.isInteger(seatsRequested) || seatsRequested <= 0) {
    throw new ServiceError("Requested seats must be a positive integer", 400);
  }
  if (
    options.offeredPrice !== undefined &&
    (typeof options.offeredPrice !== "number" ||
      Number.isNaN(options.offeredPrice) ||
      options.offeredPrice < 0)
  ) {
    throw new ServiceError("Offered price must be 0 or greater", 400);
  }

  return db.$transaction(async (tx) => {
    const ride = await lockRideForUpdate(tx, rideId);
    if (!ride) {
      throw new ServiceError("Ride not found", 404);
    }
    if (ride.status !== RideStatus.OPEN) {
      throw new ServiceError("Ride is not open for booking", 400);
    }
    if (ride.driverId === passengerId) {
      throw new ServiceError("Drivers cannot book their own rides", 400);
    }
    if (ride.availableSeats < seatsRequested) {
      throw new ServiceError("Not enough available seats", 409);
    }

    const luggageUnits = getLuggageUnits(luggageSize) * seatsRequested;
    if (luggageUnits > 0 && typeof ride.maxLuggageUnits === "number") {
      const usedUnits = await getConfirmedLuggageUnits(tx, rideId);
      const fit = evaluateLuggageFit(
        usedUnits,
        luggageUnits,
        ride.maxLuggageUnits
      );
      if (fit.status === "EXCEEDS_CAPACITY") {
        throw new ServiceError(fit.message, 400);
      }
    }

    const offeredPrice = options.offeredPrice;
    const isCustomOffer =
      offeredPrice !== undefined && offeredPrice !== ride.price;
    const isInstant = Boolean(ride.instantBooking) && !isCustomOffer;
    const effectiveUnitPrice = offeredPrice ?? ride.price;
    const totalFare = effectiveUnitPrice * seatsRequested;

    if (isInstant) {
      await tx.ride.update({
        where: { id: rideId },
        data: { availableSeats: { decrement: seatsRequested } },
      });
    }

    const booking = await tx.booking.create({
      data: {
        rideId,
        passengerId,
        seatsRequested,
        luggageSize: luggageSize as LuggageSize,
        luggageUnits,
        totalFare,
        offeredPrice: offeredPrice ?? ride.price,
        agreedPrice: isInstant ? effectiveUnitPrice : null,
        pickupName: options.pickupName?.trim() || null,
        pickupLat: options.pickupLat ?? null,
        pickupLng: options.pickupLng ?? null,
        pickupStage: isInstant ? "EN_ROUTE" : "WAITING",
        paymentStatus: isInstant
          ? PaymentStatus.SIMULATED_PAID
          : PaymentStatus.NONE,
        status: isInstant ? BookingStatus.CONFIRMED : BookingStatus.PENDING,
      },
    });

    await ensureTripChatRoom(
      tx,
      rideId,
      ride.driverId,
      passengerId,
      isInstant
        ? `Instant Booking Confirmed — ${seatsRequested} seat(s), ${luggageSize} bag (${totalFare} EGP simulated paid)`
        : `Booking Requested — ${seatsRequested} seat(s), ${luggageSize} bag (${effectiveUnitPrice} EGP/seat offer, awaiting driver approval)`
    );

    return booking;
  });
}

export async function respondToBooking(
  driverId: string,
  bookingId: string,
  action: "CONFIRMED" | "REJECTED" | "COUNTER_OFFER",
  db: PrismaClient = prisma,
  counterOfferPrice?: number
) {
  return db.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { ride: true },
    });

    if (!booking) {
      throw new ServiceError("Booking not found", 404);
    }
    if (booking.ride.driverId !== driverId) {
      throw new ServiceError("Unauthorized to manage this booking", 403);
    }
    if (
      booking.status !== BookingStatus.PENDING &&
      booking.status !== BookingStatus.COUNTER_OFFERED
    ) {
      throw new ServiceError("Only pending bookings can be updated", 400);
    }

    if (action === "REJECTED") {
      return tx.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.REJECTED },
      });
    }

    if (action === "COUNTER_OFFER") {
      if (
        typeof counterOfferPrice !== "number" ||
        Number.isNaN(counterOfferPrice) ||
        counterOfferPrice < 0
      ) {
        throw new ServiceError("Counter-offer price must be 0 or greater", 400);
      }
      return tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.COUNTER_OFFERED,
          counterOfferPrice,
        },
      });
    }

    const lockedRide = await lockRideForUpdate(tx, booking.rideId);
    const currentSeats = lockedRide
      ? lockedRide.availableSeats
      : booking.ride.availableSeats;

    if (currentSeats < booking.seatsRequested) {
      throw new ServiceError("Not enough available seats", 409);
    }

    const reqUnits = booking.luggageUnits ?? 0;
    const maxUnits = lockedRide?.maxLuggageUnits ?? booking.ride.maxLuggageUnits;
    if (reqUnits > 0 && typeof maxUnits === "number") {
      const usedUnits = await getConfirmedLuggageUnits(tx, booking.rideId);
      const fit = evaluateLuggageFit(usedUnits, reqUnits, maxUnits);
      if (fit.status === "EXCEEDS_CAPACITY") {
        throw new ServiceError(fit.message, 409);
      }
    }

    const agreedUnitPrice =
      booking.offeredPrice ?? lockedRide?.price ?? booking.ride.price;
    const finalTotalFare = agreedUnitPrice * booking.seatsRequested;

    await tx.ride.update({
      where: { id: booking.rideId },
      data: {
        availableSeats: {
          decrement: booking.seatsRequested,
        },
      },
    });

    const updated = await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: BookingStatus.CONFIRMED,
        agreedPrice: agreedUnitPrice,
        totalFare: finalTotalFare,
        pickupStage: "EN_ROUTE",
        paymentStatus: PaymentStatus.SIMULATED_PAID,
      },
    });

    await ensureTripChatRoom(
      tx,
      booking.rideId,
      driverId,
      booking.passengerId,
      `Booking Confirmed — ${booking.seatsRequested} seat(s) (${finalTotalFare} EGP simulated paid)`
    );

    return updated;
  });
}

export async function respondToCounterOffer(
  passengerId: string,
  bookingId: string,
  action: "ACCEPT" | "DECLINE" | "REOFFER",
  revisedOfferedPrice?: number,
  db: PrismaClient = prisma
) {
  return db.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { ride: true },
    });

    if (!booking) {
      throw new ServiceError("Booking not found", 404);
    }
    if (booking.passengerId !== passengerId) {
      throw new ServiceError("Unauthorized to respond to this offer", 403);
    }
    if (booking.status !== BookingStatus.COUNTER_OFFERED) {
      throw new ServiceError("No active counter-offer on this booking", 400);
    }

    if (action === "DECLINE") {
      return tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: new Date(),
        },
      });
    }

    if (action === "REOFFER") {
      if (
        typeof revisedOfferedPrice !== "number" ||
        Number.isNaN(revisedOfferedPrice) ||
        revisedOfferedPrice < 0
      ) {
        throw new ServiceError("Revised price must be 0 or greater", 400);
      }
      return tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.PENDING,
          offeredPrice: revisedOfferedPrice,
          counterOfferPrice: null,
          totalFare: revisedOfferedPrice * booking.seatsRequested,
        },
      });
    }

    // ACCEPT counter-offer: lock ride row, verify seats & trunk, decrement seats
    const lockedRide = await lockRideForUpdate(tx, booking.rideId);
    const currentSeats = lockedRide
      ? lockedRide.availableSeats
      : booking.ride.availableSeats;

    if (currentSeats < booking.seatsRequested) {
      throw new ServiceError("Not enough available seats", 409);
    }

    const reqUnits = booking.luggageUnits ?? 0;
    const maxUnits = lockedRide?.maxLuggageUnits ?? booking.ride.maxLuggageUnits;
    if (reqUnits > 0 && typeof maxUnits === "number") {
      const usedUnits = await getConfirmedLuggageUnits(tx, booking.rideId);
      const fit = evaluateLuggageFit(usedUnits, reqUnits, maxUnits);
      if (fit.status === "EXCEEDS_CAPACITY") {
        throw new ServiceError(fit.message, 409);
      }
    }

    const agreedUnitPrice =
      booking.counterOfferPrice ?? lockedRide?.price ?? booking.ride.price;
    const finalTotalFare = agreedUnitPrice * booking.seatsRequested;

    await tx.ride.update({
      where: { id: booking.rideId },
      data: { availableSeats: { decrement: booking.seatsRequested } },
    });

    const confirmed = await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: BookingStatus.CONFIRMED,
        agreedPrice: agreedUnitPrice,
        totalFare: finalTotalFare,
        pickupStage: "EN_ROUTE",
        paymentStatus: PaymentStatus.SIMULATED_PAID,
      },
    });

    await ensureTripChatRoom(
      tx,
      booking.rideId,
      booking.ride.driverId,
      passengerId,
      `Counter-offer Accepted — ${booking.seatsRequested} seat(s) at ${agreedUnitPrice} EGP/seat`
    );

    return confirmed;
  });
}

export type PickupStageType =
  | "WAITING"
  | "EN_ROUTE"
  | "ARRIVED"
  | "PASSENGER_COMING"
  | "BOARDED"
  | "COMPLETED";

export async function updateBookingPickupStage(
  userId: string,
  bookingId: string,
  stage: PickupStageType,
  db: PrismaClient = prisma
) {
  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    include: { ride: true },
  });

  if (!booking) {
    throw new ServiceError("Booking not found", 404);
  }
  if (booking.status !== BookingStatus.CONFIRMED) {
    throw new ServiceError("Pickup stages apply to confirmed bookings only", 400);
  }

  if (stage === "PASSENGER_COMING") {
    if (booking.passengerId !== userId) {
      throw new ServiceError("Only the passenger can signal I'm Coming", 403);
    }
    return db.booking.update({
      where: { id: bookingId },
      data: {
        pickupStage: "PASSENGER_COMING",
        passengerComingAt: new Date(),
      },
    });
  }

  if (booking.ride.driverId !== userId) {
    throw new ServiceError("Only the driver can update this pickup stage", 403);
  }

  return db.booking.update({
    where: { id: bookingId },
    data: {
      pickupStage: stage,
      ...(stage === "ARRIVED" ? { arrivedAt: new Date() } : {}),
    },
  });
}

export async function cancelBooking(
  actorId: string,
  bookingId: string,
  db: PrismaClient = prisma
) {
  return db.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: {
        ride: { select: { driverId: true, status: true, totalSeats: true } },
      },
    });

    if (!booking) {
      throw new ServiceError("Booking not found", 404);
    }
    const isPassenger = booking.passengerId === actorId;
    const isDriver = booking.ride?.driverId === actorId;
    if (!isPassenger && !isDriver) {
      throw new ServiceError("Unauthorized to cancel this booking", 403);
    }
    if (booking.ride?.status === RideStatus.COMPLETED) {
      throw new ServiceError("Cannot cancel a booking on a completed ride", 400);
    }
    if (
      isPassenger &&
      (booking.pickupStage === "BOARDED" || booking.pickupStage === "COMPLETED")
    ) {
      throw new ServiceError(
        "Cannot cancel after boarding or completing the trip",
        400
      );
    }
    if (
      booking.status !== BookingStatus.PENDING &&
      booking.status !== BookingStatus.COUNTER_OFFERED &&
      booking.status !== BookingStatus.CONFIRMED
    ) {
      throw new ServiceError("Booking cannot be cancelled", 400);
    }

    let promotedStandby = null;

    if (booking.status === BookingStatus.CONFIRMED) {
      const lockedRide = await lockRideForUpdate(tx, booking.rideId);
      const maxTotalSeats = booking.ride?.totalSeats;
      let newAvailable: number;

      if (lockedRide && typeof maxTotalSeats === "number") {
        const cappedSeats = Math.min(
          maxTotalSeats,
          lockedRide.availableSeats + booking.seatsRequested
        );
        const updatedRide = await tx.ride.update({
          where: { id: booking.rideId },
          data: { availableSeats: cappedSeats },
        });
        newAvailable = updatedRide?.availableSeats ?? cappedSeats;
      } else {
        const updatedRide = await tx.ride.update({
          where: { id: booking.rideId },
          data: {
            availableSeats: {
              increment: booking.seatsRequested,
            },
          },
        });
        newAvailable =
          updatedRide?.availableSeats ??
          (lockedRide
            ? lockedRide.availableSeats + booking.seatsRequested
            : booking.seatsRequested);
      }

      promotedStandby = await promoteNextStandby(tx, booking.rideId, newAvailable);
    }

    const cancelled = await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: BookingStatus.CANCELLED,
        paymentStatus:
          booking.status === BookingStatus.CONFIRMED
            ? PaymentStatus.REFUNDED
            : booking.paymentStatus,
        cancelledAt: new Date(),
      },
    });

    // Insert a clear system message in the trip's chat room if one exists
    if (tx.chatRoom?.findFirst && tx.chatMessage?.create) {
      const room = await tx.chatRoom.findFirst({
        where: {
          rideId: booking.rideId,
          passengerId: booking.passengerId,
        },
        select: { id: true },
      });
      if (room) {
        await tx.chatMessage.create({
          data: {
            roomId: room.id,
            senderId: null,
            isSystem: true,
            body: isDriver
              ? "Driver removed this booking from the ride."
              : "Passenger cancelled their booking.",
          },
        });
      }
    }

    return {
      booking: cancelled,
      promotedStandby,
      cancelledBy: isDriver ? "DRIVER" : "PASSENGER",
    };
  });
}

export async function joinStandbyQueue(
  passengerId: string,
  rideId: string,
  seatsRequested = 1,
  luggageSize: LuggageSizeType = "NONE",
  existingConfirmedBookingId?: string,
  db: PrismaClient = prisma
) {
  if (!Number.isInteger(seatsRequested) || seatsRequested <= 0) {
    throw new ServiceError("Requested seats must be a positive integer", 400);
  }

  const ride = await db.ride.findUnique({ where: { id: rideId } });
  if (!ride) {
    throw new ServiceError("Ride not found", 404);
  }
  if (ride.status !== RideStatus.OPEN) {
    throw new ServiceError("Ride is not open for standby", 400);
  }
  if (ride.driverId === passengerId) {
    throw new ServiceError("Drivers cannot join standby on their own rides", 400);
  }

  const existing = await db.standbyRequest.findFirst({
    where: {
      rideId,
      passengerId,
      status: { in: [StandbyStatus.WAITING, StandbyStatus.OFFERED] },
    },
  });
  if (existing) {
    throw new ServiceError("You already have an active standby request for this ride", 409);
  }

  return db.standbyRequest.create({
    data: {
      rideId,
      passengerId,
      existingConfirmedBookingId: existingConfirmedBookingId ?? null,
      seatsRequested,
      luggageSize: luggageSize as LuggageSize,
      luggageUnits: getLuggageUnits(luggageSize),
      status: StandbyStatus.WAITING,
    },
  });
}

export async function acceptStandbyOffer(
  passengerId: string,
  standbyId: string,
  db: PrismaClient = prisma
) {
  return db.$transaction(async (tx) => {
    const standby = await tx.standbyRequest.findUnique({
      where: { id: standbyId },
    });
    if (!standby) {
      throw new ServiceError("Standby request not found", 404);
    }
    if (standby.passengerId !== passengerId) {
      throw new ServiceError("Unauthorized to accept this standby offer", 403);
    }
    if (standby.status !== StandbyStatus.OFFERED) {
      throw new ServiceError("This standby request is not currently offered", 400);
    }

    const targetRide = await lockRideForUpdate(tx, standby.rideId);
    if (!targetRide || targetRide.status !== RideStatus.OPEN) {
      throw new ServiceError("Target ride is no longer open", 400);
    }
    if (targetRide.availableSeats < standby.seatsRequested) {
      throw new ServiceError("Not enough seats remaining to claim standby offer", 409);
    }

    // Cancel existing confirmed booking if linked
    if (standby.existingConfirmedBookingId) {
      const prev = await tx.booking.findUnique({
        where: { id: standby.existingConfirmedBookingId },
      });
      if (prev && prev.passengerId === passengerId && prev.status === BookingStatus.CONFIRMED) {
        const restored = await tx.ride.update({
          where: { id: prev.rideId },
          data: { availableSeats: { increment: prev.seatsRequested } },
        });
        await tx.booking.update({
          where: { id: prev.id },
          data: {
            status: BookingStatus.CANCELLED,
            paymentStatus: PaymentStatus.REFUNDED,
            cancelledAt: new Date(),
          },
        });
        await promoteNextStandby(
          tx,
          prev.rideId,
          restored?.availableSeats ?? prev.seatsRequested
        );
      }
    }

    await tx.ride.update({
      where: { id: standby.rideId },
      data: { availableSeats: { decrement: standby.seatsRequested } },
    });

    const totalFare = targetRide.price * standby.seatsRequested;
    const newBooking = await tx.booking.create({
      data: {
        rideId: standby.rideId,
        passengerId,
        seatsRequested: standby.seatsRequested,
        luggageSize: standby.luggageSize,
        luggageUnits: standby.luggageUnits,
        totalFare,
        paymentStatus: PaymentStatus.SIMULATED_PAID,
        status: BookingStatus.CONFIRMED,
      },
    });

    const promoted = await tx.standbyRequest.update({
      where: { id: standbyId },
      data: { status: StandbyStatus.PROMOTED },
    });

    await ensureTripChatRoom(
      tx,
      standby.rideId,
      targetRide.driverId,
      passengerId,
      `Standby Promoted & Confirmed — ${standby.seatsRequested} seat(s) (${totalFare} EGP simulated paid)`
    );

    return { booking: newBooking, standby: promoted };
  });
}

export async function cancelStandbyRequest(
  passengerId: string,
  standbyId: string,
  db: PrismaClient = prisma
) {
  const standby = await db.standbyRequest.findUnique({
    where: { id: standbyId },
  });
  if (!standby) {
    throw new ServiceError("Standby request not found", 404);
  }
  if (standby.passengerId !== passengerId) {
    throw new ServiceError("Unauthorized", 403);
  }
  return db.standbyRequest.update({
    where: { id: standbyId },
    data: { status: StandbyStatus.CANCELLED },
  });
}

export async function getPassengerBookings(
  passengerId: string,
  db: PrismaClient = prisma
) {
  return db.booking.findMany({
    where: { passengerId },
    orderBy: { createdAt: "desc" },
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
            },
          },
          reviews: {
            where: { reviewerId: passengerId },
            select: { id: true, rating: true, tags: true, comment: true },
          },
        },
      },
    },
  });
}

export async function getPassengerStandby(
  passengerId: string,
  db: PrismaClient = prisma
) {
  return db.standbyRequest.findMany({
    where: { passengerId },
    orderBy: { createdAt: "desc" },
    include: {
      ride: {
        include: {
          vehicle: true,
          driver: {
            select: { id: true, name: true, kycStatus: true },
          },
        },
      },
    },
  });
}
