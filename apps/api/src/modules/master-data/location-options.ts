type Area = { code: string; name: string };
const light = "ELECTRICAL_LIGHT_FAILURE";
const power = [light, "ELECTRICAL_SOCKET", "ELECTRICAL_SWITCH", "ELECTRICAL_WIRING"];
const water = ["PLUMBING_FAUCET_LEAK", "PLUMBING_DRAIN", "PLUMBING_PIPE", "PLUMBING_SUPPLY"];
const doors = ["DOOR_LOCK", "DOOR_HINGE", "DOOR_GLASS", "DOOR_SCREEN"];
const catalog = {
  room: [
    ...power,
    "ELECTRICAL_FAN",
    "ELECTRICAL_POWER",
    ...doors,
    ...water,
    "PLUMBING_SHOWER",
    "PLUMBING_TOILET",
    "FURNITURE_BED",
    "FURNITURE_DESK",
    "FURNITURE_CABINET",
    "FURNITURE_LADDER",
    "NETWORK_OFFLINE",
    "NETWORK_PORT",
    "NETWORK_WIFI",
    "NETWORK_SLOW",
    "HVAC_NOT_COOLING",
    "HVAC_HEATING",
    "HVAC_DRIP",
    "HVAC_NOISE",
    "HVAC_START",
    "HVAC_REMOTE",
  ],
  bathroom: [
    "PLUMBING_TOILET",
    "PLUMBING_URINAL",
    "PLUMBING_FLUSH",
    ...water,
    "PLUMBING_SHOWER",
    "DOOR_STALL",
    "DOOR_LOCK",
    "DOOR_HINGE",
    "ELECTRICAL_EXHAUST",
    "ELECTRICAL_DRYER",
    ...power,
  ],
  corridor: [
    "ELECTRICAL_SENSOR",
    "ELECTRICAL_EXIT",
    "ELECTRICAL_EMERGENCY",
    ...power,
    "DOOR_FIRE",
    "DOOR_HINGE",
    "DOOR_GLASS",
    "FURNITURE_RAIL",
    "FURNITURE_BOARD",
    "PLUMBING_PIPE",
    "NETWORK_WIFI",
  ],
  pantry: [
    "ELECTRICAL_MICROWAVE",
    "ELECTRICAL_DISPENSER",
    "ELECTRICAL_BOILER",
    ...power,
    "FURNITURE_CHAIR",
    "FURNITURE_TABLE",
    "FURNITURE_COUNTER",
    "FURNITURE_CUPBOARD",
    "PLUMBING_SINK",
    ...water,
  ],
  elevator: [
    "ELEVATOR_STOP",
    "ELEVATOR_DOOR",
    "ELEVATOR_BUTTON",
    "ELEVATOR_DISPLAY",
    "ELEVATOR_NOISE",
    light,
    "ELECTRICAL_EMERGENCY",
    "ELECTRICAL_SWITCH",
  ],
  common: [...power, ...doors, ...water, "NETWORK_WIFI", "FURNITURE_DESK"],
};
export function locationOptions(area?: Area) {
  const key = !area
    ? "room"
    : /电梯|ELEVATOR|LIFT/i.test(area.name + area.code)
      ? "elevator"
      : /茶水|PANTRY|TEA[-_]?ROOM/i.test(area.name + area.code)
        ? "pantry"
        : /卫生间|厕所|BATHROOM|RESTROOM|TOILET/i.test(area.name + area.code)
          ? "bathroom"
          : /走廊|楼道|CORRIDOR|HALLWAY/i.test(area.name + area.code)
            ? "corridor"
            : "common";
  const codes = catalog[key];
  const trades = [...new Set(codes.map((code) => code.split("_")[0]))];
  return { trades, codes: [...codes, ...trades.map((t) => t + "_OTHER")] };
}
