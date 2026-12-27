import type { PrismaClient } from "../../apps/api/src/generated/prisma/client";
import { MockInventoryAdapter } from "../../apps/api/src/integrations/inventory/mock-inventory.adapter";

// Only initialize missing stock. Reruns must preserve consumption and active reservations.
export async function seedParts(db: PrismaClient) {
  const { parts } = await new MockInventoryAdapter().fetchSnapshot();
  await db.$transaction(
    async (tx) => {
      for (const { code, name, unit, category, stocks } of parts) {
        const { id: partId } = await tx.part.upsert({
          where: { code },
          create: { code, name, unit, category },
          update: { unit },
        });
        for (const stock of stocks) {
          const dorm = stock.dormitoryCode
            ? await tx.dormitory.findUnique({ where: { code: stock.dormitoryCode } })
            : null;
          const { id: inventoryLocationId } = await tx.inventoryLocation.upsert({
            where: { code: stock.locationCode },
            update: {},
            create: { code: stock.locationCode, name: stock.locationName, dormitoryId: dorm?.id },
          });
          const key = { partId, inventoryLocationId };
          await tx.inventoryStock.upsert({
            where: { stock_part_location: key },
            update: {},
            create: {
              ...key,
              quantityOnHand: stock.quantityOnHand,
              reorderLevel: stock.reorderLevel,
            },
          });
        }
      }
    },
    { timeout: 30000 },
  );
}
