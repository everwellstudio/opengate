// OpenGate Supabase connection. The publishable key is designed for browser use.
const OPENGATE_SUPABASE_URL = "https://exlkvrzcetvnmmycdxhs.supabase.co";
const OPENGATE_SUPABASE_KEY = "sb_publishable_PMzFJsyzSqeB3PFdtcaXvw_yj7WDsUJ";
if (!window.supabase) throw new Error("Supabase library did not load.");
window.og = window.supabase.createClient(OPENGATE_SUPABASE_URL, OPENGATE_SUPABASE_KEY);
