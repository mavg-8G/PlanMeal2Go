import { createHash, randomBytes } from 'node:crypto';
import { sql } from 'kysely';
import type { Database } from './db';
import { isUuid } from './forms';

type Role = 'owner' | 'member';
type Person = { id: string; username: string };
type Household = { id: string; name: string; timezone: string; role: Role };
export type HouseholdMember = { id: string; name: string; username: string; role: Role };
const inviteToken = /^[A-Za-z0-9_-]{43}$/;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const available = sql`accepted_at IS NULL AND revoked_at IS NULL AND expires_at > UTC_TIMESTAMP(3)`;

export async function listHouseholds(db: Database, userId: string) {
  const { rows } = await sql<Household>`
    SELECT h.id, h.name, h.timezone, m.role FROM memberships AS m
    JOIN households AS h ON h.id = m.household_id
    WHERE m.user_id = ${userId} ORDER BY h.name, h.id
  `.execute(db);
  return rows;
}

export async function createHousehold(db: Database, userId: string, name: string, timezone: string) {
  return db.transaction().execute(async (transaction) => {
    const { rows: [{ id }] } = await sql<{ id: string }>`
      INSERT INTO households (name, timezone) VALUES (${name}, ${timezone}) RETURNING id
    `.execute(transaction);
    await sql`
      INSERT INTO memberships (household_id, user_id, role) VALUES (${id}, ${userId}, 'owner')
    `.execute(transaction);
    return id;
  });
}

export async function householdForMember(db: Database, householdId: string, userId: string) {
  if (!isUuid(householdId)) return null;
  const { rows: [household] } = await sql<Household>`
    SELECT h.id, h.name, h.timezone, m.role FROM households AS h
    JOIN memberships AS m ON m.household_id = h.id
    WHERE h.id = ${householdId} AND m.user_id = ${userId}
  `.execute(db);
  return household ?? null;
}

export async function listHouseholdMembers(db: Database, householdId: string) {
  const { rows } = await sql<HouseholdMember>`
    SELECT u.id, u.name, u.username, m.role FROM memberships AS m
    JOIN \`user\` AS u ON u.id = m.user_id
    WHERE m.household_id = ${householdId} ORDER BY m.role DESC, u.name, u.id
  `.execute(db);
  return rows;
}

export async function readHousehold(db: Database, householdId: string, userId: string) {
  const household = await householdForMember(db, householdId, userId);
  if (!household) return null;
  const members = await listHouseholdMembers(db, householdId);
  const invitations = household.role === 'owner'
    ? (await sql<{ id: string; username: string; expires_at: Date }>`
        SELECT id, username, expires_at FROM invitations
        WHERE household_id = ${householdId} AND ${available} ORDER BY created_at DESC
      `.execute(db)).rows
    : [];
  return { ...household, members, invitations };
}

export async function createInvitation(db: Database, householdId: string, userId: string, username: string) {
  if (!isUuid(householdId)) return null;
  const token = randomBytes(32).toString('base64url');
  const { numAffectedRows } = await sql`
    INSERT INTO invitations (household_id, username, token_digest)
    SELECT household_id, ${username}, ${digest(token)} FROM memberships
    WHERE household_id = ${householdId} AND user_id = ${userId} AND role = 'owner'
  `.execute(db);
  return numAffectedRows === 1n ? token : null;
}

export async function readInvitation(db: Database, token: string) {
  if (!inviteToken.test(token)) return null;
  const { rows } = await sql<{ username: string; name: string }>`
    SELECT i.username, h.name FROM invitations AS i JOIN households AS h ON h.id = i.household_id
    WHERE token_digest = ${digest(token)} AND ${available}
  `.execute(db);
  return rows[0] ?? null;
}

export async function revokeInvitation(db: Database, householdId: string, userId: string, invitationId: string) {
  if (!isUuid(householdId) || !isUuid(invitationId)) return false;
  const { numAffectedRows } = await sql`
    UPDATE invitations SET revoked_at = UTC_TIMESTAMP(3)
    WHERE id = ${invitationId} AND household_id = ${householdId} AND ${available}
    AND EXISTS (
      SELECT 1 FROM memberships WHERE household_id = ${householdId} AND user_id = ${userId} AND role = 'owner'
    )
  `.execute(db);
  return numAffectedRows === 1n;
}

export async function lockHousehold(transaction: Database, householdId: string) {
  await sql`SELECT id FROM households WHERE id = ${householdId} FOR UPDATE`.execute(transaction);
}

export async function removeMember(db: Database, householdId: string, ownerId: string, memberId: string) {
  if (!isUuid(householdId)) return false;
  return db.transaction().execute(async (transaction) => {
    await lockHousehold(transaction, householdId);
    const { rows: [member] } = await sql<{ username: string }>`
      SELECT u.username FROM memberships AS m JOIN \`user\` AS u ON u.id = m.user_id
      WHERE m.household_id = ${householdId} AND m.user_id = ${memberId} AND m.role = 'member'
      AND EXISTS (
        SELECT 1 FROM memberships WHERE household_id = ${householdId} AND user_id = ${ownerId} AND role = 'owner'
      )
    `.execute(transaction);
    if (!member) return false;
    await sql`DELETE FROM meal_participants WHERE household_id = ${householdId} AND user_id = ${memberId}`.execute(transaction);
    await sql`DELETE FROM memberships WHERE household_id = ${householdId} AND user_id = ${memberId}`.execute(transaction);
    await sql`
      UPDATE invitations SET revoked_at = UTC_TIMESTAMP(3)
      WHERE household_id = ${householdId} AND ${available} AND username = ${member.username}
    `.execute(transaction);
    return true;
  });
}

export async function acceptInvitation(db: Database, token: string, user: Person) {
  if (!inviteToken.test(token)) return null;
  const hash = digest(token);
  const username = user.username.toLowerCase();
  return db.transaction().execute(async (transaction) => {
    const { rows: [invitation] } = await sql<{ household_id: string }>`
      SELECT household_id FROM invitations WHERE token_digest = ${hash} AND username = ${username} AND ${available}
    `.execute(transaction);
    if (!invitation) return null;

    const id = invitation.household_id;
    await lockHousehold(transaction, id);
    const { numAffectedRows } = await sql`
      UPDATE invitations SET accepted_at = UTC_TIMESTAMP(3)
      WHERE token_digest = ${hash} AND ${available}
    `.execute(transaction);
    if (numAffectedRows !== 1n) return null;
    await sql`
      INSERT INTO memberships (household_id, user_id, role) VALUES (${id}, ${user.id}, 'member')
      ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)
    `.execute(transaction);
    return id;
  });
}
