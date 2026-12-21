// log access: how the game reaches your messages, and the sign-in it keeps.

// local: log is installed here (its CLI and log.db). hosted: signed in with log, searching
// through its hosted server. none: neither yet; the game asks you to sign in or install log.
export type LogMode = 'local' | 'hosted' | 'none';

export interface LogStatus {
  mode: LogMode;
  local: boolean;
  signedIn: boolean;
}

// What log's OAuth server returned when DiscoKit registered, per redirect address.
export interface RegisteredClient {
  clientId: string;
  redirectUri: string;
}

export interface Tokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // ms since epoch
  scope?: string;
}

export interface AuthFile {
  clients: RegisteredClient[];
  tokens: Tokens | null;
}

// A sign-in under way: kept in a short-lived cookie between leaving for log and coming back.
export interface PendingSignIn {
  state: string;
  verifier: string;
  redirectUri: string;
  clientId: string;
}

// log's OAuth server, as its discovery document gives it.
export interface OAuthServer {
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint: string;
}
