const { createHash } = require('node:crypto');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { logger } = require('firebase-functions');
const { HttpsError, onCall } = require('firebase-functions/v2/https');

initializeApp();

const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const KNOWN_ROLES = new Set(['seeker', 'service_provider', 'admin']);
const EMAIL_REGEX =
  /^[A-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?\.)+[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?$/i;

const rateLimitRequest = async (ipAddress) => {
  const key = createHash('sha256').update(ipAddress).digest('hex');
  const rateLimitRef = getFirestore().collection('emailAvailabilityRateLimits').doc(key);
  const now = Date.now();

  await getFirestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(rateLimitRef);
    const windowStartedAt = snapshot.exists
      ? snapshot.data().windowStartedAt.toMillis()
      : 0;
    const count =
      snapshot.exists && now - windowStartedAt < RATE_LIMIT_WINDOW_MS
        ? snapshot.data().count
        : 0;

    if (count >= RATE_LIMIT_MAX_REQUESTS) {
      throw new HttpsError(
        'resource-exhausted',
        'Too many email checks. Please wait a minute and try again.'
      );
    }

    const nextWindowStart =
      count === 0 || now - windowStartedAt >= RATE_LIMIT_WINDOW_MS
        ? now
        : windowStartedAt;
    transaction.set(rateLimitRef, {
      windowStartedAt: Timestamp.fromMillis(nextWindowStart),
      count: count + 1,
      expiresAt: Timestamp.fromMillis(nextWindowStart + RATE_LIMIT_WINDOW_MS * 2)
    });
  });
};

const findFirestoreUsers = async (email) =>
  getFirestore().collection('users').where('email', '==', email).limit(2).get();

const registeredResult = (role, uid, authExists, reason) => ({
  available: false,
  exists: true,
  ...(KNOWN_ROLES.has(role) ? { role } : {}),
  ...(uid ? { uid } : {}),
  authExists,
  canUpgrade: authExists && role === 'seeker',
  ...(reason ? { reason } : {})
});

exports.checkEmailAvailability = onCall(
  { enforceAppCheck: true, maxInstances: 10 },
  async (request) => {
    const rawEmail = request.data && request.data.email;
    if (typeof rawEmail !== 'string') {
      throw new HttpsError('invalid-argument', 'A valid email address is required.');
    }

    const email = rawEmail.trim().toLowerCase();
    if (!EMAIL_REGEX.test(email)) {
      throw new HttpsError('invalid-argument', 'A valid email address is required.');
    }

    try {
      const ipAddress = request.rawRequest.ip || 'unknown';
      await rateLimitRequest(ipAddress);

      let authUser = null;
      try {
        authUser = await getAuth().getUserByEmail(email);
      } catch (error) {
        if (error.code !== 'auth/user-not-found') {
          throw error;
        }
      }

      const firestoreMatches = await findFirestoreUsers(email);
      if (authUser) {
        const userDocument = await getFirestore().collection('users').doc(authUser.uid).get();
        if (userDocument.exists) {
          const userData = userDocument.data();
          const storedEmail = typeof userData.email === 'string'
            ? userData.email.trim().toLowerCase()
            : email;
          if (storedEmail !== email || !KNOWN_ROLES.has(userData.role)) {
            return registeredResult(undefined, authUser.uid, true, 'inconsistent');
          }
          return registeredResult(userData.role, authUser.uid, true);
        }

        if (!firestoreMatches.empty) {
          return registeredResult(undefined, authUser.uid, true, 'inconsistent');
        }
        return registeredResult(undefined, authUser.uid, true, 'auth_only');
      }

      if (firestoreMatches.empty) {
        return {
          available: true,
          exists: false,
          authExists: false,
          canUpgrade: false
        };
      }

      if (firestoreMatches.size !== 1) {
        return registeredResult(undefined, undefined, false, 'inconsistent');
      }

      const userDocument = firestoreMatches.docs[0];
      const role = userDocument.data().role;
      return registeredResult(
        role,
        userDocument.id,
        false,
        KNOWN_ROLES.has(role) ? 'firestore_only' : 'inconsistent'
      );
    } catch (error) {
      if (error instanceof HttpsError) {
        throw error;
      }
      logger.error('Email availability check failed', error);
      throw new HttpsError(
        'internal',
        'Unable to verify this email address. Please retry.'
      );
    }
  }
);