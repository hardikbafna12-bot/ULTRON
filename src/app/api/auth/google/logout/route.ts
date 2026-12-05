import { NextResponse } from "next/server";
import { GOOGLE_SESSION_COOKIE } from "@/lib/google-oauth";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(GOOGLE_SESSION_COOKIE);
  return res;
}
