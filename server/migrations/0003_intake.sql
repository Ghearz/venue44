CREATE TABLE "inquiries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"event_type" text NOT NULL,
	"date" date,
	"guests" integer,
	"zip" text NOT NULL,
	"budget_cents" integer,
	"needs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"details" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"staff_note" text DEFAULT '' NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "inquiries_status" ON "inquiries" USING btree ("status","created_at");--> statement-breakpoint
-- Shut Supabase's public data API out of this table too: it holds people's contact details.
ALTER TABLE "inquiries" ENABLE ROW LEVEL SECURITY;