import { createHash, randomBytes } from 'node:crypto';
import { sql } from 'kysely';
import type { Database } from './db';
import { isUuid } from './forms';

type Role = 'owner' | 'member';
type Person = { id: string; email: string };
type Household = { id: string; name: string; timezone: string; role: Role };
export type HouseholdMember = { id: string; name: string; email: string; role: Role };
const inviteToken = /^[A-Za-z0-9_-]{43}$/;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const available = sql`accepted_at IS NULL AND revoked_at IS NULL AND expires_at > SYSUTCDATETIME()`;

export async function listHouseholds(db: Database, userId: string) {
  const { rows } = await sql<Household>`
    SELECT h.id, h.name, h.timezone, m.role FROM dbo.memberships AS m
    JOIN dbo.households AS h ON h.id = m.household_id
    WHERE m.user_id = ${userId} ORDER BY h.name, h.id
  `.execute(db);
  return rows;
}

export async function createHousehold(db: Database, userId: string, name: string, timezone: string) {
  return db.transaction().execute(async (transaction) => {
    const { rows: [{ id }] } = await sql<{ id: string }>`
      INSERT INTO dbo.households (name, timezone) OUTPUT inserted.id VALUES (${name}, ${timezone})
    `.execute(transaction);
    await sql`
      INSERT INTO dbo.memberships (household_id, user_id, role) VALUES (${id}, ${userId}, N'owner')
    `.execute(transaction);
    return id;
  });
}

export async function householdForMember(db: Database, householdId: string, userId: string) {
  if (!isUuid(householdId)) return null;
  const { rows: [household] } = await sql<Household>`
    SELECT h.id, h.name, h.timezone, m.role FROM dbo.households AS h
    JOIN dbo.memberships AS m ON m.household_id = h.id
    WHERE h.id = ${householdId} AND m.user_id = ${userId}
  `.execute(db);
  return household ?? null;
}

export async function listHouseholdMembers(db: Database, householdId: string) {
  const { rows } = await sql<HouseholdMember>`
    SELECT u.id, u.name, u.email, m.role FROM dbo.memberships AS m
    JOIN dbo.[user] AS u ON u.id = m.user_id
    WHERE m.household_id = ${householdId} ORDER BY m.role DESC, u.name, u.id
  `.execute(db);
  return rows;
}

export async function readHousehold(db: Database, householdId: string, userId: string) {
  const household = await householdForMember(db, householdId, userId);
  if (!household) return null;
  const members = await listHouseholdMembers(db, householdId);
  const invitations = household.role === 'owner'
    ? (await sql<{ id: string; email: string; expires_at: Date }>`
        SELECT id, email, expires_at FROM dbo.invitations
        WHERE household_id = ${householdId} AND ${available} ORDER BY created_at DESC
      `.execute(db)).rows
    : [];
  return { ...household, members, invitations };
}

export async function createInvitation(db: Database, householdId: string, userId: string, email: string) {
  if (!isUuid(householdId)) return null;
  const token = randomBytes(32).toString('base64url');
  const { rows } = await sql`
    INSERT INTO dbo.invitations (household_id, email, token_digest) OUTPUT inserted.id
    SELECT household_id, ${email}, ${digest(token)} FROM dbo.memberships
    WHERE household_id = ${householdId} AND user_id = ${userId} AND role = N'owner'
  `.execute(db);
  return rows.length ? token : null;
}

export async function readInvitation(db: Database, token: string) {
  if (!inviteToken.test(token)) return null;
  const { rows } = await sql<{ email: string; name: string }>`
    SELECT i.email, h.name FROM dbo.invitations AS i JOIN dbo.households AS h ON h.id = i.household_id
    WHERE token_digest = ${digest(token)} AND ${available}
  `.execute(db);
  return rows[0] ?? null;
}

export async function revokeInvitation(db: Database, householdId: string, userId: string, invitationId: string) {
  if (!isUuid(householdId) || !isUuid(invitationId)) return false;
  const { rows } = await sql`
    UPDATE dbo.invitations SET revoked_at = SYSUTCDATETIME() OUTPUT inserted.id
    WHERE id = ${invitationId} AND household_id = ${householdId} AND ${available}
    AND EXISTS (
      SELECT 1 FROM dbo.memberships WHERE household_id = ${householdId} AND user_id = ${userId} AND role = N'owner'
    )
  `.execute(db);
  return rows.length === 1;
}

export async function lockHousehold(transaction: Database, householdId: string) {
  await sql`SELECT id FROM dbo.households WITH (UPDLOCK, HOLDLOCK) WHERE id = ${householdId}`.execute(transaction);
}

export async function removeMember(db: Database, householdId: string, ownerId: string, memberId: string) {
  if (!isUuid(householdId)) return false;
  return db.transaction().execute(async (transaction) => {
    await lockHousehold(transaction, householdId);
    const { rows: [member] } = await sql<{ email: string }>`
      SELECT u.email FROM dbo.memberships AS m JOIN dbo.[user] AS u ON u.id = m.user_id
      WHERE m.household_id = ${householdId} AND m.user_id = ${memberId} AND m.role = N'member'
      AND EXISTS (
        SELECT 1 FROM dbo.memberships WHERE household_id = ${householdId} AND user_id = ${ownerId} AND role = N'owner'
      )
    `.execute(transaction);
    if (!member) return false;
    await sql`DELETE FROM dbo.meal_participants WHERE household_id = ${householdId} AND user_id = ${memberId}`.execute(transaction);
    await sql`DELETE FROM dbo.memberships WHERE household_id = ${householdId} AND user_id = ${memberId}`.execute(transaction);
    await sql`
      UPDATE dbo.invitations SET revoked_at = SYSUTCDATETIME()
      WHERE household_id = ${householdId} AND ${available} AND email = ${member.email}
    `.execute(transaction);
    return true;
  });
}

export async function acceptInvitation(db: Database, token: string, user: Person) {
  if (!inviteToken.test(token)) return null;
  const hash = digest(token);
  const email = user.email.toLowerCase();
  return db.transaction().execute(async (transaction) => {
    const { rows: [invitation] } = await sql<{ household_id: string }>`
      SELECT household_id FROM dbo.invitations WHERE token_digest = ${hash} AND email = ${email} AND ${available}
    `.execute(transaction);
    if (!invitation) return null;

    const id = invitation.household_id;
    await lockHousehold(transaction, id);
    const { rows } = await sql`
      UPDATE dbo.invitations SET accepted_at = SYSUTCDATETIME() OUTPUT inserted.id
      WHERE token_digest = ${hash} AND ${available}
    `.execute(transaction);
    if (!rows.length) return null;
    await sql`
      IF NOT EXISTS (SELECT 1 FROM dbo.memberships WHERE household_id = ${id} AND user_id = ${user.id})
        INSERT INTO dbo.memberships (household_id, user_id, role) VALUES (${id}, ${user.id}, N'member')
    `.execute(transaction);
    return id;
  });
}
