import { randomBytes } from 'crypto';

process.env.JWT_SECRET = randomBytes(32).toString('base64url');
process.env.JWT_REFRESH_SECRET = randomBytes(32).toString('base64url');
