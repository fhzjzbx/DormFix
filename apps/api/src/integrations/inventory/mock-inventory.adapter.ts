import type { InventorySnapshot } from "../types";

export class MockInventoryAdapter {
  async fetchSnapshot(): Promise<InventorySnapshot> {
    return {
      parts: [
        {
          externalKey: "INV-PART-VALVE-CARTRIDGE",
          code: "PART-VALVE-CARTRIDGE",
          name: "水龙头阀芯",
          unit: "piece",
          category: "PLUMBING",
          stocks: [
            {
              locationCode: "STORE-DORM-A",
              locationName: "1栋维修材料库",
              dormitoryCode: "DORM-A",
              quantityOnHand: 12,
              reorderLevel: 3,
            },
          ],
        },
        {
          externalKey: "INV-PART-LED-9W",
          code: "PART-LED-9W",
          name: "LED灯泡 9W",
          unit: "piece",
          category: "ELECTRICAL",
          stocks: [
            {
              locationCode: "STORE-DORM-A",
              locationName: "1栋维修材料库",
              dormitoryCode: "DORM-A",
              quantityOnHand: 25,
              reorderLevel: 5,
            },
            {
              locationCode: "STORE-DORM-B",
              locationName: "2栋维修材料库",
              dormitoryCode: "DORM-B",
              quantityOnHand: 8,
              reorderLevel: 3,
            },
          ],
        },
        {
          externalKey: "INV-PART-FUSE-10A",
          code: "PART-FUSE-10A",
          name: "10A保险丝",
          unit: "piece",
          category: "ELECTRICAL",
          stocks: [
            {
              locationCode: "STORE-DORM-B",
              locationName: "2栋维修材料库",
              dormitoryCode: "DORM-B",
              quantityOnHand: 16,
              reorderLevel: 5,
            },
          ],
        },
      ],
    };
  }
}
