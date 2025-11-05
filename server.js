const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} = require('@simplewebauthn/server');

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname)));

const USERS_FILE = path.join(__dirname, 'users.json');
let USERS = {};

function saveUsers() {
  fs.writeFileSync(USERS_FILE, JSON.stringify(USERS, null, 2));
}

function loadUsers() {
  if (fs.existsSync(USERS_FILE)) {
    try { USERS = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')) } catch (e) { USERS = {} }
  } else {
    USERS = {};
    saveUsers();
  }
}

function toBase64Url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64u) {
  b64u = b64u.replace(/-/g, '+').replace(/_/g, '/');
  while (b64u.length % 4) b64u += '=';
  return Buffer.from(b64u, 'base64');
}

loadUsers();

// Environment configuration
const isProduction = process.env.NODE_ENV === 'production';
const PORT = process.env.PORT || 3000;
const DOMAIN = process.env.DOMAIN || 'localhost';

// WebAuthn configuration
const rpName = 'WebAuthn Demo';
const rpID = isProduction ? DOMAIN : 'localhost';
const origin = isProduction 
  ? `https://${DOMAIN}`
  : `http://localhost:${PORT}`;

// Enable debug logging in development
const debug = !isProduction;
function debugLog(...args) {
    if (debug) console.log('[Debug]', ...args);
}

// Add request logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  if (req.body) console.log('Request body:', req.body);
  next();
});

app.post('/register/options', (req, res) => {
  try {
    const { username, displayName } = req.body || {};
    debugLog('Registration request for:', username);

    if (!username) {
      debugLog('Registration failed: Missing username');
      return res.status(400).json({ error: 'Please provide a username' });
    }

    let user = USERS[username];
    if (!user) {
      const userId = toBase64Url(crypto.randomBytes(32));
      user = { id: userId, username, displayName: displayName || username, credentials: [] };
      USERS[username] = user;
      debugLog('Created new user:', username);
    }

    const excludeCredentials = user.credentials.map(c => ({
      id: c.credID,
      type: 'public-key',
      transports: ['internal', 'hybrid', 'usb', 'ble', 'nfc']
    }));

    debugLog('Creating registration options for user:', username);
    const options = generateRegistrationOptions({
      rpName,
      rpID,
      userID: user.id,
      userName: user.username,
      attestationType: 'none',
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        requireResidentKey: false,
        userVerification: 'discouraged'
      },
      timeout: 60000,
      excludeCredentials,
    });
    debugLog('Generated registration options:', options);

    user.currentChallenge = options.challenge;
    saveUsers();
    
    res.json(options);
  } catch (err) {
    console.error('Registration options error:', err);
    res.status(400).json({ error: 'Failed to generate registration options: ' + err.message });
  }
  console.log('Registration options:', options);

  user.currentChallenge = options.challenge;
  saveUsers();

  res.json(options);
});

app.post('/register/verify', async (req, res) => {
  const { username, attestation } = req.body || {};
  if (!username || !attestation) return res.status(400).json({ error: 'Missing params' });

  const user = USERS[username];
  if (!user || !user.currentChallenge) return res.status(400).json({ error: 'No registration in progress for this user' });

  try {
    debugLog('Verifying registration response:', attestation);
    const verification = await verifyRegistrationResponse({
      credential: attestation,
      expectedChallenge: user.currentChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: false
    });
    debugLog('Registration verification result:', verification);

    const { verified, registrationInfo } = verification;
    if (verified && registrationInfo) {
      const { credentialPublicKey, credentialID, counter } = registrationInfo;
      const credID = toBase64Url(credentialID);
      const pubKey = toBase64Url(credentialPublicKey);
      user.credentials.push({ credID, publicKey: pubKey, counter });
      delete user.currentChallenge;
      saveUsers();
      return res.json({ ok: true, verified });
    }

    return res.status(400).json({ ok: false, verified });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: String(err) });
  }
});

app.post('/login/options', (req, res) => {
  try {
    const { username } = req.body || {};
    debugLog('/login/options request for username:', username);
    
    if (!username) {
      debugLog('Login failed: Missing username');
      return res.status(400).json({ error: 'Please provide a username' });
    }

    const user = USERS[username];
    if (!user) {
      debugLog('Login failed: User not found:', username);
      return res.status(400).json({ error: 'User not found. Please register first.' });
    }

    if (!user.credentials || user.credentials.length === 0) {
      debugLog('Login failed: No credentials for user:', username);
      return res.status(400).json({ error: 'No credentials found. Please register first.' });
    }

    const allowCredentials = user.credentials.map(c => ({
      id: c.credID,
      type: 'public-key',
      transports: ['internal', 'hybrid', 'usb', 'ble', 'nfc']
    }));

    debugLog('Creating authentication options for user:', username);
    const options = generateAuthenticationOptions({
      allowCredentials,
      userVerification: 'discouraged',
      timeout: 60000,
      rpID,
    });
    debugLog('Generated authentication options:', options);
    
    user.currentChallenge = options.challenge;
    saveUsers();
    
    res.json(options);
  } catch (err) {
    console.error('Login options error:', err);
    res.status(400).json({ error: 'Failed to generate login options: ' + err.message });
  }
  console.log('Authentication options:', options);

  user.currentChallenge = options.challenge;
  saveUsers();

  res.json(options);
});

app.post('/login/verify', async (req, res) => {
  const { username, assertion } = req.body || {};
  if (!username || !assertion) return res.status(400).json({ error: 'Missing params' });
  const user = USERS[username];
  if (!user || !user.currentChallenge) return res.status(400).json({ error: 'No login in progress for this user' });

  const credential = user.credentials.find(c => c.credID === assertion.id);
  if (!credential) return res.status(400).json({ error: 'Unknown credential' });

  try {
    const verification = await verifyAuthenticationResponse({
      credential: assertion,
      expectedChallenge: user.currentChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      authenticator: {
        credentialPublicKey: fromBase64Url(credential.publicKey),
        credentialID: fromBase64Url(credential.credID),
        counter: credential.counter || 0,
      },
    });

    const { verified, authenticationInfo } = verification;
    if (verified) {
      // update counter
      credential.counter = authenticationInfo.newCounter;
      delete user.currentChallenge;
      saveUsers();
      return res.json({ ok: true, verified });
    }

    return res.status(400).json({ ok: false, verified });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: String(err) });
  }
});

app.get('/users', (req, res) => {
  res.json(USERS);
});

app.listen(PORT, () => console.log(`Server listening on http://localhost:${PORT}`));
