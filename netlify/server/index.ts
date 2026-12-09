import { Hono } from "hono";
import type { Context as HonoContext, Next } from "hono";
import type { Config } from "@netlify/server";
import { getUser } from "@netlify/identity";
import { getStore } from "@netlify/blobs";
import { asc, desc, eq, sql, count } from "drizzle-orm";
import { db } from "../../db/index.js";
import { projects, galleryImages, enquiries, siteSettings } from "../../db/schema.js";
import {
  DEFAULT_CONTACT,
  DEFAULT_CONTENT,
  SERVICE_ICONS,
  PROJECT_STATUSES,
  ENQUIRY_STATUSES,
} from "../../shared/defaults.js";

type AdminUser = { id: string; email: string; name?: string };
type Env = { Variables: { user: AdminUser } };

const app = new Hono<Env>().basePath("/api");
const media = getStore("media");

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};
const EXT_TYPES: Record<string, string> = Object.fromEntries(
  Object.entries(IMAGE_TYPES).map(([type, ext]) => [ext, type]),
);

/* ------------------------------------------------------------------ helpers */

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const intOr = (v: unknown, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : fallback;
};
const oneOf = (v: unknown, allowed: string[], fallback: string) =>
  typeof v === "string" && allowed.includes(v) ? v : fallback;
const isMediaKey = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]+\.(jpg|png|webp|gif|avif)$/.test(v);

async function deleteMedia(key: string | null | undefined) {
  if (!key) return;
  try {
    await media.delete(key);
  } catch (err) {
    console.error("Failed to delete media", key, err);
  }
}

function cleanList<T extends Record<string, string>>(input: unknown, fields: (keyof T)[], maxItems: number, maxLen = 400): T[] {
  if (!Array.isArray(input)) return [];
  return input.slice(0, maxItems).map((item) => {
    const out = {} as Record<string, string>;
    for (const f of fields) out[f as string] = str(item?.[f as string], maxLen);
    return out as T;
  });
}

function cleanContact(input: any) {
  const d = DEFAULT_CONTACT;
  return {
    companyName: str(input?.companyName, 120) || d.companyName,
    phone: str(input?.phone, 40),
    whatsapp: str(input?.whatsapp, 20).replace(/\D/g, ""),
    email: str(input?.email, 160),
    address: str(input?.address, 400),
    mapUrl: /^https?:\/\//i.test(str(input?.mapUrl, 600)) ? str(input?.mapUrl, 600) : "",
    hours: str(input?.hours, 200),
  };
}

function cleanContent(input: any) {
  const d = DEFAULT_CONTENT;
  const text = (k: keyof typeof d, max = 400) => {
    const v = str(input?.[k], max);
    return v || (d[k] as string);
  };
  const services = cleanList<{ icon: string; title: string; text: string }>(input?.services, ["icon", "title", "text"], 12)
    .filter((s) => s.title)
    .map((s) => ({ ...s, icon: SERVICE_ICONS.includes(s.icon) ? s.icon : "house" }));
  const steps = cleanList<{ title: string; text: string }>(input?.steps, ["title", "text"], 8).filter((s) => s.title);
  const whyPoints = cleanList<{ title: string; text: string }>(input?.whyPoints, ["title", "text"], 10).filter((s) => s.title);
  const stripItems = Array.isArray(input?.stripItems)
    ? input.stripItems.map((s: unknown) => str(s, 60)).filter(Boolean).slice(0, 14)
    : [];
  const projectTypes = Array.isArray(input?.projectTypes)
    ? input.projectTypes.map((s: unknown) => str(s, 60)).filter(Boolean).slice(0, 12)
    : [];
  return {
    heroTitle: text("heroTitle", 80),
    heroAccent: str(input?.heroAccent, 40),
    heroText: text("heroText", 600),
    heroPrimaryCta: text("heroPrimaryCta", 40),
    heroSecondaryCta: text("heroSecondaryCta", 40),
    stripItems: stripItems.length ? stripItems : d.stripItems,
    servicesTitle: text("servicesTitle", 80),
    servicesIntro: text("servicesIntro"),
    services: services.length ? services : d.services,
    projectsTitle: text("projectsTitle", 80),
    projectsIntro: text("projectsIntro"),
    galleryTitle: text("galleryTitle", 80),
    galleryIntro: text("galleryIntro"),
    processTitle: text("processTitle", 80),
    processIntro: text("processIntro"),
    steps: steps.length ? steps : d.steps,
    badgeQuote: text("badgeQuote", 80),
    badgeText: text("badgeText"),
    whyTitle: text("whyTitle", 80),
    whyPoints: whyPoints.length ? whyPoints : d.whyPoints,
    contactTitle: text("contactTitle", 100),
    contactIntro: text("contactIntro"),
    projectTypes: projectTypes.length ? projectTypes : d.projectTypes,
  };
}

async function readSettings() {
  const rows = await db.select().from(siteSettings);
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r.value as any]));
  return {
    contact: { ...DEFAULT_CONTACT, ...(byKey.contact ?? {}) },
    content: { ...DEFAULT_CONTENT, ...(byKey.content ?? {}) },
    customised: { contact: Boolean(byKey.contact), content: Boolean(byKey.content) },
  };
}

function projectInput(body: any) {
  return {
    title: str(body?.title, 140),
    category: str(body?.category, 60) || "Residential",
    status: oneOf(body?.status, PROJECT_STATUSES, "completed"),
    location: str(body?.location, 140),
    year: str(body?.year, 20),
    summary: str(body?.summary, 300),
    description: str(body?.description, 4000),
    imageKey: isMediaKey(body?.imageKey) ? body.imageKey : null,
    featured: body?.featured !== false,
    sortOrder: intOr(body?.sortOrder),
  };
}

/* --------------------------------------------------------------- auth guard */

function identityUrl(c: HonoContext) {
  const base = process.env.URL || new URL(c.req.url).origin;
  return new URL("/.netlify/identity", base).href;
}

// Verifies the caller is a signed-in Netlify Identity user. Signups are invite-only,
// so every Identity user on this site is a member of the SAK admin team.
async function requireAdmin(c: HonoContext<Env>, next: Next) {
  let user: AdminUser | null = null;

  try {
    const u = await getUser();
    if (u?.id && u.email) user = { id: u.id, email: u.email, name: u.name };
  } catch {
    // fall through to bearer token verification
  }

  if (!user) {
    const auth = c.req.header("authorization") ?? "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    if (token) {
      try {
        const res = await fetch(`${identityUrl(c)}/user`, { headers: { Authorization: `Bearer ${token}` } });
        if (res.ok) {
          const data: any = await res.json();
          if (data?.id && data?.email) {
            user = { id: data.id, email: data.email, name: data.user_metadata?.full_name };
          }
        }
      } catch (err) {
        console.error("Identity verification failed", err);
      }
    }
  }

  if (!user) return c.json({ error: "Please sign in to continue." }, 401);
  c.set("user", user);
  c.header("Cache-Control", "no-store");
  await next();
}

/* ------------------------------------------------------------ public routes */

app.get("/site", async (c) => {
  const [settings, projectRows, galleryRows] = await Promise.all([
    readSettings(),
    db
      .select()
      .from(projects)
      .where(eq(projects.featured, true))
      .orderBy(asc(projects.sortOrder), desc(projects.createdAt)),
    db.select().from(galleryImages).orderBy(asc(galleryImages.sortOrder), desc(galleryImages.createdAt)),
  ]);
  c.header("Cache-Control", "no-cache");
  return c.json({
    contact: settings.contact,
    content: settings.content,
    customised: settings.customised,
    projects: projectRows.map(({ createdAt, updatedAt, ...p }) => p),
    gallery: galleryRows.map(({ createdAt, ...g }) => g),
  });
});

app.post("/enquiries", async (c) => {
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid request." }, 400);
  }
  // Honeypot field: real visitors never fill it in.
  if (str(body?.website)) return c.json({ ok: true }, 201);

  const name = str(body?.name, 120);
  const phone = str(body?.phone, 40);
  if (!name || !phone || phone.replace(/\D/g, "").length < 6) {
    return c.json({ error: "Please add your name and a valid phone number." }, 400);
  }
  const [row] = await db
    .insert(enquiries)
    .values({
      name,
      phone,
      email: str(body?.email, 160),
      projectType: str(body?.projectType, 80),
      message: str(body?.message, 3000),
    })
    .returning({ id: enquiries.id });
  return c.json({ ok: true, id: row.id }, 201);
});

app.get("/media/:key", async (c) => {
  const key = c.req.param("key");
  if (!isMediaKey(key)) return c.notFound();
  const data = await media.get(key, { type: "arrayBuffer" });
  if (!data) return c.notFound();
  const ext = key.split(".").pop() as string;
  return new Response(data, {
    headers: {
      "Content-Type": EXT_TYPES[ext] ?? "application/octet-stream",
      // Keys are unique per upload, so files never change.
      "Cache-Control": "public, max-age=31536000, immutable",
      "Netlify-CDN-Cache-Control": "public, max-age=31536000, immutable",
    },
  });
});

/* ------------------------------------------------------------- admin routes */

app.use("/admin/*", requireAdmin);

app.get("/admin/me", (c) => c.json(c.get("user")));

app.get("/admin/overview", async (c) => {
  const [[p], [g], [e], [n], recent, byStatus] = await Promise.all([
    db.select({ n: count() }).from(projects),
    db.select({ n: count() }).from(galleryImages),
    db.select({ n: count() }).from(enquiries),
    db.select({ n: count() }).from(enquiries).where(eq(enquiries.status, "new")),
    db.select().from(enquiries).orderBy(desc(enquiries.createdAt)).limit(6),
    db.select({ status: projects.status, n: count() }).from(projects).groupBy(projects.status),
  ]);
  const weekly = await db.execute(sql`
    SELECT to_char(date_trunc('week', created_at), 'YYYY-MM-DD') AS week, count(*)::int AS n
    FROM enquiries
    WHERE created_at > now() - interval '8 weeks'
    GROUP BY 1 ORDER BY 1
  `);
  return c.json({
    counts: { projects: p.n, gallery: g.n, enquiries: e.n, newEnquiries: n.n },
    projectsByStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.n])),
    recentEnquiries: recent,
    weeklyEnquiries: (weekly as any).rows ?? weekly,
  });
});

// Image upload: raw body with the image content type.
app.post("/admin/upload", async (c) => {
  const type = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const ext = IMAGE_TYPES[type];
  if (!ext) return c.json({ error: "Please upload a JPG, PNG, WebP, GIF or AVIF image." }, 415);
  const buf = await c.req.arrayBuffer();
  if (!buf.byteLength) return c.json({ error: "The file is empty." }, 400);
  if (buf.byteLength > MAX_UPLOAD_BYTES) return c.json({ error: "Images must be under 8 MB." }, 413);
  const key = `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  await media.set(key, buf);
  return c.json({ key, url: `/api/media/${key}` }, 201);
});

// Projects
app.get("/admin/projects", async (c) => {
  const rows = await db.select().from(projects).orderBy(asc(projects.sortOrder), desc(projects.createdAt));
  return c.json(rows);
});

app.post("/admin/projects", async (c) => {
  const data = projectInput(await c.req.json().catch(() => ({})));
  if (!data.title) return c.json({ error: "Project title is required." }, 400);
  const [row] = await db.insert(projects).values(data).returning();
  return c.json(row, 201);
});

app.put("/admin/projects/:id", async (c) => {
  const id = intOr(c.req.param("id"), -1);
  const data = projectInput(await c.req.json().catch(() => ({})));
  if (!data.title) return c.json({ error: "Project title is required." }, 400);
  const [existing] = await db.select().from(projects).where(eq(projects.id, id));
  if (!existing) return c.json({ error: "Project not found." }, 404);
  const [row] = await db
    .update(projects)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(projects.id, id))
    .returning();
  if (existing.imageKey && existing.imageKey !== data.imageKey) await deleteMedia(existing.imageKey);
  return c.json(row);
});

app.delete("/admin/projects/:id", async (c) => {
  const id = intOr(c.req.param("id"), -1);
  const [row] = await db.delete(projects).where(eq(projects.id, id)).returning();
  if (!row) return c.json({ error: "Project not found." }, 404);
  await deleteMedia(row.imageKey);
  return c.json({ ok: true });
});

// Gallery
app.get("/admin/gallery", async (c) => {
  const rows = await db.select().from(galleryImages).orderBy(asc(galleryImages.sortOrder), desc(galleryImages.createdAt));
  return c.json(rows);
});

app.post("/admin/gallery", async (c) => {
  const body: any = await c.req.json().catch(() => ({}));
  if (!isMediaKey(body?.imageKey)) return c.json({ error: "Upload an image first." }, 400);
  const [row] = await db
    .insert(galleryImages)
    .values({
      imageKey: body.imageKey,
      title: str(body?.title, 140),
      category: str(body?.category, 60) || "General",
      sortOrder: intOr(body?.sortOrder),
    })
    .returning();
  return c.json(row, 201);
});

app.put("/admin/gallery/:id", async (c) => {
  const id = intOr(c.req.param("id"), -1);
  const body: any = await c.req.json().catch(() => ({}));
  const [row] = await db
    .update(galleryImages)
    .set({
      title: str(body?.title, 140),
      category: str(body?.category, 60) || "General",
      sortOrder: intOr(body?.sortOrder),
    })
    .where(eq(galleryImages.id, id))
    .returning();
  if (!row) return c.json({ error: "Image not found." }, 404);
  return c.json(row);
});

app.delete("/admin/gallery/:id", async (c) => {
  const id = intOr(c.req.param("id"), -1);
  const [row] = await db.delete(galleryImages).where(eq(galleryImages.id, id)).returning();
  if (!row) return c.json({ error: "Image not found." }, 404);
  await deleteMedia(row.imageKey);
  return c.json({ ok: true });
});

// Enquiries
app.get("/admin/enquiries", async (c) => {
  const status = c.req.query("status");
  const base = db.select().from(enquiries);
  const rows = await (status && ENQUIRY_STATUSES.includes(status)
    ? base.where(eq(enquiries.status, status))
    : base
  ).orderBy(desc(enquiries.createdAt));
  return c.json(rows);
});

app.put("/admin/enquiries/:id", async (c) => {
  const id = intOr(c.req.param("id"), -1);
  const body: any = await c.req.json().catch(() => ({}));
  const update: Partial<typeof enquiries.$inferInsert> = { updatedAt: new Date() };
  if (body?.status !== undefined) update.status = oneOf(body.status, ENQUIRY_STATUSES, "new");
  if (body?.notes !== undefined) update.notes = str(body.notes, 4000);
  const [row] = await db.update(enquiries).set(update).where(eq(enquiries.id, id)).returning();
  if (!row) return c.json({ error: "Enquiry not found." }, 404);
  return c.json(row);
});

app.delete("/admin/enquiries/:id", async (c) => {
  const id = intOr(c.req.param("id"), -1);
  const [row] = await db.delete(enquiries).where(eq(enquiries.id, id)).returning({ id: enquiries.id });
  if (!row) return c.json({ error: "Enquiry not found." }, 404);
  return c.json({ ok: true });
});

// Contact details & website content
app.get("/admin/settings", async (c) => c.json(await readSettings()));

app.put("/admin/settings/:key", async (c) => {
  const key = c.req.param("key");
  if (key !== "contact" && key !== "content") return c.json({ error: "Unknown settings section." }, 404);
  const body = await c.req.json().catch(() => ({}));
  const value = key === "contact" ? cleanContact(body) : cleanContent(body);
  await db
    .insert(siteSettings)
    .values({ key, value })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedAt: new Date() } });
  return c.json(value);
});

app.delete("/admin/settings/:key", async (c) => {
  const key = c.req.param("key");
  if (key !== "contact" && key !== "content") return c.json({ error: "Unknown settings section." }, 404);
  await db.delete(siteSettings).where(eq(siteSettings.key, key));
  return c.json(key === "contact" ? DEFAULT_CONTACT : DEFAULT_CONTENT);
});

app.notFound((c) => c.json({ error: "Not found" }, 404));
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "Something went wrong. Please try again." }, 500);
});

export default app;

export const config: Config = { path: "/api/*" };
