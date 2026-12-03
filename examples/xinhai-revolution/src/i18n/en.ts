import type { Owner } from "../story";
import type { Chart, Range } from "../map/Effects";

// 英文版文字表（见 docs/AUTHORITY.md「英文版」）。
// - 用英语观众熟悉的写法：惯用名优先，朝代用通行译名；需要时在补注里给出今名
// - 表里没有的条目回退为中文，动态分镜里一眼能看出漏译
// - 整表需用户审核
// 状态：016 未开始。补注不超过 60 个字符。口径见 AUTHORITY §14：国际通行的中性称谓。

export type Note = string | { text: string; aside: true };
// 写英文表时恢复：const aside = (text: string) => ({ text, aside: true as const });

export const EN: {
  owners: Partial<Record<Owner, string>>;
  // 主角势力改名前的称呼（story.ts 的 HERO_RENAME.before）
  heroBefore: string;
  // 地名，按 data/build_data.py 里 PLACES 的 id
  places: Record<string, string>;
  // 地名随时代改名后的名字（Labels.tsx 的 RENAMES）
  renames: Record<string, string>;
  // 每场屏幕文字，按场景号
  notes: Record<string, Note[]>;
  // 图表、航程圈上的文字，按场景号
  charts: Record<string, Pick<Chart, "title"> & { bars: { label: string; text: string }[] }>;
  ranges: Record<string, Pick<Range, "label">>;
  // 英文稿插入的背景场景（例如 S05a）：沿用 after 那一场的地图状态，只多一段旁白和屏幕文字
  inserts: { id: string; after: string; notes: Note[] }[];
  // 地图上的舰名标签（Assets.tsx 的 names），按中文名查
  shipNames: Record<string, string>;
} = {
  // 064、065 只做中文版（script.md 头部），不写英文表；全部回退为中文
  owners: {},
  heroBefore: "",
  places: {},
  renames: {},
  notes: {},
  charts: {},
  ranges: {},
  inserts: [],
  shipNames: {},
};
