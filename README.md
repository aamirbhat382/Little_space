# Little Space — private two-device PWA

A mobile-first Next.js PWA starter for two people. It has a journal-style landing screen, a local unlock phrase, a shared invitation code, encrypted local chat history, and a temporary encrypted message queue backed by Vercel Blob.

## Important security notes — read before using real conversations

This is a **starter MVP, not a professionally audited secure messenger**.

- The invitation code is a randomly generated 192-bit secret. Both devices use it to derive the room encryption key and mailbox capabilities. Share it only through a channel you trust. Anyone who obtains it can potentially join/read the room.
- The local unlock phrase encrypts the invitation secret at rest on that browser. It is not a server login and cannot protect the phone from someone with full device access, browser debugging access, malware, or a compromised operating system.
- Message bodies are encrypted in the browser with AES-256-GCM before upload. The local message history is also encrypted before being written to IndexedDB.
- The current implementation uses a shared room key, not the Signal Protocol. It does **not** provide forward secrecy, independent device identity/signatures, or protection against a malicious paired device. Do not describe it as equivalent to WhatsApp or Signal security.
- Vercel Blob is used as temporary file storage, not a database. Blob objects are currently public URLs containing random capability paths, but their contents are ciphertext only. Do not expose Blob URLs. For a production privacy product, replace this transport with private object access or an audited relay and add robust server-side authorization, rate limiting, abuse controls, and retention verification.
- Messages queue for up to seven days and are deleted after the recipient successfully saves and acknowledges them. A recipient must open the PWA to receive messages; mobile browsers do not guarantee background delivery. No push notification delivery is implemented.
- There is no server-side account, no account recovery, and no cloud backup of local history. Clearing browser data or losing the phone can permanently lose that device's history.
- The ordinary journal screen is a visual disguise only. It is not a security boundary. Notifications are not implemented, and the browser/app may still be visible in device settings or recent apps.

## Deploy from a phone

### 1. Create a GitHub repository

1. Download and extract this project ZIP.
2. On GitHub, create a new empty repository.
3. Upload the **contents** of the `little-space` folder (not the outer folder) using GitHub's web upload flow. Make sure `package.json` is at the repository root.

### 2. Create Vercel Blob storage

1. Sign in to Vercel and import the GitHub repository as a new project.
2. In the Vercel project, open **Storage** and create a **Blob** store.
3. Connect the Blob store to this project. Vercel should add `BLOB_READ_WRITE_TOKEN` automatically.
4. If it does not, add `BLOB_READ_WRITE_TOKEN` under Project → Settings → Environment Variables using the read/write token from the Blob store.
5. Redeploy after adding the token.

### 3. Deploy

- Framework preset: Next.js (automatic)
- Build command: `npm run build`
- Install command: `npm install`
- Output directory: leave default

### 4. Use on both phones

1. Open the deployed HTTPS URL on your phone.
2. Tap **Create your private space**. Choose a local unlock phrase of at least 10 characters.
3. Copy the generated invitation code and send it to the other person through a private channel.
4. On the other phone, open the same HTTPS URL, choose **Join space**, paste the invitation code, choose a different local unlock phrase, and join.
5. Both devices can now open the chat from the journal screen by entering their own local unlock phrase.
6. Install the PWA using Chrome's menu → **Add to Home screen**.

## Local development

```bash
npm install
cp .env.example .env.local
# Add BLOB_READ_WRITE_TOKEN to .env.local
npm run dev
```

Open http://localhost:3000. For PWA install testing, use HTTPS or localhost.

## Current MVP behaviour

- Text messages only.
- Polls the queue while the chat is open (every 10 seconds).
- Messages remain queued for up to seven days.
- Local history is stored encrypted in IndexedDB.
- A successful recipient save is followed by server queue deletion.
- The sender sees a check mark when the encrypted packet is queued, not when the other person has read it.

## Before production

Have the cryptographic design and deployment reviewed by a security professional. In particular, implement per-device public-key identities and signatures, a reviewed forward-secret protocol (such as a maintained Signal Protocol implementation), private blob retrieval, authenticated pairing, rate limits, message quotas, deletion verification, and automated security tests. Never use a homemade cryptographic protocol for sensitive communications without expert review.
