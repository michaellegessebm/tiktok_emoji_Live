import { check, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const telegramUsersTable = pgTable("emoji_telegram_users", {
  telegramUserId: text("telegram_user_id").primaryKey(),
  telegramUsername: text("telegram_username").notNull(),
  chatId: text("chat_id").notNull(),
  contactVerifiedAt: timestamp("contact_verified_at", { withTimezone: true }),
  tiktokHandle: text("tiktok_handle"),
  normalizedTikTokHandle: text("normalized_tiktok_handle").unique(),
  registrationState: text("registration_state"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check(
    "emoji_telegram_users_registration_state_valid",
    sql`${table.registrationState} is null or ${table.registrationState} in ('share_contact', 'tiktok_handle')`,
  ),
]);

export type TelegramUser = typeof telegramUsersTable.$inferSelect;
