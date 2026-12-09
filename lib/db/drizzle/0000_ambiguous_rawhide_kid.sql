CREATE TABLE "emoji_studios" (
	"id" text PRIMARY KEY NOT NULL,
	"username" text DEFAULT '' NOT NULL,
	"enabled_effect_ids" text[] DEFAULT '{"rose","heart","fire","star","party","clap","rocket","diamond"}' NOT NULL,
	"other_emojis_enabled" boolean DEFAULT true NOT NULL,
	"duration" integer DEFAULT 4 NOT NULL,
	"intensity" text DEFAULT 'medium' NOT NULL,
	"sound_enabled" boolean DEFAULT false NOT NULL,
	"show_username" boolean DEFAULT true NOT NULL,
	"background" text DEFAULT 'midnight' NOT NULL,
	"cooldown" integer DEFAULT 3 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "emoji_demo_accounts" (
	"workspace_id" text PRIMARY KEY NOT NULL,
	"handle" text NOT NULL,
	"normalized_handle" text NOT NULL,
	"balance" integer DEFAULT 1000 NOT NULL,
	"gift_balance" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "emoji_demo_accounts_normalized_handle_unique" UNIQUE("normalized_handle"),
	CONSTRAINT "emoji_demo_accounts_balance_nonnegative" CHECK ("emoji_demo_accounts"."balance" >= 0),
	CONSTRAINT "emoji_demo_accounts_gift_balance_valid" CHECK ("emoji_demo_accounts"."gift_balance" >= 0 and "emoji_demo_accounts"."gift_balance" <= "emoji_demo_accounts"."balance")
);
--> statement-breakpoint
CREATE TABLE "emoji_demo_telegram_links" (
	"telegram_user_id" text PRIMARY KEY NOT NULL,
	"chat_id" text NOT NULL,
	"workspace_id" text,
	"pending_action" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "emoji_demo_telegram_links_workspace_id_unique" UNIQUE("workspace_id")
);
--> statement-breakpoint
CREATE TABLE "emoji_demo_transactions" (
	"id" serial PRIMARY KEY NOT NULL,
	"from_workspace_id" text,
	"to_workspace_id" text,
	"kind" text NOT NULL,
	"amount" integer NOT NULL,
	"gift_id" text,
	"source_message_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "emoji_demo_transactions_source_message_id_unique" UNIQUE("source_message_id"),
	CONSTRAINT "emoji_demo_transactions_amount_positive" CHECK ("emoji_demo_transactions"."amount" > 0),
	CONSTRAINT "emoji_demo_transactions_kind_valid" CHECK ("emoji_demo_transactions"."kind" in ('demo_topup', 'demo_gift', 'demo_payout'))
);
--> statement-breakpoint
CREATE TABLE "emoji_telegram_users" (
	"telegram_user_id" text PRIMARY KEY NOT NULL,
	"telegram_username" text NOT NULL,
	"chat_id" text NOT NULL,
	"contact_verified_at" timestamp with time zone,
	"tiktok_handle" text,
	"normalized_tiktok_handle" text,
	"registration_state" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "emoji_telegram_users_normalized_tiktok_handle_unique" UNIQUE("normalized_tiktok_handle"),
	CONSTRAINT "emoji_telegram_users_registration_state_valid" CHECK ("emoji_telegram_users"."registration_state" is null or "emoji_telegram_users"."registration_state" in ('share_contact', 'tiktok_handle'))
);
--> statement-breakpoint
CREATE TABLE "emoji_telegram_studios" (
	"telegram_user_id" text PRIMARY KEY NOT NULL,
	"studio_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "emoji_telegram_studios_studio_id_unique" UNIQUE("studio_id")
);
--> statement-breakpoint
ALTER TABLE "emoji_demo_accounts" ADD CONSTRAINT "emoji_demo_accounts_workspace_id_emoji_studios_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."emoji_studios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emoji_demo_telegram_links" ADD CONSTRAINT "emoji_demo_telegram_links_workspace_id_emoji_demo_accounts_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."emoji_demo_accounts"("workspace_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emoji_demo_transactions" ADD CONSTRAINT "emoji_demo_transactions_from_workspace_id_emoji_demo_accounts_workspace_id_fk" FOREIGN KEY ("from_workspace_id") REFERENCES "public"."emoji_demo_accounts"("workspace_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emoji_demo_transactions" ADD CONSTRAINT "emoji_demo_transactions_to_workspace_id_emoji_demo_accounts_workspace_id_fk" FOREIGN KEY ("to_workspace_id") REFERENCES "public"."emoji_demo_accounts"("workspace_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emoji_telegram_studios" ADD CONSTRAINT "emoji_telegram_studios_studio_id_emoji_studios_id_fk" FOREIGN KEY ("studio_id") REFERENCES "public"."emoji_studios"("id") ON DELETE cascade ON UPDATE no action;