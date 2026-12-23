"use client";

import { useSyncExternalStore } from "react";

/** Lựa chọn "tắt tuyết rơi" của người xem, nhớ trên máy này. Cây thông (nút) và lớp tuyết cùng đọc. */
const KEY = "limio-xmas-snow";
const EVENT = "limio-xmas-snow";

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSnowOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useSnowOn(): boolean {
  return useSyncExternalStore(subscribe, read, () => true);
}
