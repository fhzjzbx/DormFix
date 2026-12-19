import type { HousingSnapshot } from "../types";

export class MockHousingAdapter {
  async fetchSnapshot(): Promise<HousingSnapshot> {
    return {
      dormitories: [
        {
          externalKey: "HOUSING-DORM-001",
          code: "DORM-A",
          name: "1栋",
          address: "DormFix Demo Campus",
          floors: [
            {
              externalKey: "HOUSING-DORM-001-F3",
              floorNumber: 3,
              label: "3楼",
              rooms: [
                {
                  externalKey: "HOUSING-ROOM-001-301",
                  roomNumber: "301",
                  capacity: 4,
                  active: true,
                },
                {
                  externalKey: "HOUSING-ROOM-001-302",
                  roomNumber: "302",
                  capacity: 4,
                  active: true,
                },
              ],
            },
          ],
        },
        {
          externalKey: "HOUSING-DORM-002",
          code: "DORM-B",
          name: "2栋",
          address: "DormFix Demo Campus",
          floors: [
            {
              externalKey: "HOUSING-DORM-002-F1",
              floorNumber: 1,
              label: "1楼",
              rooms: [
                {
                  externalKey: "HOUSING-ROOM-002-101",
                  roomNumber: "101",
                  capacity: 4,
                  active: true,
                },
                {
                  externalKey: "HOUSING-ROOM-002-102",
                  roomNumber: "102",
                  capacity: 4,
                  active: true,
                },
              ],
            },
          ],
        },
      ],
      occupancies: [
        {
          externalKey: "HOUSING-OCC-S20260001-20260901",
          studentExternalKey: "HOUSING-STUDENT-S20260001",
          studentNumber: "S20260001",
          email: "student1@dormfix.local",
          displayName: "张同学",
          dormitoryCode: "DORM-A",
          floorNumber: 3,
          roomNumber: "301",
          startDate: "2026-09-01",
          active: true,
        },
        {
          externalKey: "HOUSING-OCC-S20260002-20260901",
          studentExternalKey: "HOUSING-STUDENT-S20260002",
          studentNumber: "S20260002",
          email: "student.sync@dormfix.local",
          displayName: "同步测试学生",
          dormitoryCode: "DORM-B",
          floorNumber: 1,
          roomNumber: "101",
          startDate: "2026-09-01",
          active: true,
        },
      ],
    };
  }
}
