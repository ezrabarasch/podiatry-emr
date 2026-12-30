import { NextResponse } from 'next/server'

/** 400 carrying per-field messages; `error` is the first one, for callers that show a single line. */
export const fieldError = (errors: Record<string, string>, status = 400) =>
  NextResponse.json({ error: Object.values(errors)[0], errors }, { status })
