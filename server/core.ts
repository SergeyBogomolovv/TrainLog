import { PrismaClient, Prisma } from "@prisma/client";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { ZodError } from "zod";
const globalDb = globalThis as unknown as { db?: PrismaClient };
export const db = (globalDb.db ??= new PrismaClient());
export const base = process.env.BETTER_AUTH_URL || "http://localhost:3000";
export const auth = betterAuth({
  baseURL: base,
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
  },
  session: { expiresIn: 60 * 86400, updateAge: 86400 },
  advanced: {
    useSecureCookies: base.startsWith("https:"),
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
  },
});
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function checkOrigin(req: Request) {
  if (req.headers.get("origin") !== new URL(base).origin)
    throw new Problem("Недопустимый источник запроса", 403);
}
export async function identity(req: Request) {
  if (req.method !== "GET") checkOrigin(req);
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) throw new Problem("Войдите снова", 401);
  return session.user;
}
export async function body(req: Request, max = 2_000_000) {
  if (!req.body) throw new Problem("Нет данных");
  const reader = req.body.getReader(),
    chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new Problem("Слишком большой файл", 413);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
export async function json(req: Request, max?: number) {
  const data = await body(req, max);
  try {
    return JSON.parse(data.toString()) as unknown;
  } catch {
    throw new Problem("Неверный JSON");
  }
}
export async function handle(fn: () => Promise<Response>) {
  try {
    const response = await fn();
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (e) {
    if (e instanceof Problem)
      return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof ZodError)
      return Response.json(
        {
          error:
            "Проверьте поля: " +
            e.issues
              .slice(0, 4)
              .map((i) => i.path.join(".") + " (" + i.message + ")")
              .join(", "),
        },
        { status: 400 },
      );
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2002", "P2025", "P2034"].includes(e.code)
    )
      return Response.json(
        { error: "Данные изменились. Обновите страницу." },
        { status: 409 },
      );
    console.error("TrainLog:", e instanceof Error ? e.name : "unknown");
    return Response.json(
      { error: "Не удалось выполнить запрос" },
      { status: 500 },
    );
  }
}
