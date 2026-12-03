import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";
import { LANG } from "./lang";

// 中文：思源宋体 / Noto Serif SC（SIL OFL 1.1，可免费商用）
// 英文：EB Garamond（SIL OFL 1.1，可变字重 400–800），和宋体气质相近；文字表漏译的中文回退到思源宋体
export const FONT = LANG === "en" ? '"EB Garamond", "Noto Serif SC"' : "Noto Serif SC";

loadFont({
  family: "Noto Serif SC",
  url: staticFile("fonts/NotoSerifSC-Bold.otf"),
  weight: "700",
});
loadFont({
  family: "Noto Serif SC",
  url: staticFile("fonts/NotoSerifSC-Black.otf"),
  weight: "900",
});
if (LANG === "en") {
  loadFont({
    family: "EB Garamond",
    url: staticFile("fonts/EBGaramond-VF.ttf"),
    weight: "400 800",
  });
}
