"use client";

import React, { useState, createContext, useContext, useEffect } from "react";

interface LiveDemoContextType {
  isLiveDemo: boolean;
  setIsLiveDemo: (val: boolean) => void;
  capturedImage: { blob: Blob; url: string } | null;
  setCapturedImage: (data: { blob: Blob; url: string } | null) => void;
}

export const LiveDemoContext = createContext<LiveDemoContextType>({
  isLiveDemo: false,
  setIsLiveDemo: () => {},
  capturedImage: null,
  setCapturedImage: () => {},
});

export function useLiveDemo() {
  return useContext(LiveDemoContext);
}

interface LiveDemoLayoutProps {
  children: React.ReactNode;
  rightPanel: React.ReactNode;
}

export default function LiveDemoLayout({ children, rightPanel }: LiveDemoLayoutProps) {
  const [isLiveDemo, setIsLiveDemo] = useState(false);
  const [capturedImage, setCapturedImage] = useState<{ blob: Blob; url: string } | null>(null);

  // Auto-exit if viewport drops below lg
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024 && isLiveDemo) {
        setIsLiveDemo(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isLiveDemo]);

  // Clean up captured image when exiting live demo
  useEffect(() => {
    if (isLiveDemo) {
      return () => setCapturedImage(null);
    }
  }, [isLiveDemo]);

  return (
    <LiveDemoContext.Provider value={{ isLiveDemo, setIsLiveDemo, capturedImage, setCapturedImage }}>
      <div className={isLiveDemo ? "lg:mr-[480px] xl:mr-[540px] lg:ml-20" : ""}>
        {children}
      </div>
      
      {isLiveDemo && (
        <div className="hidden lg:flex fixed top-0 right-0 h-screen w-[480px] xl:w-[540px] border-l border-border/10 bg-white shadow-2xl flex-col z-[60]">
          {rightPanel}
        </div>
      )}
    </LiveDemoContext.Provider>
  );
}
