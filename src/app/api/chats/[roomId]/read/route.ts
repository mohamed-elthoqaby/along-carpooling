import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { markRoomMessagesAsRead } from "@/services/chat.service";
import { ServiceError } from "@/services/ride.service";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ roomId: string }> }
) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { roomId } = await context.params;
    const result = await markRoomMessagesAsRead(session.userId, roomId);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Failed to mark messages as read" },
      { status: 500 }
    );
  }
}
