import { generateKeyPairSync } from 'node:crypto';

const { publicKey, privateKey } = generateKeyPairSync('ec', {
  namedCurve: 'prime256v1',
});

const pubJwk = publicKey.export({ format: 'jwk' });
const privJwk = privateKey.export({ format: 'jwk' });

// Llave pública sin comprimir (0x04 || x || y) en base64url
const xBytes = Buffer.from(pubJwk.x, 'base64url');
const yBytes = Buffer.from(pubJwk.y, 'base64url');
const uncompressedPub = Buffer.concat([Buffer.from([0x04]), xBytes, yBytes]).toString('base64url');

console.log('=== LLAVES VAPID GENERADAS ===');
console.log('VAPID_PUBLIC_KEY=' + uncompressedPub);
console.log('VAPID_PRIVATE_KEY=' + privJwk.d);
console.log('\nConfigúralas en Cloudflare con:');
console.log('npx wrangler secret put VAPID_PUBLIC_KEY');
console.log('npx wrangler secret put VAPID_PRIVATE_KEY');
