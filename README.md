# Wallet Guard AI

A defensive, browser-local EVM transaction inspection interface. The first release decodes common transaction patterns and explains why a user should review them before signing.

## Current capabilities

- Local inspection of EVM destination addresses and transaction calldata.
- Decoding for common ERC-20 / ERC-721 patterns: `approve`, `increaseAllowance`, `setApprovalForAll`, `permit`, and `transferFrom`.
- Heuristic warnings for very large approvals, collection-wide NFT approvals, malformed input, and unknown methods.
- Session-only scan history and a simple risk indicator.
- No wallet connection, private-key handling, transaction signing, or fund movement.

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Production build

```bash
npm run build
npm run preview
```

## Security and scope

This is an educational pre-signing aid, **not** a formal smart-contract audit, simulation engine, threat-intelligence service, or guarantee that a transaction is safe. Heuristic scores are explanatory only. Unknown calldata is not automatically malicious, and a recognized selector does not prove the contract is trustworthy.

Never enter a seed phrase or private key into this application. Verify contract addresses and transaction details independently using trusted project sources and block explorers before signing.

## Roadmap

1. Add chain-aware explorer metadata and verified-contract lookups.
2. Add read-only allowance checks against supported RPC endpoints.
3. Add unit tests for calldata decoding and risk classification.
4. Add optional wallet connection only for read-only account context, with no signing capability.
5. Add reproducible threat-pattern fixtures and CI security checks.
