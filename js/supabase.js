import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

if (SUPABASE_URL.includes("PROJECT-ID") || SUPABASE_ANON_KEY.includes("PUBLISHABLE")) {
  throw new Error("Önce js/config.example.js dosyasını js/config.js olarak kopyalayıp Supabase bilgilerini girin.");
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
