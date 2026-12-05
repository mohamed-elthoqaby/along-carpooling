import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  getUnreadCountsByRoom,
  getUnreadMessageCount,
  markRoomMessagesAsRead,
} from "@/services/chat.service";
import { ServiceError } from "@/services/ride.service";

describe("Chat Unread Service (src/services/chat.service.ts)", () => {
  it("counts unread incoming non-system messages across user rooms", async () => {
    const countMock = vi.fn(async () => 4);
    const db = {
      chatMessage: { count: countMock },
    } as unknown as PrismaClient;

    const total = await getUnreadMessageCount("user-1", db);
    expect(total).toBe(4);
    expect(countMock).toHaveBeenCalledWith({
      where: {
        readAt: null,
        senderId: { not: "user-1" },
        NOT: { senderId: null },
        room: {
          OR: [{ driverId: "user-1" }, { passengerId: "user-1" }],
        },
      },
    });
  });

  it("tallies per-room unread counts accurately", async () => {
    const db = {
      chatMessage: {
        findMany: vi.fn(async () => [
          { roomId: "room-a" },
          { roomId: "room-a" },
          { roomId: "room-b" },
        ]),
      },
    } as unknown as PrismaClient;

    const map = await getUnreadCountsByRoom("user-1", ["room-a", "room-b"], db);
    expect(map).toEqual({ "room-a": 2, "room-b": 1 });
  });

  it("marks incoming unread messages as read for a room participant", async () => {
    const updateMany = vi.fn(async () => ({ count: 3 }));
    const db = {
      chatRoom: {
        findUnique: vi.fn(async () => ({
          id: "room-1",
          driverId: "driver-1",
          passengerId: "passenger-1",
        })),
      },
      chatMessage: { updateMany },
    } as unknown as PrismaClient;

    const res = await markRoomMessagesAsRead("passenger-1", "room-1", db);
    expect(res.markedCount).toBe(3);
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        roomId: "room-1",
        readAt: null,
        senderId: { not: "passenger-1" },
        NOT: { senderId: null },
      },
      data: { readAt: expect.any(Date) },
    });
  });

  it("rejects non-participants trying to mark a room as read", async () => {
    const db = {
      chatRoom: {
        findUnique: vi.fn(async () => ({
          id: "room-1",
          driverId: "driver-1",
          passengerId: "passenger-1",
        })),
      },
      chatMessage: { updateMany: vi.fn() },
    } as unknown as PrismaClient;

    await expect(
      markRoomMessagesAsRead("stranger-99", "room-1", db)
    ).rejects.toThrow(ServiceError);
  });
});
