import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  cancelRide,
  createRide,
  findNearbyRides,
  ServiceError,
} from "@/services/ride.service";
import { getH3Index } from "@/lib/h3";

function createMockDb() {
  return {
    vehicle: {
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => ({
        id: "veh-1",
        driverId: "driver-1",
        maxPassengerSeats: 4,
        maxLuggageUnits: 6,
      })),
    },
    ride: {
      create: vi.fn(async ({ data }) => ({ id: "ride-1", ...data })),
      findMany: vi.fn(async () => []),
    },
  } as unknown as PrismaClient;
}

describe("Ride Service (src/services/ride.service.ts)", () => {
  const validInput = {
    vehicleId: "veh-1",
    originName: "Zagazig University",
    originLat: 30.5877,
    originLng: 31.502,
    destName: "Cairo - Ramses",
    destLat: 30.0626,
    destLng: 31.2469,
    departureTime: new Date(Date.now() + 86400000).toISOString(),
    totalSeats: 3,
    price: 95,
    instantBooking: true,
    amenities: ["AC", "Instant booking"],
  };

  it("computes Resolution-7 originH3Index and sets availableSeats", async () => {
    const db = createMockDb();
    const ride = await createRide("driver-1", validInput, db);

    expect(ride.originH3Index).toBe(getH3Index(30.5877, 31.502));
    expect(ride.availableSeats).toBe(3);
    expect(db.ride.create).toHaveBeenCalledTimes(1);
  });

  it("respects instantBooking: false even if amenities contains 'Instant booking'", async () => {
    const db = createMockDb();
    const ride = await createRide(
      "driver-1",
      { ...validInput, instantBooking: false, amenities: ["AC", "Instant booking"] },
      db
    );

    expect(ride.instantBooking).toBe(false);
    expect(ride.amenities).toEqual(["AC"]);
  });

  it("rejects seats exceeding vehicle maxPassengerSeats", async () => {
    const db = createMockDb();
    await expect(
      createRide("driver-1", { ...validInput, totalSeats: 6 }, db)
    ).rejects.toThrow(ServiceError);
  });

  it("rejects negative price", async () => {
    const db = createMockDb();
    await expect(
      createRide("driver-1", { ...validInput, price: -10 }, db)
    ).rejects.toThrow(ServiceError);
  });

  it("blocks publishing when user has 0 registered vehicles (vehicle gate)", async () => {
    const db = createMockDb();
    await expect(
      createRide(
        "user-no-car",
        { ...validInput, vehicleId: undefined as unknown as string },
        db
      )
    ).rejects.toThrow("Register your car first to publish rides");
  });

  it("queries PostgreSQL using H3 gridDisk cells without returning hexagons", async () => {
    const db = createMockDb();
    const result = await findNearbyRides(
      { lat: 30.5877, lng: 31.502, ringSize: 1 },
      db
    );

    expect(result.rides).toEqual([]);
    expect(db.ride.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: "OPEN",
          originH3Index: { in: expect.any(Array) },
        }),
      })
    );
  });

  it("cascade-cancels active bookings and standby requests and clears GPS on cancelRide", async () => {
    const rideUpdate = vi.fn(async ({ data }) => ({ id: "ride-1", ...data }));
    const bookingUpdateMany = vi.fn(async () => ({ count: 2 }));
    const standbyUpdateMany = vi.fn(async () => ({ count: 1 }));
    const db = {
      $transaction: vi.fn(async (cb) =>
        cb({
          ride: {
            findUnique: vi.fn(async () => ({
              id: "ride-1",
              driverId: "driver-1",
              status: "OPEN",
            })),
            update: rideUpdate,
          },
          booking: { updateMany: bookingUpdateMany },
          standbyRequest: { updateMany: standbyUpdateMany },
        })
      ),
    } as unknown as PrismaClient;

    const cancelled = await cancelRide("ride-1", "driver-1", false, db);
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.liveLocationSharingEnabled).toBe(false);
    expect(cancelled.driverLat).toBeNull();
    expect(cancelled.driverLng).toBeNull();
    expect(bookingUpdateMany).toHaveBeenCalledTimes(2);
    expect(standbyUpdateMany).toHaveBeenCalledTimes(1);
  });
});
