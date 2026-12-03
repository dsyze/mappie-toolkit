// 北约兵种框（APP-6 简化版）。纯数据，不 import 任何包。
//
// 坐标：框左上角为 (0,0)，框宽 44、高 30；规模标记画在框上方（y < 0），
// 司令部竖杆从框左下角向下伸出（y > 30）。整体占用约 x 0–44、y -12–48。
//
// 用法（React / Remotion 里）：
//   <g transform={`translate(${x - 22 * s} ${y - 15 * s}) scale(${s})`}>
//     <path d={NATO_FRAME.d} fill={阵营色} stroke="#120c08" strokeWidth={2 / s} />
//     <NatoParts parts={NATO_TYPE.mech} />      // 兵种符号
//     <NatoParts parts={NATO_SIZE.division} />  // 规模标记
//   </g>
// 其中 NatoParts 画两层：
//   lines → fill="none" stroke="#120c08" strokeWidth={2 / s} strokeLinecap="round"
//   fill  → fill="#120c08"（实心圆点等）
// 规模标记在深色地图上看不清时，可改用浅色（如 #e8dcb8）描线、深色衬边。
// 兵种可以叠加：例如机械化步兵司令部 = NATO_TYPE.mech + NATO_TYPE.hq。
// 不在框里写番号文字；番号由 Remotion 的文字层另加（AUTHORITY §4 内容分工）。

export type NatoType = "infantry" | "armor" | "mech" | "artillery" | "airborne" | "recon" | "hq";

export type NatoSize =
  | "squad"
  | "platoon"
  | "company"
  | "battalion"
  | "regiment"
  | "brigade"
  | "division";

export type NatoParts = {
  // 描线路径（不填充）
  lines?: string;
  // 实心路径（填深色）
  fill?: string;
};

export const NATO_FRAME = {
  w: 44,
  h: 30,
  d: "M0 0 H44 V30 H0 Z",
};

const X = "M0 0 L44 30 M44 0 L0 30";
const OVAL = "M14 8 H30 A7 7 0 0 1 30 22 H14 A7 7 0 0 1 14 8 Z";

export const NATO_TYPE: Record<NatoType, NatoParts & { name: string; nameEn: string }> = {
  infantry: { name: "步兵", nameEn: "Infantry", lines: X },
  armor: { name: "装甲兵", nameEn: "Armour", lines: OVAL },
  mech: { name: "机械化步兵", nameEn: "Mechanised infantry", lines: `${X} ${OVAL}` },
  artillery: {
    name: "炮兵",
    nameEn: "Artillery",
    fill: "M17.5 15 A4.5 4.5 0 0 1 26.5 15 A4.5 4.5 0 0 1 17.5 15 Z",
  },
  // 空降：步兵交叉线 + 框内下方的一对弧（伞翼）
  airborne: { name: "空降兵", nameEn: "Airborne", lines: `${X} M14 26 A4 4 0 0 1 22 26 A4 4 0 0 1 30 26` },
  recon: { name: "侦察兵", nameEn: "Reconnaissance", lines: "M0 30 L44 0" },
  // 司令部：框左侧竖杆，从左上角起一直伸到框下方
  hq: { name: "司令部", nameEn: "Headquarters", lines: "M0 0 V48" },
};

const dot = (cx: number) => `M${cx - 2} -5 A2 2 0 0 1 ${cx + 2} -5 A2 2 0 0 1 ${cx - 2} -5 Z`;
const bar = (x: number) => `M${x} -11 V-3`;
const cross = (cx: number) => `M${cx - 3.5} -11 L${cx + 3.5} -3 M${cx + 3.5} -11 L${cx - 3.5} -3`;

export const NATO_SIZE: Record<NatoSize, NatoParts & { name: string; nameEn: string }> = {
  squad: { name: "班", nameEn: "Squad", fill: dot(22) },
  platoon: { name: "排", nameEn: "Platoon", fill: `${dot(16)} ${dot(22)} ${dot(28)}` },
  company: { name: "连", nameEn: "Company", lines: bar(22) },
  battalion: { name: "营", nameEn: "Battalion", lines: `${bar(20)} ${bar(24)}` },
  regiment: { name: "团", nameEn: "Regiment", lines: `${bar(18)} ${bar(22)} ${bar(26)}` },
  brigade: { name: "旅", nameEn: "Brigade", lines: cross(22) },
  division: { name: "师", nameEn: "Division", lines: `${cross(18)} ${cross(26)}` },
};
