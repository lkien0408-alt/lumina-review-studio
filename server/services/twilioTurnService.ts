export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface ResolvedIceConfig {
  provider: 'twilio' | 'custom' | 'metered' | 'stun_only';
  ttlSec: number;
  expiresAt: string;
  iceServers: IceServerEntry[];
}

const FREE_STUN_SERVERS: IceServerEntry[] = [
  {
    urls: [
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
      'stun:stun.cloudflare.com:3478',
    ],
  },
];

// Cache Twilio ephemeral TURN credentials on the server for 45 minutes across all users
// so the Twilio Tokens API is called at most ~1x per 45 mins even under active calling/live traffic.
const CACHE_TTL_MS = 45 * 60 * 1000;
let cachedConfig: ResolvedIceConfig | null = null;
let cachedAtMs = 0;
let cachedCredKey = '';
let inflightFetch: Promise<ResolvedIceConfig> | null = null;

function buildFallbackIceConfig(): ResolvedIceConfig {
  const customTurn = process.env.TURN_URL?.trim();
  if (customTurn) {
    return {
      provider: 'custom',
      ttlSec: 3600,
      expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
      iceServers: [
        ...FREE_STUN_SERVERS,
        {
          urls: customTurn.split(',').map((s) => s.trim()).filter(Boolean),
          username: process.env.TURN_USERNAME?.trim() || undefined,
          credential: process.env.TURN_CREDENTIAL?.trim() || undefined,
        },
      ],
    };
  }

  return {
    provider: 'stun_only',
    ttlSec: 3600,
    expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
    iceServers: [
      ...FREE_STUN_SERVERS,
      {
        urls: 'turn:standard.relay.metered.ca:80',
        username: 'openrelayproject',
        credential: 'openrelayproject',
      },
      {
        urls: 'turn:standard.relay.metered.ca:443?transport=tcp',
        username: 'openrelayproject',
        credential: 'openrelayproject',
      },
    ],
  };
}

export async function resolveCostOptimizedIceServers(): Promise<ResolvedIceConfig> {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim() || '';
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim() || '';
  const apiKeySid = process.env.TWILIO_API_KEY_SID?.trim() || '';
  const apiKeySecret = process.env.TWILIO_API_KEY_SECRET?.trim() || '';
  const meteredKey = process.env.METERED_API_KEY?.trim() || '';
  const meteredDomain = process.env.METERED_DOMAIN?.trim() || '';

  const credFingerprint = `${sid}:${Boolean(authToken)}:${apiKeySid}:${meteredKey}`;
  const now = Date.now();
  const hasTwilioCreds = Boolean(sid && ((authToken) || (apiKeySid && apiKeySecret)));
  const activeCacheTtl =
    cachedConfig && cachedConfig.provider !== 'twilio' && hasTwilioCreds ? 60_000 : CACHE_TTL_MS;
  if (cachedConfig && cachedCredKey === credFingerprint && now - cachedAtMs < activeCacheTtl) {
    return cachedConfig;
  }

  if (inflightFetch) {
    return inflightFetch;
  }

  inflightFetch = (async (): Promise<ResolvedIceConfig> => {
    try {
      // 1. Primary: Twilio Network Traversal Service (NTS) with free STUN listed first
      //    -> direct P2P traffic stays $0 on LAN/compatible NAT, TURN only relays strict NAT peers.
      const basicUser = sid && authToken ? sid : sid && apiKeySid && apiKeySecret ? apiKeySid : '';
      const basicPass = sid && authToken ? authToken : sid && apiKeySid && apiKeySecret ? apiKeySecret : '';

      if (sid && basicUser && basicPass) {
        try {
          const body = new URLSearchParams({ Ttl: '3600' });
          const basicAuth = Buffer.from(`${basicUser}:${basicPass}`).toString('base64');
          const resp = await fetch(
            `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Tokens.json`,
            {
              method: 'POST',
              headers: {
                Authorization: `Basic ${basicAuth}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: body.toString(),
              signal: AbortSignal.timeout(7500),
            },
          );

          if (resp.ok) {
            const data = (await resp.json()) as {
              ttl?: string | number;
              ice_servers?: Array<{ url?: string; urls?: string | string[]; username?: string; credential?: string }>;
            };
            const twilioServers: IceServerEntry[] = [];
            for (const entry of data.ice_servers || []) {
              const urls = entry.urls || entry.url;
              if (!urls) continue;
              // Skip duplicate bare stun entries if covered by FREE_STUN_SERVERS, keep all turn/turns relays
              if (typeof urls === 'string' && urls.startsWith('stun:')) continue;
              twilioServers.push({
                urls,
                ...(entry.username ? { username: entry.username } : {}),
                ...(entry.credential ? { credential: entry.credential } : {}),
              });
            }

            if (twilioServers.length > 0) {
              const ttlSec = Math.max(600, Math.min(86400, Number(data.ttl) || 3600));
              const resolved: ResolvedIceConfig = {
                provider: 'twilio',
                ttlSec,
                expiresAt: new Date(Date.now() + 40 * 60 * 1000).toISOString(),
                iceServers: [...FREE_STUN_SERVERS, ...twilioServers],
              };
              cachedConfig = resolved;
              cachedAtMs = Date.now();
              cachedCredKey = credFingerprint;
              console.log(`[Twilio NTS] Issued cached ephemeral TURN tokens (${twilioServers.length} relays, TTL ${ttlSec}s)`);
              return resolved;
            }
          } else {
            const errText = await resp.text().catch(() => '');
            console.warn(`[Twilio NTS] HTTP ${resp.status}: ${errText.slice(0, 180)}`);
          }
        } catch (err) {
          console.warn('[Twilio NTS Timeout/Network Fallback]', err instanceof Error ? err.message : String(err));
        }
      }

      // 2. Secondary: Optional Metered TURN env
      if (meteredKey && meteredDomain) {
        try {
          const resp = await fetch(
            `https://${meteredDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`,
            { signal: AbortSignal.timeout(2500) },
          );
          if (resp.ok) {
            const list = (await resp.json()) as IceServerEntry[];
            if (Array.isArray(list) && list.length > 0) {
              const resolved: ResolvedIceConfig = {
                provider: 'metered',
                ttlSec: 3600,
                expiresAt: new Date(Date.now() + 40 * 60 * 1000).toISOString(),
                iceServers: [...FREE_STUN_SERVERS, ...list],
              };
              cachedConfig = resolved;
              cachedAtMs = Date.now();
              cachedCredKey = credFingerprint;
              return resolved;
            }
          }
        } catch {
          // fall through
        }
      }

      const fallback = buildFallbackIceConfig();
      cachedConfig = fallback;
      cachedAtMs = Date.now();
      cachedCredKey = credFingerprint;
      return fallback;
    } finally {
      inflightFetch = null;
    }
  })();

  return inflightFetch;
}
