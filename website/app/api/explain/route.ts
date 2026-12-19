import { NextResponse } from "next/server"

const BACKEND_URL = (process.env.SENTINELX_BACKEND_URL || "http://localhost:8000").replace(/\/$/, "")
const API_KEY = process.env.SENTINELX_API_KEY || "sentinelx-local-dev-key"

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const snippet = typeof body?.snippet === "string" ? body.snippet.slice(0, 500) : ""
    const category = typeof body?.category === "string" ? body.category.slice(0, 64) : "hidden_instruction"
    const rule = typeof body?.rule === "string" ? body.rule.slice(0, 200) : ""

    if (!snippet.trim()) {
      return NextResponse.json({ detail: "Snippet is required" }, { status: 400 })
    }

    const upstream = await fetch(`${BACKEND_URL}/explain`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": API_KEY,
      },
      body: JSON.stringify({ snippet, category, rule }),
      cache: "no-store",
    })

    const data = await upstream.json().catch(() => ({}))
    return NextResponse.json(data, { status: upstream.status })
  } catch {
    return NextResponse.json(
      { detail: "Could not reach SentinelX backend on port 8000. Start uvicorn main:app --port 8000." },
      { status: 502 },
    )
  }
}
