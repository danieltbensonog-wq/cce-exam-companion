// Generates a PBKDF2-SHA256 password hash compatible with worker/lib/crypto.ts.
// Usage: node scripts/hash-password.mjs "YourStrongPassword"
// Then run the printed SQL with `wrangler d1 execute DB --local|--remote --file=...`.

const password = process.argv[2];
if (!password || password.length < 12) {
  console.error('Provide a password of at least 12 characters.');
  process.exit(1);
}

const encoder = new TextEncoder();
const salt = crypto.getRandomValues(new Uint8Array(16));
const iterations = 310_000;
const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
const bits = await crypto.subtle.deriveBits(
  { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
  key,
  256
);
const toBase64 = (bytes) => Buffer.from(bytes).toString('base64');
const hash = `pbkdf2-sha256$${iterations}$${toBase64(salt)}$${toBase64(new Uint8Array(bits))}`;

console.log('Password hash:');
console.log(hash);
console.log('\nExample SQL (replace name, email and role):');
console.log(
  `INSERT INTO admins (name, email, password_hash, role) VALUES ('Exam Cell Admin', 'admin@cce.edu.in', '${hash}', 'SUPER_ADMIN');`
);
