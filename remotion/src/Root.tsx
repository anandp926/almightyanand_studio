import React from "react";
import { Composition } from "remotion";
import { ViralShort, ViralShortProps } from "./ViralShort";
import { CodeMotionShort, CodeMotionProps } from "./CodeMotionShort";
import { VectorMotionShort } from "./VectorMotionShort";
import { VectorMotionProps } from "./vector/types";

const defaultProps: ViralShortProps = {
  handle: "@almightyanand",
  audioSrc: "",
  scenes: [
    {
      durationInFrames: 90,
      role: "hook",
      badgeText: "REALITY CHECK",
      overlayText: "FREE APPS = SABSE MEHENGE",
      mediaSrc: "",
      isVideo: false,
      captionChunks: [
        {
          startFrame: 0,
          endFrame: 90,
          text: "Wait... jo app aap free samajh ke use karte ho",
        },
      ],
    },
  ],
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="ViralShort"
        component={ViralShort}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={defaultProps}
        calculateMetadata={({ props }) => {
          const total = props.scenes.reduce((acc, s) => acc + Math.max(1, s.durationInFrames), 0);
          return { durationInFrames: Math.max(30, total) };
        }}
      />
      <Composition
        id="CodeMotionShort"
        component={CodeMotionShort}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{ handle: "@almightyanand", audioSrc: "", scenes: [] } as CodeMotionProps}
        calculateMetadata={({ props }) => {
          const total = props.scenes.reduce((acc, s) => acc + Math.max(1, s.durationInFrames), 0);
          return { durationInFrames: Math.max(30, total) };
        }}
      />
      <Composition
        id="VectorMotionShort"
        component={VectorMotionShort as unknown as React.ComponentType<Record<string, unknown>>}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          title: "Vector Motion Short",
          handle: "@almightyanand",
          pillar: "mythology",
          audioSrc: "",
          scenes: [
            {
              durationInFrames: 90,
              role: "hook",
              template: "mythology_parallax",
              badgeText: "MYSTERY",
              overlayText: "THE HIDDEN TEMPLE SECRET",
              keywordPop: "700 YEARS OLD",
              motifTag: "SANATANA ARCHIVE",
              sfx: "whoosh",
              captionChunks: [
                {
                  startFrame: 0,
                  endFrame: 90,
                  text: "Kya aapko pata hai is mandir ka raaz?",
                },
              ],
            },
          ],
        } satisfies VectorMotionProps as unknown as Record<string, unknown>}
        calculateMetadata={({ props }) => {
          const vProps = props as unknown as VectorMotionProps;
          const total = (vProps.scenes || []).reduce((acc, s) => acc + Math.max(1, s.durationInFrames), 0);
          return { durationInFrames: Math.max(30, total) };
        }}
      />
      <Composition
        id="MythologyParallaxScene"
        component={VectorMotionShort as unknown as React.ComponentType<Record<string, unknown>>}
        durationInFrames={600}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          videoId: "test_jagannath_001",
          title: "Jagannath Puri Mystery",
          handle: "@almightyanand",
          pillar: "mythology",
          audioSrc: "",
          scenes: [],
        } satisfies VectorMotionProps as unknown as Record<string, unknown>}
        calculateMetadata={({ props }) => {
          const vProps = props as unknown as VectorMotionProps;
          const total = (vProps.scenes || []).reduce((acc, s) => acc + Math.max(1, s.durationInFrames), 0);
          return { durationInFrames: Math.max(30, total) };
        }}
      />
    </>
  );
};
