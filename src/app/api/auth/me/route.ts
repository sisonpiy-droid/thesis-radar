import { NextRequest, NextResponse } from 'next/server';
import { isAuthSecretConfigured, resolvePrincipal } from '@/lib/platform/auth';
import { isEncryptionKeyConfigured } from '@/lib/platform/crypto';
import { getDbStatusSummary, getStorageMode } from '@/lib/platform/store';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handleGET(req: NextRequest) {
  const resolved = await resolvePrincipal(req);
  // Visitor sessions have a synthetic internal address; never present it as an account email.
  const principal = resolved.isVisitor ? { ...resolved, email: 'visitor (temporary session)' } : resolved;
  const databaseStatus = getDbStatusSummary();
  return NextResponse.json({
    principal,
    storageMode: getStorageMode(),
    databaseStatus,
    authSecretConfigured: isAuthSecretConfigured(),
    encryptionKeyConfigured: isEncryptionKeyConfigured(),
  });
}

export const GET = withPolicy('GET /api/auth/me', 'public', handleGET);
