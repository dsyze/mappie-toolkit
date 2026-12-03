// 共用的近现代军事装备图标（扁平剪影）。纯数据，不 import 任何包。
// 约定见同目录 README.md：64×64 框、中心约 (32,32)、fill-rule nonzero；
// 俯视图标机头/车头/舰首朝 +x（向右），按航向旋转；侧视图标同样朝右。
// 实体子路径一律顺时针，车轮等镂空用逆时针（nonzero 下成孔），新增路径请保持这一点。
// 改这里，再用 tools/icons/sync.py 同步到各项目的 src/icons/。

export type IconId =
  | "tank_ww2"
  | "tank_cold"
  | "apc"
  | "truck"
  | "jeep"
  | "artillery_towed"
  | "sp_gun"
  | "mrl"
  | "aa_gun"
  | "sam_launcher"
  | "manpads"
  | "bicycle_porter"
  | "pack_animal"
  | "train"
  | "mrl_side"
  | "tank_mbt_west"
  | "tel_ballistic"
  | "sam_patriot"
  | "atgm"
  | "tank_ww1"
  | "mortar"
  | "wheelbarrow"
  | "fighter_prop"
  | "fighter_jet"
  | "bomber_ww2"
  | "bomber_jet"
  | "transport_ww2"
  | "transport_jet"
  | "helo_utility"
  | "helo_attack"
  | "paratrooper"
  | "stealth_attack"
  | "cruise_missile"
  | "ballistic_missile"
  | "missile_antiship"
  | "biplane"
  | "zeppelin"
  | "zeppelin_side"
  | "harrier"
  | "bomber_delta"
  | "carrier"
  | "battleship"
  | "cruiser"
  | "destroyer"
  | "submarine"
  | "landing_craft"
  | "lst"
  | "patrol_boat"
  | "frigate"
  | "merchant_ship"
  | "liner"
  | "junk"
  | "assault_boat"
  | "carrier_side"
  | "battleship_side"
  | "cruiser_side"
  | "destroyer_side"
  | "submarine_side"
  | "landing_craft_side"
  | "lst_side"
  | "patrol_boat_side"
  | "frigate_side"
  | "merchant_ship_side"
  | "liner_side"
  | "drone_fpv"
  | "drone_loitering"
  | "drone_male"
  | "mrl_wheeled"
  | "usv"
  | "ship_of_the_line"
  | "ship_of_the_line_side"
  | "transport_sail"
  | "transport_sail_side"
  | "boat_small"
  | "paddle_steamer"
  | "paddle_steamer_side"
  | "ironclad_monitor"
  | "ironclad_monitor_side"
  | "ironclad_casemate"
  | "ironclad_casemate_side"
  | "locomotive_19c"
  | "steam_sloop"
  | "steam_sloop_side"
  | "river_gunboat";

export type MilIcon = {
  id: IconId;
  name: string;
  nameEn: string;
  view: "top" | "side";
  era: "c18" | "c19" | "ww1" | "ww2" | "cold" | "any";
  // 主剪影：阵营色填充 + 深色描边
  d: string;
  // 第二层：画在主剪影之上，用更浅的同色（叠 rgba(255,255,255,0.25)）表示炮塔、座舱、上层建筑等
  detail?: string;
  // 直升机旋翼半径，圆心 (32,32)，组件画半透明圆盘
  rotor?: number;
};

export const MIL_ICONS: Record<IconId, MilIcon> = {
  // —— 陆地
  tank_ww2: {
    id: "tank_ww2",
    name: "坦克（二战）",
    nameEn: "Tank (WWII)",
    view: "top",
    era: "ww2",
    d: "M11 20 L45 20 L48 23 L48 41 L45 44 L11 44 Z M36 30.5 L57 30.5 L57 33.5 L36 33.5 Z",
    detail: "M19 26 L33 25 L38 28 L38 36 L33 39 L19 38 L17 35 L17 29 Z",
  },
  tank_cold: {
    id: "tank_cold",
    name: "坦克（冷战）",
    nameEn: "Tank (Cold War)",
    view: "top",
    era: "cold",
    d: "M9 19 L47 19 L51 23 L51 41 L47 45 L9 45 Z M38 30.5 L63 30.5 L63 33.5 L38 33.5 Z M49.4 32 A2.6 2.4 0 1 1 54.6 32 A2.6 2.4 0 1 1 49.4 32 Z",
    detail: "M17 32 A11 9.5 0 1 1 39 32 A11 9.5 0 1 1 17 32 Z M22.8 28.5 A2.2 2.2 0 1 1 27.2 28.5 A2.2 2.2 0 1 1 22.8 28.5 Z",
  },
  apc: {
    id: "apc",
    name: "装甲车",
    nameEn: "Armoured personnel carrier",
    view: "top",
    era: "any",
    d: "M54 35.5 L46 42 L12 42 L10 40.5 L10 23.5 L12 22 L46 22 L54 28.5 Z M13.5 20 L18.5 20 L18.5 23 L13.5 23 Z M13.5 41 L18.5 41 L18.5 44 L13.5 44 Z M21.5 20 L26.5 20 L26.5 23 L21.5 23 Z M21.5 41 L26.5 41 L26.5 44 L21.5 44 Z M33.5 20 L38.5 20 L38.5 23 L33.5 23 Z M33.5 41 L38.5 41 L38.5 44 L33.5 44 Z M41.5 20 L46.5 20 L46.5 23 L41.5 23 Z M41.5 41 L46.5 41 L46.5 44 L41.5 44 Z",
    detail: "M33.6 32 A3.4 3.4 0 1 1 40.4 32 A3.4 3.4 0 1 1 33.6 32 Z M14 26 L27 26 L27 38 L14 38 Z",
  },
  truck: {
    id: "truck",
    name: "卡车",
    nameEn: "Truck",
    view: "top",
    era: "any",
    d: "M9 21 L39 21 L39 43 L9 43 Z M37 29 L43 29 L43 35 L37 35 Z M41 23.5 L49 23.5 L49 40.5 L41 40.5 Z M48 25 L54 26.5 L54 37.5 L48 39 Z",
    detail: "M11 23 L37 23 L37 41 L11 41 Z M45.5 25.5 L47.5 25.5 L47.5 38.5 L45.5 38.5 Z",
  },
  jeep: {
    id: "jeep",
    name: "吉普车",
    nameEn: "Jeep",
    view: "top",
    era: "any",
    d: "M14.5 23.2 L50.8 23.2 L50.8 40.8 L14.5 40.8 Z M9.5 27 L15.8 27 L15.8 37 L9.5 37 Z M50.1 20.1 L51.1 20.4 L51.7 21.1 L52 22 L52 24.5 L51.7 25.4 L51.1 26.1 L50.1 26.4 L43.9 26.4 L42.9 26.1 L42.3 25.4 L42 24.5 L42 22 L42.3 21.1 L42.9 20.4 L43.9 20.1 Z M50.1 37.6 L51.1 37.9 L51.7 38.6 L52 39.5 L52 42 L51.7 42.9 L51.1 43.6 L50.1 43.9 L43.9 43.9 L42.9 43.6 L42.3 42.9 L42 42 L42 39.5 L42.3 38.6 L42.9 37.9 L43.9 37.6 Z M22.6 20.1 L23.6 20.4 L24.2 21.1 L24.5 22 L24.5 24.5 L24.2 25.4 L23.6 26.1 L22.6 26.4 L16.4 26.4 L15.4 26.1 L14.8 25.4 L14.5 24.5 L14.5 22 L14.8 21.1 L15.4 20.4 L16.4 20.1 Z M22.6 37.6 L23.6 37.9 L24.2 38.6 L24.5 39.5 L24.5 42 L24.2 42.9 L23.6 43.6 L22.6 43.9 L16.4 43.9 L15.4 43.6 L14.8 42.9 L14.5 42 L14.5 39.5 L14.8 38.6 L15.4 37.9 L16.4 37.6 Z",
    detail: "M37 23.9 L39.5 23.9 L39.5 40.1 L37 40.1 Z M25.8 25.8 L33.2 25.8 L33.2 30.8 L25.8 30.8 Z M25.8 33.2 L33.2 33.2 L33.2 38.2 L25.8 38.2 Z",
  },
  artillery_towed: {
    id: "artillery_towed",
    name: "牵引火炮",
    nameEn: "Towed artillery",
    view: "top",
    era: "any",
    d: "M30 30.7 L58 30.7 L58 33.3 L30 33.3 Z M56 29.6 L61 29.6 L61 34.4 L56 34.4 Z M28 18 L32 18 L32 46 L28 46 Z M23 15 L31 15 L31 19 L23 19 Z M23 45 L31 45 L31 49 L23 49 Z M22 28.5 L37 28.5 L37 35.5 L22 35.5 Z M26.3 30.9 L5.3 20.4 L6.7 17.6 L27.7 28.1 Z M27.7 35.9 L6.7 46.4 L5.3 43.6 L26.3 33.1 Z",
  },
  sp_gun: {
    id: "sp_gun",
    name: "自行火炮",
    nameEn: "Self-propelled gun",
    view: "top",
    era: "any",
    d: "M9 19 L46 19 L51 24 L51 40 L46 45 L9 45 Z M39 30.6 L60 30.6 L60 33.4 L39 33.4 Z M58 29.4 L63 29.4 L63 34.6 L58 34.6 Z",
    detail: "M12 22.5 L36 22.5 L40 26 L40 38 L36 41.5 L12 41.5 Z",
  },
  mrl: {
    id: "mrl",
    name: "多管火箭炮",
    nameEn: "Multiple rocket launcher",
    view: "top",
    era: "any",
    d: "M8 21 L41 21 L41 43 L8 43 Z M39 29 L44 29 L44 35 L39 35 Z M42 23.5 L50 23.5 L50 40.5 L42 40.5 Z M49 25 L55 26.5 L55 37.5 L49 39 Z",
    detail: "M9.5 22.5 L39.5 22.5 L39.5 25.5 L9.5 25.5 Z M9.5 26.5 L39.5 26.5 L39.5 29.5 L9.5 29.5 Z M9.5 30.5 L39.5 30.5 L39.5 33.5 L9.5 33.5 Z M9.5 34.5 L39.5 34.5 L39.5 37.5 L9.5 37.5 Z M9.5 38.5 L39.5 38.5 L39.5 41.5 L9.5 41.5 Z M46.5 25.5 L48.5 25.5 L48.5 38.5 L46.5 38.5 Z",
  },
  aa_gun: {
    id: "aa_gun",
    name: "高射炮",
    nameEn: "Anti-aircraft gun",
    view: "top",
    era: "any",
    d: "M14.6 11.4 L52.6 49.4 L49.4 52.6 L11.4 14.6 Z M11.4 49.4 L49.4 11.4 L52.6 14.6 L14.6 52.6 Z M22.5 32 A9.5 9.5 0 1 1 41.5 32 A9.5 9.5 0 1 1 22.5 32 Z M36 27.2 L58 27.2 L58 30.2 L36 30.2 Z M36 33.8 L58 33.8 L58 36.8 L36 36.8 Z M10 10 L16 10 L16 16 L10 16 Z M48 48 L54 48 L54 54 L48 54 Z M10 48 L16 48 L16 54 L10 54 Z M48 10 L54 10 L54 16 L48 16 Z",
    detail: "M23.5 32 A5.5 5.5 0 1 1 34.5 32 A5.5 5.5 0 1 1 23.5 32 Z",
  },
  sam_launcher: {
    id: "sam_launcher",
    name: "防空导弹发射车",
    nameEn: "SAM launcher",
    view: "top",
    era: "cold",
    d: "M9 20 L45 20 L49 24 L49 40 L45 44 L9 44 Z M52 23.2 L55 23.2 L60 25 L55 26.8 L52 26.8 Z M48 23.2 L53 23.2 L53 26.8 L48 26.8 Z M52 30.2 L55 30.2 L60 32 L55 33.8 L52 33.8 Z M48 30.2 L53 30.2 L53 33.8 L48 33.8 Z M52 37.2 L55 37.2 L60 39 L55 40.8 L52 40.8 Z M48 37.2 L53 37.2 L53 40.8 L48 40.8 Z",
    detail: "M14 23.2 L55 23.2 L60 25 L55 26.8 L14 26.8 Z M14 21.2 L18 23.2 L18 26.8 L14 28.8 Z M14 30.2 L55 30.2 L60 32 L55 33.8 L14 33.8 Z M14 28.2 L18 30.2 L18 33.8 L14 35.8 Z M14 37.2 L55 37.2 L60 39 L55 40.8 L14 40.8 Z M14 35.2 L18 37.2 L18 40.8 L14 42.8 Z",
  },
  manpads: {
    id: "manpads",
    name: "单兵防空导弹",
    nameEn: "MANPADS",
    view: "side",
    era: "cold",
    d: "M19.8 17 A4.2 4.2 0 1 1 28.2 17 A4.2 4.2 0 1 1 19.8 17 Z M19 22 L28 22 L30 38 L18 40 Z M21.4 35.3 L34.4 37.3 L33.6 42.7 L20.6 40.7 Z M36.2 39 L36.2 53 L31.8 53 L31.8 39 Z M32 51.3 L40 51.3 L40 54.7 L32 54.7 Z M23.3 40 L17.3 53 L12.7 51 L18.7 38 Z M16 54 L6 54 L6 50 L16 50 Z M25.6 23.2 L35.6 21.2 L36.4 24.8 L26.4 26.8 Z M6.8 28.5 L56.8 4.5 L59.2 9.5 L9.2 33.5 Z M34 20 L38 20 L38 27 L34 27 Z",
    detail: "M7.5 30 L57.5 6 L58.5 8 L8.5 32 Z",
  },
  bicycle_porter: {
    id: "bicycle_porter",
    name: "运输自行车",
    nameEn: "Bicycle porter",
    view: "side",
    era: "cold",
    d: "M38 47 A8 8 0 1 1 54 47 A8 8 0 1 1 38 47 Z M40.2 47 A5.8 5.8 0 1 0 51.8 47 A5.8 5.8 0 1 0 40.2 47 Z M10 47 A8 8 0 1 1 26 47 A8 8 0 1 1 10 47 Z M12.2 47 A5.8 5.8 0 1 0 23.8 47 A5.8 5.8 0 1 0 12.2 47 Z M39 22 L40.5 22.4 L41.6 23.5 L42 25 L42 39 L41.6 40.5 L40.5 41.6 L39 42 L16 42 L14.5 41.6 L13.4 40.5 L13 39 L13 25 L13.4 23.5 L14.5 22.4 L16 22 Z M44.8 47.1 L42.8 30.1 L45.2 29.9 L47.2 46.9 Z M42.2 29.2 L47.2 24.2 L48.8 25.8 L43.8 30.8 Z M18 45.9 L30 45.9 L30 48.1 L18 48.1 Z M2.6 15 A3.4 3.4 0 1 1 9.4 15 A3.4 3.4 0 1 1 2.6 15 Z M0 14 L6 8.5 L12 14 Z M3 19 L9.5 19 L10.5 34 L3 34 Z M6.8 33.3 L3.8 52.3 L0.2 51.7 L3.2 32.7 Z M10.8 32.7 L13.8 51.7 L10.2 52.3 L7.2 33.3 Z M9 21.2 L15 28.2 L13 29.8 L7 22.8 Z",
    detail: "M25 24 L26 24.3 L26.7 25 L27 26 L27 38 L26.7 39 L26 39.7 L25 40 L17 40 L16 39.7 L15.3 39 L15 38 L15 26 L15.3 25 L16 24.3 L17 24 Z M38 24 L39 24.3 L39.7 25 L40 26 L40 38 L39.7 39 L39 39.7 L38 40 L30.5 40 L29.5 39.7 L28.8 39 L28.5 38 L28.5 26 L28.8 25 L29.5 24.3 L30.5 24 Z",
  },
  pack_animal: {
    id: "pack_animal",
    name: "驮畜",
    nameEn: "Pack animal",
    view: "side",
    era: "any",
    d: "M15 35 A15 8 0 1 1 45 35 A15 8 0 1 1 15 35 Z M39 31 L46 18 L52 21 L48 35 Z M45 19 L51 17 L59 25 L59 29 L55 30 L48 24 Z M46 19 L45 11 L49 17 Z M48.5 17.5 L50.5 11 L51.5 18.5 Z M21.8 38.1 L20.8 55.1 L17.2 54.9 L18.2 37.9 Z M26.8 38.9 L27.8 54.9 L24.2 55.1 L23.2 39.1 Z M38.8 39.1 L37.8 55.1 L34.2 54.9 L35.2 38.9 Z M43.8 36.9 L44.8 54.9 L41.2 55.1 L40.2 37.1 Z M17.1 32.4 L12.1 45.4 L9.9 44.6 L14.9 31.6 Z M36.5 20 L37.8 20.3 L38.7 21.2 L39 22.5 L39 34.5 L38.7 35.8 L37.8 36.7 L36.5 37 L21.5 37 L20.2 36.7 L19.3 35.8 L19 34.5 L19 22.5 L19.3 21.2 L20.2 20.3 L21.5 20 Z",
    detail: "M35 22 L36 22.3 L36.7 23 L37 24 L37 33 L36.7 34 L36 34.7 L35 35 L23 35 L22 34.7 L21.3 34 L21 33 L21 24 L21.3 23 L22 22.3 L23 22 Z",
  },
  train: {
    id: "train",
    name: "火车",
    nameEn: "Train",
    view: "side",
    era: "any",
    d: "M34 24 L60 24 L60 36 L34 36 Z M26 17 L36 17 L36 40 L26 40 Z M25 15 L37 15 L37 18 L25 18 Z M52 16 L56 16 L56 25 L52 25 Z M51 15 L57 15 L57 17.5 L51 17.5 Z M44 20 L48 20 L48 25 L44 25 Z M26 36 L61 36 L61 42 L26 42 Z M58 40 L63 40 L63 41 L60 45 L58 45 Z M28.2 45 A3.8 3.8 0 1 1 35.8 45 A3.8 3.8 0 1 1 28.2 45 Z M36.8 45 A4.2 4.2 0 1 1 45.2 45 A4.2 4.2 0 1 1 36.8 45 Z M45.8 45 A4.2 4.2 0 1 1 54.2 45 A4.2 4.2 0 1 1 45.8 45 Z M54.7 46 A2.8 2.8 0 1 1 60.3 46 A2.8 2.8 0 1 1 54.7 46 Z M3 22 L24 22 L24 42 L3 42 Z M2 20.5 L25 20.5 L25 23 L2 23 Z M5.3 45 A3.2 3.2 0 1 1 11.7 45 A3.2 3.2 0 1 1 5.3 45 Z M15.3 45 A3.2 3.2 0 1 1 21.7 45 A3.2 3.2 0 1 1 15.3 45 Z M23 38 L27 38 L27 40.5 L23 40.5 Z",
    detail: "M28 19.5 L33.5 19.5 L33.5 25 L28 25 Z M10 25 L17 25 L17 39 L10 39 Z",
  },
  mrl_side: {
    id: "mrl_side",
    name: "多管火箭炮（侧视）",
    nameEn: "Multiple rocket launcher (side)",
    view: "side",
    era: "any",
    d: "M44 26 L51 26 L55 32 L57 33 L57 40 L44 40 Z M8 36 L46 36 L46 41 L8 41 Z M7.6 30.5 L42.5 21.8 L44.4 29.5 L9.5 38.2 Z M22 32 L30 32 L30 37 L22 37 Z M9 43 A4 4 0 1 1 17 43 A4 4 0 1 1 9 43 Z M18 43 A4 4 0 1 1 26 43 A4 4 0 1 1 18 43 Z M45.8 43 A4.2 4.2 0 1 1 54.2 43 A4.2 4.2 0 1 1 45.8 43 Z",
    detail: "M8.7 31 L41.7 22.8 L42.1 24.2 L9.1 32.5 Z M9.3 33.4 L42.3 25.2 L42.7 26.7 L9.7 34.9 Z M9.9 35.9 L42.9 27.6 L43.3 29.1 L10.3 37.3 Z M46 27.5 L50 27.5 L53.5 32.5 L46 32.5 Z",
  },
  // （陆地，2026-10-19 新增）
  tank_mbt_west: {
    id: "tank_mbt_west",
    name: "主战坦克（西方）",
    nameEn: "Main battle tank (Western)",
    view: "top",
    era: "cold",
    d: "M8 20 L48 20 L52 24 L52 40 L48 44 L8 44 Z M40 30.9 L63 30.9 L63 33.1 L40 33.1 Z",
    detail: "M18 25.5 L36 26 L42 29 L42 35 L36 38 L18 38.5 L15 35.5 L15 28.5 Z M8.5 21 L50 21 L50 23.5 L8.5 23.5 Z M8.5 40.5 L50 40.5 L50 43 L8.5 43 Z",
  },
  tel_ballistic: {
    id: "tel_ballistic",
    name: "弹道导弹发射车",
    nameEn: "Ballistic missile TEL",
    view: "top",
    era: "cold",
    d: "M6 23 L50 23 L50 41 L6 41 Z M49 22 L57 22 L59 25 L59 39 L57 42 L49 42 Z",
    detail: "M9 29.5 L43 29.5 L50 32 L43 34.5 L9 34.5 Z M52 24.5 L55 24.5 L55 39.5 L52 39.5 Z",
  },
  sam_patriot: {
    id: "sam_patriot",
    name: "爱国者防空导弹",
    nameEn: "Patriot SAM launcher",
    view: "top",
    era: "cold",
    d: "M6 21 L42 21 L42 43 L6 43 Z M40 31 L46 31 L46 33 L40 33 Z M45 24 L52 24 L55 27 L55 37 L52 40 L45 40 Z",
    detail: "M8.5 23 L39 23 L39 31 L8.5 31 Z M8.5 33 L39 33 L39 41 L8.5 41 Z M48 26 L50 26 L50 38 L48 38 Z",
  },
  atgm: {
    id: "atgm",
    name: "反坦克导弹",
    nameEn: "Anti-tank guided missile",
    view: "side",
    era: "cold",
    d: "M14 23.5 L50 23.5 L54 26 L50 28.5 L14 28.5 Z M24 17.5 L33 17.5 L33 23.5 L24 23.5 Z M29 28.5 L32.5 28.5 L24.5 52 L21 51 Z M31 28.5 L34.5 28.5 L44 51 L40.5 52 Z M4.4 21 A3.6 3.6 0 1 1 11.6 21 A3.6 3.6 0 1 1 4.4 21 Z M4 25.5 L12 25.5 L13.5 39 L3.5 39 Z M3.5 38 L15 38 L15 42.5 L9.5 42.5 L9.5 52 L5 52 L3.5 43 Z M10 26.5 L24 24.5 L24.5 27.5 L11 30 Z",
    detail: "M25.5 19 L31.5 19 L31.5 22.5 L25.5 22.5 Z M46 24.5 L50 24.5 L52.5 26 L50 27.5 L46 27.5 Z",
  },
  tank_ww1: {
    id: "tank_ww1",
    name: "坦克（一战）",
    nameEn: "Tank (WWI)",
    view: "side",
    era: "ww1",
    d: "M3 38 L11 22 L50 22 L62 36 L56 46 L10 46 Z M12.5 41.5 L53 41.5 L56.5 36 L48 26.5 L14 26.5 L8.5 37.5 Z M22 28 L40 28 L40 44 L22 44 Z M39 33 L51 33 L51 35.5 L39 35.5 Z M27 17 L36 17 L36 22.5 L27 22.5 Z",
    detail: "M24 30 L38 30 L38 42 L24 42 Z",
  },
  mortar: {
    id: "mortar",
    name: "迫击炮",
    nameEn: "Mortar",
    view: "side",
    era: "any",
    d: "M18.3 45 L38.3 11 L41.7 13 L21.7 47 Z M10 46 L32 46 L32 50 L10 50 Z M32 26 L35 25 L46 49 L43 50 Z M32.5 27 L35 27 L39 50 L36 50 Z M36.6 9.2 L42.6 12.7 L41.6 14.4 L35.6 10.9 Z",
  },
  wheelbarrow: {
    id: "wheelbarrow",
    name: "独轮车",
    nameEn: "Wheelbarrow (Chinese)",
    view: "side",
    era: "any",
    d: "M29 45 A9 9 0 1 1 47 45 A9 9 0 1 1 29 45 Z M31.5 45 A6.5 6.5 0 1 0 44.5 45 A6.5 6.5 0 1 0 31.5 45 Z M18 29 L52 29 L52 36 L18 36 Z M22 18 L34 18 L35.5 29 L20.5 29 Z M36 18 L48 18 L49.5 29 L34.5 29 Z M19 31 L19.8 33.4 L7 38 L6.2 35.6 Z M36.8 35 L39.2 35 L39.2 45 L36.8 45 Z M2.1 15.5 A3.4 3.4 0 1 1 8.9 15.5 A3.4 3.4 0 1 1 2.1 15.5 Z M2 20 L8.5 20 L9.5 35 L1.5 35 Z M2.5 34 L5.5 34 L4 52 L1 52 Z M5.5 34 L8.5 34 L11.5 51 L8.5 52 Z M7.5 22 L13 35 L10.8 36 L5.3 23 Z",
    detail: "M23.5 19.5 L32.5 19.5 L33.6 27.5 L22.4 27.5 Z M37.5 19.5 L46.5 19.5 L47.6 27.5 L36.4 27.5 Z",
  },
  // —— 空中
  fighter_prop: {
    id: "fighter_prop",
    name: "螺旋桨战斗机",
    nameEn: "Piston fighter",
    view: "top",
    era: "ww2",
    d: "M58 34.4 L54 35.6 L36 35.8 L16 34.2 L7 33.6 L7 30.4 L16 29.8 L36 28.2 L54 28.4 L58 29.6 L60 32 Z M39.5 58 L38 59.5 L35 59.5 L33.5 58 L30 32 L33.5 6 L35 4.5 L38 4.5 L39.5 6 L44 32 Z M12.5 42 L11 42.5 L9 42 L8 32 L9 22 L11 21.5 L12.5 22 L15 32 Z M60 24 L62 24 L62 40 L60 40 Z",
    detail: "M36.5 32 A4.5 2 0 1 1 45.5 32 A4.5 2 0 1 1 36.5 32 Z",
  },
  fighter_jet: {
    id: "fighter_jet",
    name: "喷气战斗机",
    nameEn: "Jet fighter",
    view: "top",
    era: "cold",
    d: "M61 34.2 L57 35 L50 35.8 L20 35.6 L8 34.8 L5.5 34.8 L5.5 29.2 L8 29.2 L20 28.4 L50 28.2 L57 29 L61 29.8 Z M24 58 L18.5 58.5 L30 32 L18.5 5.5 L24 6 L43 32 Z M8.5 42.5 L4.5 43 L8 32 L4.5 21 L8.5 21.5 L17 32 Z",
    detail: "M44.8 32 A4.2 2 0 1 1 53.2 32 A4.2 2 0 1 1 44.8 32 Z",
  },
  bomber_ww2: {
    id: "bomber_ww2",
    name: "轰炸机（二战）",
    nameEn: "Heavy bomber (WWII)",
    view: "top",
    era: "ww2",
    d: "M59 35 L54 36 L30 36 L12 34.5 L5 33.5 L5 30.5 L12 29.5 L30 28 L54 28 L59 29 L61 32 Z M39 60 L37.5 61.5 L34 61.5 L33 60 L30 32 L33 4 L34 2.5 L37.5 2.5 L39 4 L44 32 Z M12 44 L10 44.5 L7 44 L6 32 L7 20 L10 19.5 L12 20 L16 32 Z M41.5 23 A5 2 0 1 1 51.5 23 A5 2 0 1 1 41.5 23 Z M41.5 41 A5 2 0 1 1 51.5 41 A5 2 0 1 1 41.5 41 Z M39.5 14 A4.5 1.9 0 1 1 48.5 14 A4.5 1.9 0 1 1 39.5 14 Z M39.5 50 A4.5 1.9 0 1 1 48.5 50 A4.5 1.9 0 1 1 39.5 50 Z",
    detail: "M53 32 A3 2 0 1 1 59 32 A3 2 0 1 1 53 32 Z",
  },
  bomber_jet: {
    id: "bomber_jet",
    name: "喷气轰炸机",
    nameEn: "Jet bomber",
    view: "top",
    era: "cold",
    d: "M59 34.6 L54 35.4 L10 35 L4 34 L4 30 L10 29 L54 28.6 L59 29.4 L62 32 Z M25 61 L21.5 61.5 L29 32 L21.5 2.5 L25 3 L46 32 Z M6 43 L3.5 43 L5 32 L3.5 21 L6 21 L14 32 Z M36.5 23 A5.5 2.6 0 1 1 47.5 23 A5.5 2.6 0 1 1 36.5 23 Z M36.5 41 A5.5 2.6 0 1 1 47.5 41 A5.5 2.6 0 1 1 36.5 41 Z M29.5 13 A5.5 2.6 0 1 1 40.5 13 A5.5 2.6 0 1 1 29.5 13 Z M29.5 51 A5.5 2.6 0 1 1 40.5 51 A5.5 2.6 0 1 1 29.5 51 Z",
    detail: "M54.4 32 A2.6 1.8 0 1 1 59.6 32 A2.6 1.8 0 1 1 54.4 32 Z",
  },
  transport_ww2: {
    id: "transport_ww2",
    name: "运输机（二战）",
    nameEn: "Transport (WWII)",
    view: "top",
    era: "ww2",
    d: "M58.5 35 L55 36.4 L36 36.6 L16 34.6 L8 33.8 L8 30.2 L16 29.4 L36 27.4 L55 27.6 L58.5 29 L60 32 Z M38 58 L36.5 59.5 L34.5 59.5 L33.5 58 L32 32 L33.5 6 L34.5 4.5 L36.5 4.5 L38 6 L44 32 Z M13 43 L11 43.5 L9 43 L8.5 32 L9 21 L11 20.5 L13 21 L17 32 Z M38.5 22.5 A6.5 2.7 0 1 1 51.5 22.5 A6.5 2.7 0 1 1 38.5 22.5 Z M38.5 41.5 A6.5 2.7 0 1 1 51.5 41.5 A6.5 2.7 0 1 1 38.5 41.5 Z",
    detail: "M53.3 32 A2.2 2.8 0 1 1 57.7 32 A2.2 2.8 0 1 1 53.3 32 Z",
  },
  transport_jet: {
    id: "transport_jet",
    name: "运输机（冷战）",
    nameEn: "Transport (Cold War)",
    view: "top",
    era: "cold",
    d: "M59.5 35.4 L56 37.2 L22 37.2 L12 35.4 L6 34.6 L6 29.4 L12 28.6 L22 26.8 L56 26.8 L59.5 28.6 L61 32 Z M41 59 L40 60 L36 60 L35.5 59 L34 32 L35.5 5 L36 4 L40 4 L41 5 L43 32 Z M12 44 L10.5 44.5 L7 44 L6 32 L7 20 L10.5 19.5 L12 20 L15 32 Z M41.5 23.5 A5 1.9 0 1 1 51.5 23.5 A5 1.9 0 1 1 41.5 23.5 Z M41.5 40.5 A5 1.9 0 1 1 51.5 40.5 A5 1.9 0 1 1 41.5 40.5 Z M40.4 15 A4.6 1.8 0 1 1 49.6 15 A4.6 1.8 0 1 1 40.4 15 Z M40.4 49 A4.6 1.8 0 1 1 49.6 49 A4.6 1.8 0 1 1 40.4 49 Z",
    detail: "M54.8 32 A2.2 3.2 0 1 1 59.2 32 A2.2 3.2 0 1 1 54.8 32 Z",
  },
  helo_utility: {
    id: "helo_utility",
    name: "通用直升机",
    nameEn: "Utility helicopter",
    view: "top",
    era: "cold",
    d: "M47.3 35.5 L43.8 38.1 L27.3 38.1 L22.6 36.2 L20.2 34.4 L20.2 29.6 L22.6 27.8 L27.3 25.9 L43.8 25.9 L47.3 28.5 L48.5 32 Z M21.4 33.9 L2.5 33.2 L0.1 33.2 L0.1 30.8 L2.5 30.8 L21.4 30.1 Z M9.6 26.1 L12.5 26.1 L12.5 37.9 L9.6 37.9 Z M-1 33.2 L4.9 33.2 L4.9 35.3 L-1 35.3 Z M22.6 22 L47.3 22 L47.3 24.1 L22.6 24.1 Z M22.6 39.9 L47.3 39.9 L47.3 42 L22.6 42 Z M28.5 22 L30.3 22 L30.3 42 L28.5 42 Z M40.3 22 L42.1 22 L42.1 42 L40.3 42 Z",
    detail: "M41.8 32 A2.6 4.2 0 1 1 47 32 A2.6 4.2 0 1 1 41.8 32 Z M32.5 31 L52.5 42.5 L51.4 44.5 L31.4 33 Z M31.4 33 L11.5 21.5 L12.6 19.5 L32.6 31 Z M30 32 A2 2 0 1 1 34 32 A2 2 0 1 1 30 32 Z",
    rotor: 24,
  },
  helo_attack: {
    id: "helo_attack",
    name: "武装直升机",
    nameEn: "Attack helicopter",
    view: "top",
    era: "cold",
    d: "M53.8 34.8 L49.2 36.1 L42.4 37.1 L25.1 37.8 L18.2 35.9 L15.9 34.5 L15.9 29.5 L18.2 28.1 L25.1 26.2 L42.4 26.9 L49.2 27.9 L53.8 29.2 L56.1 32 Z M17.1 34.3 L1 33.4 L-1.3 33.4 L-1.3 30.6 L1 30.6 L17.1 29.7 Z M5.6 25.1 L9 25.1 L9 38.9 L5.6 38.9 Z M-2.5 33.1 L3.3 33.1 L3.3 35.2 L-2.5 35.2 Z M34.3 48.1 L29.1 48.1 L28 32 L29.1 15.9 L34.3 15.9 L36.6 32 Z M29 20.5 A4.1 1.7 0 1 1 37.3 20.5 A4.1 1.7 0 1 1 29 20.5 Z M29 43.5 A4.1 1.7 0 1 1 37.3 43.5 A4.1 1.7 0 1 1 29 43.5 Z",
    detail: "M47.9 32 A2.5 2.3 0 1 1 52.9 32 A2.5 2.3 0 1 1 47.9 32 Z M41.7 32 A3 3.2 0 1 1 47.6 32 A3 3.2 0 1 1 41.7 32 Z M32.3 31.1 L56.1 38.9 L55.5 40.6 L31.7 32.9 Z M32.9 32 L32.9 57 L31.1 57 L31.1 32 Z M32.3 32.9 L8.5 40.6 L7.9 38.9 L31.7 31.1 Z M31.3 32.5 L16.6 12.3 L18 11.2 L32.7 31.5 Z M31.3 31.5 L46 11.2 L47.4 12.3 L32.7 32.5 Z M30 32 A2 2 0 1 1 34 32 A2 2 0 1 1 30 32 Z",
    rotor: 26,
  },
  paratrooper: {
    id: "paratrooper",
    name: "伞兵",
    nameEn: "Paratrooper",
    view: "side",
    era: "any",
    d: "M12 23 L12.7 19.4 L14.7 16 L17.9 13.1 L22 10.9 L26.8 9.5 L32 9 L37.2 9.5 L42 10.9 L46.1 13.1 L49.3 16 L51.3 19.4 L52 23 L48 25 L42 23.5 L37 25 L32 23.5 L27 25 L22 23.5 L16 25 Z M13.5 22.6 L32.5 45.6 L31.5 46.4 L12.5 23.4 Z M23.6 23.7 L32.6 45.7 L31.4 46.3 L22.4 24.3 Z M41.6 24.3 L32.6 46.3 L31.4 45.7 L40.4 23.7 Z M51.5 23.4 L32.5 46.4 L31.5 45.6 L50.5 22.6 Z M29.2 48.5 A2.8 2.8 0 1 1 34.8 48.5 A2.8 2.8 0 1 1 29.2 48.5 Z M34.2 51 L34.2 57 L29.8 57 L29.8 51 Z M32.2 56.8 L30.7 62.3 L28.3 61.7 L29.8 56.2 Z M34.2 56.2 L35.7 61.7 L33.3 62.3 L31.8 56.8 Z M29.7 52.2 L28.2 46.2 L29.8 45.8 L31.3 51.8 Z M32.7 51.8 L34.2 45.8 L35.8 46.2 L34.3 52.2 Z",
    detail: "M26 10.2 L32 9 L32 23.5 L27 25 Z M38 10.2 L44.5 13 L48 25 L42 23.5 Z",
  },
  // （空中，2026-10-19 新增）
  stealth_attack: {
    id: "stealth_attack",
    name: "隐身攻击机",
    nameEn: "Stealth attack aircraft",
    view: "top",
    era: "cold",
    d: "M14 32 L8 24 L20 18 L12 6 L16 5.5 L61 32 L16 58.5 L12 58 L20 46 L8 40 Z",
    detail: "M44 30.4 L53 32 L44 33.6 Z M12 27 L20 23 L19 25.5 Z M12 37 L19 38.5 L20 41 Z",
  },
  cruise_missile: {
    id: "cruise_missile",
    name: "巡航导弹",
    nameEn: "Cruise missile",
    view: "top",
    era: "cold",
    d: "M7 30 L54 30 L61 32 L54 34 L7 34 Z M30 19 L33 19 L33 30 L30 30 Z M30 34 L33 34 L33 45 L30 45 Z M6 24 L10 24 L12 30 L8 30 Z M8 34 L12 34 L10 40 L6 40 Z",
    detail: "M46 30.8 L52 30.8 L52 33.2 L46 33.2 Z",
  },
  ballistic_missile: {
    id: "ballistic_missile",
    name: "弹道导弹",
    nameEn: "Ballistic missile",
    view: "top",
    era: "cold",
    d: "M6 28.5 L46 28.5 L61 32 L46 35.5 L6 35.5 Z M4 21 L8 21 L16 28.5 L6 28.5 Z M6 35.5 L16 35.5 L8 43 L4 43 Z",
    detail: "M40 28.5 L43 28.5 L43 35.5 L40 35.5 Z",
  },
  missile_antiship: {
    id: "missile_antiship",
    name: "反舰导弹",
    nameEn: "Anti-ship missile",
    view: "top",
    era: "cold",
    d: "M8 30.2 L52 30.2 L56 30.8 L60 32 L56 33.2 L52 33.8 L8 33.8 Z M29 21 L37 30.2 L26 30.2 Z M37 33.8 L29 43 L26 33.8 Z M9 25 L13 30.2 L7 30.2 Z M13 33.8 L9 39 L7 33.8 Z",
    detail: "M50 31 L55 31 L55 33 L50 33 Z",
  },
  biplane: {
    id: "biplane",
    name: "双翼机",
    nameEn: "Biplane",
    view: "top",
    era: "ww1",
    d: "M10 30 L48 28.8 L56 30.5 L56 33.5 L48 35.2 L10 34 Z M35 5 L47 5 L48 7 L48 57 L47 59 L35 59 L34 57 L34 7 Z M30 8 L36 8 L36 56 L30 56 Z M7 22 L14 22 L16 32 L14 42 L7 42 L6 32 Z M56 24 L58.5 24 L58.5 40 L56 40 Z",
    detail: "M25 32 A3 2 0 1 1 31 32 A3 2 0 1 1 25 32 Z M40 6 L41.5 6 L41.5 58 L40 58 Z",
  },
  zeppelin: {
    id: "zeppelin",
    name: "飞艇",
    nameEn: "Airship (zeppelin)",
    view: "top",
    era: "ww1",
    d: "M4 32 A28.5 7.5 0 1 1 61 32 A28.5 7.5 0 1 1 4 32 Z M3 19 L9 19 L16 27 L4 28 Z M4 36 L16 37 L9 45 L3 45 Z",
    detail: "M36 30 L46 30 L46 34 L36 34 Z",
  },
  zeppelin_side: {
    id: "zeppelin_side",
    name: "飞艇（侧视）",
    nameEn: "Airship (zeppelin, side)",
    view: "side",
    era: "ww1",
    d: "M4 28 A28.5 8 0 1 1 61 28 A28.5 8 0 1 1 4 28 Z M3 15 L9 15 L16 23 L4 24 Z M4 32 L16 33 L9 41 L3 41 Z M36 34 L46 34 L46 40 L36 40 Z M15 34 L21 34 L21 38 L15 38 Z",
    detail: "M36.5 35 L45.5 35 L45.5 38.5 L36.5 38.5 Z",
  },
  harrier: {
    id: "harrier",
    name: "垂直起降战斗机",
    nameEn: "V/STOL jet (Harrier)",
    view: "top",
    era: "cold",
    d: "M6 30.5 L20 29 L50 29.2 L57 30.5 L61 32 L57 33.5 L50 34.8 L20 35 L6 33.5 Z M24 29 L27 9 L31.5 9 L41 29 Z M24 35 L41 35 L31.5 55 L27 55 Z M5 22 L9 22 L17 30 L6 30 Z M6 34 L17 34 L9 42 L5 42 Z M42 25.5 L51 26.5 L51 37.5 L42 38.5 Z",
    detail: "M50 32 A3.5 1.8 0 1 1 57 32 A3.5 1.8 0 1 1 50 32 Z",
  },
  bomber_delta: {
    id: "bomber_delta",
    name: "三角翼轰炸机",
    nameEn: "Delta-wing bomber",
    view: "top",
    era: "cold",
    d: "M2 32 L4 30.5 L8 30 L8 5 L14 4.5 L40 23 L50 28.5 L58 30.3 L62 32 L58 33.7 L50 35.5 L40 41 L14 59.5 L8 59 L8 34 L4 33.5 Z",
    detail: "M53.4 32 A2.6 1.6 0 1 1 58.6 32 A2.6 1.6 0 1 1 53.4 32 Z M36 27.5 L44 27.5 L44 36.5 L36 36.5 Z",
  },
  // —— 海上（俯视）
  carrier: {
    id: "carrier",
    name: "航空母舰",
    nameEn: "Aircraft carrier",
    view: "top",
    era: "any",
    d: "M62 33 L57 38.5 L9 39.5 L3 39 L3 25 L9 24.5 L57 25.5 L62 31 Z M33 38 L44 38 L44 41.5 L33 41.5 Z M19 22.5 L26 22.5 L26 25 L19 25 Z",
    detail: "M33 38 L44 38 L44 41.5 L33 41.5 Z M12 31.3 L18 31.3 L18 32.7 L12 32.7 Z M23 31.3 L29 31.3 L29 32.7 L23 32.7 Z M34 31.3 L40 31.3 L40 32.7 L34 32.7 Z M45 31.3 L51 31.3 L51 32.7 L45 32.7 Z",
  },
  battleship: {
    id: "battleship",
    name: "战列舰",
    nameEn: "Battleship",
    view: "top",
    era: "any",
    d: "M56 36.6 L47 39.6 L16 39.6 L6 37.8 L3 36 L3 28 L6 26.2 L16 24.4 L47 24.4 L56 27.4 L62 32 Z",
    detail: "M24 28 L36 28 L36 36 L24 36 Z M18.8 32 A2.2 2.2 0 1 1 23.2 32 A2.2 2.2 0 1 1 18.8 32 Z M46.8 28.8 L47.8 27.8 L52.2 27.8 L53.2 28.8 L53.2 35.2 L52.2 36.2 L47.8 36.2 L46.8 35.2 Z M53.2 30.6 L59.2 30.6 L59.2 33.4 L53.2 33.4 Z M38.3 28.8 L39.3 27.8 L43.7 27.8 L44.7 28.8 L44.7 35.2 L43.7 36.2 L39.3 36.2 L38.3 35.2 Z M44.7 30.6 L48.7 30.6 L48.7 33.4 L44.7 33.4 Z M9.8 28.8 L10.8 27.8 L15.2 27.8 L16.2 28.8 L16.2 35.2 L15.2 36.2 L10.8 36.2 L9.8 35.2 Z M3.8 30.6 L9.8 30.6 L9.8 33.4 L3.8 33.4 Z",
  },
  cruiser: {
    id: "cruiser",
    name: "巡洋舰",
    nameEn: "Cruiser",
    view: "top",
    era: "any",
    d: "M54 36 L46 38 L14 38 L5 36.5 L3 35 L3 29 L5 27.5 L14 26 L46 26 L54 28 L61 32 Z",
    detail: "M24 29 L37 29 L37 35 L24 35 Z M46.4 29.8 L47.4 28.8 L50.6 28.8 L51.6 29.8 L51.6 34.2 L50.6 35.2 L47.4 35.2 L46.4 34.2 Z M51.6 30.9 L56.6 30.9 L56.6 33.1 L51.6 33.1 Z M39.9 29.8 L40.9 28.8 L44.1 28.8 L45.1 29.8 L45.1 34.2 L44.1 35.2 L40.9 35.2 L39.9 34.2 Z M45.1 30.9 L48.6 30.9 L48.6 33.1 L45.1 33.1 Z M12.4 29.8 L13.4 28.8 L16.6 28.8 L17.6 29.8 L17.6 34.2 L16.6 35.2 L13.4 35.2 L12.4 34.2 Z M7.4 30.9 L12.4 30.9 L12.4 33.1 L7.4 33.1 Z",
  },
  destroyer: {
    id: "destroyer",
    name: "驱逐舰",
    nameEn: "Destroyer",
    view: "top",
    era: "any",
    d: "M52 35.4 L44 36.6 L12 36.6 L6 35.6 L5 34.4 L5 29.6 L6 28.4 L12 27.4 L44 27.4 L52 28.6 L60 32 Z",
    detail: "M36 29.2 L43 29.2 L43 34.8 L36 34.8 Z M25 30 L31 30 L31 34 L25 34 Z M46.3 30.6 L47.3 29.6 L49.7 29.6 L50.7 30.6 L50.7 33.4 L49.7 34.4 L47.3 34.4 L46.3 33.4 Z M50.7 31.1 L55.2 31.1 L55.2 32.9 L50.7 32.9 Z",
  },
  submarine: {
    id: "submarine",
    name: "潜艇",
    nameEn: "Submarine",
    view: "top",
    era: "any",
    d: "M58 34.4 L52 36 L20 36 L8 34.4 L4 33 L4 31 L8 29.6 L20 28 L52 28 L58 29.6 L61 32 Z M5 27 L8 27 L8 37 L5 37 Z M52 27.5 L54.5 27.5 L54.5 36.5 L52 36.5 Z",
    detail: "M32 30 L43 30 L45.5 32 L43 34 L32 34 Z",
  },
  landing_craft: {
    id: "landing_craft",
    name: "登陆艇",
    nameEn: "Landing craft",
    view: "top",
    era: "ww2",
    d: "M9.9 26.1 L12.5 24.2 L54.1 24.2 L54.1 39.8 L12.5 39.8 L9.9 37.9 Z",
    detail: "M48.9 26.1 L53.5 26.1 L53.5 37.9 L48.9 37.9 Z M11.8 28.1 L17.7 28.1 L17.7 35.9 L11.8 35.9 Z",
  },
  lst: {
    id: "lst",
    name: "坦克登陆舰",
    nameEn: "Tank landing ship",
    view: "top",
    era: "ww2",
    d: "M59 35 L56 37.5 L8 37.5 L4 36.5 L4 27.5 L8 26.5 L56 26.5 L59 29 L60 32 Z",
    detail: "M7 27.5 L18 27.5 L18 36.5 L7 36.5 Z M22 29 L50 29 L50 35 L22 35 Z M55.5 28 L57 28 L57 36 L55.5 36 Z",
  },
  patrol_boat: {
    id: "patrol_boat",
    name: "巡逻艇",
    nameEn: "Patrol boat",
    view: "top",
    era: "any",
    d: "M50.2 35.2 L42.4 37.2 L12.5 37.2 L8.6 36.5 L8.6 27.4 L12.5 26.8 L42.4 26.8 L50.2 28.8 L56.7 32 Z",
    detail: "M25.5 28.8 L38.5 28.8 L38.5 35.2 L25.5 35.2 Z M44.9 32 A2.1 2.1 0 1 1 49 32 A2.1 2.1 0 1 1 44.9 32 Z",
  },
  // （海上俯视，2026-10-19 新增）
  frigate: {
    id: "frigate",
    name: "护卫舰",
    nameEn: "Frigate",
    view: "top",
    era: "cold",
    d: "M5 28.5 L12 27.4 L44 27.4 L52 28.8 L59 32 L52 35.2 L44 36.6 L12 36.6 L5 35.5 Z",
    detail: "M26 29.2 L41 29.2 L41 34.8 L26 34.8 Z M9 32 A3 3 0 1 1 15 32 A3 3 0 1 1 9 32 Z M45.2 32 A1.8 1.8 0 1 1 48.8 32 A1.8 1.8 0 1 1 45.2 32 Z M48.5 31.3 L54 31.3 L54 32.7 L48.5 32.7 Z M20 30 L24 30 L24 34 L20 34 Z",
  },
  merchant_ship: {
    id: "merchant_ship",
    name: "商船",
    nameEn: "Merchant ship",
    view: "top",
    era: "any",
    d: "M4 26 L48 26 L56 28 L60 32 L56 36 L48 38 L4 38 Z",
    detail: "M7 27.5 L15 27.5 L15 36.5 L7 36.5 Z M19 28.5 L27 28.5 L27 35.5 L19 35.5 Z M29 28.5 L37 28.5 L37 35.5 L29 35.5 Z M39 28.5 L47 28.5 L47 35.5 L39 35.5 Z",
  },
  liner: {
    id: "liner",
    name: "邮轮",
    nameEn: "Ocean liner",
    view: "top",
    era: "any",
    d: "M4 28 L9 26.6 L46 26.6 L55 28.2 L61 32 L55 35.8 L46 37.4 L9 37.4 L4 36 Z",
    detail: "M15 28.6 L46 28.6 L49 32 L46 35.4 L15 35.4 L13 32 Z M16.6 32 A2.4 1.8 0 1 1 21.4 32 A2.4 1.8 0 1 1 16.6 32 Z",
  },
  junk: {
    id: "junk",
    name: "木帆船",
    nameEn: "Junk (sailing boat)",
    view: "top",
    era: "any",
    d: "M5 26 L10 24.5 L44 24.5 L53 27 L58 32 L53 37 L44 39.5 L10 39.5 L5 38 Z M35 18 L40 18 L44 46 L39 46 Z M21 16 L26 16 L30 48 L25 48 Z M10 21 L14 21 L16.5 43 L12.5 43 Z",
    detail: "M6 28.5 L10 28.5 L10 35.5 L6 35.5 Z M36.5 20 L38.5 20 L38.5 44 L36.5 44 Z M22.5 18 L24.5 18 L24.5 46 L22.5 46 Z M11.2 23 L12.8 23 L12.8 41 L11.2 41 Z",
  },
  assault_boat: {
    id: "assault_boat",
    name: "冲锋舟",
    nameEn: "Assault boat",
    view: "top",
    era: "any",
    d: "M12 22 L40 22 L48 23.5 L54 27 L57 32 L54 37 L48 40.5 L40 42 L12 42 Z M6 29 L13 29 L13 35 L6 35 Z M3 30.5 L7 30.5 L7 33.5 L3 33.5 Z",
    detail: "M15 25.5 L40 25.5 L47 27 L51 29.5 L53 32 L51 34.5 L47 37 L40 38.5 L15 38.5 Z M19.8 28.5 A2.2 2.2 0 1 1 24.2 28.5 A2.2 2.2 0 1 1 19.8 28.5 Z M19.8 35.5 A2.2 2.2 0 1 1 24.2 35.5 A2.2 2.2 0 1 1 19.8 35.5 Z M29.8 28.5 A2.2 2.2 0 1 1 34.2 28.5 A2.2 2.2 0 1 1 29.8 28.5 Z M29.8 35.5 A2.2 2.2 0 1 1 34.2 35.5 A2.2 2.2 0 1 1 29.8 35.5 Z M38.8 32 A2.2 2.2 0 1 1 43.2 32 A2.2 2.2 0 1 1 38.8 32 Z",
  },
  // —— 海上（侧视）
  carrier_side: {
    id: "carrier_side",
    name: "航空母舰（侧视）",
    nameEn: "Aircraft carrier (side)",
    view: "side",
    era: "any",
    d: "M6 34 L61 33 L58 42 L9 42 L5 38 Z M3 31 L62 31 L62 34 L3 34 Z M35 31 L35 23 L37 21 L46 21 L46 31 Z M42 18.5 L46 18.5 L46 21.5 L42 21.5 Z M39.8 21 L39.8 14 L41.2 14 L41.2 21 Z",
    detail: "M35 31 L35 23 L37 21 L46 21 L46 31 Z",
  },
  battleship_side: {
    id: "battleship_side",
    name: "战列舰（侧视）",
    nameEn: "Battleship (side)",
    view: "side",
    era: "any",
    d: "M3 34 L46 34 L55 32 L62 31 L58 42 L8 42 L3 38 Z M31 34 L31 25 L33 23 L33 16 L35.5 13 L37 16 L37 23 L39 25 L39 34 Z M24 34 L24 25 L29 25 L29 34 Z M23.5 23.5 L29.5 23.5 L29.5 25.5 L23.5 25.5 Z M18 27 L21 27 L21 34 L18 34 Z M18.8 27 L18.8 21 L20.2 21 L20.2 27 Z M46 34 L46 31 L47.5 30 L50.5 30 L52 31 L52 34 Z M52 30.8 L60 30.3 L60 31.9 L52 32.4 Z M40 31 L40 28 L41.5 27 L44 27 L45.5 28 L45.5 31 Z M45.4 27.8 L52.4 27.3 L52.6 28.9 L45.6 29.4 Z M10 34 L10 31 L11.5 30 L14.5 30 L16 31 L16 34 Z M9.9 32.4 L2.9 31.9 L3.1 30.3 L10.1 30.8 Z M41 30 L44.5 30 L44.5 34 L41 34 Z",
    detail: "M46 34 L46 31 L47.5 30 L50.5 30 L52 31 L52 34 Z M52 30.8 L60 30.3 L60 31.9 L52 32.4 Z M40 31 L40 28 L41.5 27 L44 27 L45.5 28 L45.5 31 Z M45.4 27.8 L52.4 27.3 L52.6 28.9 L45.6 29.4 Z M10 34 L10 31 L11.5 30 L14.5 30 L16 31 L16 34 Z M9.9 32.4 L2.9 31.9 L3.1 30.3 L10.1 30.8 Z",
  },
  cruiser_side: {
    id: "cruiser_side",
    name: "巡洋舰（侧视）",
    nameEn: "Cruiser (side)",
    view: "side",
    era: "any",
    d: "M4 35 L47 35 L56 33 L61 32.5 L57 41 L10 41 L4 38 Z M32 35 L32 27 L34 25 L34 19 L36 17 L37.5 19 L37.5 25 L39 27 L39 35 Z M26 35 L25.5 27 L29.5 27 L29.5 35 Z M19.5 35 L19 28 L23 28 L23 35 Z M20.4 28 L20.4 22 L21.6 22 L21.6 28 Z M46 35 L46 33 L47.5 32 L49 32 L50.5 33 L50.5 35 Z M50.4 32.8 L56.4 32.3 L56.6 33.9 L50.6 34.4 Z M40.5 32.5 L40.5 30.5 L42 29.5 L43.5 29.5 L45 30.5 L45 32.5 Z M44.9 30.3 L50.4 29.8 L50.6 31.4 L45.1 31.9 Z M11 35 L11 33 L12.5 32 L14 32 L15.5 33 L15.5 35 Z M10.9 34.4 L4.9 33.9 L5.1 32.3 L11.1 32.8 Z M41.5 32 L44 32 L44 35 L41.5 35 Z",
    detail: "M46 35 L46 33 L47.5 32 L49 32 L50.5 33 L50.5 35 Z M50.4 32.8 L56.4 32.3 L56.6 33.9 L50.6 34.4 Z M40.5 32.5 L40.5 30.5 L42 29.5 L43.5 29.5 L45 30.5 L45 32.5 Z M44.9 30.3 L50.4 29.8 L50.6 31.4 L45.1 31.9 Z M11 35 L11 33 L12.5 32 L14 32 L15.5 33 L15.5 35 Z M10.9 34.4 L4.9 33.9 L5.1 32.3 L11.1 32.8 Z",
  },
  destroyer_side: {
    id: "destroyer_side",
    name: "驱逐舰（侧视）",
    nameEn: "Destroyer (side)",
    view: "side",
    era: "any",
    d: "M5 36 L49 36 L57 34 L61 33.5 L58 41 L11 41 L5 38.5 Z M37 36 L37 30 L39 28 L44 28 L45 31 L45 36 Z M39.8 28 L39.8 19 L41.2 19 L41.2 28 Z M37.5 21.4 L43.5 21.4 L43.5 22.6 L37.5 22.6 Z M27 36 L27.5 29 L32 29 L32.5 36 Z M18 34 L24 34 L24 36 L18 36 Z M10 32.5 L16 32.5 L16 36 L10 36 Z M47.5 36 L47.5 33.5 L49 32.5 L50 32.5 L51.5 33.5 L51.5 36 Z M51.4 33.3 L56.4 32.8 L56.6 34.4 L51.6 34.9 Z",
    detail: "M47.5 36 L47.5 33.5 L49 32.5 L50 32.5 L51.5 33.5 L51.5 36 Z M51.4 33.3 L56.4 32.8 L56.6 34.4 L51.6 34.9 Z M37 36 L37 30 L39 28 L44 28 L45 31 L45 36 Z",
  },
  submarine_side: {
    id: "submarine_side",
    name: "潜艇（侧视）",
    nameEn: "Submarine (side)",
    view: "side",
    era: "any",
    d: "M62 37.5 L57 40 L48 41.2 L14 41.2 L6 39.6 L3 38.2 L3 35.8 L6 34.4 L14 32.8 L48 32.8 L57 34 L62 36.5 Z M29 34 L29.5 27 L32 25 L41 25 L43.5 28.5 L44 34 Z M34.4 25.5 L34.4 18 L35.6 18 L35.6 25.5 Z M37.9 25.5 L37.9 20.5 L39.1 20.5 L39.1 25.5 Z M2.5 33 L5 33 L5 41 L2.5 41 Z M46 31.5 L48.5 31.5 L48.5 33.5 L46 33.5 Z M46.8 31.4 L51.3 29.9 L51.7 31.1 L47.2 32.6 Z",
    detail: "M29 34 L29.5 27 L32 25 L41 25 L43.5 28.5 L44 34 Z",
  },
  landing_craft_side: {
    id: "landing_craft_side",
    name: "登陆艇（侧视）",
    nameEn: "Landing craft (side)",
    view: "side",
    era: "ww2",
    d: "M12 30 L46 30 L52 27.5 L54 28.5 L50 41 L16 41 L12 36 Z M13 24 L20 24 L20 30.5 L13 30.5 Z M12 22.5 L21 22.5 L21 24.5 L12 24.5 Z",
    detail: "M46 30 L52 27.5 L54 28.5 L50 41 L46.5 41 Z",
  },
  lst_side: {
    id: "lst_side",
    name: "坦克登陆舰（侧视）",
    nameEn: "Tank landing ship (side)",
    view: "side",
    era: "ww2",
    d: "M4 32 L52 32 L58 29 L61.5 29.5 L60 41 L9 41 L4 37 Z M7 24 L21 24 L21 32 L7 32 Z M11 19.5 L19 19.5 L19 24.5 L11 24.5 Z M14.8 20 L14.8 12 L16.2 12 L16.2 20 Z M30 29 L41 29 L41 32 L30 32 Z",
    detail: "M30 29 L41 29 L41 32 L30 32 Z M56.5 31 L59.5 30.2 L58.6 39.5 L56 39.5 Z",
  },
  patrol_boat_side: {
    id: "patrol_boat_side",
    name: "巡逻艇（侧视）",
    nameEn: "Patrol boat (side)",
    view: "side",
    era: "any",
    d: "M12 35 L42 35 L50 33 L53 33 L50 42 L16 42 L12 39 Z M25 35 L26.5 28 L35 28 L39 35 Z M30.3 28 L30.3 21 L31.7 21 L31.7 28 Z M43 33 L46 33 L46 35.5 L43 35.5 Z M44.2 32.9 L48.7 30.9 L49.3 32.1 L44.8 34.1 Z",
    detail: "M28 33.5 L29 29.6 L34.4 29.6 L36.8 33.5 Z",
  },
  // （海上侧视，2026-10-19 新增）
  frigate_side: {
    id: "frigate_side",
    name: "护卫舰（侧视）",
    nameEn: "Frigate (side)",
    view: "side",
    era: "cold",
    d: "M5 35 L50 35 L58 33 L61 32.5 L58 41 L11 41 L5 38 Z M24 35 L24 29 L30 27 L42 27 L45 31 L45 35 Z M14 30 L24 30 L24 35 L14 35 Z M33.3 16 L34.7 16 L34.7 27 L33.3 27 Z M30.5 19.4 L37.5 19.4 L37.5 20.6 L30.5 20.6 Z M27 23 L31 23 L31 27 L27 27 Z M48 33 L52 33 L52 35 L48 35 Z M51.4 33.3 L56.4 32.8 L56.6 34.4 L51.6 34.9 Z",
    detail: "M24 35 L24 29 L30 27 L42 27 L45 31 L45 35 Z",
  },
  merchant_ship_side: {
    id: "merchant_ship_side",
    name: "商船（侧视）",
    nameEn: "Merchant ship (side)",
    view: "side",
    era: "any",
    d: "M3 33 L55 33 L61 30 L58 42 L7 42 L3 38 Z M6 23 L15 23 L15 33.5 L6 33.5 Z M8 17.5 L12 17.5 L12 23.5 L8 23.5 Z M19 27 L52 27 L52 33.5 L19 33.5 Z M30 17 L31.4 17 L31.4 27.5 L30 27.5 Z M44 17 L45.4 17 L45.4 27.5 L44 27.5 Z",
    detail: "M6 23 L15 23 L15 33 L6 33 Z M20 28.5 L30 28.5 L30 33 L20 33 Z M31.5 28.5 L43.5 28.5 L43.5 33 L31.5 33 Z M45 28.5 L51 28.5 L51 33 L45 33 Z",
  },
  liner_side: {
    id: "liner_side",
    name: "邮轮（侧视）",
    nameEn: "Ocean liner (side)",
    view: "side",
    era: "any",
    d: "M3 34 L54 34 L61 30.5 L58 42 L9 42 L3 38 Z M10 28 L50 28 L50 34.5 L10 34.5 Z M14 23 L46 23 L46 28.5 L14 28.5 Z M20 19 L40 19 L40 23.5 L20 23.5 Z M14 13 L19 13 L19 23.5 L14 23.5 Z",
    detail: "M14 23 L46 23 L46 28 L14 28 Z M14 13 L19 13 L19 16 L14 16 Z",
  },
  // 2026-10-22 新增（033 俄乌冲突 2022–2026）
  drone_fpv: {
    id: "drone_fpv",
    name: "小型四旋翼无人机",
    nameEn: "FPV quadcopter drone",
    view: "top",
    era: "any",
    d: "M19 19 L22 16 L45 45 L42 48 Z M42 16 L45 19 L22 48 L19 45 Z M25 27 L39 27 L42 32 L39 37 L25 37 Z M11 17 A6 6 0 1 1 23 17 A6 6 0 1 1 11 17 Z M41 17 A6 6 0 1 1 53 17 A6 6 0 1 1 41 17 Z M11 47 A6 6 0 1 1 23 47 A6 6 0 1 1 11 47 Z M41 47 A6 6 0 1 1 53 47 A6 6 0 1 1 41 47 Z",
    detail: "M14 17 A3 3 0 1 1 20 17 A3 3 0 1 1 14 17 Z M44 17 A3 3 0 1 1 50 17 A3 3 0 1 1 44 17 Z M14 47 A3 3 0 1 1 20 47 A3 3 0 1 1 14 47 Z M44 47 A3 3 0 1 1 50 47 A3 3 0 1 1 44 47 Z M37 30.5 L40 32 L37 33.5 Z",
  },
  drone_loitering: {
    id: "drone_loitering",
    name: "自杀式无人机（三角翼）",
    nameEn: "Loitering munition (delta wing)",
    view: "top",
    era: "any",
    d: "M8 30 L54 30 L60 32 L54 34 L8 34 Z M14 30 L10 10 L16 10 L48 30 Z M48 34 L16 54 L10 54 L14 34 Z",
    detail: "M8 31 L12 31 L12 33 L8 33 Z M10 10 L16 10 L16.5 13 L10.6 13 Z M10.6 51 L16.5 51 L16 54 L10 54 Z",
  },
  drone_male: {
    id: "drone_male",
    name: "察打一体无人机",
    nameEn: "MALE combat drone",
    view: "top",
    era: "any",
    d: "M10 30.5 L52 30.5 L58 32 L52 33.5 L10 33.5 Z M30 4 L36 4 L36 60 L30 60 Z M10 32 L6 24 L9 23 L14 32 Z M14 32 L9 41 L6 40 L10 32 Z",
    detail: "M50 31 L55 31.6 L55 32.4 L50 33 Z M7 31 L10 31 L10 33 L7 33 Z",
  },
  mrl_wheeled: {
    id: "mrl_wheeled",
    name: "轮式火箭炮（单发射箱）",
    nameEn: "Wheeled rocket launcher (single pod)",
    view: "top",
    era: "any",
    d: "M8 22 L36 22 L36 42 L8 42 Z M36 29 L40 29 L40 35 L36 35 Z M40 23 L52 23 L55 26 L55 38 L52 41 L40 41 Z",
    detail: "M10 25 L16 25 L16 31 L10 31 Z M18 25 L24 25 L24 31 L18 31 Z M26 25 L32 25 L32 31 L26 31 Z M10 33 L16 33 L16 39 L10 39 Z M18 33 L24 33 L24 39 L18 39 Z M26 33 L32 33 L32 39 L26 39 Z M50 25 L53 27 L53 37 L50 39 Z",
  },
  usv: {
    id: "usv",
    name: "海上无人艇",
    nameEn: "Uncrewed surface vessel",
    view: "top",
    era: "any",
    d: "M8 26 L44 24 L58 32 L44 40 L8 38 Z",
    detail: "M14 29 L40 28 L40 36 L14 35 Z",
  },
  ship_of_the_line: {
    id: "ship_of_the_line",
    name: "风帆战列舰",
    nameEn: "Ship of the line (sail)",
    view: "top",
    era: "c18",
    d: "M6 27 L44 26 L54 28 L60 32 L54 36 L44 38 L6 37 L4 35 L4 29 Z M58 31.3 L64 31.3 L64 32.7 L58 32.7 Z M41.7 18 L45.3 18 Q52.3 32 45.3 46 L41.7 46 Q48.7 32 41.7 18 Z M27.2 15 L30.8 15 Q37.8 32 30.8 49 L27.2 49 Q34.2 32 27.2 15 Z M13.7 20 L17.3 20 Q24.3 32 17.3 44 L13.7 44 Q20.7 32 13.7 20 Z",
    detail: "M41.7 18 L45.3 18 Q52.3 32 45.3 46 L41.7 46 Q48.7 32 41.7 18 Z M27.2 15 L30.8 15 Q37.8 32 30.8 49 L27.2 49 Q34.2 32 27.2 15 Z M13.7 20 L17.3 20 Q24.3 32 17.3 44 L13.7 44 Q20.7 32 13.7 20 Z",
  },
  ship_of_the_line_side: {
    id: "ship_of_the_line_side",
    name: "风帆战列舰（侧视）",
    nameEn: "Ship of the line (sail, side)",
    view: "side",
    era: "c18",
    d: "M3 29 L13 29 L14 33 L54 33 L62 30 L58 42 L9 42 L4 38 Z M18.3 7 L19.7 7 L19.7 33 L18.3 33 Z M31.3 4 L32.7 4 L32.7 33 L31.3 33 Z M44.3 6 L45.7 6 L45.7 33 L44.3 33 Z M14 12 L24 12 L25 19.5 L13 19.5 Z M13 21.5 L25 21.5 L26 29.5 L12 29.5 Z M26 9 L38 9 L39 18 L25 18 Z M24 20 L40 20 L41 30.5 L23 30.5 Z M40 11 L50 11 L51 18.5 L39 18.5 Z M38 20.5 L52 20.5 L53 30.5 L37 30.5 Z M55 32 L63 25 L63.8 26 L56 33.5 Z",
    detail: "M10 35 L56 35 L56 36.4 L10 36.4 Z M11 38.4 L54 38.4 L54 39.8 L11 39.8 Z",
  },
  transport_sail: {
    id: "transport_sail",
    name: "风帆运兵船",
    nameEn: "Sailing transport",
    view: "top",
    era: "c18",
    d: "M8 27.5 L42 27 L50 29 L55 32 L50 35 L42 37 L8 36.5 L6 34 L6 30 Z M53 31.4 L60 31.4 L60 32.6 L53 32.6 Z M19.2 19 L22.8 19 Q29.8 32 22.8 45 L19.2 45 Q26.2 32 19.2 19 Z M35.2 20 L38.8 20 Q45.8 32 38.8 44 L35.2 44 Q42.2 32 35.2 20 Z",
    detail: "M19.2 19 L22.8 19 Q29.8 32 22.8 45 L19.2 45 Q26.2 32 19.2 19 Z M35.2 20 L38.8 20 Q45.8 32 38.8 44 L35.2 44 Q42.2 32 35.2 20 Z",
  },
  transport_sail_side: {
    id: "transport_sail_side",
    name: "风帆运兵船（侧视）",
    nameEn: "Sailing transport (side)",
    view: "side",
    era: "c18",
    d: "M5 32 L55 32 L61 29.5 L57 41 L10 41 L5 37 Z M23.3 9 L24.7 9 L24.7 32 L23.3 32 Z M40.3 11 L41.7 11 L41.7 32 L40.3 32 Z M18 13 L30 13 L31 21 L17 21 Z M16 23 L32 23 L33 31 L15 31 Z M36 15 L46 15 L47 22 L35 22 Z M34 24 L48 24 L49 31 L33 31 Z M55 31.5 L62 25.5 L62.8 26.5 L56 32.5 Z",
    detail: "M9 35 L56 35 L56 36.2 L9 36.2 Z",
  },
  boat_small: {
    id: "boat_small",
    name: "平底小船",
    nameEn: "Small boat (bateau)",
    view: "top",
    era: "c18",
    d: "M6 32 L13 28.5 L51 28.5 L58 32 L51 35.5 L13 35.5 Z M19.4 21 L20.6 21 L21 28.5 L19 28.5 Z M27.4 21 L28.6 21 L29 28.5 L27 28.5 Z M35.4 21 L36.6 21 L37 28.5 L35 28.5 Z M43.4 21 L44.6 21 L45 28.5 L43 28.5 Z M19 35.5 L21 35.5 L20.6 43 L19.4 43 Z M27 35.5 L29 35.5 L28.6 43 L27.4 43 Z M35 35.5 L37 35.5 L36.6 43 L35.4 43 Z M43 35.5 L45 35.5 L44.6 43 L43.4 43 Z",
    detail: "M14 30.5 L50 30.5 L50 33.5 L14 33.5 Z",
  },
  paddle_steamer: {
    id: "paddle_steamer",
    name: "明轮蒸汽船",
    nameEn: "Paddle steamer",
    view: "top",
    era: "c19",
    d: "M6 28 L46 27.5 L56 30 L60 32 L56 34 L46 36.5 L6 36 L4 34 L4 30 Z M25 20 L37 20 L37 28 L25 28 Z M25 36 L37 36 L37 44 L25 44 Z",
    detail: "M12 29.5 L44 29.5 L44 34.5 L12 34.5 Z M26.5 21.5 L35.5 21.5 L35.5 26.5 L26.5 26.5 Z M26.5 37.5 L35.5 37.5 L35.5 42.5 L26.5 42.5 Z",
  },
  paddle_steamer_side: {
    id: "paddle_steamer_side",
    name: "明轮蒸汽船（侧视）",
    nameEn: "Paddle steamer (side)",
    view: "side",
    era: "c19",
    d: "M4 33 L56 33 L61 31 L58 40 L9 40 L4 37 Z M14 27 L46 27 L46 33 L14 33 Z M22 33 A8 8 0 0 1 38 33 Z M33 11 L36 11 L36 27 L33 27 Z M38 11 L41 11 L41 27 L38 27 Z M46 22 L52 22 L52 27 L46 27 Z",
    detail: "M24.5 33 A5.5 5.5 0 0 1 35.5 33 Z M15.5 29 L21.5 29 L21.5 30.4 L15.5 30.4 Z M39.5 29 L44.5 29 L44.5 30.4 L39.5 30.4 Z",
  },
  ironclad_monitor: {
    id: "ironclad_monitor",
    name: "浅舷铁甲舰（「莫尼特」式）",
    nameEn: "Monitor-type ironclad",
    view: "top",
    era: "c19",
    d: "M6 26 L50 26 L58 29 L61 32 L58 35 L50 38 L6 38 L3 35 L3 29 Z",
    detail: "M23 32 A7 7 0 1 1 37 32 A7 7 0 1 1 23 32 Z M36 30.6 L43 30.6 L43 33.4 L36 33.4 Z M49 30 L53 30 L53 34 L49 34 Z",
  },
  ironclad_monitor_side: {
    id: "ironclad_monitor_side",
    name: "浅舷铁甲舰（侧视）",
    nameEn: "Monitor-type ironclad (side)",
    view: "side",
    era: "c19",
    d: "M3 36 L58 36 L61 37.5 L58 41 L6 41 L3 39 Z M23 27 L39 27 L39 36 L23 36 Z M49 31.5 L53 31.5 L53 36 L49 36 Z M13 31 L16 31 L16 36 L13 36 Z",
    detail: "M23 27 L39 27 L39 29.5 L23 29.5 Z M30 31 L33 31 L33 34 L30 34 Z",
  },
  ironclad_casemate: {
    id: "ironclad_casemate",
    name: "炮廓铁甲舰（「弗吉尼亚」式）",
    nameEn: "Casemate ironclad",
    view: "top",
    era: "c19",
    d: "M6 27 L48 27 L57 29.5 L61 32 L57 34.5 L48 37 L6 37 L3 35 L3 29 Z",
    detail: "M13 28.8 L46 28.8 L49 32 L46 35.2 L13 35.2 L10 32 Z",
  },
  ironclad_casemate_side: {
    id: "ironclad_casemate_side",
    name: "炮廓铁甲舰（侧视）",
    nameEn: "Casemate ironclad (side)",
    view: "side",
    era: "c19",
    d: "M3 35 L57 35 L61 36.5 L58 41 L7 41 L3 38 Z M14 35 L20 25 L44 25 L50 35 Z M30 17 L33.5 17 L33.5 25 L30 25 Z",
    detail: "M20 29.5 L23 29.5 L23 31.5 L20 31.5 Z M27 29.5 L30 29.5 L30 31.5 L27 31.5 Z M34 29.5 L37 29.5 L37 31.5 L34 31.5 Z M41 29.5 L44 29.5 L44 31.5 L41 31.5 Z",
  },
  locomotive_19c: {
    id: "locomotive_19c",
    name: "蒸汽机车（19 世纪）",
    nameEn: "Steam locomotive (19th c.)",
    view: "side",
    era: "c19",
    d: "M20 22 L50 22 L50 32 L20 32 Z M8 15 L22 15 L22 35 L8 35 Z M6 12.5 L24 12.5 L24 15.5 L6 15.5 Z M41 9 L53 9 L49 16 L49 22 L45 22 L45 16 Z M32 18 L37 18 L38 22 L31 22 Z M50 18.5 L55 18.5 L55 24 L50 24 Z M8 32 L52 32 L52 35.5 L8 35.5 Z M51 32 L55 32 L62 42.5 L51 42.5 Z M13.5 38 A5.5 5.5 0 1 1 24.5 38 A5.5 5.5 0 1 1 13.5 38 Z M25.5 38 A5.5 5.5 0 1 1 36.5 38 A5.5 5.5 0 1 1 25.5 38 Z M38 40 A3 3 0 1 1 44 40 A3 3 0 1 1 38 40 Z M44.5 40 A3 3 0 1 1 50.5 40 A3 3 0 1 1 44.5 40 Z",
    detail: "M11 18 L19 18 L19 24 L11 24 Z M20 25 L50 25 L50 26.5 L20 26.5 Z",
  },
  steam_sloop: {
    id: "steam_sloop",
    name: "木壳蒸汽战舰",
    nameEn: "Steam sloop (wooden)",
    view: "top",
    era: "c19",
    d: "M6 27.5 L44 26.5 L54 28.5 L60 32 L54 35.5 L44 37.5 L6 36.5 L4 34.5 L4 29.5 Z M58 31.4 L63 31.4 L63 32.6 L58 32.6 Z M44 22 L46 22 L46 42 L44 42 Z M31 20 L33 20 L33 44 L31 44 Z M17 22 L19 22 L19 42 L17 42 Z",
    detail: "M24.5 32 A2.8 2.8 0 1 1 30.1 32 A2.8 2.8 0 1 1 24.5 32 Z M6 29.5 L11 29.5 L11 34.5 L6 34.5 Z",
  },
  steam_sloop_side: {
    id: "steam_sloop_side",
    name: "木壳蒸汽战舰（侧视）",
    nameEn: "Steam sloop (wooden, side)",
    view: "side",
    era: "c19",
    d: "M3 31 L12 31 L13 34 L54 34 L62 31 L58 41 L9 41 L4 37 Z M17.3 8 L18.7 8 L18.7 34 L17.3 34 Z M31.3 5 L32.7 5 L32.7 34 L31.3 34 Z M45.3 8 L46.7 8 L46.7 34 L45.3 34 Z M13 12 L23 12 L24 19 L12 19 Z M26 9 L38 9 L39 17 L25 17 Z M41 12 L51 12 L52 19 L40 19 Z M24 21 L28 21 L28 34 L24 34 Z M55 33 L63 26 L63.8 27 L56 34.5 Z",
    detail: "M10 36 L56 36 L56 37.4 L10 37.4 Z",
  },
  river_gunboat: {
    id: "river_gunboat",
    name: "内河铁甲炮艇",
    nameEn: "River ironclad gunboat",
    view: "top",
    era: "c19",
    d: "M8 24.5 L50 24.5 L58 32 L50 39.5 L8 39.5 L5 32 Z",
    detail: "M14 27 L46 27 L51 32 L46 37 L14 37 L10.5 32 Z M36 29 L39 29 L39 31.5 L36 31.5 Z M36 32.5 L39 32.5 L39 35 L36 35 Z",
  },
};

export const ICON_IDS = Object.keys(MIL_ICONS) as IconId[];
