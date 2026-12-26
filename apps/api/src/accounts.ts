import { eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { users } from './database/schema';

export async function ensureUser(database: NodePgDatabase, subject: string) {
  const find = () =>
    database
      .select({ id: users.id, deletedAt: users.deletedAt })
      .from(users)
      .where(eq(users.clerkUserId, subject));

  let [user] = await find();
  if (!user) {
    [user] = await database
      .insert(users)
      .values({ clerkUserId: subject })
      .onConflictDoNothing({ target: users.clerkUserId })
      .returning({ id: users.id, deletedAt: users.deletedAt });
    if (!user) [user] = await find();
  }
  return user && !user.deletedAt ? user.id : null;
}

export async function tombstoneUser(database: NodePgDatabase, subject: string) {
  const now = sql`clock_timestamp()`;
  await database
    .insert(users)
    .values({ clerkUserId: subject, deletedAt: now })
    .onConflictDoUpdate({
      target: users.clerkUserId,
      set: { deletedAt: now, updatedAt: now },
      setWhere: isNull(users.deletedAt),
    });
}
