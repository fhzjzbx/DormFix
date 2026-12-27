import type { StaffSnapshot } from "../types";

export const specialists: StaffSnapshot["workers"] = [
  {
    externalStaffId: "STAFF-M-004",
    externalKey: "STAFF-M-004",
    email: "worker.chen@dormfix.local",
    displayName: "陈师傅",
    homeDormitoryCode: "DORM-A",
    maxDailyMinutes: 480,
    active: true,
    skills: [
      { code: "DOOR", name: "门窗维修", proficiency: 3, certified: true },
      { code: "FURNITURE", name: "家具维修", proficiency: 3, certified: true },
    ],
  },
  {
    externalStaffId: "STAFF-M-005",
    externalKey: "STAFF-M-005",
    email: "worker.sun@dormfix.local",
    displayName: "孙师傅",
    homeDormitoryCode: "DORM-A",
    maxDailyMinutes: 480,
    active: true,
    skills: [
      { code: "NETWORK", name: "网络维修", proficiency: 3, certified: true },
      { code: "ELECTRICAL", name: "电气维修", proficiency: 2, certified: true },
    ],
  },
  {
    externalStaffId: "STAFF-M-006",
    externalKey: "STAFF-M-006",
    email: "worker.zhou@dormfix.local",
    displayName: "周师傅",
    homeDormitoryCode: "DORM-A",
    maxDailyMinutes: 480,
    active: true,
    skills: [
      { code: "HVAC", name: "空调维修", proficiency: 3, certified: true },
      { code: "PLUMBING", name: "水暖维修", proficiency: 2, certified: true },
    ],
  },
];
export class MockStaffAdapter {
  async fetchSnapshot(): Promise<StaffSnapshot> {
    return {
      workers: [
        ...specialists,
        {
          externalKey: "STAFF-M-001",
          externalStaffId: "STAFF-M-001",
          email: "worker.li@dormfix.local",
          displayName: "李师傅",
          homeDormitoryCode: "DORM-A",
          maxDailyMinutes: 480,
          active: true,
          skills: [
            { code: "PLUMBING", name: "水暖维修", proficiency: 3, certified: true },
            { code: "ELECTRICAL", name: "电气维修", proficiency: 2, certified: true },
          ],
        },
        {
          externalKey: "STAFF-M-002",
          externalStaffId: "STAFF-M-002",
          email: "worker.wang@dormfix.local",
          displayName: "王师傅",
          homeDormitoryCode: "DORM-A",
          maxDailyMinutes: 480,
          active: true,
          skills: [
            { code: "HVAC", name: "空调维修", proficiency: 3, certified: true },
            { code: "ELECTRICAL", name: "电气维修", proficiency: 3, certified: true },
          ],
        },
        {
          externalKey: "STAFF-M-003",
          externalStaffId: "STAFF-M-003",
          email: "worker.zhao@dormfix.local",
          displayName: "赵师傅",
          homeDormitoryCode: "DORM-B",
          maxDailyMinutes: 420,
          active: true,
          skills: [{ code: "PLUMBING", name: "水暖维修", proficiency: 2, certified: true }],
        },
      ],
    };
  }
}
