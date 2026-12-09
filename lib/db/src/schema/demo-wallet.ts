import { createInsertSchema } from "drizzle-zod";
import { check, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { z } from "zod/v4";
import { studiosTable } from "./studios";

export const demoAccountsTable = pgTable("emoji_demo_accounts", {
  workspaceId: text("workspace_id").primaryKey().references(() => studiosTable.id, { onDelete: "cascade" }),
  handle: text("handle").notNull(),
  normalizedHandle: text("normalized_handle").notNull().unique(),
  balance: integer("balance").notNull().default(1000),
  giftBalance: integer("gift_balance").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("emoji_demo_accounts_balance_nonnegative", sql`${table.balance} >= 0`),
  check("emoji_demo_accounts_gift_balance_valid", sql`${table.giftBalance} >= 0 and ${table.giftBalance} <= ${table.balance}`),
]);

export const demoTelegramLinksTable = pgTable("emoji_demo_telegram_links", {
  telegramUserId: text("telegram_user_id").primaryKey(),
  chatId: text("chat_id").notNull(),
  workspaceId: text("workspace_id").unique().references(() => demoAccountsTable.workspaceId, { onDelete: "cascade" }),
  pendingAction: text("pending_action"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const demoTransactionsTable = pgTable("emoji_demo_transactions", {
  id: serial("id").primaryKey(),
  fromWorkspaceId: text("from_workspace_id").references(() => demoAccountsTable.workspaceId),
  toWorkspaceId: text("to_workspace_id").references(() => demoAccountsTable.workspaceId),
  kind: text("kind").notNull(),
  amount: integer("amount").notNull(),
  giftId: text("gift_id"),
  sourceMessageId: text("source_message_id").unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("emoji_demo_transactions_amount_positive", sql`${table.amount} > 0`),
  check("emoji_demo_transactions_kind_valid", sql`${table.kind} in ('demo_topup', 'demo_gift', 'demo_payout')`),
]);

export const insertDemoAccountSchema = createInsertSchema(demoAccountsTable).omit({ createdAt: true });
export const insertDemoTelegramLinkSchema = createInsertSchema(demoTelegramLinksTable).omit({ createdAt: true, updatedAt: true });
export const insertDemoTransactionSchema = createInsertSchema(demoTransactionsTable).omit({ id: true, createdAt: true });
export type InsertDemoAccount = z.infer<typeof insertDemoAccountSchema>;
export type InsertDemoTelegramLink = z.infer<typeof insertDemoTelegramLinkSchema>;
export type DemoTelegramLink = typeof demoTelegramLinksTable.$inferSelect;
export type DemoAccount = typeof demoAccountsTable.$inferSelect;
export type InsertDemoTransaction = z.infer<typeof insertDemoTransactionSchema>;
export type DemoTransactionRecord = typeof demoTransactionsTable.$inferSelect;
