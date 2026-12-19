import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cachedAdmin: SupabaseClient | null = null;
let cachedKey: string | null = null;

export function isPublicKeyMistakenForServiceKey(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("sb_publishable_")) return true;
  if (trimmed.startsWith("eyJ")) {
    try {
      const payload = JSON.parse(
        Buffer.from(trimmed.split(".")[1] || "", "base64url").toString("utf8")
      ) as { role?: string };
      if (payload.role && payload.role !== "service_role") {
        return true;
      }
    } catch {
      // Ignore malformed JWT
    }
  }
  return false;
}

export function isSupabaseConfigured(): boolean {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const anon = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
    ""
  ).trim();
  const service = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  return (
    url.startsWith("https://") &&
    anon.length > 20 &&
    service.length > 20 &&
    !isPublicKeyMistakenForServiceKey(service)
  );
}

export function getSupabaseKeyError(): string | null {
  const service = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (isPublicKeyMistakenForServiceKey(service)) {
    return "SUPABASE_SERVICE_ROLE_KEY contains a publishable/anon key instead of your secret key. Copy the Secret key (sb_secret_... or service_role JWT) from Supabase → Project Settings → API Keys.";
  }
  return null;
}

export function getSupabaseAdmin(): SupabaseClient {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const service = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !service) {
    throw new Error("Supabase environment variables are not configured.");
  }
  if (isPublicKeyMistakenForServiceKey(service)) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY contains a publishable/anon key instead of your secret/service_role key."
    );
  }
  if (cachedAdmin && cachedKey === `${url}:${service}`) {
    return cachedAdmin;
  }
  cachedKey = `${url}:${service}`;
  cachedAdmin = createClient(url, service, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return cachedAdmin;
}
