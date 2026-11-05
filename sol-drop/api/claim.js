import nacl from "tweetnacl";
import { PublicKey } from "@solana/web3.js";
import { createHmac, timingSafeEqual } from "node:crypto";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  const address = String(req.body?.address || "");
  const message = String(req.body?.message || "");
  const nonce = String(req.body?.nonce || "");
  const issuedAt = Number(req.body?.issuedAt);
  const token = String(req.body?.token || "");
  const signatureText = String(req.body?.signature || "");
  try { if (new PublicKey(address).toBase58() !== address) throw new Error(); }
  catch { return res.status(400).json({ error: "Invalid wallet address." }); }
  if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > 5 * 60_000 || issuedAt > Date.now() + 30_000)
    return res.status(400).json({ error: "Verification expired. Please reconnect and try again." });
  const secret = process.env.CHALLENGE_SECRET || "";
  if (!secret) return res.status(503).json({ error: "Wallet verification is not configured on this deployment." });
  const expected = createHmac("sha256", secret).update(`${address}:${nonce}:${issuedAt}`).digest();
  let supplied;
  try { supplied = Buffer.from(token, "hex"); } catch { supplied = Buffer.alloc(0); }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
    return res.status(401).json({ error: "Verification challenge is invalid." });
  let signature;
  try { signature = Buffer.from(signatureText, "base64"); } catch { signature = Buffer.alloc(0); }
  const verified = nacl.sign.detached.verify(new TextEncoder().encode(message), new Uint8Array(signature), new PublicKey(address).toBytes());
  if (!verified || !message.includes(`Wallet: ${address}`) || !message.includes(`Nonce: ${nonce}`))
    return res.status(401).json({ error: "Wallet signature verification failed." });
  // Live payouts are intentionally blocked until a durable claim database and
  // atomic replay protection are configured. No visitor wallet can send funds.
  return res.status(403).json({ error: "Claims are not enabled on this deployment. No SOL was transferred." });
}
