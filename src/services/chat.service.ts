import type { PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/services/ride.service";

export async function getUnreadMessageCount(
  userId: string,
  db: PrismaClient = prisma
): Promise<number> {
  return db.chatMessage.count({
    where: {
      readAt: null,
      senderId: { not: userId },
      NOT: { senderId: null },
      room: {
        OR: [{ driverId: userId }, { passengerId: userId }],
      },
    },
  });
}

export async function getUnreadCountsByRoom(
  userId: string,
  roomIds: string[],
  db: PrismaClient = prisma
): Promise<Record<string, number>> {
  if (roomIds.length === 0) return {};

  const unreadMessages = await db.chatMessage.findMany({
    where: {
      roomId: { in: roomIds },
      readAt: null,
      senderId: { not: userId },
      NOT: { senderId: null },
    },
    select: { roomId: true },
  });

  const counts: Record<string, number> = {};
  for (const m of unreadMessages) {
    counts[m.roomId] = (counts[m.roomId] ?? 0) + 1;
  }
  return counts;
}

export async function markRoomMessagesAsRead(
  userId: string,
  roomId: string,
  db: PrismaClient = prisma
): Promise<{ markedCount: number }> {
  const room = await db.chatRoom.findUnique({
    where: { id: roomId },
    select: { id: true, driverId: true, passengerId: true },
  });

  if (!room) {
    throw new ServiceError("Chat room not found", 404);
  }
  if (room.driverId !== userId && room.passengerId !== userId) {
    throw new ServiceError("Forbidden", 403);
  }

  const res = await db.chatMessage.updateMany({
    where: {
      roomId,
      readAt: null,
      senderId: { not: userId },
      NOT: { senderId: null },
    },
    data: { readAt: new Date() },
  });

  return { markedCount: res.count };
}
