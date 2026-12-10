import dotenv from 'dotenv';
import { LineAccessStatus, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { getSupabaseAdmin } from '../config/supabase';

dotenv.config();

async function provisionAccount(params: {
  email: string;
  password: string;
  displayName: string;
  fullName: string;
  role: UserRole;
  contactInfo: string;
  registerReason: string;
}) {
  const supabase = getSupabaseAdmin();
  const email = params.email.trim().toLowerCase();

  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  if (listErr) throw listErr;

  let authUser = listData.users.find((u) => (u.email || '').toLowerCase() === email);

  if (!authUser) {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password: params.password,
      email_confirm: true,
      user_metadata: {
        displayName: params.displayName,
        fullName: params.fullName,
        contactInfo: params.contactInfo,
      },
    });
    if (error || !data.user) {
      throw new Error(`Failed to create Supabase user ${email}: ${error?.message}`);
    }
    authUser = data.user;
    console.log(`✅ Created Supabase Auth account: ${email}`);
  } else {
    await supabase.auth.admin.updateUserById(authUser.id, {
      password: params.password,
      email_confirm: true,
      ban_duration: 'none',
      user_metadata: {
        displayName: params.displayName,
        fullName: params.fullName,
        contactInfo: params.contactInfo,
      },
    });
    console.log(`🔄 Updated existing Supabase Auth account: ${email}`);
  }

  const dbUser = await prisma.user.upsert({
    where: { id: authUser.id },
    update: {
      email,
      displayName: params.displayName,
      fullName: params.fullName,
      contactInfo: params.contactInfo,
      registerReason: params.registerReason,
      role: params.role,
      isActive: true,
      disabledAt: null,
      disabledReason: null,
      ...(params.role === UserRole.ADMIN ? { lineAccessStatus: LineAccessStatus.APPROVED } : {}),
    },
    create: {
      id: authUser.id,
      email,
      displayName: params.displayName,
      fullName: params.fullName,
      contactInfo: params.contactInfo,
      registerReason: params.registerReason,
      role: params.role,
      isActive: true,
      lineAccessStatus:
        params.role === UserRole.ADMIN ? LineAccessStatus.APPROVED : LineAccessStatus.NONE,
      timezone: 'Asia/Bangkok',
    },
  });

  console.log(`✅ Synced PostgreSQL User [${dbUser.role}]: ${dbUser.fullName} (${dbUser.email})`);
}

async function main() {
  const ownerEmail = process.env.OWNER_EMAIL?.trim();
  const ownerMemberEmail = process.env.OWNER_MEMBER_EMAIL?.trim();
  const ownerPassword = process.env.OWNER_PASSWORD?.trim();
  const ownerFullName = process.env.OWNER_FULLNAME?.trim() || 'เจ้าของระบบ';
  const ownerDisplayName = process.env.OWNER_DISPLAYNAME?.trim() || ownerFullName;

  if (!ownerEmail || !ownerPassword) {
    console.error('❌ Please set OWNER_EMAIL and OWNER_PASSWORD inside backend/.env first.');
    process.exit(1);
  }

  console.log('🚀 Provisioning Owner Admin & Personal Member accounts...\n');

  await provisionAccount({
    email: ownerEmail,
    password: ownerPassword,
    displayName: `${ownerDisplayName} (Admin)`,
    fullName: ownerFullName,
    role: UserRole.ADMIN,
    contactInfo: ownerEmail,
    registerReason: 'เจ้าของระบบ (Admin หลัก)',
  });

  if (ownerMemberEmail && ownerMemberEmail.toLowerCase() !== ownerEmail.toLowerCase()) {
    await provisionAccount({
      email: ownerMemberEmail,
      password: ownerPassword,
      displayName: ownerDisplayName,
      fullName: ownerFullName,
      role: UserRole.USER,
      contactInfo: ownerEmail,
      registerReason: 'บัญชีสมาชิกส่วนตัวของเจ้าของระบบ',
    });
  }

  console.log('\n🎉 Provisioning completed successfully!');
}

main()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
