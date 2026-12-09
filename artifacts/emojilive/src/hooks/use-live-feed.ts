import { useCallback, useEffect, useRef, useState } from "react";
import { useGetLiveEvents, getGetLiveEventsQueryKey, type LiveEvent, type Connection } from "@workspace/api-client-react";

export function useLiveFeed(onEvent?: (e: LiveEvent) => void, enabled = true) {
  const [cursor, setCursor] = useState<number | undefined>(undefined);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const seen = useRef(new Set<number>());
  const primed = useRef(false);
  const cbRef = useRef(onEvent);
  cbRef.current = onEvent;
  const params = cursor === undefined ? undefined : { after: cursor };
  const q = useGetLiveEvents(params, { query: { enabled, refetchInterval: 1500, queryKey: getGetLiveEventsQueryKey(params) } });
  const [meta, setMeta] = useState<{ connection?: Connection; liveCount: number; testCount: number; chatCount: number }>({ liveCount: 0, testCount: 0, chatCount: 0 });

  const push = useCallback((list: LiveEvent[], animate: boolean) => {
    const fresh = list.filter((e) => !seen.current.has(e.id)).sort((a, b) => a.id - b.id);
    if (!fresh.length) return;
    fresh.forEach((e) => seen.current.add(e.id));
    if (seen.current.size > 500) seen.current = new Set(Array.from(seen.current).slice(-300));
    setEvents((p) => [...fresh.slice().reverse(), ...p].slice(0, 100));
    if (animate) fresh.forEach((e) => cbRef.current?.(e));
  }, []);

  useEffect(() => {
    const d = q.data;
    if (!d) return;
    push(d.events, primed.current);
    if (!primed.current) {
      // A creator switches from Studio to Stage after connecting. Play fresh LIVE
      // events from that transition, but never replay old activity or old tests.
      d.events.filter((event) => (event.source === "live" || event.source === "demo") && Date.now() - Date.parse(event.createdAt) < 6000)
        .slice(-3).forEach((event) => cbRef.current?.(event));
    }
    primed.current = true;
    setMeta({ connection: d.connection, liveCount: d.liveCount, testCount: d.testCount, chatCount: d.chatCount });
    setCursor((c) => (c === undefined || d.cursor > c ? d.cursor : c));
  }, [q.data, push]);

  const ingest = useCallback((e: LiveEvent) => push([e], true), [push]);

  return { events, ingest, ...meta, isLoading: q.isLoading && !primed.current, error: q.error, refetch: q.refetch };
}
