import { getInputProps } from "remotion";

// 语言：渲染时用 --props='{"lang":"en"}' 指定，默认中文。
// 分镜时间轴、镜头关键帧、易手记录都在模块加载时算好，所以语言从 getInputProps() 读，不走组件参数。
export type Lang = "zh" | "en";
export const LANG: Lang = (getInputProps() as { lang?: string }).lang === "en" ? "en" : "zh";

// 界面上的固定文字
export const UI = {
  zh: { brand: "制作：地图饼", yearSuffix: "年", aside: "补注" },
  en: { brand: "Map Pie", yearSuffix: "", aside: "NOTE" },
}[LANG];
