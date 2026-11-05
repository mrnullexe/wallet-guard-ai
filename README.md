# Wallet Guard AI

A defensive, browser-local EVM transaction inspection interface. The first release decodes common transaction patterns and explains why a user should review them before signing.

## Current capabilities

- Local inspection of EVM destination addresses and transaction calldata.
- Decoding for common ERC-20 / ERC-721 patterns: `approve`, `increaseAllowance`, `setApprovalForAll`, `permit`, and `transferFrom`.
- Heuristic warnings for very large approvals, collection-wide NFT approvals, malformed input, and unknown methods.
- Session-only scan history and a simple risk indicator.
- Optional injected-wallet connection (MetaMask, Rabby, Coinbase Wallet and compatible EIP-1193 wallets) for read-only account and native-balance context.\n- Account and chain change listeners; disconnect control for this app session.\n- No private-key handling, transaction signing, approvals, or fund movement.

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
\n\n## Wallet connection safety\n\nThe connect button requests account access through the browser wallet and reads the selected address, chain ID and native balance. It does not request signatures, token approvals, chain switching, or transaction submission. The app's Disconnect control clears its local session state; use the wallet's connected-sites settings to revoke the browser site's permission. WalletConnect is not enabled until a project ID is configured.\n\n\n## Wallet activity scope\n\nThe Wallet activity view reads full transactions from the latest eight blocks returned by the connected wallet's RPC and filters for the connected address. This is a short recent-block sample, not a complete transaction history; older transactions may not appear. No signing or transaction submission is performed.\n

## Solana airdrop subproject

A separate Solana community airdrop portal is available in [`sol-drop/`](./sol-drop/README.md) on the `solana-airdrop` branch. It is disabled by default and uses dry-run mode until explicitly configured. See its README for setup and safety requirements.
