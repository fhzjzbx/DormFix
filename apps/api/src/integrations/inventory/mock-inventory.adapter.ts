import type { InventorySnapshot } from "../types";

const extraParts: [string, string, string, string, number][] = [
  ["DOOR", "GLASS", "窗玻璃（标准尺寸）", "片", 5],
  ["NETWORK", "AP", "无线接入点", "台", 4],
  ["ELECTRICAL", "SOCKET", "五孔插座 10A", "个", 18],
  ["ELECTRICAL", "SWITCH", "单开墙壁开关", "个", 18],
  ["ELECTRICAL", "TAPE", "绝缘胶带", "卷", 20],
  ["ELECTRICAL", "FAN-CAP", "风扇启动电容", "个", 10],
  ["PLUMBING", "SHOWER", "淋浴花洒", "个", 12],
  ["PLUMBING", "HOSE", "花洒软管 1.5米", "根", 15],
  ["PLUMBING", "GASKET", "水管密封垫圈", "个", 40],
  ["PLUMBING", "FLUSH", "马桶进水阀", "套", 8],
  ["PLUMBING", "DRAIN", "洗手盆下水管", "根", 12],
  ["HVAC", "AC-REMOTE", "空调遥控器", "个", 10],
  ["HVAC", "AC-FILTER", "空调过滤网", "片", 16],
  ["HVAC", "AC-DRAIN", "空调排水管", "米", 30],
  ["HVAC", "AC-SENSOR", "空调温度传感器", "个", 8],
  ["HVAC", "AC-PAD", "空调减振垫", "套", 12],
  ["HVAC", "BATTERY", "七号电池", "节", 40],
  ["DOOR", "LOCK", "房门锁芯", "个", 12],
  ["DOOR", "HINGE", "门合页", "副", 16],
  ["DOOR", "HANDLE", "窗户执手", "个", 12],
  ["DOOR", "SCREEN", "防蚊纱网", "米", 20],
  ["DOOR", "ROLLER", "推拉窗滑轮", "组", 10],
  ["DOOR", "SEAL", "门窗密封条", "米", 30],
  ["FURNITURE", "BOLT", "床架固定螺栓", "套", 40],
  ["FURNITURE", "BRACKET", "家具加固角码", "个", 30],
  ["FURNITURE", "SLIDE", "抽屉滑轨", "副", 10],
  ["FURNITURE", "CABINET", "柜门铰链", "个", 20],
  ["FURNITURE", "FOOT", "桌椅脚垫", "套", 24],
  ["FURNITURE", "RAIL", "床铺护栏", "根", 6],
  ["NETWORK", "LAN", "六类网线 3米", "根", 20],
  ["NETWORK", "RJ45", "网线水晶头", "个", 60],
  ["NETWORK", "MODULE", "六类网络模块", "个", 16],
  ["NETWORK", "PANEL", "网络面板", "个", 12],
  ["NETWORK", "CLIP", "网线固定卡", "包", 10],
  ["NETWORK", "COUPLER", "网线直通接头", "个", 12],
];
export class MockInventoryAdapter {
  async fetchSnapshot(): Promise<InventorySnapshot> {
    return {
      parts: [
        ...extraParts.map(([category, sku, name, unit, quantityOnHand]) => ({
          code: "PART-" + sku,
          externalKey: "INV-PART-" + sku,
          name,
          unit,
          category,
          stocks: [
            {
              locationCode: "STORE-DORM-A",
              locationName: "1栋维修材料库",
              dormitoryCode: "DORM-A",
              quantityOnHand,
              reorderLevel: Math.ceil(quantityOnHand / 5),
            },
          ],
        })),
        {
          externalKey: "INV-PART-VALVE-CARTRIDGE",
          code: "PART-VALVE-CARTRIDGE",
          name: "水龙头阀芯",
          unit: "个",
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
          unit: "个",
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
          unit: "个",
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
