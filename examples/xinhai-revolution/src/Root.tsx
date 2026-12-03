import { Composition } from "remotion";
import { XinhaiRevolution } from "./XinhaiRevolution";
import { TOTAL } from "./story";
import { Thumbnail, ThumbProps } from "./Thumbnail";

// 语言用 --props='{"lang":"en"}' 切换（见 src/lang.ts），不另注册合成
export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="XinhaiRevolution"
        component={XinhaiRevolution}
        durationInFrames={TOTAL}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="Thumbnail"
        component={Thumbnail}
        durationInFrames={TOTAL}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{ title: "标题", subtitle: "" } satisfies ThumbProps}
      />
    </>
  );
};
