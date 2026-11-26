// SAML SSO Configuration for NextAuth v4
// Note: NextAuth v4 does not have built-in SAML provider.
// This module provides configuration structure for SAML integration.
// For production, use @auth/saml-jose (when available) or a custom SAML provider.

const SAML_PROVIDERS = {
  okta: {
    id: 'okta',
    name: 'Okta',
    issuer: process.env.OKTA_ISSUER,
    callbackUrl: process.env.SAML_CALLBACK_URL,
    certificate: process.env.SAML_CERT,
  },
  azure: {
    id: 'azure',
    name: 'Microsoft Azure AD',
    issuer: process.env.AZURE_ISSUER,
    callbackUrl: process.env.SAML_CALLBACK_URL,
    certificate: process.env.SAML_CERT,
  },
  google: {
    id: 'google',
    name: 'Google Workspace',
    issuer: process.env.GOOGLE_ISSUER,
    callbackUrl: process.env.SAML_CALLBACK_URL,
    certificate: process.env.SAML_CERT,
  },
  generic: {
    id: 'saml',
    name: 'SAML SSO',
    issuer: process.env.SAML_ISSUER,
    callbackUrl: process.env.SAML_CALLBACK_URL,
    certificate: process.env.SAML_CERT,
  },
} as const;

type SAMLProviderId = keyof typeof SAML_PROVIDERS;

interface SAMLConfig {
  id: string;
  name: string;
  issuer: string | undefined;
  callbackUrl: string | undefined;
  certificate: string | undefined;
}

interface SAMLProviderConfig extends SAMLConfig {
  audience: string;
  attributeMapping: {
    email: string;
    firstName: string;
    lastName: string;
    groups: string;
  };
}

/**
 * Creates a SAML provider configuration object
 * Note: This is a configuration structure, not a NextAuth provider.
 * A custom SAML provider implementation is required for actual use.
 */
export function createSAMLProviderConfig(config: SAMLConfig): SAMLProviderConfig {
  return {
    ...config,
    audience: 'nexus-os',
    attributeMapping: {
      email: 'email',
      firstName: 'firstName',
      lastName: 'lastName',
      groups: 'groups',
    },
  };
}

/**
 * Get configured SAML providers
 * Returns configuration objects that can be used with a custom SAML provider
 */
export function getConfiguredSAMLProviders(): SAMLProviderConfig[] {
  return Object.entries(SAML_PROVIDERS)
    .filter(([, config]) => config.issuer && config.certificate)
    .map(([, config]) => createSAMLProviderConfig(config));
}

/**
 * SAML authentication configuration callbacks
 * These can be used with a custom SAML provider implementation
 */
export const samlCallbacks = {
  async signIn({ user: _user, account, profile: _profile }: { user: any; account: any; profile: any }) {
    if (!account || account.provider !== 'saml') return true;
    
    // Map SAML attributes to user
    // Create/update user in DB
    // This would typically:
    // 1. Find user by email (from SAML)
    // 2. Update user attributes from SAML
    // 3. Handle group/role mapping
    // 4. Create user if not exists (JIT provisioning)
    
    return true;
  },
  async jwt({ token, account, profile, user: _user }: { token: any; account?: any; profile?: any; user?: any }) {
    if (account) {
      token.saml = {
        provider: account.provider,
        nameID: account.providerAccountId,
      };
    }
    if (profile) {
      token.samlAttributes = profile;
    }
    return token;
  },
  async session({ session, token }: { session: any; token: any }) {
    if (token.saml) {
      (session as any).saml = token.saml;
    }
    if (token.samlAttributes) {
      (session as any).samlAttributes = token.samlAttributes;
    }
    return session;
  },
};

/**
 * SAML authentication events
 */
export const samlEvents = {
  async createUser({ user }: { user: any }) {
    // User created via SAML JIT provisioning
    console.log('New SAML user created:', user.email);
  },
  async linkAccount({ user, account: _account }: { user: any; account: any }) {
    // Account linked
    console.log('SAML account linked for:', user.email);
  },
};

export { SAML_PROVIDERS };
export type { SAMLProviderId, SAMLProviderConfig };
