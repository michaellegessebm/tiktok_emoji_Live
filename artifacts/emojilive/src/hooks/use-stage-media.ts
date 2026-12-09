import { useCallback, useEffect, useState } from "react";
import { readStageMedia, type StageMedia } from "@/lib/stage-media";

export function useStageMedia() {
  const [record, setRecord] = useState<StageMedia>();
  const [url, setUrl] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    readStageMedia().then((media) => {
      if (active) {
        setRecord(media);
        setActiveIndex(0);
        setError("");
      }
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Couldn't read saved Stage media.");
    });
    return () => { active = false; };
  }, [revision]);

  const currentItem = record?.items.length ? record.items[activeIndex % record.items.length] : undefined;

  useEffect(() => {
    if (!record?.enabled || !currentItem) {
      setUrl("");
      return;
    }
    const objectUrl = URL.createObjectURL(currentItem.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [record?.enabled, currentItem]);

  const next = useCallback(() => {
    const count = record?.items.length ?? 0;
    if (count > 1) setActiveIndex((index) => (index + 1) % count);
  }, [record?.items.length]);

  useEffect(() => {
    if (!record?.enabled || !currentItem || currentItem.kind !== "image" || record.items.length < 2) return;
    const timer = window.setTimeout(next, record.slideSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [record, currentItem, next]);

  return {
    record,
    currentItem,
    url,
    error,
    next,
    refresh: () => setRevision((value) => value + 1),
  };
}
