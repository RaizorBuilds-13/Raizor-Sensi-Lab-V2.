import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

let firebaseProjectId = '';
try {
  const cfg = JSON.parse(fs.readFileSync(path.resolve('firebase-applet-config.json'), 'utf8'));
  firebaseProjectId = cfg.projectId || '';
} catch {
  firebaseProjectId = '';
}

interface JwkCache {
  keys: Record<string, crypto.KeyObject>;
  expiresAt: number;
}

let jwkCache: JwkCache = { keys: {}, expiresAt: 0 };

async function getFirebasePublicKeys(): Promise<Record<string, crypto.KeyObject>> {
  const now = Date.now();
  if (now < jwkCache.expiresAt && Object.keys(jwkCache.keys).length > 0) {
    return jwkCache.keys;
  }
  const resp = await fetch(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase public verification keys');
  }
  const body = (await resp.json()) as { keys?: Array<Record<string, unknown>> };
  const map: Record<string, crypto.KeyObject> = {};
  for (const jwk of body.keys || []) {
    if (typeof jwk.kid === 'string') {
      map[jwk.kid] = crypto.createPublicKey({ key: jwk as crypto.JsonWebKey, format: 'jwk' });
    }
  }
  jwkCache = { keys: map, expiresAt: now + 3600 * 1000 };
  return map;
}

async function verifyFirebaseIdToken(token: string): Promise<{ uid: string; email?: string }> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Malformed bearer token');
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean;
  };

  if (header.alg !== 'RS256' || !header.kid) throw new Error('Unsupported token algorithm');
  if (!firebaseProjectId || payload.aud !== firebaseProjectId) throw new Error('Invalid token audience');
  if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) {
    throw new Error('Invalid token issuer');
  }
  if (!payload.sub || !payload.exp || payload.exp * 1000 <= Date.now()) {
    throw new Error('Token expired or missing subject');
  }

  const keys = await getFirebasePublicKeys();
  const key = keys[header.kid];
  if (!key) throw new Error('Signing key not found');

  const verified = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${headerB64}.${payloadB64}`),
    key,
    Buffer.from(sigB64, 'base64url')
  );
  if (!verified) throw new Error('Invalid token signature');
  return { uid: payload.sub, email: payload.email };
}

interface AuthedRequest extends Request {
  authUser?: { uid: string; email?: string };
}

async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Sign in to verify purchases.' });
    return;
  }
  try {
    req.authUser = await verifyFirebaseIdToken(header.slice(7).trim());
    next();
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Invalid Firebase authentication token.',
    });
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      app: 'RAIZOR SENSI LAB V2',
      gamePatch: 'OB55',
      billingIntegrations: {
        googlePlayConfigured: Boolean(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON),
        appleAppStoreConfigured: Boolean(
          process.env.APPLE_APP_STORE_ISSUER_ID &&
            process.env.APPLE_APP_STORE_KEY_ID &&
            process.env.APPLE_APP_STORE_PRIVATE_KEY
        ),
      },
    });
  });

  app.post('/api/billing/verify-receipt', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const { platform, productId, storeTransactionId } = req.body as {
      platform?: string;
      productId?: string;
      storeTransactionId?: string;
    };

    if (
      typeof platform !== 'string' ||
      !['android_play', 'ios_appstore', 'web_checkout'].includes(platform) ||
      typeof productId !== 'string' ||
      productId.trim().length < 2 ||
      productId.length > 80 ||
      typeof storeTransactionId !== 'string' ||
      storeTransactionId.trim().length < 6 ||
      storeTransactionId.length > 160
    ) {
      res.status(400).json({ error: 'Invalid purchase verification payload.' });
      return;
    }

    if (platform === 'android_play' && !process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) {
      res.status(503).json({
        code: 'STORE_BILLING_NOT_CONFIGURED',
        status: 'pending_verification',
        message:
          'Google Play Developer API credentials (GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) are not configured on the server. Receipt logged as pending verification; no automatic unlock granted.',
      });
      return;
    }

    if (
      platform === 'ios_appstore' &&
      (!process.env.APPLE_APP_STORE_KEY_ID || !process.env.APPLE_APP_STORE_PRIVATE_KEY)
    ) {
      res.status(503).json({
        code: 'STORE_BILLING_NOT_CONFIGURED',
        status: 'pending_verification',
        message:
          'Apple App Store Server API credentials are not configured on the server. Receipt logged as pending verification; no automatic unlock granted.',
      });
      return;
    }

    // Web checkout or non-configured gateway never fakes confirmation
    res.status(503).json({
      code: 'STORE_GATEWAY_UNAVAILABLE',
      status: 'pending_verification',
      message:
        'Live payment processor verification requires official Play Billing / App Store Server API credentials or administrator review.',
    });
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const hmrEnabled = process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrEnabled ? { server: httpServer } : false,
        ws: { server: httpServer },
        watch: hmrEnabled ? {} : null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`RAIZOR SENSI LAB V2 server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
