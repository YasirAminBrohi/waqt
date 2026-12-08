"use client";

import * as React from "react";
import { BrandLoadingScreen } from "./brand-mark";

export function InitialSplash() {
  const [phase, setPhase] = React.useState<"checking" | "visible" | "fading" | "hidden">(
    "checking"
  );

  React.useEffect(() => {
    const alreadyBooted = sessionStorage.getItem("waqt-booted");
    if (alreadyBooted) {
      void Promise.resolve().then(() => setPhase("hidden"));
      return;
    }

    void Promise.resolve().then(() => setPhase("visible"));
    const fadeTimer = setTimeout(() => {
      setPhase("fading");
    }, 750);
    const hideTimer = setTimeout(() => {
      sessionStorage.setItem("waqt-booted", "1");
      setPhase("hidden");
    }, 1000);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  if (phase === "checking" || phase === "hidden") return null;

  return (
    <div
      className={`fixed inset-0 z-[100] transition-opacity duration-250 ${
        phase === "fading" ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <BrandLoadingScreen label="Initializing WAQT Personal OS..." />
    </div>
  );
}
