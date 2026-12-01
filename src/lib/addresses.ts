import { randomUUID } from "node:crypto";
import { IRAN_PROVINCES } from "@/config/iran-provinces";
import { database, transaction } from "./db";
import { normalizeDigits } from "./orders";

export { IRAN_PROVINCES };

export interface UserAddress {
  id: string;
  userId: string;
  label: string;
  recipientName: string;
  phone: string;
  province: string;
  city: string;
  postalCode: string;
  address: string;
  deliveryNote: string;
  isDefault: boolean;
  createdAt: string;
}

export interface AddressInput {
  label: string;
  recipientName: string;
  phone: string;
  province: string;
  city: string;
  postalCode: string;
  address: string;
  deliveryNote: string;
  isDefault: boolean;
}

interface AddressRow {
  id: string;
  user_id: string;
  label: string;
  recipient_name: string;
  phone: string;
  province: string;
  city: string;
  postal_code: string;
  address: string;
  delivery_note: string;
  is_default: boolean;
  created_at: Date;
}

function mapAddress(row: AddressRow): UserAddress {
  return {
    id: row.id,
    userId: row.user_id,
    label: row.label,
    recipientName: row.recipient_name,
    phone: row.phone,
    province: row.province,
    city: row.city,
    postalCode: row.postal_code,
    address: row.address,
    deliveryNote: row.delivery_note,
    isDefault: row.is_default,
    createdAt: row.created_at.toISOString(),
  };
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[\da-f]{8}-[\da-f]{4}-[1-5][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(value);
}

export function parseAddressInput(raw: unknown): AddressInput | null {
  if (!raw || typeof raw !== "object") return null;
  const input = raw as Record<string, unknown>;
  const str = (key: string) => (typeof input[key] === "string" ? (input[key] as string).trim() : "");
  const label = str("label");
  const recipientName = str("recipientName");
  const phone = normalizeDigits(str("phone"));
  const province = str("province");
  const city = str("city");
  const postalCode = normalizeDigits(str("postalCode")).replace(/[\s-]/g, "");
  const address = str("address");
  const deliveryNote = str("deliveryNote");
  const isDefault = input.isDefault === true;

  if (
    label.length > 40 ||
    recipientName.length < 3 ||
    recipientName.length > 100 ||
    !/^09\d{9}$/.test(phone) ||
    province.length < 2 ||
    province.length > 60 ||
    city.length < 2 ||
    city.length > 80 ||
    !/^\d{10}$/.test(postalCode) ||
    address.length < 8 ||
    address.length > 600 ||
    deliveryNote.length > 300
  ) {
    return null;
  }

  return { label, recipientName, phone, province, city, postalCode, address, deliveryNote, isDefault };
}

export async function listUserAddresses(userId: string): Promise<UserAddress[]> {
  const { rows } = await (await database()).query<AddressRow>(
    "SELECT * FROM user_addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC",
    [userId]
  );
  return rows.map(mapAddress);
}

export async function getUserAddress(userId: string, addressId: string): Promise<UserAddress | null> {
  if (!isUuid(addressId)) return null;
  const { rows } = await (await database()).query<AddressRow>(
    "SELECT * FROM user_addresses WHERE id = $1 AND user_id = $2",
    [addressId, userId]
  );
  return rows[0] ? mapAddress(rows[0]) : null;
}

export async function createUserAddress(userId: string, input: AddressInput) {
  return transaction(async (client) => {
    const { rows: existing } = await client.query<{ count: string }>(
      "SELECT count(*) FROM user_addresses WHERE user_id = $1",
      [userId]
    );
    const total = Number(existing[0]?.count ?? 0);
    if (total >= 10) {
      return { kind: "limit" as const };
    }
    const shouldDefault = total === 0 || input.isDefault;
    if (shouldDefault) {
      await client.query("UPDATE user_addresses SET is_default = false WHERE user_id = $1", [userId]);
    }
    const id = randomUUID();
    const { rows } = await client.query<AddressRow>(`
      INSERT INTO user_addresses (id, user_id, label, recipient_name, phone, province, city, postal_code, address, delivery_note, is_default)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `, [
      id,
      userId,
      input.label,
      input.recipientName,
      input.phone,
      input.province,
      input.city,
      input.postalCode,
      input.address,
      input.deliveryNote,
      shouldDefault,
    ]);
    return { kind: "ok" as const, address: mapAddress(rows[0]) };
  });
}

export async function updateUserAddress(userId: string, addressId: string, input: AddressInput): Promise<UserAddress | null> {
  if (!isUuid(addressId)) return null;
  return transaction(async (client) => {
    const { rows: currentRows } = await client.query<AddressRow>(
      "SELECT * FROM user_addresses WHERE id = $1 AND user_id = $2 FOR UPDATE",
      [addressId, userId]
    );
    if (!currentRows[0]) return null;
    if (input.isDefault) {
      await client.query("UPDATE user_addresses SET is_default = false WHERE user_id = $1 AND id <> $2", [userId, addressId]);
    }
    const keepDefault = currentRows[0].is_default || input.isDefault;
    const { rows } = await client.query<AddressRow>(`
      UPDATE user_addresses
      SET label = $1, recipient_name = $2, phone = $3, province = $4, city = $5,
          postal_code = $6, address = $7, delivery_note = $8, is_default = $9, updated_at = now()
      WHERE id = $10 AND user_id = $11
      RETURNING *
    `, [
      input.label,
      input.recipientName,
      input.phone,
      input.province,
      input.city,
      input.postalCode,
      input.address,
      input.deliveryNote,
      keepDefault,
      addressId,
      userId,
    ]);
    return rows[0] ? mapAddress(rows[0]) : null;
  });
}

export async function setDefaultUserAddress(userId: string, addressId: string): Promise<boolean> {
  if (!isUuid(addressId)) return false;
  return transaction(async (client) => {
    const { rowCount } = await client.query(
      "UPDATE user_addresses SET is_default = true, updated_at = now() WHERE id = $1 AND user_id = $2",
      [addressId, userId]
    );
    if (!rowCount) return false;
    await client.query("UPDATE user_addresses SET is_default = false WHERE user_id = $1 AND id <> $2", [userId, addressId]);
    return true;
  });
}

export async function deleteUserAddress(userId: string, addressId: string): Promise<boolean> {
  if (!isUuid(addressId)) return false;
  return transaction(async (client) => {
    const { rows: deleted } = await client.query<{ is_default: boolean }>(
      "DELETE FROM user_addresses WHERE id = $1 AND user_id = $2 RETURNING is_default",
      [addressId, userId]
    );
    if (!deleted[0]) return false;
    if (deleted[0].is_default) {
      await client.query(`
        UPDATE user_addresses SET is_default = true
        WHERE id = (SELECT id FROM user_addresses WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1)
      `, [userId]);
    }
    return true;
  });
}
