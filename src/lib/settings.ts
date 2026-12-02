import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { DEDUCTION_NAMES, DEFAULT_DEDUCTION_FACTORS } from "@/lib/woflv/defaults";

/** Bezeichnungen für Abzugsflächen aus den Nutzereinstellungen (Fallback: Standardliste). */
export function useDeductionNames() {
  const [names, setNames] = useState<string[]>([...DEDUCTION_NAMES]);
  const [factors, setFactors] = useState<Record<string, string>>({ ...DEFAULT_DEDUCTION_FACTORS });
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    void supabase
      .from("user_settings")
      .select("deduction_names, deduction_factors")
      .maybeSingle()
      .then(({ data }) => {
        if (data?.deduction_names) setNames(data.deduction_names);
        if (data?.deduction_factors && typeof data.deduction_factors === "object" && !Array.isArray(data.deduction_factors)) {
          setFactors(data.deduction_factors as Record<string, string>);
        }
        setLoaded(true);
      });
  }, []);
  return { names, factors, loaded };
}

export async function saveDeductionNames(names: string[], factors: Record<string, string>) {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Nicht angemeldet");
  const { error } = await supabase
    .from("user_settings")
    .upsert({ user_id: auth.user.id, deduction_names: names, deduction_factors: factors, updated_at: new Date().toISOString() });
  if (error) throw error;
}
