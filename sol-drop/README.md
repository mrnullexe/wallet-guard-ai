# SOL DROP — Solana Community Airdrop

A transparent Phantom-compatible Solana airdrop portal with wallet ownership verification and treasury-funded SOL payouts.

## Safety
- Connect reads the public wallet address only.
- Claim uses a readable signed message stating it does not authorize a transaction or move funds.
- No seed phrase/private key is requested from visitors; no visitor-side SOL transfer, token approval or delegate authority is requested.
- Treasury private key is server-only.
- Campaign is disabled by default; dry-run is enabled by default.
- Optional wallet allowlist and API rate limit are included.

## Run locally
Requires Node.js 20+.

```powershell
cd sol-drop
npm install
Copy-Item .env.example .env
npm run dev
```

Open http://localhost:8787.

## Safe test
In `.env`, set `AIRDROP_ENABLED=true` and keep `AIRDROP_DRY_RUN=true`. Wallet ownership verification and claim recording will run, but no SOL is transferred.

## Real payouts
After a full devnet test and review:
- Set `AIRDROP_ENABLED=true`.
- Set `AIRDROP_DRY_RUN=false`.
- Set `SOLANA_NETWORK=devnet` for a final devnet test; choose `mainnet-beta` only when intentionally distributing real SOL.
- Store `TREASURY_SECRET_KEY` in the hosting provider's secret manager, never in Git.
- Configure the allowlist if eligibility is restricted.
- Fund the treasury and verify its public address before opening claims.

The backend sends one standard SystemProgram transfer from the treasury to the verified recipient. A custom Solana program is not required for a fixed-amount airdrop.

## Production caveats
The included JSON claim store is for a single server instance. Before public mainnet use, replace it with a durable database and atomic uniqueness constraint, add bot protection, audit campaign eligibility/terms, configure monitoring, and get an independent security review. Never expose the treasury secret to frontend code.
