import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { DEDUCTION_NAMES } from "@/lib/woflv/defaults";

/** Bezeichnungen für Abzugsflächen aus den Nutzereinstellungen (Fallback: Standardliste). */
export function useDeductionNames() {
  const [names, setNames] = useState<string[]>([...DEDUCTION_NAMES]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    void supabase
      .from("user_settings")
      .select("deduction_names")
      .maybeSingle()
      .then(({ data }) => {
        if (data?.deduction_names) setNames(data.deduction_names);
        setLoaded(true);
      });
  }, []);
  return { names, loaded };
}

export async function saveDeductionNames(names: string[]) {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Nicht angemeldet");
  const { error } = await supabase
    .from("user_settings")
    .upsert({ user_id: auth.user.id, deduction_names: names, updated_at: new Date().toISOString() });
  if (error) throw error;
}
