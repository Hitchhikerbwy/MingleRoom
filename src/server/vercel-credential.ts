import 'server-only';
import { getVercelOidcToken } from '@vercel/oidc';
import type { Credential } from 'firebase-admin/app';

const audience =
  '//iam.googleapis.com/projects/453317462046/locations/global/workloadIdentityPools/mingleroom/providers/vercel';
const service = 'mingle-server@mingleroom-tw-26b7.iam.gserviceaccount.com';

async function exchange(url: string, data: object, bearer?: string) {
  const response = await fetch(url, {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: {
      'Content-Type': 'application/json',
      ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}),
    },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    console.error(bearer ? 'Service identity denied' : 'Workload identity denied', response.status);
    throw new Error('Cloud identity unavailable');
  }
  return response.json();
}

// Google independently verifies the team, project ID, issuer and production subject.
async function issue(scope: string[], lifetime: string) {
  if (
    process.env.VERCEL_ENV !== 'production' ||
    process.env.FIREBASE_PROJECT_ID !== 'mingleroom-tw-26b7'
  )
    throw new Error('Invalid runtime');
  const jwt = await getVercelOidcToken();
  const identity = await exchange('https://sts.googleapis.com/v1/token', {
    audience,
    grantType: 'urn:ietf:params:oauth:grant-type:token-exchange',
    requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
    subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt',
    subjectToken: jwt,
    scope: 'https://www.googleapis.com/auth/cloud-platform',
  });
  if (!identity.access_token) throw new Error('Missing federated identity');
  const credentials = await exchange(
    'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' +
      service +
      ':generateAccessToken',
    { scope, lifetime },
    identity.access_token,
  );
  return {
    access_token: credentials.accessToken,
    expires_in: Math.floor((Date.parse(credentials.expireTime) - Date.now()) / 1000),
  };
}

export const vercelCredential: Credential = {
  getAccessToken: () => issue([
    'https://www.googleapis.com/auth/firebase.database',
    'https://www.googleapis.com/auth/userinfo.email',
  ], '3600s'),
};

export async function billingToken() {
  const result = await issue(['https://www.googleapis.com/auth/cloud-billing.readonly'], '600s');
  return result.access_token;
}
