// Supabase Edge Function: invite-admin
// Securely invites, resends, or revokes Admin invitations via Supabase Admin Auth API + Gmail Custom SMTP
// Enforces Super Admin privileges - never exposes SERVICE_ROLE_KEY to client

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface RequestPayload {
  email?: string
  full_name?: string
  password?: string
  redirectTo?: string
  action?: 'invite' | 'resend' | 'revoke' | 'init-super-admin' | 'repair-super-admin' | 'sync-admin-profile'
  resend?: boolean
  admin_id?: string
}

serve(async (req) => {
  // 1. Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return new Response(
        JSON.stringify({ error: 'Supabase environment configuration missing on server.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey)

    // Parse payload
    const body: RequestPayload = await req.json().catch(() => ({}))
    const action = body.action || (body.resend ? 'resend' : 'invite')
    const email = body.email ? body.email.trim().toLowerCase() : ''
    const fullName = body.full_name ? body.full_name.trim() : ''

    // Determine final redirect URL for invitation acceptance
    const clientOrigin = req.headers.get('origin') || 'http://localhost:5173'
    const redirectUrl = body.redirectTo || `${clientOrigin}/auth/accept-invite`

    // =========================================================================
    // ACTION: SYNC / PROVISION ADMIN PROFILE FOR AUTHENTICATED USER
    // =========================================================================
    if (action === 'sync-admin-profile') {
      const authHeader = req.headers.get('Authorization')
      if (!authHeader) {
        return new Response(JSON.stringify({ error: 'Missing Authorization header' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      }
      const token = authHeader.replace('Bearer ', '').trim()
      const { data: { user: authUser }, error: authUserErr } = await supabaseAdmin.auth.getUser(token)
      if (authUserErr || !authUser) {
        return new Response(JSON.stringify({ error: 'Invalid user token' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      }

      const SUPER_ADMIN_EMAILS = [
        'zipbi.official@gmail.com',
        'averen.tech@gmail.com',
        'amarnath@zipbi.in'
      ]

      const isOwnerEmail = SUPER_ADMIN_EMAILS.includes(authUser.email?.toLowerCase() || '') ||
                           authUser.app_metadata?.role === 'SUPER_ADMIN'

      const assignedRole = isOwnerEmail ? 'SUPER_ADMIN' : 'ADMIN'
      const assignedName = (assignedRole === 'SUPER_ADMIN' && authUser.email?.toLowerCase().includes('averen'))
        ? 'Averen Tech'
        : (assignedRole === 'SUPER_ADMIN' && authUser.email?.toLowerCase().includes('zipbi'))
        ? 'ZipBi Official'
        : authUser.user_metadata?.full_name || (assignedRole === 'SUPER_ADMIN' ? 'Amarnath B' : 'Admin User')

      const { data: syncedAdmin, error: syncErr } = await supabaseAdmin
        .from('admins')
        .upsert({
          id: authUser.id,
          email: authUser.email,
          full_name: assignedName,
          role: assignedRole,
          status: 'active',
          updated_at: new Date().toISOString(),
        })
        .select()
        .single()

      if (syncErr) {
        return new Response(JSON.stringify({ error: syncErr.message }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      }

      return new Response(JSON.stringify({ success: true, admin: syncedAdmin }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    // =========================================================================
    // 2. VERIFY AUTHENTICATED CALLER (For all administrative actions)
    // =========================================================================
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Missing Authorization header. Sign in as Super Admin required.' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const token = authHeader.replace('Bearer ', '').trim()
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token)

    if (authError || !user) {
      return new Response(
        JSON.stringify({
          error: `Authentication failed: ${authError?.message || 'Invalid or expired user session'}. Please sign in to your Super Admin account.`
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Confirm caller has SUPER_ADMIN privileges in public.admins
    let { data: callerAdmin } = await supabaseAdmin
      .from('admins')
      .select('id, email, full_name, role, status')
      .or(`id.eq.${user.id},email.eq.${user.email}`)
      .maybeSingle()

    // Self-healing: if caller is the authenticated Super Admin, ensure profile exists in public.admins
    if (!callerAdmin) {
      const isSuperAdminEmail = SUPER_ADMIN_EMAILS.includes(user.email?.toLowerCase() || '') ||
                                user.app_metadata?.role === 'SUPER_ADMIN';

      if (isSuperAdminEmail) {
        const adminName = user.email?.toLowerCase().includes('averen')
          ? 'Averen Tech'
          : user.email?.toLowerCase().includes('zipbi')
          ? 'ZipBi Official'
          : user.user_metadata?.full_name || 'Amarnath B';

        const { data: healedAdmin } = await supabaseAdmin
          .from('admins')
          .upsert({
            id: user.id,
            email: user.email,
            full_name: adminName,
            role: 'SUPER_ADMIN',
            status: 'active',
            updated_at: new Date().toISOString(),
          }, { onConflict: 'email' })
          .select('id, email, full_name, role, status')
          .single()

        if (healedAdmin) {
          callerAdmin = healedAdmin
        }
      }
    }

    if (!callerAdmin || callerAdmin.role !== 'SUPER_ADMIN' || callerAdmin.status !== 'active') {
      return new Response(
        JSON.stringify({ error: 'Forbidden. Only active Super Admins are authorized to manage invitations.' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Keep caller admin id aligned with auth user id
    if (callerAdmin.id !== user.id) {
      await supabaseAdmin.from('admins').update({ id: user.id }).eq('email', user.email)
      callerAdmin.id = user.id
    }

    // =========================================================================
    // ACTION: REVOKE INVITATION
    // =========================================================================
    if (action === 'revoke') {
      const targetId = body.admin_id
      if (!targetId && !email) {
        return new Response(
          JSON.stringify({ error: 'admin_id or email is required to revoke an invitation.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Check that the target is a pending invitation
      let adminQuery = supabaseAdmin.from('admins').select('id, email, full_name, status')
      if (targetId) {
        adminQuery = adminQuery.eq('id', targetId)
      } else {
        adminQuery = adminQuery.eq('email', email)
      }
      const { data: targetAdmin } = await adminQuery.maybeSingle()

      if (!targetAdmin) {
        return new Response(
          JSON.stringify({ error: 'No admin record found for revocation.' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      if (targetAdmin.status !== 'pending') {
        return new Response(
          JSON.stringify({ error: 'Cannot revoke an already active or processed admin account.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Delete from auth.users (if exists)
      try {
        await supabaseAdmin.auth.admin.deleteUser(targetAdmin.id)
      } catch (authDelErr) {
        console.warn('Could not delete auth user:', authDelErr)
      }

      // Delete from public.admins
      const { error: dbDeleteErr } = await supabaseAdmin
        .from('admins')
        .delete()
        .eq('id', targetAdmin.id)
        .eq('status', 'pending')

      if (dbDeleteErr) {
        return new Response(
          JSON.stringify({ error: `Failed to remove admin profile: ${dbDeleteErr.message}` }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Log activity
      await supabaseAdmin.from('activity_logs').insert({
        performed_by: callerAdmin.id,
        action_type: 'ADMIN_INVITE_REVOKED',
        description: `Revoked pending invitation for: ${targetAdmin.full_name} (${targetAdmin.email})`,
        metadata: { revoked_email: targetAdmin.email, revoked_by: callerAdmin.email }
      })

      return new Response(
        JSON.stringify({ success: true, message: 'Invitation successfully revoked.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // =========================================================================
    // ACTION: RESEND INVITATION
    // =========================================================================
    if (action === 'resend') {
      if (!email) {
        return new Response(
          JSON.stringify({ error: 'Email is required to resend an invitation.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Verify admin exists and is pending
      const { data: existingAdmin, error: findErr } = await supabaseAdmin
        .from('admins')
        .select('*')
        .eq('email', email)
        .maybeSingle()

      if (findErr || !existingAdmin) {
        return new Response(
          JSON.stringify({ error: `No pending invitation found for ${email}.` }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      if (existingAdmin.status === 'active') {
        return new Response(
          JSON.stringify({ error: `Admin ${email} is already active. If they cannot access the system, use password recovery.` }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Clean up stale unconfirmed auth user if needed to allow fresh invite
      try {
        await supabaseAdmin.auth.admin.deleteUser(existingAdmin.id)
      } catch {
        // Ignore if user does not exist
      }

      // Re-invoke Supabase Auth inviteUserByEmail (dispatches email via configured Gmail SMTP)
      const { data: resendData, error: resendError } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
        redirectTo: redirectUrl,
        data: {
          full_name: existingAdmin.full_name,
          role: 'ADMIN',
        }
      })

      if (resendError) {
        // Rollback any auth user created if email failed
        try {
          const { data: vList } = await supabaseAdmin.auth.admin.listUsers()
          const stale = vList?.users?.find(u => u.email?.toLowerCase() === email)
          if (stale && !stale.email_confirmed_at) {
            await supabaseAdmin.auth.admin.deleteUser(stale.id)
          }
        } catch {
          // Ignore rollback failure
        }

        const errCode = (resendError as any)?.code || (resendError as any)?.status || 'SMTP_ERROR'
        return new Response(
          JSON.stringify({
            error: `Failed to deliver invitation email: ${resendError.message}`,
            code: errCode,
            status: (resendError as any)?.status || 500,
            smtp_diagnosis: {
              reason: 'Gmail SMTP authentication or connection failed in Supabase Auth.',
              checklist: [
                '1. In Google Account: Ensure 2-Step Verification is ON for zipbi.official@gmail.com.',
                '2. Use a 16-character Google App Password (without spaces) from https://myaccount.google.com/apppasswords.',
                '3. In Supabase Dashboard -> Auth -> SMTP: Host: smtp.gmail.com, Port: 465, Encryption: SSL/TLS (or Port: 587, Encryption: STARTTLS).',
                '4. Ensure User and Sender email are both "zipbi.official@gmail.com".'
              ],
              auth_logs_url: 'https://supabase.com/dashboard/project/qjrdbcvkmqhjuqmczgrn/logs/auth-logs'
            }
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const updatedId = resendData?.user?.id || existingAdmin.id

      // Update invited_at timestamp and ID if regenerated
      await supabaseAdmin
        .from('admins')
        .update({
          id: updatedId,
          invited_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('email', email)

      // Log activity
      await supabaseAdmin.from('activity_logs').insert({
        performed_by: callerAdmin.id,
        action_type: 'ADMIN_INVITE_RESENT',
        description: `Resent invitation to admin: ${existingAdmin.full_name} (${email})`,
        metadata: { email, role: 'ADMIN', user_id: updatedId }
      })

      return new Response(
        JSON.stringify({
          success: true,
          message: `Invitation email resent successfully to ${email}.`,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // =========================================================================
    // ACTION: NEW INVITATION (Default)
    // =========================================================================
    if (!email || !fullName) {
      return new Response(
        JSON.stringify({ error: 'Both full_name and email are required to invite an admin.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return new Response(
        JSON.stringify({ error: 'Please enter a valid email address.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 1. Check if user already exists in auth.users
    let existingAuthUser = null
    try {
      const { data: userListData } = await supabaseAdmin.auth.admin.listUsers()
      existingAuthUser = userListData?.users?.find(u => u.email?.toLowerCase() === email)
    } catch (listErr) {
      console.warn('[invite-admin] listUsers warning:', listErr)
    }

    // 2. Check if admin profile already exists in public.admins
    const { data: existingAdmin } = await supabaseAdmin
      .from('admins')
      .select('id, email, status, role')
      .eq('email', email)
      .maybeSingle()

    if (existingAdmin) {
      if (existingAdmin.status === 'active') {
        return new Response(
          JSON.stringify({ error: `An active admin with email "${email}" already exists.` }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      if (existingAdmin.status === 'deactivated') {
        return new Response(
          JSON.stringify({ error: `An account for "${email}" is deactivated. Please reactivate the account in the Admin Team table.` }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
    }

    // 3. Pre-invitation cleanup:
    // If an unconfirmed user exists in auth.users (e.g. from an earlier failed SMTP attempt), remove it
    // so GoTrue can cleanly create the user and generate a fresh token without collision.
    if (existingAuthUser && !existingAuthUser.email_confirmed_at) {
      console.log(`[invite-admin] Cleaning up existing unconfirmed auth user: ${existingAuthUser.id}`)
      try {
        await supabaseAdmin.auth.admin.deleteUser(existingAuthUser.id)
      } catch (delErr) {
        console.warn('[invite-admin] Note removing stale auth user:', delErr)
      }
    } else if (existingAdmin?.status === 'pending') {
      try {
        await supabaseAdmin.auth.admin.deleteUser(existingAdmin.id)
      } catch {
        // Ignore if user does not exist
      }
    }

    // 4. Call Supabase Auth Admin API inviteUserByEmail
    // Supabase Auth dispatches the invite email via the configured Gmail SMTP
    const { data: inviteData, error: inviteError } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
      redirectTo: redirectUrl,
      data: {
        full_name: fullName,
        role: 'ADMIN',
      }
    })

    if (inviteError || !inviteData?.user) {
      const errMessage = inviteError?.message || 'Error sending invite email'
      const errStatus = (inviteError as any)?.status || 500
      const errCode = (inviteError as any)?.code || (inviteError as any)?.error_code || 'SMTP_DELIVERY_FAILED'

      console.error('[invite-admin] inviteUserByEmail failed with details:', {
        message: errMessage,
        status: errStatus,
        code: errCode,
        error: inviteError,
      })

      // Rollback: delete any auth user that GoTrue might have inserted before SMTP failed
      try {
        const { data: verifyList } = await supabaseAdmin.auth.admin.listUsers()
        const createdUser = verifyList?.users?.find(u => u.email?.toLowerCase() === email)
        if (createdUser && !createdUser.email_confirmed_at) {
          console.log(`[invite-admin] Rolled back dangling auth user ${createdUser.id} created before SMTP error.`)
          await supabaseAdmin.auth.admin.deleteUser(createdUser.id)
        }
      } catch (cleanErr) {
        console.warn('[invite-admin] Error during rollback of dangling auth user:', cleanErr)
      }

      return new Response(
        JSON.stringify({
          error: `Could not send invitation: ${errMessage}.`,
          code: errCode,
          status: errStatus,
          smtp_diagnosis: {
            reason: 'Gmail SMTP authentication or connection failed in Supabase Auth.',
            checklist: [
              '1. 2-Step Verification must be turned ON for zipbi.official@gmail.com in your Google Account.',
              '2. You must use a dedicated 16-character Google App Password (not your regular Gmail password).',
              '3. Enter the 16 characters WITHOUT spaces (e.g. abcdefghijklmnop).',
              '4. In Supabase Dashboard -> Auth -> SMTP: Host: smtp.gmail.com, Port: 465, Encryption: SSL/TLS (or Port: 587, Encryption: STARTTLS).',
              '5. Sender Email Address and User must both be "zipbi.official@gmail.com".'
            ],
            auth_logs_url: 'https://supabase.com/dashboard/project/qjrdbcvkmqhjuqmczgrn/logs/auth-logs'
          }
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const invitedUserId = inviteData.user.id

    // 5. Create or update record in public.admins with 'pending' status
    const { data: adminRecord, error: dbError } = await supabaseAdmin
      .from('admins')
      .upsert({
        id: invitedUserId,
        email: email,
        full_name: fullName,
        role: 'ADMIN',
        status: 'pending',
        invited_by: callerAdmin.id,
        invited_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'email' })
      .select()
      .single()

    if (dbError) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(invitedUserId)
      } catch {
        // Ignore rollback failure
      }

      return new Response(
        JSON.stringify({ error: `Failed to create admin profile: ${dbError.message}` }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 6. Record invitation in activity_logs
    await supabaseAdmin.from('activity_logs').insert({
      performed_by: callerAdmin.id,
      action_type: 'ADMIN_INVITED',
      description: `Invited new normal admin: ${fullName} (${email})`,
      metadata: {
        invited_email: email,
        invited_user_id: invitedUserId,
        role: 'ADMIN',
        invited_by: callerAdmin.email,
        delivery_provider: 'Gmail SMTP'
      }
    })

    // 7. Return success
    return new Response(
      JSON.stringify({
        success: true,
        message: `Admin invitation successfully sent to ${email} via Gmail SMTP.`,
        admin: adminRecord,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err: any) {
    console.error('invite-admin Edge Function error:', err)
    return new Response(
      JSON.stringify({ error: err.message || 'Internal Server Error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
