/**
 * Browser-local accounts. The backend has no user system yet, so sign-up and sign-in
 * run entirely in this browser (localStorage). Passwords are salted and hashed with
 * SHA-256 before storage and are never kept in plain text.
 * This gates the UI only. It does not protect the backend API.
 */

const USERS_KEY = "cf_users";
const SESSION_KEY = "cf_session";

export interface SessionUser {
  name: string;
  email: string;
}

interface StoredUser extends SessionUser {
  salt: string;
  hash: string;
}

const isBrowser = () => typeof window !== "undefined";

const readUsers = (): Record<string, StoredUser> => {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) || "{}");
  } catch {
    return {};
  }
};

const toHex = (buf: ArrayBuffer) =>
  Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

async function hashPassword(password: string, salt: string) {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  return toHex(await crypto.subtle.digest("SHA-256", data));
}

export function getSession(): SessionUser | null {
  if (!isBrowser()) return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

export function signOut() {
  if (isBrowser()) localStorage.removeItem(SESSION_KEY);
}

export async function signUp(
  name: string,
  email: string,
  password: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const key = email.trim().toLowerCase();
  const users = readUsers();
  if (users[key]) {
    return { ok: false, error: "An account with this email already exists. Sign in instead." };
  }
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  const hash = await hashPassword(password, salt);
  users[key] = { name: name.trim(), email: key, salt, hash };
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
  localStorage.setItem(SESSION_KEY, JSON.stringify({ name: name.trim(), email: key }));
  return { ok: true };
}

export async function signIn(
  email: string,
  password: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const key = email.trim().toLowerCase();
  const user = readUsers()[key];
  // Same message for unknown email and wrong password so the form does not reveal which emails exist
  const fail = { ok: false as const, error: "Email or password is incorrect." };
  if (!user) return fail;
  if ((await hashPassword(password, user.salt)) !== user.hash) return fail;
  localStorage.setItem(SESSION_KEY, JSON.stringify({ name: user.name, email: user.email }));
  return { ok: true };
}
