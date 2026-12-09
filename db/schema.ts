import { pgTable, serial, text, timestamp, integer, boolean, jsonb } from "drizzle-orm/pg-core";

export const projects = pgTable("projects", {
  id: serial().primaryKey(),
  title: text().notNull(),
  category: text().notNull().default("Residential"),
  status: text().notNull().default("completed"),
  location: text().notNull().default(""),
  year: text().notNull().default(""),
  summary: text().notNull().default(""),
  description: text().notNull().default(""),
  imageKey: text("image_key"),
  featured: boolean().notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const galleryImages = pgTable("gallery_images", {
  id: serial().primaryKey(),
  title: text().notNull().default(""),
  category: text().notNull().default("General"),
  imageKey: text("image_key").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const enquiries = pgTable("enquiries", {
  id: serial().primaryKey(),
  name: text().notNull(),
  phone: text().notNull(),
  email: text().notNull().default(""),
  projectType: text("project_type").notNull().default(""),
  message: text().notNull().default(""),
  status: text().notNull().default("new"),
  notes: text().notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// Key/value store for editable site settings: "contact" and "content".
export const siteSettings = pgTable("site_settings", {
  key: text().primaryKey(),
  value: jsonb().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
