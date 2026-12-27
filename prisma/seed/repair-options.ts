import type { PrismaClient } from "../../apps/api/src/generated/prisma/client";

// Category codes match the corresponding trade skills. Preserve learned estimates on reruns.
const options: Record<string, [string, string, number][]> = {
  ELEVATOR: [
    ["STOP", "电梯停运或无法到达本层", 120],
    ["DOOR", "电梯门无法正常开关", 90],
    ["BUTTON", "电梯呼叫按钮失灵", 60],
    ["DISPLAY", "楼层指示屏异常", 45],
    ["NOISE", "电梯运行异响或抖动", 120],
    ["OTHER", "其他电梯问题", 90],
  ],
  DOOR: [
    ["STALL", "卫生间隔间门锁或插销损坏", 30],
    ["FIRE", "走廊防火门或闭门器损坏", 60],
    ["LOCK", "门锁故障", 45],
    ["HINGE", "门窗开关不畅", 45],
    ["GLASS", "玻璃破损", 90],
    ["SCREEN", "纱窗损坏", 40],
    ["OTHER", "其他门窗问题", 60],
  ],
  FURNITURE: [
    ["CHAIR", "茶水间椅子塌陷或椅腿松动", 40],
    ["TABLE", "茶水间桌面破损或桌脚松动", 45],
    ["COUNTER", "操作台开裂或松动", 60],
    ["CUPBOARD", "茶水柜门脱落或搁板损坏", 45],
    ["RAIL", "走廊扶手松动或脱落", 60],
    ["BOARD", "公告栏或指示牌脱落", 30],
    ["BED", "床架松动或损坏", 60],
    ["DESK", "桌椅损坏", 45],
    ["CABINET", "衣柜损坏", 60],
    ["LADDER", "床梯或护栏松动", 45],
    ["OTHER", "其他家具问题", 60],
  ],
  NETWORK: [
    ["OFFLINE", "宿舍网络中断", 45],
    ["PORT", "网口损坏", 45],
    ["WIFI", "无线信号弱", 60],
    ["SLOW", "网络频繁掉线", 45],
    ["OTHER", "其他网络问题", 60],
  ],
  ELECTRICAL: [
    ["MICROWAVE", "微波炉无法启动或不加热", 60],
    ["DISPENSER", "饮水机不出水或不加热", 60],
    ["BOILER", "开水器故障", 75],
    ["SENSOR", "走廊感应灯不亮或常亮", 40],
    ["EXIT", "安全出口指示灯故障", 45],
    ["EMERGENCY", "应急照明故障", 45],
    ["EXHAUST", "卫生间排风扇故障", 45],
    ["DRYER", "烘手机故障", 45],
    ["SOCKET", "插座松动或没电", 45],
    ["SWITCH", "开关失灵", 30],
    ["POWER", "宿舍断电或跳闸", 60],
    ["FAN", "电风扇故障", 60],
    ["WIRING", "线路破损或接触不良", 90],
    ["OTHER", "其他电气问题", 60],
  ],
  PLUMBING: [
    ["SINK", "茶水间水槽堵塞或漏水", 45],
    ["URINAL", "小便池堵塞或漏水", 45],
    ["FLUSH", "感应冲水器失灵", 45],
    ["DRAIN", "下水道或地漏堵塞", 60],
    ["PIPE", "水管漏水", 75],
    ["TOILET", "马桶堵塞或冲水异常", 60],
    ["SHOWER", "花洒或软管损坏", 30],
    ["SUPPLY", "停水或水压异常", 60],
    ["OTHER", "其他水暖问题", 60],
  ],
  HVAC: [
    ["HEATING", "空调不制热", 90],
    ["DRIP", "空调漏水", 60],
    ["NOISE", "空调异响", 60],
    ["START", "空调无法启动", 90],
    ["REMOTE", "遥控器失灵", 30],
    ["OTHER", "其他空调问题", 90],
  ],
};
export async function addRepairOptions(db: PrismaClient) {
  await db.$transaction(
    async (tx) => {
      for (const [code, name, person] of [
        ["DOOR", "门窗", "li"],
        ["FURNITURE", "家具", "li"],
        ["NETWORK", "网络", "wang"],
      ] as const) {
        await tx.repairCategory.upsert({
          where: { code },
          update: {},
          create: { code, name: name + "类" },
        });
        const { id: skillId } = await tx.skill.upsert({
          where: { code },
          update: {},
          create: { code, name: name + "维修" },
        });
        const { id: workerProfileId } = await tx.maintenanceWorkerProfile.findFirstOrThrow({
          where: { user: { email: "worker." + person + "@dormfix.local" } },
        });
        await tx.workerSkill.upsert({
          where: { workerProfileId_skillId: { workerProfileId, skillId } },
          update: {},
          create: { workerProfileId, skillId, certified: true, proficiency: 3 },
        });
      }
      const base = await tx.publicArea.findUnique({ where: { code: "DORM-A-F3-BATHROOM" } });
      if (base)
        for (const [suffix, label] of [
          ["CORRIDOR", "走廊"],
          ["PANTRY", "茶水间"],
          ["ELEVATOR", "电梯间"],
        ]) {
          const code = "DORM-A-F3-" + suffix;
          await tx.publicArea.upsert({
            where: { code },
            update: {},
            create: {
              code,
              dormitoryId: base.dormitoryId,
              floorId: base.floorId,
              name: "1栋3楼" + label,
            },
          });
        }
      await tx.repairCategory.upsert({
        where: { code: "ELEVATOR" },
        update: {},
        create: { code: "ELEVATOR", name: "电梯设备类" },
      });
      await tx.skill.upsert({
        where: { code: "ELEVATOR" },
        update: {},
        create: { code: "ELEVATOR", name: "电梯专业维保" },
      });
      for (const [trade, rows] of Object.entries(options)) {
        const category = await tx.repairCategory.findUniqueOrThrow({ where: { code: trade } });
        const skill = await tx.skill.findUniqueOrThrow({ where: { code: trade } });
        for (const [suffix, name, minutes] of rows) {
          const code = trade + "_" + suffix;
          const { id: repairTypeId } = await tx.repairType.upsert({
            where: { code },
            update: {},
            create: {
              categoryId: category.id,
              code,
              name,
              defaultPriority:
                trade === "ELEVATOR" ||
                ["WIRING", "EXIT", "EMERGENCY", "FIRE", "RAIL"].includes(suffix)
                  ? "HIGH"
                  : "MEDIUM",
            },
          });
          const skillId = skill.id;
          await tx.repairTypeSkill.upsert({
            where: { repairTypeId_skillId: { repairTypeId, skillId } },
            update: {},
            create: { repairTypeId, skillId },
          });
          await tx.repairTimeProfile.upsert({
            where: { repairTypeId },
            update: {},
            create: {
              repairTypeId,
              initialEstimateMinutes: minutes,
              currentEstimateMinutes: minutes,
            },
          });
        }
      }
    },
    { timeout: 30000 },
  );
}
