import { deleteTestHousehold } from './database-cleanup';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectDatabase, databaseOptions } from '../scripts/database.mjs';
import { migrate } from '../scripts/migrate.mjs';
import {
  acceptInvitation, createHousehold, createInvitation, listHouseholds,
  readHousehold, readInvitation, removeMember, revokeInvitation
} from '../src/lib/server/households';
import { allowLogin } from '../src/lib/server/login-limit';

const suffix = randomUUID();
const owner = { id: `owner-${suffix}`, username: `owner-${suffix}` };
const partner = { id: `partner-${suffix}`, username: `partner-${suffix}` };
const stranger = { id: `stranger-${suffix}`, username: `stranger-${suffix}` };
const limitedUsername = `tries-${suffix}`;

describe.skipIf(!process.env.TEST_DB_HOST)('hogares con MariaDB', () => {
  let db: ReturnType<typeof connectDatabase>;
  let migrated = false;
  const households: string[] = [];

  async function createHome(name: string, timezone = 'UTC') {
    const id = await createHousehold(db, owner.id, name, timezone);
    households.push(id);
    return id;
  }

  beforeAll(async () => {
    db = connectDatabase(databaseOptions(process.env, 'TEST_'));
    await migrate(db);
    await migrate(db);
    migrated = true;
    for (const person of [owner, partner, stranger]) {
      await sql`INSERT INTO \`user\` (id, name, username, email) VALUES (${person.id}, ${person.id}, ${person.username}, ${person.username + "@example.test"})`.execute(db);
    }
  });

  afterAll(async () => {
    if (!db) return;
    try {
      if (migrated) {
        for (const id of households) await deleteTestHousehold(db, id);
        await sql`DELETE FROM \`user\` WHERE id IN (${owner.id}, ${partner.id}, ${stranger.id})`.execute(db);
        await sql`DELETE FROM login_attempts WHERE username = ${limitedUsername}`.execute(db);
      }
    } finally {
      await db.destroy();
    }
  });

  it('crea el hogar y aísla las lecturas y escrituras de otra cuenta', async () => {
    const id = await createHome('Nuestra casa', 'America/Lima');
    expect(await listHouseholds(db, owner.id)).toContainEqual({ id, name: 'Nuestra casa', timezone: 'America/Lima', role: 'owner' });
    expect(await listHouseholds(db, stranger.id)).toEqual([]);
    expect(await readHousehold(db, id, stranger.id)).toBeNull();
    expect(await createInvitation(db, id, stranger.id, partner.username)).toBeNull();
  });

  it('vincula el enlace al nombre de usuario y lo consume una sola vez bajo concurrencia', async () => {
    const id = await createHome('Compartido');
    const token = (await createInvitation(db, id, owner.id, partner.username))!;
    expect(await readInvitation(db, token)).toEqual({ username: partner.username, name: 'Compartido' });
    expect(await acceptInvitation(db, token, stranger)).toBeNull();
    const results = await Promise.all([acceptInvitation(db, token, partner), acceptInvitation(db, token, partner)]);
    expect(results.filter(Boolean)).toEqual([id]);
    expect(await readInvitation(db, token)).toBeNull();
    expect(await listHouseholds(db, partner.id)).toContainEqual({ id, name: 'Compartido', timezone: 'UTC', role: 'member' });
    expect((await readHousehold(db, id, partner.id))?.members.map((member) => member.username)).toEqual([owner.username, partner.username]);
    expect(await createInvitation(db, id, partner.id, stranger.username)).toBeNull();
  });

  it('rechaza enlaces caducados y revocados y comprueba el rol', async () => {
    const id = await createHome('Caducidad');
    const expired = (await createInvitation(db, id, owner.id, partner.username))!;
    await sql`UPDATE invitations SET expires_at = (UTC_TIMESTAMP(3) - INTERVAL 1 SECOND) WHERE household_id = ${id}`.execute(db);
    expect(await readInvitation(db, expired)).toBeNull();
    expect(await acceptInvitation(db, expired, partner)).toBeNull();

    const token = (await createInvitation(db, id, owner.id, partner.username))!;
    const invitation = (await readHousehold(db, id, owner.id))!.invitations[0];
    expect(await revokeInvitation(db, id, stranger.id, invitation.id)).toBe(false);
    expect(await revokeInvitation(db, id, owner.id, invitation.id)).toBe(true);
    expect(await acceptInvitation(db, token, partner)).toBeNull();
  });

  it('aísla la revocación entre hogares y no permite reutilizar un enlace revocado', async () => {
    const first = await createHome('Primero');
    const second = await createHome('Segundo');
    const token = (await createInvitation(db, first, owner.id, partner.username))!;
    const invite = (await readHousehold(db, first, owner.id))!.invitations[0];
    expect(await revokeInvitation(db, second, owner.id, invite.id)).toBe(false);
    expect(await readInvitation(db, token)).not.toBeNull();
    expect(await revokeInvitation(db, first, owner.id, invite.id)).toBe(true);
    expect(await revokeInvitation(db, first, owner.id, invite.id)).toBe(false);
    expect(await readInvitation(db, token)).toBeNull();
    expect(await acceptInvitation(db, token, partner)).toBeNull();
  });

  it('revierte la creación del hogar si no puede crear la membresía', async () => {
    const name = `Sin propietario ${suffix}`;
    await expect(createHousehold(db, `missing-${suffix}`, name, 'UTC')).rejects.toThrow();
    const { rows } = await sql`SELECT id FROM households WHERE name = ${name}`.execute(db);
    expect(rows).toEqual([]);
  });

  it('permite al propietario quitar a un miembro y revoca sus invitaciones pendientes', async () => {
    const id = await createHome('Administración');
    const initial = (await createInvitation(db, id, owner.id, partner.username))!;
    const pending = (await createInvitation(db, id, owner.id, partner.username))!;
    await acceptInvitation(db, initial, partner);
    expect(await removeMember(db, id, partner.id, owner.id)).toBe(false);
    expect(await removeMember(db, id, owner.id, owner.id)).toBe(false);
    expect(await removeMember(db, id, owner.id, partner.id)).toBe(true);
    expect(await readHousehold(db, id, partner.id)).toBeNull();
    expect(await acceptInvitation(db, pending, partner)).toBeNull();
  });

  it('limita los intentos de inicio de sesión y reabre la ventana al vencer', async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => allowLogin(db, limitedUsername)));
    expect(results.filter(Boolean)).toHaveLength(10);
    await sql`UPDATE login_attempts SET window_end = (UTC_TIMESTAMP(3) - INTERVAL 1 SECOND) WHERE username = ${limitedUsername}`.execute(db);
    expect(await allowLogin(db, limitedUsername)).toBe(true);
  });
});
