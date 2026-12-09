import { useQueryClient } from "@tanstack/react-query";
import { useUpdateStudio, getGetStudioQueryKey, useTestEffect, type StudioInput, type LiveEvent } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { errMsg } from "@/lib/live";
import { useState } from "react";

export function useSaveStudio() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const m = useUpdateStudio();
  const save = (data: StudioInput, success?: string) =>
    m.mutateAsync({ data }).then((s) => {
      qc.setQueryData(getGetStudioQueryKey(), s);
      void qc.invalidateQueries({ queryKey: getGetStudioQueryKey() });
      if (success) toast({ title: success });
      return s;
    }).catch((e) => { toast({ title: "Couldn't save", description: errMsg(e), variant: "destructive" }); throw e; });
  return { save, isPending: m.isPending };
}

export function useFireTest(onEvent: (e: LiveEvent) => void) {
  const { toast } = useToast();
  const m = useTestEffect();
  const [testingId, setTestingId] = useState<string | null>(null);
  const fire = (effectId: string, emoji?: string) => {
    setTestingId(effectId);
    m.mutate({ data: { effectId, ...(emoji ? { emoji } : {}) } }, {
      onSuccess: (ev) => onEvent(ev),
      onError: (e) => toast({ title: "Test didn't fire", description: errMsg(e), variant: "destructive" }),
      onSettled: () => setTestingId(null),
    });
  };
  return { fire, testingId };
}
