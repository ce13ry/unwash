CREATE TABLE "s01_transaction_probe" (
  "probe_id" uuid PRIMARY KEY,
  "marker" text NOT NULL UNIQUE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
