import { createInsertSchema } from "drizzle-zod";
import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { studiosTable } from "./studios";

export const telegramStudiosTable = pgTable("emoji_telegram_studios", {
  telegramUserId: text("telegram_user_id").primaryKey(),
  studioId: text("studio_id")
    .notNull()
    .unique()
    .references(() => studiosTable.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertTelegramStudioSchema = createInsertSchema(telegramStudiosTable);
export type TelegramStudioLink = typeof telegramStudiosTable.$inferSelect;
