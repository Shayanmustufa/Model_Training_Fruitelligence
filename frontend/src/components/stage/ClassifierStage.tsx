/**
 * ClassifierStage — visual centerpiece of the Fruitelligence landing page.
 *
 * This is a layout/decoration shell only. It does NOT modify any classifier
 * logic (API calls, state, request/response handling). It:
 *   1. Wraps `AIClassifierDemo` with a visually rich stage backdrop.
 *   2. Places the WebP hero assets around the demo as decorative layers.
 *   3. Adds semantic data-* hooks for Phase B (GSAP + Framer Motion).
 *
 * Asset roles:
 *   bg-organic           — Seamless_soft_organic_blob_shapes.webp (stage bg)
 *   leaf-branch × 2     — A_curved_branch_with_five.webp (corner framing)
 *   fruit-apple (d1)    — A_single_whole_apple_with.webp
 *   fruit-date (d1)     — Single_Date.webp
 *   fruit-banana (d2)   — A_single_banana.webp
 *   fruit-guava (d3)    — Guava_with_leaves.webp  (hidden on mobile)
 *   health-bowl         — A_ceramic_bowl_of_sliced_fruits.webp
 *
 * Floater visibility:
 *   390 px  →  3 visible (apple, date, banana)
 *   768 px  →  4 visible (+ guava)
 *   1440 px →  4 visible, positions wider via lg: classes
 *
 * data-* hooks (no animation code — Phase B only):
 *   data-stage          — root section element
 *   data-orbit          — wrapper around all floating fruit
 *   data-depth="1/2/3"  — per-fruit parallax depth
 *   data-float          — floating idle animation target
 *   data-sway           — leaf gentle sway target
 *   data-parallax       — background parallax target
 *   data-status         — derived from classifier state (via useStageStatus)
 *
 * Framer Motion will own the classifier cards/panels (inside AIClassifierDemo).
 * GSAP will own the decorative layers (data-orbit, data-depth, data-float,
 * data-sway) and the ScanFrame overlays.
 *
 * Performance notes (implemented):
 *   - Decorative loops are PAUSED during "scanning" and RESUMED after.
 *     This prevents 9+ concurrent tweens competing with model inference.
 *   - Mouse parallax is RAF-gated (fires at most once per frame, not 200×/sec).
 *   - will-change:transform is set only while loops are active and cleared
 *     when scanning to release GPU compositor layers during inference.
 *   - Orbit counter-rotation uses a single stagger tween instead of N tweens.
 */

"use client";

import React, { useState, useRef } from "react";
import Asset from "@/components/ui/Asset";
import SectionWrapper from "@/components/layout/SectionWrapper";
import Container from "@/components/layout/Container";
import AIClassifierDemo from "@/components/sections/AIClassifierDemo";
import FruitClassifierDemo from "@/components/sections/FruitClassifierDemo";
import { useLiveDemo } from "@/components/layout/LiveDemoLayout";
import { useTranslations } from "next-intl";
import type { UserProfile } from "@/lib/healthRecommendations";
import type { StageStatus } from "@/hooks/useStageStatus";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { useGSAP } from "@gsap/react";

export default function ClassifierStage() {
  const t = useTranslations("classifierModes");
  const { setIsLiveDemo } = useLiveDemo();
  const [mode, setMode] = useState<"dates" | "fruits">("dates");
  const [profile, setProfile] = useState<(UserProfile & { saved?: boolean }) | null>(null);
  const [status, setStatus] = useState<StageStatus>("idle");
  function selectMode(next: "dates" | "fruits") {
    if (next === mode) return;
    setIsLiveDemo(false);
    setStatus("idle");
    setMode(next);
  }
  const stageRef = useRef<HTMLElement>(null);

  // Store all decorative loops so the status effect can pause/resume them
  const loopsRef = useRef<gsap.core.Tween[]>([]);
  // Elements that get will-change:transform while active
  const promotedRef = useRef<HTMLElement[]>([]);

  useGSAP(() => {
    const isReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isDesktop = window.matchMedia("(min-width: 768px)").matches;
    if (isReduced) return;

    const loops: gsap.core.Tween[] = [];

    // ── Collect elements to GPU-promote ────────────────────────────────────
    const floaters = gsap.utils.toArray<HTMLElement>("[data-float]");
    const orbitEl = document.querySelector<HTMLElement>("[data-orbit]");
    const promoted: HTMLElement[] = [
      ...floaters,
      ...(orbitEl ? [orbitEl] : []),
    ];
    promoted.forEach(el => (el.style.willChange = "transform"));
    promotedRef.current = promoted;

    // 1. Float — staggered sine yoyo on all floaters (single stagger tween)
    if (floaters.length) {
      loops.push(
        gsap.to(floaters, {
          y: "-=15",
          rotation: "+=5",
          duration: 6,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
          stagger: {
            each: 0.8,
            from: "random",
          },
        })
      );
    }

    // 2. Orbit — single rotation on wrapper + single counter-rotation on children
    if (orbitEl) {
      const orbitDuration = isDesktop ? 24 : 16;
      loops.push(
        gsap.to(orbitEl, {
          rotation: 360,
          duration: orbitDuration,
          ease: "none",
          repeat: -1,
        })
      );
      // Counter-rotate all children as one stagger tween (was N separate tweens)
      const orbitChildren = gsap.utils.toArray<HTMLElement>("[data-orbit] > *");
      if (orbitChildren.length) {
        loops.push(
          gsap.to(orbitChildren, {
            rotation: -360,
            duration: orbitDuration,
            ease: "none",
            repeat: -1,
          })
        );
      }
    }

    // 3. Sway — leaves (one stagger tween)
    const leaves = gsap.utils.toArray<HTMLElement>("[data-sway]");
    if (leaves.length) {
      loops.push(
        gsap.to(leaves, {
          rotation: "+=8",
          duration: 4,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
          stagger: 0.6,
          transformOrigin: "bottom center",
        })
      );
    }

    // 4. Ring pulse
    const rings = gsap.utils.toArray<HTMLElement>("[data-ring]");
    if (rings.length) {
      loops.push(
        gsap.to(rings, {
          scale: 1.06,
          opacity: 0.7,
          duration: 2.5,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
        })
      );
    }

    // 5. Scan-frame bracket breathe
    const brackets = gsap.utils.toArray<HTMLElement>("[data-stage-frame] svg");
    if (brackets.length) {
      loops.push(
        gsap.to(brackets, {
          opacity: 0.6,
          duration: 2,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
        })
      );
    }

    // 6. Background parallax (scroll-scrub only — not a loop)
    const bg = document.querySelector<HTMLElement>("[data-parallax]");
    if (bg) {
      ScrollTrigger.create({
        trigger: stageRef.current,
        start: "top bottom",
        end: "bottom top",
        scrub: true,
        animation: gsap.to(bg, { y: 150, ease: "none" }),
      });
      loops.push(
        gsap.to(bg, {
          scale: 1.05,
          duration: 10,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
        })
      );
    }

    // Pause all loops when stage scrolls out of view
    ScrollTrigger.create({
      trigger: stageRef.current,
      start: "top bottom",
      end: "bottom top",
      onToggle: (self) => {
        if (self.isActive) loops.forEach(t => t.play());
        else loops.forEach(t => t.pause());
      },
    });

    loopsRef.current = loops;

    // 7. Mouse parallax — RAF-gated (fires at most 1× per frame, not 200×/sec)
    if (isDesktop && stageRef.current) {
      const depthElements = gsap.utils.toArray<HTMLElement>("[data-depth]");
      const xSetters = depthElements.map(el =>
        gsap.quickTo(el, "x", { duration: 0.5, ease: "power2.out" })
      );
      const ySetters = depthElements.map(el =>
        gsap.quickTo(el, "y", { duration: 0.5, ease: "power2.out" })
      );
      const depths = depthElements.map(
        el => parseFloat(el.getAttribute("data-depth") || "1")
      );

      let rafId: number | null = null;

      const onMouseMove = (e: MouseEvent) => {
        if (rafId !== null) return; // already have a frame pending — skip
        rafId = requestAnimationFrame(() => {
          const x = (e.clientX / window.innerWidth - 0.5) * 2;
          const y = (e.clientY / window.innerHeight - 0.5) * 2;
          for (let i = 0; i < depthElements.length; i++) {
            xSetters[i](x * 15 * depths[i]);
            ySetters[i](y * 15 * depths[i]);
          }
          rafId = null;
        });
      };

      const currentRef = stageRef.current;
      currentRef.addEventListener("mousemove", onMouseMove);
      return () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        currentRef.removeEventListener("mousemove", onMouseMove);
      };
    }
  }, { scope: stageRef });

  // ── Status-reactive GSAP (scan state → pause/resume decorative loops) ────
  useGSAP(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const loops = loopsRef.current;
    const promoted = promotedRef.current;
    const rings = gsap.utils.toArray<HTMLElement>("[data-ring]");
    const scanLines = gsap.utils.toArray<HTMLElement>("[data-scan]");

    if (status === "scanning") {
      // PAUSE all decorative loops — free the main thread for inference
      loops.forEach(t => t.pause());
      // Release GPU compositor layers — inference doesn't need them
      promoted.forEach(el => (el.style.willChange = "auto"));
    } else {
      // RESUME decorative loops after result / error / idle
      promoted.forEach(el => (el.style.willChange = "transform"));
      loops.forEach(t => t.resume());
    }

    // Ring color feedback
    const ringColor =
      status === "lowconf"
        ? "var(--orchard-near-spoilage)"
        : "var(--orchard-primary)";
    if (rings.length) gsap.to(rings, { "--tw-ring-color": ringColor, duration: 0.5 });

    if (status === "dragover") {
      gsap.to("[data-float]", {
        x: (i) => (i % 2 === 0 ? 10 : -10),
        duration: 0.5,
        ease: "power2.out",
      });
      if (rings.length) gsap.to(rings, {
        filter: "brightness(1.5)",
        scale: 1.1,
        duration: 0.3,
      });
    } else {
      gsap.to("[data-float]", { x: 0, duration: 0.5, ease: "power2.out" });
      if (rings.length) gsap.to(rings, {
        filter: "brightness(1)",
        scale: 1,
        duration: 0.5,
      });
    }

    if (status === "scanning") {
      if (scanLines.length) gsap.fromTo(
        scanLines,
        { top: "0%" },
        { top: "100%", duration: 1.5, ease: "none", repeat: -1, overwrite: true }
      );
      gsap.to("[data-orbit]", {
        scale: 0.9,
        duration: 1,
        ease: "power2.inOut",
      });
    } else {
      if (scanLines.length) {
        gsap.killTweensOf(scanLines);
        gsap.set(scanLines, { top: "0%" });
      }
      gsap.to("[data-orbit]", { scale: 1, duration: 1, ease: "power2.inOut" });
    }

    if (status === "result") {
      gsap.to("[data-orbit] > *", {
        scale: 1.1,
        duration: 0.6,
        ease: "back.out(1.5)",
        stagger: 0.05,
      });
      gsap.to("[data-orbit] > *", {
        scale: 1,
        duration: 0.4,
        delay: 0.6,
        ease: "power2.inOut",
      });
    }

    if (status === "error") {
      gsap.to("[data-orbit] > *", {
        y: "+=10",
        duration: 0.5,
        ease: "power2.out",
      });
    }
  }, { scope: stageRef, dependencies: [status] });

  return (
    <SectionWrapper
      id="classifier"
      data-stage
      ref={stageRef}
      className="relative py-16 sm:py-20 lg:py-28 overflow-hidden bg-background-light"
    >
      {/* ── bg-organic: low-opacity textured stage background ───────────── */}
      <Asset
        src="/assets/hero/Seamless_soft_organic_blob_shapes.webp"
        alt=""
        decorative
        width={1400}
        height={1400}
        className="
          absolute inset-0 w-full h-full object-cover
          opacity-[0.035] mix-blend-multiply
          asset-shadow
        "
        data-parallax
      />

      {/* ── Leaf-branch: top-right corner frame ─────────────────────────── */}
      <Asset
        src="/assets/hero/A_curved_branch_with_five.webp"
        alt=""
        decorative
        width={360}
        height={360}
        className="
          absolute -top-10 -right-10 z-0
          w-[140px] h-[140px]
          sm:w-[200px] sm:h-[200px]
          lg:w-[300px] lg:h-[300px]
          opacity-25 object-contain
          asset-shadow
        "
        data-sway
      />

      {/* ── Leaf-branch: bottom-left corner frame ───────────────────────── */}
      <Asset
        src="/assets/hero/A_curved_branch_with_five.webp"
        alt=""
        decorative
        width={320}
        height={320}
        className="
          absolute -bottom-10 -left-10 z-0
          w-[120px] h-[120px]
          sm:w-[160px] sm:h-[160px]
          lg:w-[240px] lg:h-[240px]
          opacity-20 object-contain rotate-180
          asset-shadow
        "
        data-sway
      />

      {/* ── Orbit wrapper: all floating decorative fruits ────────────────── */}
      {/*    GSAP will own this layer in Phase B (data-orbit)               */}
      <div
        data-orbit
        aria-hidden="true"
        className="
          pointer-events-none
          absolute inset-0 z-0
          hidden lg:block
        "
      >
        {/* Floater: apple (depth-1) — left-center ───────────────── */}
        <Asset
          src="/assets/hero/A_single_whole_apple_with.webp"
          alt=""
          decorative
          width={110}
          height={110}
          className="
            absolute top-[20%] left-[2%]
            w-48 h-48 lg:w-72 lg:h-72
            object-contain asset-shadow
          "
          data-depth="1"
          data-float
        />

        {/* Floater: date (depth-1) — right-top ─────────────────── */}
        <Asset
          src="/assets/hero/Single_Date.webp"
          alt=""
          decorative
          width={100}
          height={100}
          className="
            absolute top-[15%] right-[4%]
            w-40 h-40 lg:w-60 lg:h-60
            object-contain asset-shadow
          "
          data-depth="1"
          data-float
        />

        {/* Floater: banana (depth-2) — left-bottom ─────────────── */}
        <Asset
          src="/assets/hero/A_single_banana.webp"
          alt=""
          decorative
          width={130}
          height={130}
          className="
            absolute bottom-[18%] left-[3%]
            w-[15rem] h-[15rem] lg:w-[18rem] lg:h-[18rem]
            object-contain rotate-[18deg] asset-shadow
          "
          data-depth="2"
          data-float
        />

        {/* Floater: guava (depth-3) — right-bottom ─────────────── */}
        <Asset
          src="/assets/hero/Guava_with_leaves.webp"
          alt=""
          decorative
          width={120}
          height={120}
          className="
            absolute bottom-[20%] right-[3%]
            w-[15rem] h-[15rem] lg:w-[16.5rem] lg:h-[16.5rem]
            object-contain asset-shadow
          "
          data-depth="3"
          data-float
        />
      </div>

      {/* ── health-bowl: sits right of the stage on xl only ──────────────── */}
      <div
        aria-hidden="true"
        className="
          pointer-events-none
          hidden xl:flex
          absolute right-2 bottom-16
          flex-col items-center gap-1 z-0
        "
      >
        <Asset
          src="/assets/hero/A_ceramic_bowl_of_sliced_fruits.webp"
          alt=""
          decorative
          width={160}
          height={160}
          className="w-[360px] h-[360px] object-contain rounded-full asset-shadow opacity-70"
        />
      </div>

      {/* ── Stage content ────────────────────────────────────────────────── */}
      <Container className="relative z-10">
        <div role="group" aria-label={t("label")} className="mx-auto mb-8 flex w-fit max-w-full flex-wrap gap-2 rounded-xl border border-border bg-surface p-1.5">
          {(["dates", "fruits"] as const).map(item => <button key={item} type="button" aria-pressed={mode === item} onClick={() => selectMode(item)}
            className={`min-h-11 rounded-lg px-5 text-sm font-semibold focus-ring-custom ${mode === item ? "bg-primary text-on-primary" : "text-primary hover:bg-primary/10"}`}>{t(item)}</button>)}
        </div>
        {mode === "dates" ? <AIClassifierDemo onStatusChange={setStatus} initialProfile={profile} onProfileChange={setProfile} />
          : <FruitClassifierDemo profile={profile} onProfileChange={setProfile} />}
      </Container>
    </SectionWrapper>
  );
}
