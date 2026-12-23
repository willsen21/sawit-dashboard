import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return new Response(JSON.stringify({ error: 'Metode tidak didukung.' }), { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  const authorization = request.headers.get('Authorization')
  if (!authorization) return new Response(JSON.stringify({ error: 'Sesi masuk diperlukan.' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  const url = Deno.env.get('SUPABASE_URL')!
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const callerClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } })
  const { data: { user }, error: authError } = await callerClient.auth.getUser()
  if (authError || !user) return new Response(JSON.stringify({ error: 'Sesi tidak valid.' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  const adminClient = createClient(url, serviceRoleKey, { auth: { persistSession: false } })
  const { data: profile, error: profileError } = await adminClient.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (profileError || profile?.role !== 'owner') return new Response(JSON.stringify({ error: 'Hanya owner yang dapat mengundang admin.' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  let body: { email?: string; display_name?: string; username?: string }
  try { body = await request.json() } catch { return new Response(JSON.stringify({ error: 'Isi permintaan tidak valid.' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }) }
  const email = String(body.email || '').trim().toLowerCase()
  const displayName = String(body.display_name || '').trim()
  const username = String(body.username || '').trim()
  if (!email || !displayName || !username) return new Response(JSON.stringify({ error: 'Email, nama, dan username wajib diisi.' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, { data: { display_name: displayName, username } })
  if (error || !data.user) return new Response(JSON.stringify({ error: error?.message || 'Undangan gagal dibuat.' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  const { error: insertError } = await adminClient.from('profiles').upsert({ id: data.user.id, display_name: displayName, email, username, role: 'admin' }, { onConflict: 'id' })
  if (insertError) return new Response(JSON.stringify({ error: `Undangan terkirim, tetapi profil admin gagal disimpan: ${insertError.message}` }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
})
