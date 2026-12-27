import { eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { users } from './database/schema';

export async function findUser(database: NodePgDatabase, subject: string) {
  const [user] = await database
    .select({ id: users.id, deletedAt: users.deletedAt })
    .from(users)
    .where(eq(users.clerkUserId, subject));
  return user;
}

export async function ensureUser(database: NodePgDatabase, subject: string) {
  let user = await findUser(database, subject);
  if (!user) {
    [user] = await database
      .insert(users)
      .values({ clerkUserId: subject })
      .onConflictDoNothing({ target: users.clerkUserId })
      .returning({ id: users.id, deletedAt: users.deletedAt });
    if (!user) user = await findUser(database, subject);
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

export async function getDeletionStatus(
  database: NodePgDatabase,
  subject: string,
) {
  const [account] = await database
    .select({ deletedAt: users.deletedAt, complete: users.erasureComplete })
    .from(users)
    .where(eq(users.clerkUserId, subject));
  if (account?.complete) return 'complete';
  return account?.deletedAt ? 'pending' : 'active';
}

export async function purgeConfirmedAccount(
  database: NodePgDatabase,
  subject: string,
) {
  await database.transaction(async (tx) => {
    // A signed deletion can arrive before provisioning, or while a local
    // request to delete the Clerk identity is still in flight.
    await tombstoneUser(tx, subject);
    await tx.execute(sql`select unwash.purge_deleted_account(${subject})`);
  });
}
