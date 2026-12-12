import { auth, checkOrigin, db, handle, json, Problem } from "@/server/core";
import { z } from "zod";
import { createHash } from "node:crypto";
export const GET = () =>
  Response.json({ registration: process.env.ALLOW_REGISTRATION === "true" });
async function limit(key: string, max: number) {
  const expires = new Date(Date.now() + 600000);
  await db.attempt.deleteMany({ where: { expires: { lt: new Date() } } });
  const row = await db.attempt.upsert({
    where: { key },
    create: { key, count: 1, expires },
    update: { count: { increment: 1 } },
  });
  if (row.count > max)
    throw new Problem("Слишком много попыток. Попробуйте через 10 минут.", 429);
}
export const POST = (req: Request) =>
  handle(async () => {
    checkOrigin(req);
    const data = await json(req, 2048);
    const { action } = z
      .object({ action: z.enum(["register", "login", "logout"]) })
      .parse(data);
    const headers = req.headers;
    if (action === "logout")
      return auth.api.signOut({ headers, asResponse: true });
    if (action === "register" && process.env.ALLOW_REGISTRATION !== "true")
      throw new Problem("Регистрация закрыта", 403);
    const { name, password } = z
      .object({
        name: z
          .string()
          .trim()
          .regex(/^[a-zA-Zа-яА-ЯёЁ0-9_.-]{3,32}$/, "Логин от 3 до 32 символов"),
        password: z.string().min(10).max(128),
      })
      .parse(data);
    const email =
      createHash("sha256").update(name.toLowerCase()).digest("hex") +
      "@trainlog.invalid";
    await limit("ip:" + (headers.get("x-real-ip") || "local"), 60);
    await limit(email, 10);
    const body = { email, password, rememberMe: true };
    const response =
      action === "register"
        ? await auth.api.signUpEmail({
            headers,
            body: { ...body, name },
            asResponse: true,
          })
        : await auth.api.signInEmail({ headers, body, asResponse: true });
    if (!response.ok || !response.headers.has("set-cookie"))
      throw new Problem(
        action === "register"
          ? "Не удалось зарегистрироваться. Попробуйте другой логин."
          : "Неверный логин или пароль",
        400,
      );
    const out = Response.json({ ok: true });
    for (const cookie of response.headers.getSetCookie())
      out.headers.append("Set-Cookie", cookie);
    return out;
  });
