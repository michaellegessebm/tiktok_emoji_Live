import { useCallback, useEffect, useState } from "react";
import { readStageAudio, type StageAudioPlaylist } from "@/lib/stage-audio";

export function useStageAudio() {
  const [record, setRecord] = useState<StageAudioPlaylist>();
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [url, setUrl] = useState("");
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    readStageAudio().then((playlist) => {
      if (!active) return;
      setRecord(playlist);
      setSelectedIndex((index) => playlist?.tracks.length ? Math.min(index, playlist.tracks.length - 1) : 0);
      setError("");
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Couldn't read the saved Stage music.");
    });
    return () => { active = false; };
  }, [revision]);

  const tracks = record?.tracks ?? [];
  const currentTrack = tracks[selectedIndex];

  useEffect(() => {
    if (!currentTrack) {
      setUrl("");
      return;
    }
    const objectUrl = URL.createObjectURL(currentTrack.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [currentTrack]);

  const next = useCallback((direction = 1) => {
    const count = tracks.length;
    if (count < 2) return;
    setSelectedIndex((index) => (index + direction + count) % count);
  }, [tracks.length]);

  const select = useCallback((id: string) => {
    const index = tracks.findIndex((track) => track.id === id);
    if (index >= 0) setSelectedIndex(index);
  }, [tracks]);

  return {
    record,
    tracks,
    currentTrack,
    url,
    error,
    next,
    select,
    refresh: () => setRevision((value) => value + 1),
  };
}
