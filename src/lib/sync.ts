import { useEffect, useState } from "react";
import { STORAGE_KEY, useLottery } from "../store/lottery";
import { onTick } from "./ticker";

/** Keeps this window's store in step with the other windows of the app. */
export function useStorageSync() {
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) void useLottery.persist.rehydrate();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
}

export interface StageStatus {
  at: number;
  fullscreen: boolean;
  /** The stage window has had a click or key press, so it may play sound. */
  audio: boolean;
  videoReady: boolean;
  videoMuted: boolean;
  floating: boolean;
}

/** Facts only the stage window knows; its components write them here. */
export const stageFacts = { videoReady: false, videoMuted: false, floating: false };

const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("pitch-lotterie");
const STALE_MS = 3000;

/** Stage window: tell the control window once a second that we are alive. */
export function useStageBeacon() {
  useEffect(() => {
    let last = 0;
    const send = () => {
      const now = Date.now();
      if (now - last < 900) return;
      last = now;
      const status: StageStatus = {
        at: now,
        fullscreen: Boolean(document.fullscreenElement),
        audio: navigator.userActivation?.hasBeenActive ?? true,
        ...stageFacts,
      };
      channel?.postMessage(status);
    };
    send();
    return onTick(send);
  }, []);
}

/** Control window: latest stage status, or null when no stage is open. */
export function useStageStatus(): StageStatus | null {
  const [status, setStatus] = useState<StageStatus | null>(null);
  useEffect(() => {
    if (!channel) return;
    const onMessage = (e: MessageEvent<StageStatus>) => setStatus(e.data);
    channel.addEventListener("message", onMessage);
    const stop = onTick(() => setStatus((s) => (s && Date.now() - s.at > STALE_MS ? null : s)));
    return () => {
      channel.removeEventListener("message", onMessage);
      stop();
    };
  }, []);
  return status;
}
