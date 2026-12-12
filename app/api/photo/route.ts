import { body, db, handle, identity, Problem } from "@/server/core";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
const dir = process.env.PHOTO_DIR || path.resolve("photos");
const file = (id: string) => path.join(dir, id + ".webp");
export const GET = (req: Request) =>
  handle(async () => {
    const userId = (await identity(req)).id;
    const id = z.uuid().parse(new URL(req.url).searchParams.get("id"));
    if (!(await db.photo.findFirst({ where: { id, userId } })))
      throw new Problem("Фото не найдено", 404);
    return new Response(new Uint8Array(await readFile(file(id))), {
      headers: { "Content-Type": "image/webp" },
    });
  });
export const POST = (req: Request) =>
  handle(async () => {
    const userId = (await identity(req)).id;
    const date = z.iso.date().parse(new URL(req.url).searchParams.get("date"));
    const bytes = await body(req, 12 * 1024 * 1024);
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(
        req.headers.get("content-type") || "",
      )
    )
      throw new Problem("Выберите JPEG, PNG или WebP");
    const img = sharp(bytes, { limitInputPixels: 55e6 });
    const meta = await img.metadata().catch(() => null);
    if (!meta || !["jpeg", "png", "webp"].includes(meta.format))
      throw new Problem("Неверное изображение");
    const id = randomUUID();
    await mkdir(dir, { recursive: true });
    await writeFile(
      file(id),
      await img
        .rotate()
        .resize({
          width: 2000,
          height: 2000,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 90 })
        .toBuffer(),
      { flag: "wx" },
    );
    try {
      await db.photo.create({ data: { id, userId, date } });
    } catch (e) {
      await unlink(file(id));
      throw e;
    }
    return Response.json({ id, date });
  });
export const DELETE = (req: Request) =>
  handle(async () => {
    const userId = (await identity(req)).id;
    const id = z.uuid().parse(new URL(req.url).searchParams.get("id"));
    if (!(await db.photo.deleteMany({ where: { userId, id } })).count)
      throw new Problem("Фото не найдено", 404);
    await unlink(file(id));
    return Response.json({ ok: true });
  });
