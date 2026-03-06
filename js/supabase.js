const SUPABASE_URL = 'https://kilkgxsasajglfesiwin.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_mzCwd-IRnnjBIVS7p6uBNw_WvC5dHgS';
const SUPABASE_SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtpbGtneHNhc2FqZ2xmZXNpd2luIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3Mjc2ODcyNywiZXhwIjoyMDg4MzQ0NzI3fQ.m_jWGjJolKIXKWYQLC5CLAvg6lw3lrE-QDyUbhn8TAk';

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Export for use in other scripts
window.supabaseClient = supabaseClient;
window.SUPABASE_URL = SUPABASE_URL;
window.SUPABASE_SERVICE_KEY = SUPABASE_SERVICE_KEY;
