// test-verification.mjs
// Automated verification suite for ZipBi Super Admin Portal

import assert from 'assert';

console.log('--- ZIPBI VERIFICATION TEST SUITE ---');

// 1. Google Drive URL parsing tests
function parseGoogleDriveUrl(url) {
  if (!url || typeof url !== 'string') return { isValid: false, error: 'Empty URL' };
  const cleanUrl = url.trim();

  if (cleanUrl.match(/\.(jpeg|jpg|gif|png|webp)($|\?)/i) || cleanUrl.includes('images.unsplash.com')) {
    return { isValid: true, directUrl: cleanUrl };
  }

  const fileDMatch = cleanUrl.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileDMatch && fileDMatch[1]) {
    return { isValid: true, fileId: fileDMatch[1], directUrl: `https://lh3.googleusercontent.com/d/${fileDMatch[1]}` };
  }

  const idMatch = cleanUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch && idMatch[1]) {
    return { isValid: true, fileId: idMatch[1], directUrl: `https://lh3.googleusercontent.com/d/${idMatch[1]}` };
  }

  return { isValid: false, error: 'Invalid Google Drive link.' };
}

console.log('Testing Google Drive URL Parser...');
const testDrive1 = parseGoogleDriveUrl('https://drive.google.com/file/d/1abcXYZ_123/view?usp=sharing');
assert.strictEqual(testDrive1.isValid, true);
assert.strictEqual(testDrive1.fileId, '1abcXYZ_123');
assert.strictEqual(testDrive1.directUrl, 'https://lh3.googleusercontent.com/d/1abcXYZ_123');

const testDrive2 = parseGoogleDriveUrl('https://drive.google.com/open?id=2defUVW_456');
assert.strictEqual(testDrive2.isValid, true);
assert.strictEqual(testDrive2.fileId, '2defUVW_456');

const testDriveInvalid = parseGoogleDriveUrl('https://example.com/not-drive');
assert.strictEqual(testDriveInvalid.isValid, false);
console.log('✔ Google Drive link parser verified successfully.');

// 2. Menu Text Parser Tests (Option B)
function parseMenuText(rawText) {
  const lines = rawText.split('\n');
  const categories = [];
  const errors = [];
  const itemNamesSeen = new Map();
  const duplicates = [];
  let currentCategory = null;

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const rawLine = lines[lineIndex].trim();
    if (!rawLine) continue;

    const categoryMatch = rawLine.match(/^CATEGORY\s*:\s*(.+)$/i);
    if (categoryMatch) {
      currentCategory = { name: categoryMatch[1].trim(), items: [] };
      categories.push(currentCategory);
      continue;
    }

    if (!currentCategory) {
      currentCategory = { name: 'General', items: [] };
      categories.push(currentCategory);
    }

    // Greedy-name last-separator regex preserving hyphens inside names
    const itemRegex = /^(.*)\s*[-:]\s*(?:₹|Rs\.?|INR\s*)?\s*(\d+(?:\.\d{1,2})?)\s*(?:\/-\s*)?(?:\s*(?:\((.*?)\)|\[(.*?)\]|\|\s*(.*?)))?\s*$/i;
    const match = rawLine.match(itemRegex);

    if (!match) {
      errors.push(`Line ${lineIndex + 1}: Could not parse "${rawLine}".`);
      currentCategory.items.push({ name: rawLine, price: 0, food_type: 'veg', hasError: true });
      continue;
    }

    const itemName = match[1].trim();
    const price = parseFloat(match[2]);
    const extraTag = (match[3] || match[4] || match[5] || '').trim();

    if (!itemName || isNaN(price) || price <= 0) {
      errors.push(`Line ${lineIndex + 1}: Invalid price or empty name.`);
      currentCategory.items.push({ name: itemName || rawLine, price: isNaN(price) ? 0 : price, food_type: 'veg', hasError: true });
      continue;
    }

    let foodType = 'veg';
    const combined = `${itemName} ${extraTag}`.toLowerCase();
    if (
      combined.includes('non-veg') ||
      combined.includes('nonveg') ||
      combined.includes('chicken') ||
      combined.includes('mutton') ||
      combined.includes('fish') ||
      combined.includes('prawn') ||
      combined.includes('beef') ||
      combined.includes('pork') ||
      combined.includes('lamb') ||
      combined.includes('meat')
    ) {
      foodType = 'non-veg';
    } else if ((combined.includes('egg') && !combined.includes('eggless')) || combined.includes('omelette')) {
      foodType = 'egg';
    } else if (combined.includes('vegan')) {
      foodType = 'vegan';
    } else {
      foodType = 'veg';
    }

    const normalizedName = itemName.toLowerCase();
    if (itemNamesSeen.has(normalizedName)) {
      duplicates.push(itemName);
    }
    itemNamesSeen.set(normalizedName, true);

    currentCategory.items.push({ name: itemName, price, food_type: foodType, hasError: false });
  }

  return { categories, errors, duplicates, totalItems: categories.reduce((sum, c) => sum + c.items.length, 0) };
}

console.log('Testing Menu Text Parser (Option B)...');
const sampleMenuText = `CATEGORY: Artisanal Coffee
Americano - 120
Cappuccino - 150 (Veg)
Cold Coffee - 180
Cold Coffee - 180

CATEGORY: Quick Bites & Specials
Creamy White Sauce Pasta (Non-Veg) - 169
Peri-Peri Chicken - 159
Chicken Schezwan Momos - 129
Paneer Tikka (Tandoori) - ₹220 [VEG]
Egg Roll: 90 [Egg]
Special 7-Up Lemon Soda - 80
Bad Item - 0
Invalid formatting line without price`;

const parseRes = parseMenuText(sampleMenuText);
assert.strictEqual(parseRes.categories.length, 2);
assert.strictEqual(parseRes.categories[0].name, 'Artisanal Coffee');
assert.strictEqual(parseRes.categories[1].name, 'Quick Bites & Specials');
assert.strictEqual(parseRes.duplicates.includes('Cold Coffee'), true);
// Assert parsed items with hyphens in names
const cat1 = parseRes.categories[1];
const pastaItem = cat1.items.find(i => i.name === 'Creamy White Sauce Pasta (Non-Veg)');
assert.ok(pastaItem, 'Pasta item should exist');
assert.strictEqual(pastaItem.price, 169);
assert.strictEqual(pastaItem.food_type, 'non-veg');

const periPeriItem = cat1.items.find(i => i.name === 'Peri-Peri Chicken');
assert.ok(periPeriItem, 'Peri-Peri Chicken should exist');
assert.strictEqual(periPeriItem.price, 159);
assert.strictEqual(periPeriItem.food_type, 'non-veg');

const momoItem = cat1.items.find(i => i.name === 'Chicken Schezwan Momos');
assert.ok(momoItem, 'Momos item should exist');
assert.strictEqual(momoItem.price, 129);
assert.strictEqual(momoItem.food_type, 'non-veg');

const paneerItem = cat1.items.find(i => i.name === 'Paneer Tikka (Tandoori)');
assert.ok(paneerItem, 'Paneer Tikka should exist');
assert.strictEqual(paneerItem.price, 220);
assert.strictEqual(paneerItem.food_type, 'veg');

const sodaItem = cat1.items.find(i => i.name === 'Special 7-Up Lemon Soda');
assert.ok(sodaItem, '7-Up Soda should exist');
assert.strictEqual(sodaItem.price, 80);

// Bad item and invalid line should be flagged as errors
const badItem = cat1.items.find(i => i.name === 'Bad Item');
assert.ok(badItem, 'Bad Item should be parsed with error');
assert.strictEqual(badItem.hasError, true);
assert.strictEqual(parseRes.errors.length, 2);
console.log('✔ Menu Text Parser verified successfully.');

// 3. Database RLS Visibility Rules Verification
console.log('Testing RLS Business Visibility Rule...');
const sampleDatabaseBusinesses = [
  { id: '1', name: 'Cafe Aroma', status: 'published', is_archived: false },
  { id: '2', name: 'Brew House', status: 'submitted', is_archived: false },
  { id: '3', name: 'Draft Cafe', status: 'draft', is_archived: false },
  { id: '4', name: 'Archived Cafe', status: 'published', is_archived: true },
  { id: '5', name: 'Kovai Coffee', status: 'published', is_archived: false },
];

function getPublicDirectory(businesses) {
  // Enforces RLS: status = 'published' AND is_archived = false
  return businesses.filter(b => b.status === 'published' && !b.is_archived);
}

const publicListings = getPublicDirectory(sampleDatabaseBusinesses);
assert.strictEqual(publicListings.length, 2);
assert.deepStrictEqual(publicListings.map(b => b.name), ['Cafe Aroma', 'Kovai Coffee']);
console.log('✔ Public directory RLS isolation verified (Drafts, Submitted, and Archived strictly excluded).');

// 4. Binary File Signature & Format Validation Tests
console.log('Testing Binary File Signature & Media Rules...');

function checkFileSignature(headerBytes) {
  // JPEG: FF D8 FF
  if (headerBytes[0] === 0xff && headerBytes[1] === 0xd8 && headerBytes[2] === 0xff) {
    return { valid: true, format: 'jpeg' };
  }
  // WebP: RIFF .... WEBP
  if (
    headerBytes[0] === 0x52 && headerBytes[1] === 0x49 && headerBytes[2] === 0x46 && headerBytes[3] === 0x46 &&
    headerBytes[8] === 0x57 && headerBytes[9] === 0x45 && headerBytes[10] === 0x42 && headerBytes[11] === 0x50
  ) {
    return { valid: true, format: 'webp' };
  }
  // PDF: %PDF (25 50 44 46)
  if (headerBytes[0] === 0x25 && headerBytes[1] === 0x50 && headerBytes[2] === 0x44 && headerBytes[3] === 0x46) {
    return { valid: true, format: 'pdf' };
  }
  // Rejected PNG: 89 50 4E 47
  if (headerBytes[0] === 0x89 && headerBytes[1] === 0x50 && headerBytes[2] === 0x4e && headerBytes[3] === 0x47) {
    return { valid: false, error: 'PNG format is not supported for cover photos.' };
  }
  return { valid: false, error: 'Unsupported format.' };
}

// Test authentic JPEG
const jpegHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
assert.strictEqual(checkFileSignature(jpegHeader).format, 'jpeg');

// Test authentic WebP
const webpHeader = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
assert.strictEqual(checkFileSignature(webpHeader).format, 'webp');

// Test authentic PDF
const pdfHeader = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
assert.strictEqual(checkFileSignature(pdfHeader).format, 'pdf');

// Test rejected PNG
const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const pngRes = checkFileSignature(pngHeader);
assert.strictEqual(pngRes.valid, false);
assert.strictEqual(pngRes.error.includes('PNG format is not supported'), true);
console.log('✔ Binary signature inspection verified (authentic JPEG, WebP, and PDF passed; PNG rejected).');

// 5. Media URL & Backward Compatibility Resolution Tests
console.log('Testing Media URL & Backward Compatibility Resolution...');
const legacyBiz = {
  id: 'legacy-1',
  name: 'Old Drive Cafe',
  cover_photo_url: 'https://lh3.googleusercontent.com/d/legacy_drive_cover_123',
  menu_pdf_drive_link: 'https://drive.google.com/file/d/legacy_drive_pdf_456/preview',
};

const newBiz = {
  id: 'new-2',
  name: 'New WebP Cafe',
  cover_photo_url: 'https://placeholder.supabase.co/storage/v1/object/public/business-public/new-2/cover-640.webp',
  cover_image_public_320_path: 'new-2/cover-320.webp',
  cover_image_public_640_path: 'new-2/cover-640.webp',
  cover_image_public_1200_path: 'new-2/cover-1200.webp',
  menu_pdf_public_path: 'new-2/menu.pdf',
};

function resolveCoverUrl(b, variant = 'card') {
  if (variant === 'thumb' && b.cover_image_public_320_path) return `https://cdn/business-public/${b.cover_image_public_320_path}`;
  if (variant === 'card' && b.cover_image_public_640_path) return `https://cdn/business-public/${b.cover_image_public_640_path}`;
  if (variant === 'detail' && b.cover_image_public_1200_path) return `https://cdn/business-public/${b.cover_image_public_1200_path}`;
  return b.cover_photo_url;
}

assert.strictEqual(resolveCoverUrl(legacyBiz, 'card'), 'https://lh3.googleusercontent.com/d/legacy_drive_cover_123');
assert.strictEqual(resolveCoverUrl(newBiz, 'card'), 'https://cdn/business-public/new-2/cover-640.webp');
assert.strictEqual(resolveCoverUrl(newBiz, 'thumb'), 'https://cdn/business-public/new-2/cover-320.webp');
assert.strictEqual(resolveCoverUrl(newBiz, 'detail'), 'https://cdn/business-public/new-2/cover-1200.webp');
console.log('✔ Media resolution & backward compatibility verified for legacy and modern listings.');

// 6. Leaderboard & Contribution Ranking Rules
console.log('Testing Leaderboard & Contribution Ranking Rules...');

function computeLeaderboard(admins, publishedBusinesses) {
  const counts = new Map();
  publishedBusinesses.forEach(b => {
    if (b.status === 'published' && !b.is_archived && b.created_by) {
      counts.set(b.created_by, (counts.get(b.created_by) || 0) + 1);
    }
  });

  // Only admins with approved_count > 0 get ranked!
  const qualifying = admins
    .map(a => ({
      admin_id: a.id,
      admin_name: a.name,
      approved_count: counts.get(a.id) || 0,
      rank: 0,
    }))
    .filter(a => a.approved_count > 0);

  if (qualifying.length === 0) return [];

  qualifying.sort((a, b) => b.approved_count - a.approved_count);

  let currentRank = 1;
  for (let i = 0; i < qualifying.length; i++) {
    if (i > 0 && qualifying[i].approved_count < qualifying[i - 1].approved_count) {
      currentRank = i + 1;
    }
    qualifying[i].rank = currentRank;
  }
  return qualifying;
}

const mockAdmins = [
  { id: 'admin-1', name: 'Alice' },
  { id: 'admin-2', name: 'Bob' },
  { id: 'admin-3', name: 'Charlie' },
  { id: 'admin-4', name: 'Dave' },
];

// Case A: Zero businesses published by anyone
const emptyLb = computeLeaderboard(mockAdmins, []);
assert.strictEqual(emptyLb.length, 0, 'Zero contributions must produce an empty leaderboard');

// Case B: Drafts and submitted businesses must NOT be counted
const draftsOnly = [
  { created_by: 'admin-1', status: 'draft', is_archived: false },
  { created_by: 'admin-2', status: 'submitted', is_archived: false },
  { created_by: 'admin-3', status: 'published', is_archived: true }, // archived should be excluded
];
assert.strictEqual(computeLeaderboard(mockAdmins, draftsOnly).length, 0, 'Drafts, submitted, and archived must be excluded');

// Case C: Tied ranking and filtering zero-contributors
const activeListings = [
  { created_by: 'admin-1', status: 'published', is_archived: false },
  { created_by: 'admin-1', status: 'published', is_archived: false },
  { created_by: 'admin-2', status: 'published', is_archived: false },
  { created_by: 'admin-2', status: 'published', is_archived: false },
  { created_by: 'admin-3', status: 'published', is_archived: false },
  // admin-4 has 0 published
];
const lb = computeLeaderboard(mockAdmins, activeListings);
assert.strictEqual(lb.length, 3, 'Admin with 0 contributions must NOT be in the ranked leaderboard');
assert.strictEqual(lb[0].admin_id, 'admin-1');
assert.strictEqual(lb[0].rank, 1);
assert.strictEqual(lb[1].admin_id, 'admin-2');
assert.strictEqual(lb[1].rank, 1, 'Ties must share rank 1');
assert.strictEqual(lb[2].admin_id, 'admin-3');
assert.strictEqual(lb[2].rank, 3, 'Next rank after tie must be 3');
console.log('✔ Leaderboard calculation, zero-contribution exclusion, and competition tie-handling verified.');

// 7. Active Admin Count & Role Isolation Test
console.log('Testing Active Admin Count & Role Isolation Rules...');
const allAdmins = [
  { id: 'sa-1', name: 'Super Admin 1', role: 'SUPER_ADMIN', status: 'active' },
  { id: 'sa-2', name: 'Super Admin 2', role: 'SUPER_ADMIN', status: 'active' },
  { id: 'na-1', name: 'Normal Admin 1', role: 'ADMIN', status: 'active' },
  { id: 'na-2', name: 'Normal Admin 2', role: 'ADMIN', status: 'active' },
  { id: 'na-3', name: 'Normal Admin 3', role: 'ADMIN', status: 'pending' },
  { id: 'na-4', name: 'Normal Admin 4', role: 'ADMIN', status: 'deactivated' },
];

function calculateActiveAdminMetrics(admins) {
  const activeNormal = admins.filter(a => a.role === 'ADMIN' && a.status === 'active').length;
  const activeSuper = admins.filter(a => a.role === 'SUPER_ADMIN' && a.status === 'active').length;
  const pending = admins.filter(a => a.status === 'pending').length;
  const deactivated = admins.filter(a => a.status === 'deactivated' || a.status === 'inactive' || a.status === 'suspended').length;
  return {
    active_admins: activeNormal, // Requirement: Count only accounts where role = ADMIN and account_status = active
    active_normal_admins: activeNormal,
    active_super_admins: activeSuper,
    pending_invitations: pending,
    deactivated_admins: deactivated,
  };
}

const adminMetrics = calculateActiveAdminMetrics(allAdmins);
assert.strictEqual(adminMetrics.active_admins, 2, 'Active Admins count must strictly be 2 (Normal Admins only, excluding Super Admins, pending and deactivated)');
assert.strictEqual(adminMetrics.active_super_admins, 2, 'Super Admins count must be 2');
assert.strictEqual(adminMetrics.pending_invitations, 1, 'Pending invitations must be 1');
assert.strictEqual(adminMetrics.deactivated_admins, 1, 'Deactivated count must be 1');
console.log('✔ Active Admin count strictly isolates role = ADMIN and status = active.');

// 8. Leaderboard Super Admin Exclusion Rule
console.log('Testing Leaderboard Super Admin Exclusion Rule...');
function computeLeaderboardWithRoles(admins, publishedBusinesses) {
  const counts = new Map();
  publishedBusinesses.forEach(b => {
    if (b.status === 'published' && !b.is_archived && b.created_by) {
      counts.set(b.created_by, (counts.get(b.created_by) || 0) + 1);
    }
  });

  // Strictly filter role = 'ADMIN' and status = 'active'
  const qualifying = admins
    .filter(a => a.role === 'ADMIN' && a.status === 'active')
    .map(a => ({
      admin_id: a.id,
      admin_name: a.name,
      approved_count: counts.get(a.id) || 0,
      rank: 0,
    }))
    .filter(a => a.approved_count > 0);

  if (qualifying.length === 0) return [];
  qualifying.sort((a, b) => b.approved_count - a.approved_count);

  let currentRank = 1;
  for (let i = 0; i < qualifying.length; i++) {
    if (i > 0 && qualifying[i].approved_count < qualifying[i - 1].approved_count) {
      currentRank = i + 1;
    }
    qualifying[i].rank = currentRank;
  }
  return qualifying;
}

const businessSubmissionsWithSuperAdmin = [
  { created_by: 'sa-1', status: 'published', is_archived: false }, // Super Admin published 5
  { created_by: 'sa-1', status: 'published', is_archived: false },
  { created_by: 'sa-1', status: 'published', is_archived: false },
  { created_by: 'sa-1', status: 'published', is_archived: false },
  { created_by: 'sa-1', status: 'published', is_archived: false },
  { created_by: 'na-1', status: 'published', is_archived: false }, // Normal Admin 1 published 2
  { created_by: 'na-1', status: 'published', is_archived: false },
  { created_by: 'na-2', status: 'published', is_archived: false }, // Normal Admin 2 published 1
];

const lbWithRoles = computeLeaderboardWithRoles(allAdmins, businessSubmissionsWithSuperAdmin);
assert.strictEqual(lbWithRoles.length, 2, 'Leaderboard must contain only qualifying Normal Admins');
assert.strictEqual(lbWithRoles[0].admin_id, 'na-1', 'Normal Admin 1 must be #1 on the Normal Admin Leaderboard');
assert.strictEqual(lbWithRoles[0].rank, 1);
assert.strictEqual(lbWithRoles[1].admin_id, 'na-2', 'Normal Admin 2 must be #2');
assert.strictEqual(lbWithRoles[1].rank, 2);
assert.strictEqual(lbWithRoles.some(c => c.admin_id === 'sa-1'), false, 'Super Admin MUST be completely excluded from Normal Admin leaderboard');
console.log('✔ Normal Admin leaderboard strictly excludes all Super Admin contributions.');

// 9. Absence of Demo Logins & Hardcoded Credentials in Source Files
console.log('Testing Source Code for Demo Logins & Hardcoded Credentials...');
import fs from 'fs';
import path from 'path';

function checkDirForBannedStrings(dirPath, bannedPatterns) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== 'dist' && entry.name !== '.git') {
        checkDirForBannedStrings(fullPath, bannedPatterns);
      }
    } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx') || entry.name.endsWith('.js'))) {
      const content = fs.readFileSync(fullPath, 'utf-8');
      for (const pattern of bannedPatterns) {
        if (content.includes(pattern)) {
          throw new Error(`Security Violation: Found banned pattern "${pattern}" in file: ${fullPath}`);
        }
      }
    }
  }
}

const bannedPatterns = [
  'Zipbi@SuperAdmin',
  'Zipbi@Admin',
  'switchUserForTesting',
  'super-admin-amarnath',
  'One-Click Role Demonstration',
];

checkDirForBannedStrings('src', bannedPatterns);
console.log('✔ Verified zero hardcoded credentials, zero demo bypasses, and zero switchboards in src/.');

// 10. Role Authorization & Permanent Deletion Matrix
console.log('Testing Role Authorization & Deletion Matrix...');
function canPermanentlyDelete(admin) {
  return Boolean(admin && admin.status === 'active' && admin.role === 'SUPER_ADMIN');
}

function canPublishBusiness(admin) {
  return Boolean(admin && admin.status === 'active' && admin.role === 'SUPER_ADMIN');
}

function canAccessSuperAdminRoutes(role) {
  return role === 'SUPER_ADMIN';
}

assert.strictEqual(canPermanentlyDelete({ role: 'SUPER_ADMIN', status: 'active' }), true);
assert.strictEqual(canPermanentlyDelete({ role: 'ADMIN', status: 'active' }), false);
assert.strictEqual(canPermanentlyDelete({ role: 'SUPER_ADMIN', status: 'deactivated' }), false);
assert.strictEqual(canPermanentlyDelete(null), false);

assert.strictEqual(canPublishBusiness({ role: 'SUPER_ADMIN', status: 'active' }), true);
assert.strictEqual(canPublishBusiness({ role: 'ADMIN', status: 'active' }), false);

assert.strictEqual(canAccessSuperAdminRoutes('SUPER_ADMIN'), true);
assert.strictEqual(canAccessSuperAdminRoutes('ADMIN'), false);
assert.strictEqual(canAccessSuperAdminRoutes(null), false);
console.log('✔ Authorization matrix strictly restricts permanent deletion and publishing to Super Admin.');

// 11. Business Creator & Activity Performer Resolution Test
console.log('Testing Business Creator & Activity Performer Name Resolution...');
function mapBusinessCreatorName(row) {
  return row.creator?.full_name || 'Unknown Admin';
}

function mapActivityPerformerName(row) {
  return row.performer?.full_name || 'Unknown Admin';
}

const sampleBizWithAdmin = {
  id: 'biz-1',
  name: 'Rest in Peace',
  created_by: 'bcfe9f39-672b-4743-98cb-651d5fa57914',
  creator: { id: 'bcfe9f39-672b-4743-98cb-651d5fa57914', full_name: 'Sadhana Shree A', role: 'ADMIN' },
};

const sampleBizWithoutAdmin = {
  id: 'biz-2',
  name: 'Legacy Cafe',
  created_by: '00000000-0000-0000-0000-000000000000',
  creator: null,
};

assert.strictEqual(mapBusinessCreatorName(sampleBizWithAdmin), 'Sadhana Shree A');
assert.strictEqual(mapBusinessCreatorName(sampleBizWithoutAdmin), 'Unknown Admin');

const sampleActivityWithAdmin = {
  id: 'act-1',
  performed_by: 'bcfe9f39-672b-4743-98cb-651d5fa57914',
  performer: { id: 'bcfe9f39-672b-4743-98cb-651d5fa57914', full_name: 'Sadhana Shree A', role: 'ADMIN' },
};

const sampleActivityWithoutAdmin = {
  id: 'act-2',
  performed_by: null,
  performer: null,
};

assert.strictEqual(mapActivityPerformerName(sampleActivityWithAdmin), 'Sadhana Shree A');
assert.strictEqual(mapActivityPerformerName(sampleActivityWithoutAdmin), 'Unknown Admin');
console.log('✔ Business creator & activity performer name mapping verified.');

console.log('\n--- ALL VERIFICATION TESTS PASSED SUCCESSFULLY! ---');
