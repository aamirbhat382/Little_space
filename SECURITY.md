# Security model and limitations

## What this MVP protects against

- A casual observer of network traffic cannot read message plaintext because message bodies are encrypted client-side with AES-GCM.
- A person who obtains only the IndexedDB message records cannot read message plaintext without the invitation secret.
- The server does not receive the local unlock phrase.

## What it does not protect against

- Anyone who obtains the invitation code.
- Someone with full access to an unlocked phone or browser debugging tools.
- A malicious or compromised Vercel deployment, browser extension, or device operating system.
- A paired participant who copies the shared secret.
- Traffic analysis (timing, message sizes, IP addresses, and access patterns).
- Lost browser data; there is no cloud backup.
- Message forgery by a participant who knows the shared room secret.

## Cryptography

WebCrypto AES-GCM is used for message encryption. PBKDF2-HMAC-SHA-256 with 310,000 iterations wraps the room secret under the local unlock phrase. The room secret is generated with 192 bits of browser CSPRNG entropy. This is not the Signal Protocol and has no ratcheting or forward secrecy.

Do not rely on this MVP for high-risk or safety-critical communications. A production version should use an established, maintained end-to-end encryption protocol and independent security review.
