CREATE TABLE "drivers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"kind" text DEFAULT 'solo' NOT NULL,
	"name" text NOT NULL,
	"company" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"zip" text NOT NULL,
	"city" text NOT NULL,
	"radius_miles" integer DEFAULT 20 NOT NULL,
	"vehicle" text NOT NULL,
	"crew" integer DEFAULT 1 NOT NULL,
	"license_doc_id" uuid,
	"insurance_doc_id" uuid,
	"insurance_expires" date,
	"docs_verified" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'review' NOT NULL,
	"stripe_account_id" text,
	"payouts_ready" boolean DEFAULT false NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "drivers_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"driver_id" uuid,
	"leg" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"pay_cents" integer NOT NULL,
	"vehicle" text NOT NULL,
	"crew" integer DEFAULT 1 NOT NULL,
	"miles" real NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"arrive_at" timestamp with time zone NOT NULL,
	"eta_at" timestamp with time zone NOT NULL,
	"taken_at" timestamp with time zone,
	"loaded_at" timestamp with time zone,
	"arrived_at" timestamp with time zone,
	"done_at" timestamp with time zone,
	"photo_id" uuid,
	"paid_at" timestamp with time zone,
	"transfer_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "driver_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "drivers_status" ON "drivers" USING btree ("status");--> statement-breakpoint
CREATE INDEX "runs_booking" ON "runs" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "runs_driver" ON "runs" USING btree ("driver_id","status");--> statement-breakpoint
CREATE INDEX "runs_open" ON "runs" USING btree ("status","arrive_at");--> statement-breakpoint
CREATE UNIQUE INDEX "runs_one_per_leg" ON "runs" USING btree ("booking_id","leg") WHERE status in ('open', 'taken', 'loaded', 'arrived', 'done');--> statement-breakpoint
ALTER TABLE "drivers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "runs" ENABLE ROW LEVEL SECURITY;
