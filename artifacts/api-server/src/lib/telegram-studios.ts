import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, studiosTable, telegramStudiosTable, type StudioRecord } from "@workspace/db";
import { effects } from "./effects";

export async function getOrCreateTelegramStudio(telegramUserId: string): Promise<StudioRecord> {
  return db.transaction(async (tx) => {
    const [existingLink] = await tx.select().from(telegramStudiosTable)
      .where(eq(telegramStudiosTable.telegramUserId, telegramUserId))
      .limit(1);
    if (existingLink) {
      const [existingStudio] = await tx.select().from(studiosTable)
        .where(eq(studiosTable.id, existingLink.studioId))
        .limit(1);
      if (existingStudio) return existingStudio;
      throw new Error("Telegram studio link is missing its studio.");
    }

    const studioId = randomBytes(32).toString("hex");
    const [createdStudio] = await tx.insert(studiosTable)
      .values({ id: studioId, enabledEffectIds: effects.map((effect) => effect.id) })
      .returning();
    if (!createdStudio) throw new Error("Could not create a Telegram studio.");

    const [createdLink] = await tx.insert(telegramStudiosTable)
      .values({ telegramUserId, studioId })
      .onConflictDoNothing()
      .returning();
    if (createdLink) return createdStudio;

    await tx.delete(studiosTable).where(eq(studiosTable.id, studioId));
    const [winningLink] = await tx.select().from(telegramStudiosTable)
      .where(eq(telegramStudiosTable.telegramUserId, telegramUserId))
      .limit(1);
    if (!winningLink) throw new Error("Could not create a Telegram studio link.");
    const [winningStudio] = await tx.select().from(studiosTable)
      .where(eq(studiosTable.id, winningLink.studioId))
      .limit(1);
    if (!winningStudio) throw new Error("Telegram studio link is missing its studio.");
    return winningStudio;
  });
}
