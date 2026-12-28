// Sends the session reminders of HandRecovery to the iPhone, even when the app is closed (Web Push).
// Called by the app (save / remove / test) and, every minute something is due, by the scheduler (tick).
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

const APP = "https://bluekeyapp.github.io";
const HOME = `${APP}/handrecovery/`;
/** Only real push services may be contacted: the address comes from the caller. */
const PUSH_HOSTS = /^([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com)$/;
const MAX_DEVICES = 20;

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const headers = { "access-control-allow-origin": APP, "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS", vary: "origin", "content-type": "application/json" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

interface Config { cron_secret: string; vapid_public: string | null; vapid_private: string | null }
interface Target { id?: string; endpoint: string; p256dh: string; auth: string }

async function config(): Promise<Config> {
  const { data, error } = await db.from("config").select("cron_secret, vapid_public, vapid_private").single();
  if (error) throw error;
  return data;
}

/** true = delivered to the push service, "gone" = this phone no longer accepts notifications. */
async function send(c: Config, to: Target, title: string, body: string, tag: string): Promise<true | "gone" | string> {
  // "web_push: 8030" lets iOS 18.4+ show it by itself; the app's service worker reads the same text elsewhere.
  const payload = JSON.stringify({ web_push: 8030, notification: { title, body, navigate: `${HOME}session/`, tag, lang: "fr" } });
  const req = webpush.generateRequestDetails({ endpoint: to.endpoint, keys: { p256dh: to.p256dh, auth: to.auth } }, payload, {
    TTL: 3600,
    urgency: "high",
    vapidDetails: { subject: HOME, publicKey: c.vapid_public!, privateKey: c.vapid_private! },
  });
  const res = await fetch(req.endpoint, { method: "POST", headers: req.headers as Record<string, string>, body: req.body });
  const text = await res.text();
  if (res.ok) return true;
  if (res.status === 404 || res.status === 410) {
    await db.from("devices").delete().eq("endpoint", to.endpoint);
    return "gone";
  }
  return `${res.status} ${text.slice(0, 200)}`;
}

function target(x: unknown): Target | null {
  const s = x as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const { p256dh, auth } = s?.keys ?? {};
  if (typeof s?.endpoint !== "string" || s.endpoint.length > 1000 || typeof p256dh !== "string" || typeof auth !== "string") return null;
  if (!/^[\w-]{80,100}=*$/.test(p256dh) || !/^[\w-]{16,40}=*$/.test(auth)) return null;
  try {
    const u = new URL(s.endpoint);
    if (u.protocol !== "https:" || u.port || !PUSH_HOSTS.test(u.hostname)) return null;
  } catch {
    return null;
  }
  return { endpoint: s.endpoint, p256dh, auth };
}

async function tick(c: Config) {
  const { data: due, error } = await db.rpc("due_reminders");
  if (error) throw error;
  const results: unknown[] = [];
  for (const d of due as { device_id: string; slot: number; at_time: string; local_date: string }[]) {
    // Claim it first: if two runs overlap, only one gets the row.
    const row = { device_id: d.device_id, local_date: d.local_date, slot: d.slot };
    if ((await db.from("sent").insert(row)).error) continue;
    const { data: to } = await db.from("devices").select("id, endpoint, p256dh, auth").eq("id", d.device_id).single();
    let r: string | boolean = "missing";
    try {
      if (to) r = await send(c, to, `Séance ${d.slot + 1} · ${d.at_time}`, "C'est l'heure de votre séance. Touchez pour commencer.", "seance");
    } catch (e) {
      r = String(e).slice(0, 200);
    }
    // Not sent: give it back so that the next minute tries again.
    if (r !== true) await db.from("sent").delete().match(row);
    results.push({ slot: d.slot, r });
  }
  return reply({ results });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply({ error: "method" }, 405);
  try {
    const raw = await req.text();
    if (raw.length > 5000) return reply({ error: "size" }, 413);
    const body = JSON.parse(raw);
    const c = await config();

    if (body.action === "tick" || body.action === "setup") {
      if (req.headers.get("x-cron-secret") !== c.cron_secret) return reply({ error: "forbidden" }, 403);
      if (body.action === "tick") return await tick(c);
      if (!c.vapid_public) {
        const k = webpush.generateVAPIDKeys();
        await db.from("config").update({ vapid_public: k.publicKey, vapid_private: k.privateKey }).is("vapid_public", null);
      }
      return reply({ publicKey: (await config()).vapid_public });
    }

    const to = target(body.subscription);
    if (!to) return reply({ error: "subscription" }, 400);

    if (body.action === "remove") {
      await db.from("devices").delete().eq("endpoint", to.endpoint);
      return reply({ ok: true });
    }

    if (body.action === "save") {
      const { times, enabled, days, tz, doneDate, doneSlots } = body;
      const list = (x: unknown, max: number, ok: (v: unknown) => boolean) => Array.isArray(x) && x.length <= max && x.every(ok);
      const small = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 6;
      if (!list(times, 6, (v) => typeof v === "string") || !list(enabled, 6, (v) => typeof v === "boolean") || !list(days, 7, small) || !list(doneSlots, 6, small) || typeof tz !== "string" || !/^\d{4}-\d\d-\d\d$/.test(doneDate)) return reply({ error: "schedule" }, 400);
      const { data: known } = await db.from("devices").select("id").eq("endpoint", to.endpoint).maybeSingle();
      if (!known) {
        const { count } = await db.from("devices").select("id", { count: "exact", head: true });
        if ((count ?? 0) >= MAX_DEVICES) return reply({ error: "full" }, 429);
      }
      const { error } = await db.from("devices").upsert({ ...to, times, enabled, days, tz, done_date: doneDate, done_slots: doneSlots, updated_at: new Date().toISOString() }, { onConflict: "endpoint" });
      return error ? reply({ error: "schedule" }, 400) : reply({ ok: true });
    }

    if (body.action === "test") {
      const { data: known } = await db.from("devices").select("id, endpoint, p256dh, auth").eq("endpoint", to.endpoint).maybeSingle();
      if (!known) return reply({ error: "unknown" }, 404);
      // Later, so that there is time to close the app: that is the case that matters.
      EdgeRuntime.waitUntil(new Promise((r) => setTimeout(r, 10_000)).then(() => send(c, known, "Rappel test", "Les notifications fonctionnent, même application fermée.", "test")).then((r) => r !== true && console.error("test", r)));
      return reply({ ok: true });
    }
    return reply({ error: "action" }, 400);
  } catch (e) {
    console.error(e);
    return reply({ error: "server" }, 500);
  }
});
