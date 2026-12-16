"use client";

import dynamic from "next/dynamic";

// three.js touches window and WebGL, so it only ever loads in the browser
const HeroScene = dynamic(() => import("./HeroScene"), { ssr: false });

export default function HeroStage() {
  return <HeroScene />;
}
