import "dotenv/config";
import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { randomBytes } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction, LAMPORTS_PER_SOL, clusterApiUrl } from "@solana/web3.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 8787);
const network = process.env.SOLANA_NETWORK || "devnet";
const rpc = process.env.SOLANA_RPC_URL || clusterApiUrl(network);
const connection = new Connection(rpc, "confirmed");
const amount = Number(process.env.AIRDROP_AMOUNT_SOL || "0.05");
const enabled = process.env.AIRDROP_ENABLED === "true";
const dryRun = process.env.AIRDROP_DRY_RUN !== "false";
const allowlist = new Set((process.env.AIRDROP_ALLOWLIST || "").split(",").map(x => x.trim()).filter(Boolean));
const challenges = new Map();
const claimsPath = path.join(root, "data", "claims.json");
let claims = {};

app.use(cors({ origin: (process.env.FRONTEND_ORIGIN || "http://localhost:8787").split(",") }));
app.use(express.json({ limit: "12kb" }));
app.use("/api", rateLimit({ windowMs: 60_000, limit: 15, standardHeaders: true, legacyHeaders: false }));
app.use(express.static(path.join(root, "public")));

const validAddress = address => {
  try { return new PublicKey(address).toBase58() === address; } catch { return false; }
};
const treasuryKeypair = () => {
  const secret = process.env.TREASURY_SECRET_KEY;
  if (!secret) throw new Error("Treasury key is not configured.");
  const bytes = secret.trim().startsWith("[") ? Uint8Array.from(JSON.parse(secret)) : bs58.decode(secret);
  return Keypair.fromSecretKey(bytes);
};
async function saveClaims() {
  await mkdir(path.dirname(claimsPath), { recursive: true });
  await writeFile(claimsPath, JSON.stringify(claims, null, 2), { mode: 0o600 });
}
try { claims = JSON.parse(await readFile(claimsPath, "utf8")); } catch { claims = {}; }

app.get("/api/status", (_req, res) => {
  let treasury = process.env.TREASURY_PUBLIC_KEY || "F4q2ky9wPYskjs1WnEqLyHacjT2wjrg3EZu1HuHQb1FF";
  if (!treasury && process.env.TREASURY_SECRET_KEY) {
    try { treasury = treasuryKeypair().publicKey.toBase58(); } catch { /* don't expose configuration errors */ }
  }
  res.json({ network, amountSol: amount, active: enabled, dryRun, treasury });
});

app.post("/api/challenge", (req, res) => {
  const address = String(req.body?.address || "");
  if (!validAddress(address)) return res.status(400).json({ error: "Enter a valid Solana wallet address." });
  const nonce = randomBytes(24).toString("hex");
  const message = [
    "SOL DROP — Wallet ownership verification", "",
    "This signature proves wallet ownership only.",
    "It does NOT authorize a transaction or transfer funds.", "",
    `Wallet: ${address}`, `Nonce: ${nonce}`, `Issued: ${new Date().toISOString()}`,
  ].join("\n");
  challenges.set(address, { message, expires: Date.now() + 5 * 60_000 });
  res.json({ message });
});

app.post("/api/claim", async (req, res) => {
  const address = String(req.body?.address || "");
  if (!validAddress(address)) return res.status(400).json({ error: "Invalid wallet address." });
  const challenge = challenges.get(address);
  challenges.delete(address);
  if (!challenge || challenge.expires < Date.now()) return res.status(400).json({ error: "Verification expired. Please reconnect and try again." });
  let signature;
  try { signature = Buffer.from(String(req.body?.signature || ""), "base64"); }
  catch { return res.status(400).json({ error: "Invalid signature." }); }
  const verified = nacl.sign.detached.verify(new TextEncoder().encode(challenge.message), new Uint8Array(signature), new PublicKey(address).toBytes());
  if (!verified) return res.status(401).json({ error: "Wallet signature verification failed." });
  if (allowlist.size && !allowlist.has(address)) return res.status(403).json({ error: "This wallet is not eligible for the current campaign." });
  if (claims[address]) return res.status(409).json({ error: "This wallet has already claimed.", claim: claims[address] });
  if (!enabled) return res.status(403).json({ error: "The campaign is not open yet. No SOL was sent." });
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10) return res.status(500).json({ error: "Campaign amount is not configured safely." });

  if (dryRun) {
    const record = { address, amountSol: amount, network, status: "dry-run", signature: null, createdAt: new Date().toISOString() };
    claims[address] = record; await saveClaims();
    return res.json({ ...record, message: "Dry-run complete. This is a simulation; no SOL was transferred." });
  }
  try {
    const treasury = treasuryKeypair();
    const lamports = Math.round(amount * LAMPORTS_PER_SOL);
    const balance = await connection.getBalance(treasury.publicKey, "confirmed");
    if (balance < lamports + 10_000) return res.status(503).json({ error: "The airdrop treasury does not have enough SOL for this payout and fees." });
    const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: treasury.publicKey, toPubkey: new PublicKey(address), lamports }));
    const signature = await connection.sendTransaction(tx, [treasury], { skipPreflight: false, preflightCommitment: "confirmed" });
    await connection.confirmTransaction(signature, "confirmed");
    const record = { address, amountSol: amount, network, status: "sent", signature, createdAt: new Date().toISOString() };
    claims[address] = record; await saveClaims();
    return res.json({ ...record, message: "SOL transfer confirmed on Solana." });
  } catch (error) {
    console.error("Treasury transfer failed:", error);
    return res.status(502).json({ error: "Transfer failed. Please retry later; no successful claim was recorded." });
  }
});

app.listen(port, () => console.log(`SOL DROP running at http://localhost:${port} · network=${network} · active=${enabled} · dryRun=${dryRun}`));