import { describe, expect, it, vi } from "vitest";
import {
  BookingStatus,
  PaymentStatus,
  PrismaClient,
  RideStatus,
  StandbyStatus,
} from "@prisma/client";
import {
  acceptStandbyOffer,
  cancelBooking,
  joinStandbyQueue,
  requestBooking,
  respondToBooking,
  respondToCounterOffer,
  updateBookingPickupStage,
} from "@/services/booking.service";

describe("Booking & Standby Engine (src/services/booking.service.ts)", () => {
  it("confirms immediately and decrements seats on Instant Booking", async () => {
    const rideUpdate = vi.fn(async () => ({}));
    const db = {
      $transaction: vi.fn(async (cb) =>
        cb({
          ride: {
            findUnique: vi.fn(async () => ({
              id: "ride-1",
              driverId: "driver-1",
              status: RideStatus.OPEN,
              availableSeats: 3,
              price: 95,
              instantBooking: true,
            })),
            update: rideUpdate,
          },
          booking: {
            create: vi.fn(async ({ data }) => ({ id: "booking-1", ...data })),
          },
        })
      ),
    } as unknown as PrismaClient;

    const booking = await requestBooking("passenger-1", "ride-1", 1, "MEDIUM", db);
    expect(booking.status).toBe(BookingStatus.CONFIRMED);
    expect(booking.paymentStatus).toBe(PaymentStatus.SIMULATED_PAID);
    expect(booking.luggageUnits).toBe(2);
    expect(rideUpdate).toHaveBeenCalledWith({
      where: { id: "ride-1" },
      data: { availableSeats: { decrement: 1 } },
    });
  });

  it("rejects booking with 409 when availableSeats < seatsRequested", async () => {
    const db = {
      $transaction: vi.fn(async (cb) =>
        cb({
          ride: {
            findUnique: vi.fn(async () => ({
              id: "ride-1",
              driverId: "driver-1",
              status: RideStatus.OPEN,
              availableSeats: 1,
              price: 95,
              instantBooking: false,
            })),
          },
        })
      ),
    } as unknown as PrismaClient;

    await expect(
      requestBooking("passenger-1", "ride-1", 2, "SMALL", db)
    ).rejects.toThrow("Not enough available seats");
  });

  it("blocks drivers from booking their own rides", async () => {
    const db = {
      $transaction: vi.fn(async (cb) =>
        cb({
          ride: {
            findUnique: vi.fn(async () => ({
              id: "ride-1",
              driverId: "driver-1",
              status: RideStatus.OPEN,
              availableSeats: 3,
              price: 95,
              instantBooking: false,
            })),
          },
        })
      ),
    } as unknown as PrismaClient;

    await expect(
      requestBooking("driver-1", "ride-1", 1, "NONE", db)
    ).rejects.toThrow("Drivers cannot book their own rides");
  });

  it("blocks booking when requested luggage exceeds remaining trunk capacity", async () => {
    const db = {
      $transaction: vi.fn(async (cb) =>
        cb({
          ride: {
            findUnique: vi.fn(async () => ({
              id: "ride-1",
              driverId: "driver-1",
              status: RideStatus.OPEN,
              availableSeats: 2,
              price: 95,
              instantBooking: true,
              maxLuggageUnits: 4,
            })),
          },
          booking: {
            findMany: vi.fn(async () => [{ luggageUnits: 3 }]),
            create: vi.fn(),
          },
        })
      ),
    } as unknown as PrismaClient;

    await expect(
      requestBooking("passenger-1", "ride-1", 1, "MEDIUM", db)
    ).rejects.toThrow(/Exceeds trunk capacity/);
  });

  it("driver approving PENDING booking decrements seats and marks SIMULATED_PAID", async () => {
    const rideUpdate = vi.fn(async () => ({}));
    const db = {
      $transaction: vi.fn(async (cb) =>
        cb({
          booking: {
            findUnique: vi.fn(async () => ({
              id: "b-1",
              rideId: "ride-1",
              passengerId: "passenger-1",
              seatsRequested: 1,
              totalFare: 95,
              status: BookingStatus.PENDING,
              ride: { id: "ride-1", driverId: "driver-1", availableSeats: 2 },
            })),
            update: vi.fn(async ({ data }) => ({ id: "b-1", ...data })),
          },
          ride: {
            findUnique: vi.fn(async () => ({
              id: "ride-1",
              driverId: "driver-1",
              availableSeats: 2,
              price: 95,
              status: RideStatus.OPEN,
              instantBooking: false,
            })),
            update: rideUpdate,
          },
        })
      ),
    } as unknown as PrismaClient;

    const updated = await respondToBooking("driver-1", "b-1", "CONFIRMED", db);
    expect(updated.status).toBe(BookingStatus.CONFIRMED);
    expect(updated.paymentStatus).toBe(PaymentStatus.SIMULATED_PAID);
    expect(rideUpdate).toHaveBeenCalledWith({
      where: { id: "ride-1" },
      data: { availableSeats: { decrement: 1 } },
    });
  });

  it("cancelling CONFIRMED booking restores seats, refunds, and promotes first WAITING standby to OFFERED", async () => {
    const rideUpdate = vi.fn(async () => ({ availableSeats: 1 }));
    const standbyUpdate = vi.fn(async ({ data }) => ({
      id: "sb-1",
      status: data.status,
    }));

    const db = {
      $transaction: vi.fn(async (cb) =>
        cb({
          booking: {
            findUnique: vi.fn(async () => ({
              id: "b-1",
              rideId: "ride-1",
              passengerId: "passenger-1",
              seatsRequested: 1,
              status: BookingStatus.CONFIRMED,
              paymentStatus: PaymentStatus.SIMULATED_PAID,
            })),
            update: vi.fn(async ({ data }) => ({ id: "b-1", ...data })),
          },
          ride: {
            findUnique: vi.fn(async () => ({
              id: "ride-1",
              driverId: "driver-1",
              availableSeats: 0,
              price: 85,
              status: RideStatus.OPEN,
              instantBooking: true,
            })),
            update: rideUpdate,
          },
          standbyRequest: {
            findFirst: vi.fn(async () => ({
              id: "sb-1",
              rideId: "ride-1",
              passengerId: "passenger-2",
              seatsRequested: 1,
              status: StandbyStatus.WAITING,
            })),
            update: standbyUpdate,
          },
        })
      ),
    } as unknown as PrismaClient;

    const result = await cancelBooking("passenger-1", "b-1", db);
    expect(result.booking.status).toBe(BookingStatus.CANCELLED);
    expect(result.booking.paymentStatus).toBe(PaymentStatus.REFUNDED);
    expect(result.promotedStandby?.status).toBe(StandbyStatus.OFFERED);
    expect(rideUpdate).toHaveBeenCalledWith({
      where: { id: "ride-1" },
      data: { availableSeats: { increment: 1 } },
    });
  });

  it("standby join never decrements seats", async () => {
    const rideUpdate = vi.fn();
    const db = {
      ride: {
        findUnique: vi.fn(async () => ({
          id: "ride-1",
          driverId: "driver-1",
          status: RideStatus.OPEN,
          availableSeats: 0,
        })),
        update: rideUpdate,
      },
      standbyRequest: {
        findFirst: vi.fn(async () => null),
        create: vi.fn(async ({ data }) => ({ id: "sb-1", ...data })),
      },
    } as unknown as PrismaClient;

    const sb = await joinStandbyQueue("passenger-2", "ride-1", 1, "SMALL", undefined, db);
    expect(sb.status).toBe(StandbyStatus.WAITING);
    expect(rideUpdate).not.toHaveBeenCalled();
  });

  it("accepting OFFERED standby atomically confirms new booking and decrements seats", async () => {
    const rideUpdate = vi.fn(async () => ({}));
    const db = {
      $transaction: vi.fn(async (cb) =>
        cb({
          standbyRequest: {
            findUnique: vi.fn(async () => ({
              id: "sb-1",
              rideId: "ride-2",
              passengerId: "passenger-2",
              existingConfirmedBookingId: null,
              seatsRequested: 1,
              luggageSize: "SMALL",
              luggageUnits: 1,
              status: StandbyStatus.OFFERED,
            })),
            update: vi.fn(async ({ data }) => ({ id: "sb-1", ...data })),
          },
          ride: {
            findUnique: vi.fn(async () => ({
              id: "ride-2",
              driverId: "driver-1",
              availableSeats: 1,
              price: 85,
              status: RideStatus.OPEN,
              instantBooking: true,
            })),
            update: rideUpdate,
          },
          booking: {
            create: vi.fn(async ({ data }) => ({ id: "b-new", ...data })),
          },
        })
      ),
    } as unknown as PrismaClient;

    const res = await acceptStandbyOffer("passenger-2", "sb-1", db);
    expect(res.booking.status).toBe(BookingStatus.CONFIRMED);
    expect(res.standby.status).toBe(StandbyStatus.PROMOTED);
    expect(rideUpdate).toHaveBeenCalledWith({
      where: { id: "ride-2" },
      data: { availableSeats: { decrement: 1 } },
    });
  });

  it("forces PENDING when passenger sends custom offeredPrice even on instantBooking", async () => {
    const rideUpdate = vi.fn(async () => ({}));
    const db = {
      $transaction: vi.fn(async (cb) =>
        cb({
          ride: {
            findUnique: vi.fn(async () => ({
              id: "ride-1",
              driverId: "driver-1",
              availableSeats: 3,
              price: 95,
              status: RideStatus.OPEN,
              instantBooking: true,
              maxLuggageUnits: 6,
            })),
            update: rideUpdate,
          },
          booking: {
            findFirst: vi.fn(async () => null),
            create: vi.fn(async ({ data }) => ({ id: "b-offer", ...data })),
          },
        })
      ),
    } as unknown as PrismaClient;

    const booking = await requestBooking(
      "passenger-1",
      "ride-1",
      1,
      "SMALL",
      db,
      { offeredPrice: 80, pickupName: "University Gate" }
    );
    expect(booking.status).toBe(BookingStatus.PENDING);
    expect(booking.offeredPrice).toBe(80);
    expect(rideUpdate).not.toHaveBeenCalled();
  });

  it("handles COUNTER_OFFER from driver and ACCEPT from passenger to lock seat & agreedPrice", async () => {
    const dbCounter = {
      $transaction: vi.fn(async (cb) =>
        cb({
          booking: {
            findUnique: vi.fn(async () => ({
              id: "b-offer",
              rideId: "ride-1",
              passengerId: "passenger-1",
              seatsRequested: 1,
              offeredPrice: 80,
              status: BookingStatus.PENDING,
              ride: {
                id: "ride-1",
                driverId: "driver-1",
                availableSeats: 3,
                price: 95,
                status: RideStatus.OPEN,
              },
            })),
            update: vi.fn(async ({ data }) => ({ id: "b-offer", ...data })),
          },
        })
      ),
    } as unknown as PrismaClient;

    const countered = await respondToBooking(
      "driver-1",
      "b-offer",
      "COUNTER_OFFER",
      dbCounter,
      90
    );
    expect(countered.status).toBe(BookingStatus.COUNTER_OFFERED);
    expect(countered.counterOfferPrice).toBe(90);

    const rideUpdate = vi.fn(async () => ({}));
    const dbAccept = {
      $transaction: vi.fn(async (cb) =>
        cb({
          booking: {
            findUnique: vi.fn(async () => ({
              id: "b-offer",
              rideId: "ride-1",
              passengerId: "passenger-1",
              seatsRequested: 1,
              offeredPrice: 80,
              counterOfferPrice: 90,
              status: BookingStatus.COUNTER_OFFERED,
              ride: {
                id: "ride-1",
                driverId: "driver-1",
                availableSeats: 3,
                price: 95,
                status: RideStatus.OPEN,
              },
            })),
            update: vi.fn(async ({ data }) => ({ id: "b-offer", ...data })),
          },
          ride: {
            findUnique: vi.fn(async () => ({
              id: "ride-1",
              driverId: "driver-1",
              availableSeats: 3,
              price: 95,
              status: RideStatus.OPEN,
              instantBooking: false,
              maxLuggageUnits: 6,
            })),
            update: rideUpdate,
          },
        })
      ),
    } as unknown as PrismaClient;

    const accepted = await respondToCounterOffer(
      "passenger-1",
      "b-offer",
      "ACCEPT",
      undefined,
      dbAccept
    );
    expect(accepted.status).toBe(BookingStatus.CONFIRMED);
    expect(accepted.agreedPrice).toBe(90);
    expect(accepted.totalFare).toBe(90);
    expect(rideUpdate).toHaveBeenCalledWith({
      where: { id: "ride-1" },
      data: { availableSeats: { decrement: 1 } },
    });
  });

  it("enforces pickupStage transitions EN_ROUTE -> ARRIVED -> PASSENGER_COMING -> BOARDED", async () => {
    let stage = "WAITING";
    const makeDb = () =>
      ({
        booking: {
          findUnique: vi.fn(async () => ({
            id: "b-1",
            passengerId: "passenger-1",
            status: BookingStatus.CONFIRMED,
            pickupStage: stage,
            ride: { driverId: "driver-1", status: RideStatus.OPEN },
          })),
          update: vi.fn(async ({ data }) => {
            stage = data.pickupStage;
            return { id: "b-1", ...data };
          }),
        },
      }) as unknown as PrismaClient;

    await updateBookingPickupStage("driver-1", "b-1", "EN_ROUTE", makeDb());
    expect(stage).toBe("EN_ROUTE");

    await updateBookingPickupStage("driver-1", "b-1", "ARRIVED", makeDb());
    expect(stage).toBe("ARRIVED");

    await updateBookingPickupStage("passenger-1", "b-1", "PASSENGER_COMING", makeDb());
    expect(stage).toBe("PASSENGER_COMING");

    await updateBookingPickupStage("driver-1", "b-1", "BOARDED", makeDb());
    expect(stage).toBe("BOARDED");
  });

  it("allows either driver or passenger to cancel a confirmed booking and release seats", async () => {
    const rideUpdate = vi.fn(async () => ({ availableSeats: 3 }));
    const db = {
      $transaction: vi.fn(async (cb) =>
        cb({
          booking: {
            findUnique: vi.fn(async () => ({
              id: "b-1",
              rideId: "ride-1",
              passengerId: "passenger-1",
              seatsRequested: 1,
              status: BookingStatus.CONFIRMED,
              ride: { driverId: "driver-1" },
            })),
            update: vi.fn(async ({ data }) => ({ id: "b-1", ...data })),
          },
          ride: {
            findUnique: vi.fn(async () => ({
              id: "ride-1",
              driverId: "driver-1",
              availableSeats: 2,
              price: 95,
              status: RideStatus.OPEN,
              instantBooking: false,
              maxLuggageUnits: 6,
            })),
            update: rideUpdate,
          },
          standbyRequest: {
            findFirst: vi.fn(async () => null),
          },
        })
      ),
    } as unknown as PrismaClient;

    const result = await cancelBooking("driver-1", "b-1", db);
    expect(result.booking.status).toBe(BookingStatus.CANCELLED);
    expect(result.booking.paymentStatus).toBe(PaymentStatus.REFUNDED);
    expect(rideUpdate).toHaveBeenCalledWith({
      where: { id: "ride-1" },
      data: { availableSeats: { increment: 1 } },
    });
  });

  it("cancelling PENDING or COUNTER_OFFERED booking does NOT restore seats", async () => {
    for (const st of [BookingStatus.PENDING, BookingStatus.COUNTER_OFFERED]) {
      const rideUpdate = vi.fn();
      const db = {
        $transaction: vi.fn(async (cb) =>
          cb({
            booking: {
              findUnique: vi.fn(async () => ({
                id: "b-pending",
                rideId: "ride-1",
                passengerId: "passenger-1",
                seatsRequested: 1,
                status: st,
                paymentStatus: PaymentStatus.NONE,
                pickupStage: "WAITING",
                ride: { driverId: "driver-1", status: RideStatus.OPEN, totalSeats: 3 },
              })),
              update: vi.fn(async ({ data }) => ({ id: "b-pending", ...data })),
            },
            ride: { update: rideUpdate },
          })
        ),
      } as unknown as PrismaClient;

      const res = await cancelBooking("passenger-1", "b-pending", db);
      expect(res.booking.status).toBe(BookingStatus.CANCELLED);
      expect(rideUpdate).not.toHaveBeenCalled();
    }
  });
});
