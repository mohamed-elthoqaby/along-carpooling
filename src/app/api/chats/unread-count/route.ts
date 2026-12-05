import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getUnreadMessageCount } from "@/services/chat.service";

export async function GET() {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ unreadCount: 0 });
  }

  const unreadCount = await getUnreadMessageCount(session.userId);
  return NextResponse.json({ unreadCount });
}
