import { PublicKey } from "@solana/web3.js";
import { randomBytes, createHmac } from "node:crypto";

export default function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  const address = String(req.body?.address || "");
  try { if (new PublicKey(address).toBase58() !== address) throw new Error(); }
  catch { return res.status(400).json({ error: "Enter a valid Solana wallet address." }); }
  const nonce = randomBytes(24).toString("hex");
  const issuedAt = Date.now();
  const message = [
    "SOL DROP — Wallet ownership verification", "",
    "This signature proves wallet ownership only.",
    "It does NOT authorize a transaction or transfer funds.", "",
    `Wallet: ${address}`, `Nonce: ${nonce}`, `Issued: ${new Date(issuedAt).toISOString()}`,
  ].join("\n");
  const secret = process.env.CHALLENGE_SECRET;
  const token = secret ? createHmac("sha256", secret).update(`${address}:${nonce}:${issuedAt}`).digest("hex") : "";
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({ message, nonce, issuedAt, token });
}
