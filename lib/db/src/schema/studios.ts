import { pgTable, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const studiosTable = pgTable("emoji_studios", {
  id: text("id").primaryKey(),
  username: text("username").notNull().default(""),
  enabledEffectIds: text("enabled_effect_ids").array().notNull().default(["rose", "heart", "fire", "star", "party", "clap", "rocket", "diamond"]),
  otherEmojisEnabled: boolean("other_emojis_enabled").notNull().default(true),
  duration: integer("duration").notNull().default(4),
  intensity: text("intensity").notNull().default("medium"),
  soundEnabled: boolean("sound_enabled").notNull().default(false),
  showUsername: boolean("show_username").notNull().default(true),
  background: text("background").notNull().default("midnight"),
  cooldown: integer("cooldown").notNull().default(3),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertStudioSchema = createInsertSchema(studiosTable);
export type StudioRecord = typeof studiosTable.$inferSelect;
