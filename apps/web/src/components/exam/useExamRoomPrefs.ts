"use client";

import { useCallback, useEffect, useState } from "react";
import { readFlags, readFontSize, toggleFlag, writeFlags, writeFontSize, type RoomFontSize } from "@/lib/examRoomPrefs";

/** ★ (theo lượt thi) và cỡ chữ (theo máy) của phòng thi; đọc sau khi mount để HTML máy chủ và máy khách khớp nhau. */
export function useExamRoomPrefs(attemptKey: string) {
  const [flags, setFlags] = useState<Set<string>>(() => new Set());
  const [fontSize, setFontSizeState] = useState<RoomFontSize>("md");

  useEffect(() => {
    const s = typeof window === "undefined" ? null : safeStorage();
    setFlags(readFlags(s, attemptKey));
    setFontSizeState(readFontSize(s));
  }, [attemptKey]);

  const toggle = useCallback(
    (id: string) => {
      setFlags((prev) => {
        const next = toggleFlag(prev, id);
        writeFlags(safeStorage(), attemptKey, next);
        return next;
      });
    },
    [attemptKey],
  );
  const setFontSize = useCallback((v: RoomFontSize) => {
    setFontSizeState(v);
    writeFontSize(safeStorage(), v);
  }, []);

  return { flags, toggle, fontSize, setFontSize };
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
