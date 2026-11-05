const $ = id => document.getElementById(id);
let campaign = null, address = "", busy = false;
const provider = () => window.phantom?.solana || window.solana;
const short = value => value ? value.slice(0,5) + "…" + value.slice(-5) : "";
const notify = (text, good=false) => { $("notice").textContent = text; $("notice").className = "notice" + (good ? " good" : ""); };
const clearNotice = () => { $("notice").textContent = ""; $("notice").className = "notice hidden"; };
const setBusy = value => { busy = value; document.querySelectorAll("button").forEach(b => b.disabled = value); };
const post = async (url, body) => { const response = await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}); const data = await response.json(); if(!response.ok) throw new Error(data.error || "Request failed"); return data; };
async function loadStatus() {
  try {
    campaign = await (await fetch("/api/status")).json();
    $("network").textContent = campaign.network.toUpperCase();
    $("network-name").textContent = campaign.network;
    $("network-desc").textContent = campaign.network === "mainnet-beta" ? "Solana mainnet" : "Test network";
    $("amount").innerHTML = (campaign.amountSol ?? "—") + " <em>SOL</em>";
    $("campaign-status").textContent = campaign.active ? "Open" : "Preview";
    $("campaign-status").className = campaign.active ? "green" : "muted";
    $("campaign-desc").textContent = campaign.active ? "Claims are enabled" : "Claims are currently paused";
    $("campaign-state").innerHTML = campaign.active ? "Campaign open<small>Check your eligibility</small>" : "Campaign preview<small>Claims currently paused</small>";
    $("treasury-address").textContent = campaign.treasury || "Not configured";
    updateButtons();
  } catch { notify("Airdrop API is offline. Start the Node.js server and reload this page."); }
}
function updateButtons() {
  $("connect").textContent = address ? short(address) + " · Disconnect" : "Connect wallet";
  $("hero-action").innerHTML = address ? "Wallet connected · Check claim <b>↗</b>" : "Connect wallet to continue <b>↗</b>";
  $("claim").innerHTML = address ? campaign?.active ? "Verify & claim SOL <b>↗</b>" : "Campaign not open" : "Connect wallet <b>↗</b>";
  $("claim").disabled = !!address && !campaign?.active;
  $("wallet-state").textContent = address ? "Wallet connected" : "No wallet connected";
  $("wallet-address").textContent = address ? short(address) : "Phantom wallet recommended";
  $("wallet-tag").textContent = address ? "CONNECTED" : "WAITING";
  $("wallet-tag").className = address ? "tag-connected" : "";
}
async function connect() {
  clearNotice();
  const wallet = provider();
  if (!wallet?.connect) { notify("Phantom wallet was not detected. Install Phantom, then reload this page."); return; }
  setBusy(true);
  try { const result = await wallet.connect({onlyIfTrusted:false}); address = result.publicKey.toString(); updateButtons(); notify("Wallet connected. No transaction has been requested.",true); }
  catch(error) { notify(error.message || "Wallet connection was cancelled."); }
  finally { setBusy(false); }
}
async function disconnect() {
  try { await provider()?.disconnect(); } catch {}
  address = ""; $("claim-result").className = "claim-result hidden"; clearNotice(); updateButtons();
}
function base64(bytes) { let binary=""; bytes.forEach(b=>binary+=String.fromCharCode(b)); return btoa(binary); }
async function claim() {
  if (!address) return connect();
  if (!campaign?.active) return notify("This campaign is not open yet. No funds were sent.");
  const wallet = provider();
  if (!wallet?.signMessage) return notify("This wallet does not support message signing.");
  setBusy(true); clearNotice(); $("claim-result").className = "claim-result hidden";
  try {
    const challenge = await post("/api/challenge",{address});
    const signed = await wallet.signMessage(new TextEncoder().encode(challenge.message),"utf8");
    const result = await post("/api/claim",{address,message:challenge.message,nonce:challenge.nonce,issuedAt:challenge.issuedAt,token:challenge.token,signature:base64(signed.signature)});
    notify(result.message || "Claim request completed.",true);
    const explorer = result.signature ? `https://explorer.solana.com/tx/${result.signature}?cluster=${result.network}` : "";
    $("claim-result").className = "claim-result";
    $("claim-result").innerHTML = `<small>CLAIM RESULT</small><b>${result.amountSol} SOL</b><span>${result.status === "sent" ? "Transfer confirmed" : "Simulation only — no SOL sent"}</span>${explorer ? `<a href="${explorer}" target="_blank" rel="noreferrer">View transaction ↗</a>` : ""}`;
  } catch(error) { notify(error.message || "Claim could not be completed."); }
  finally { setBusy(false); }
}
$("connect").addEventListener("click",()=>address?disconnect():connect());
$("hero-action").addEventListener("click",()=>address?claim():connect());
$("claim").addEventListener("click",claim);
$("safety-toggle").addEventListener("click",()=>$("safety").classList.toggle("hidden"));
provider()?.on?.("disconnect",()=>{address="";updateButtons();});
provider()?.on?.("accountChanged",key=>{address=key?.toString?.()||"";updateButtons();});
loadStatus();