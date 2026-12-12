import { handle, identity, json } from "@/server/core";
import { execute, open } from "@/server/diary";
import { command } from "@/lib/model";
import { z } from "zod";
export const GET = (req: Request) =>
  handle(async () => Response.json(await open(await identity(req))));
export const POST = (req: Request) =>
  handle(async () => {
    const user = await identity(req);
    const { revision, action } = z
      .strictObject({ revision: z.int().positive(), action: command })
      .parse(await json(req));
    return Response.json(await execute(user, revision, action));
  });
