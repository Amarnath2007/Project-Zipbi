/**
 * ============================================================================
 * ZIPBI: SECURE SUPER ADMIN PROVISIONING SCRIPT
 * ============================================================================
 * Usage:
 *   SUPABASE_SERVICE_ROLE_KEY="your-service-role-key" \
 *   ZIPBI_OFFICIAL_PASSWORD="password1" \
 *   AVEREN_TECH_PASSWORD="password2" \
 *   node scripts/provision-super-admins.mjs
 *
 * Alternatively, run interactively:
 *   node scripts/provision-super-admins.mjs
 * (The script will prompt securely for any missing values without echoing passwords)
 *
 * SECURITY:
 *   - Never prints passwords in logs or terminal output.
 *   - Does not store credentials in files.
 *   - Validates that public.admins.id matches auth.users.id.
 *   - Idempotent: safely creates or updates without creating duplicates.
 * ============================================================================
 */

import { createClient } from '@supabase/supabase-js';
import readline from 'readline';
import fs from 'fs';
import path from 'path';

// Helper to read .env file for Supabase URL if not set in environment
function getEnvValue(key) {
  if (process.env[key]) return process.env[key];
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf-8');
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (trimmed.startsWith('#') || !trimmed.includes('=')) continue;
        const [k, ...v] = trimmed.split('=');
        if (k.trim() === key) return v.join('=').trim().replace(/^["']|["']$/g, '');
      }
    }
  } catch {
    // Return empty string if .env is missing or cannot be read
  }
  return '';
}

// Prompt securely in terminal
function promptSecret(query) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    // Mask input in terminal
    process.stdout.write(query);
    const stdin = process.stdin;
    const oldRawMode = stdin.isRaw;
    if (stdin.isTTY) {
      stdin.setRawMode(true);
    }

    let input = '';
    const onData = (char) => {
      char = char.toString('utf-8');
      switch (char) {
        case '\n':
        case '\r':
        case '\u0004':
          stdin.removeListener('data', onData);
          if (stdin.isTTY) stdin.setRawMode(oldRawMode);
          process.stdout.write('\n');
          rl.close();
          resolve(input);
          break;
        case '\u0003': // Ctrl+C
          if (stdin.isTTY) stdin.setRawMode(oldRawMode);
          process.exit(1);
          break;
        case '\u0008':
        case '\u007F': // Backspace
          if (input.length > 0) {
            input = input.slice(0, -1);
            process.stdout.write('\b \b');
          }
          break;
        default:
          input += char;
          process.stdout.write('*');
          break;
      }
    };

    stdin.on('data', onData);
  });
}

function promptPlain(query) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(query, (ans) => {
      rl.close();
      resolve(ans.trim());
    });
  });
}

async function main() {
  console.log('\n============================================================');
  console.log('   ZIPBI – SUPER ADMIN SECURE PROVISIONING UTILITY');
  console.log('============================================================\n');

  let supabaseUrl = process.env.SUPABASE_URL || getEnvValue('VITE_SUPABASE_URL');
  let serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl) {
    supabaseUrl = await promptPlain('Enter SUPABASE_URL: ');
  }

  if (!serviceRoleKey) {
    serviceRoleKey = await promptSecret('Enter SUPABASE_SERVICE_ROLE_KEY: ');
    if (!serviceRoleKey) {
      console.error('\n✖ Error: SUPABASE_SERVICE_ROLE_KEY is required for server-side user provisioning.');
      process.exit(1);
    }
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const targetAccounts = [
    {
      email: 'zipbi.official@gmail.com',
      fullName: 'ZipBi Official',
      envPassKey: 'ZIPBI_OFFICIAL_PASSWORD',
    },
    {
      email: 'averen.tech@gmail.com',
      fullName: 'Averen Tech',
      envPassKey: 'AVEREN_TECH_PASSWORD',
    },
  ];

  console.log('\nChecking target accounts:');
  for (const acct of targetAccounts) {
    console.log(` - ${acct.email} (${acct.fullName})`);
  }
  console.log('');

  for (const acct of targetAccounts) {
    let password = process.env[acct.envPassKey];
    if (!password) {
      password = await promptSecret(`Enter password for ${acct.email}: `);
      if (!password || password.length < 8) {
        console.error(`\n✖ Error: A strong password (at least 8 characters) is required for ${acct.email}.`);
        process.exit(1);
      }
    }

    process.stdout.write(`Provisioning ${acct.email}... `);

    try {
      // 1. Check if user already exists in auth.users
      const { data: usersList, error: listErr } = await supabaseAdmin.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });

      if (listErr) {
        throw new Error(`Failed to query auth.users: ${listErr.message}`);
      }

      const existingUser = usersList.users.find(
        (u) => u.email?.toLowerCase() === acct.email.toLowerCase()
      );

      let userId;

      if (existingUser) {
        // Update existing user with provided password and confirmed status
        const { data: updated, error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(
          existingUser.id,
          {
            password,
            email_confirm: true,
            app_metadata: { role: 'SUPER_ADMIN', provider: 'email', providers: ['email'] },
            user_metadata: { full_name: acct.fullName, role: 'SUPER_ADMIN' },
          }
        );

        if (updateErr) {
          throw new Error(`Failed to update auth user: ${updateErr.message}`);
        }

        userId = updated.user.id;
      } else {
        // Create new user in auth.users
        const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
          email: acct.email.toLowerCase(),
          password,
          email_confirm: true,
          app_metadata: { role: 'SUPER_ADMIN', provider: 'email', providers: ['email'] },
          user_metadata: { full_name: acct.fullName, role: 'SUPER_ADMIN' },
        });

        if (createErr) {
          throw new Error(`Failed to create auth user: ${createErr.message}`);
        }

        userId = created.user.id;
      }

      // 2. Upsert corresponding record into public.admins
      // Ensure id matches auth.users.id, role = 'SUPER_ADMIN', status = 'active'
      const { error: adminErr } = await supabaseAdmin
        .from('admins')
        .upsert(
          {
            id: userId,
            email: acct.email.toLowerCase(),
            full_name: acct.fullName,
            role: 'SUPER_ADMIN',
            status: 'active',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'email' }
        );

      if (adminErr) {
        throw new Error(`Failed to upsert public.admins: ${adminErr.message}`);
      }

      console.log(`✔ SUCCESS [ID: ${userId}]`);
    } catch (err) {
      console.log(`✖ FAILED`);
      console.error(`  Reason: ${err.message}`);
    }
  }

  console.log('\n============================================================');
  console.log('   PROVISIONING COMPLETED SECURELY');
  console.log('============================================================\n');
}

main().catch((err) => {
  console.error('\nFatal error during provisioning:', err.message);
  process.exit(1);
});
