SET LOCAL ROLE unwash_owner;

-- One save can now send back several characters.
ALTER TABLE unwash.character_requeues
  DROP CONSTRAINT character_requeues_pkey,
  ADD CONSTRAINT character_requeues_pkey PRIMARY KEY (user_id, operation_id, character_id),
  DROP CONSTRAINT character_requeues_source_check,
  ADD CONSTRAINT character_requeues_source_check CHECK (source IN ('library', 'practice', 'sunday'));

-- The card list of an open Sunday review, fixed when it is first opened. It is
-- removed once the report is saved or a later week's review opens.
CREATE TABLE unwash.weekly_reviews (
  user_id uuid NOT NULL REFERENCES unwash.users(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  timezone text NOT NULL,
  items jsonb NOT NULL,
  PRIMARY KEY (user_id, week_start),
  CONSTRAINT weekly_reviews_week_start_check CHECK (extract(isodow FROM week_start) = 1),
  CONSTRAINT weekly_reviews_items_check CHECK (jsonb_typeof(items) = 'array')
);

-- The runtime cannot change or delete a saved report.
CREATE TABLE unwash.weekly_reports (
  user_id uuid NOT NULL REFERENCES unwash.users(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  schema_version smallint NOT NULL,
  report jsonb NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, week_start),
  CONSTRAINT weekly_reports_week_start_check CHECK (extract(isodow FROM week_start) = 1),
  CONSTRAINT weekly_reports_schema_version_check CHECK (schema_version >= 1),
  CONSTRAINT weekly_reports_report_check CHECK (jsonb_typeof(report) = 'object')
);

ALTER TABLE unwash.weekly_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE unwash.weekly_reports ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON unwash.weekly_reviews TO unwash_api;
GRANT SELECT, INSERT ON unwash.weekly_reports TO unwash_api;
CREATE POLICY runtime_read_weekly_reviews ON unwash.weekly_reviews FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_open_weekly_reviews ON unwash.weekly_reviews FOR INSERT TO unwash_api WITH CHECK (true);
CREATE POLICY runtime_close_weekly_reviews ON unwash.weekly_reviews FOR DELETE TO unwash_api USING (true);
CREATE POLICY runtime_read_weekly_reports ON unwash.weekly_reports FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_save_weekly_reports ON unwash.weekly_reports FOR INSERT TO unwash_api WITH CHECK (true);
