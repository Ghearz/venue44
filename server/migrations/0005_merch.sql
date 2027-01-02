CREATE TABLE "merch_designs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"event_id" uuid,
	"template_id" integer,
	"status" text DEFAULT 'designing' NOT NULL,
	"lines" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"unit_cents" integer DEFAULT 0 NOT NULL,
	"quoted_cents" integer DEFAULT 0 NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"zip" text DEFAULT '' NOT NULL,
	"need_by" date,
	"note" text DEFAULT '' NOT NULL,
	"rights_at" timestamp with time zone,
	"cost_cents" integer,
	"mockups" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"printful_order_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "merch_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"blurb" text DEFAULT '' NOT NULL,
	"printful_id" integer NOT NULL,
	"technique" text NOT NULL,
	"price_cents" integer NOT NULL,
	"active" boolean DEFAULT false NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "merch_products_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "merch_designs" ADD CONSTRAINT "merch_designs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merch_designs" ADD CONSTRAINT "merch_designs_product_id_merch_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."merch_products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merch_designs" ADD CONSTRAINT "merch_designs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "merch_designs_user" ON "merch_designs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "merch_designs_status" ON "merch_designs" USING btree ("status");--> statement-breakpoint
-- Shut Supabase's public data API out, like every other table.
ALTER TABLE "merch_designs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "merch_products" ENABLE ROW LEVEL SECURITY;
