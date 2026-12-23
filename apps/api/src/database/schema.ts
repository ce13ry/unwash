import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const s01TransactionProbe = pgTable('s01_transaction_probe', {
  probeId: uuid('probe_id').primaryKey(),
  marker: text('marker').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
}).enableRLS();
