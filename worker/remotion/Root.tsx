import React from "react";
import { Composition } from "remotion";
import { ReelComposition, ReelCompProps } from "./ReelComposition";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ReelComp"
      component={ReelComposition}
      durationInFrames={1800}
      fps={60}
      width={1080}
      height={1920}
      defaultProps={{
        durationSec: 30,
        fps: 60,
        beats: [],
        words: [],
        localAssets: {},
        manifest: {
          scenes: [],
          settings: {
            cinematic: {
              beatShakeIntensity: 70,
              captionStyle: "karaoke_pop",
            },
          },
        },
      }}
      calculateMetadata={({ props }: { props: ReelCompProps }) => {
        const compFps = props.fps || 60;
        return {
          fps: compFps,
          durationInFrames: Math.max(60, Math.ceil((props.durationSec || 30) * compFps)),
        };
      }}
    />
  );
};
