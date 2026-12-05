"use client";

import React, { useState, createContext, useContext, useEffect } from "react";
import { useTranslations } from "next-intl";

/** Shape of a single /api/classify response used by the live loop */
export interface LiveClassifyResult {
  variety: string;
  confidence: number;
  all_probabilities: Record<string, number>;
  is_date?: boolean;
  non_date_reason?: string | null;
  message?: string | null;
}

interface LiveDemoContextType {
  isLiveDemo: boolean;
  setIsLiveDemo: (val: boolean) => void;
  capturedImage: { blob: Blob; url: string } | null;
  setCapturedImage: (data: { blob: Blob; url: string } | null) => void;
  liveResult: LiveClassifyResult | null;
  setLiveResult: (r: LiveClassifyResult | null) => void;
  isLiveRetrying: boolean;
  setIsLiveRetrying: (v: boolean) => void;
}

export const LiveDemoContext = createContext<LiveDemoContextType>({
  isLiveDemo: false,
  setIsLiveDemo: () => {},
  capturedImage: null,
  setCapturedImage: () => {},
  liveResult: null,
  setLiveResult: () => {},
  isLiveRetrying: false,
  setIsLiveRetrying: () => {},
});

export function useLiveDemo() {
  return useContext(LiveDemoContext);
}

interface LiveDemoLayoutProps {
  children: React.ReactNode;
  rightPanel: React.ReactNode;
}

export default function LiveDemoLayout({ children, rightPanel }: LiveDemoLayoutProps) {
  const t = useTranslations("liveDemo");
  const [isLiveDemo, setIsLiveDemo] = useState(false);
  const [capturedImage, setCapturedImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [liveResult, setLiveResult] = useState<LiveClassifyResult | null>(null);
  const [isLiveRetrying, setIsLiveRetrying] = useState(false);

  // Clean up captured image and live result when exiting live demo
  useEffect(() => {
    if (isLiveDemo) {
      return () => {
        setCapturedImage(null);
        setLiveResult(null);
        setIsLiveRetrying(false);
      };
    }
  }, [isLiveDemo]);

  return (
    <LiveDemoContext.Provider value={{ isLiveDemo, setIsLiveDemo, capturedImage, setCapturedImage, liveResult, setLiveResult, isLiveRetrying, setIsLiveRetrying }}>
      <div className={isLiveDemo ? "pb-[max(15rem,min(48dvh,32rem))] lg:pb-0 lg:mr-[480px] xl:mr-[540px] lg:ml-20" : ""}>
        {children}
      </div>
      
      {isLiveDemo && (
        <div role="region" aria-label={t("liveCamera")} className="fixed inset-x-0 bottom-0 z-[60] flex h-[min(48dvh,32rem)] min-h-60 flex-col overflow-hidden rounded-t-2xl border-t border-border bg-black shadow-2xl lg:inset-y-0 lg:start-auto lg:end-0 lg:h-dvh lg:w-[480px] lg:rounded-none lg:border-t-0 lg:border-s xl:w-[540px]">
          {rightPanel}
        </div>
      )}
    </LiveDemoContext.Provider>
  );
}
