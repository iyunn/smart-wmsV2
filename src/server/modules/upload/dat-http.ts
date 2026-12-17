import "server-only";
import { serverError } from "@/server/http";
import { DATUploadError } from "./dat";

// Respons error bersama untuk /api/process/* (upload DAT 9r).
export function datFail(tag: string, err: unknown): Response {
  if (err instanceof DATUploadError) return Response.json({ success: false, error: err.message, ...err.extra }, { status: err.status });
  return serverError(tag, err);
}
export const datBad = (msg: string) => Response.json({ success: false, error: msg }, { status: 400 });
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
