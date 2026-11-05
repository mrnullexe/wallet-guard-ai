export default function handler(_req, res) {
  const amount = Number(process.env.AIRDROP_AMOUNT_SOL || "0.05");
  const network = process.env.SOLANA_NETWORK || "devnet";
  const active = process.env.AIRDROP_ENABLED === "true";
  const dryRun = process.env.AIRDROP_DRY_RUN !== "false";
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ network, amountSol: amount, active, dryRun, treasury: process.env.TREASURY_PUBLIC_KEY || null });
}
