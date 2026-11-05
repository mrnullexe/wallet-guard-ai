import { useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, ArrowUpRight, BadgeCheck, BookOpen, Check, ChevronDown, CircleHelp, Clipboard, ExternalLink, Eye, FileSearch, Fingerprint, Github, LockKeyhole, Network, Search, Shield, ShieldCheck, Sparkles, Wallet, X } from "lucide-react";
import { BrowserProvider, formatEther, Interface, isAddress } from "ethers";

type Finding = { level: "critical" | "high" | "medium" | "low" | "info"; title: string; detail: string };
type ScanResult = { score: number; verdict: string; findings: Finding[]; selector: string; method: string };
const ABI = ["function approve(address spender,uint256 amount)", "function transferFrom(address from,address to,uint256 tokenId)", "function setApprovalForAll(address operator,bool approved)", "function increaseAllowance(address spender,uint256 addedValue)", "function permit(address owner,address spender,uint256 value,uint256 deadline,uint8 v,bytes32 r,bytes32 s)"];
const iface = new Interface(ABI);
const severityWeight = { critical: 38, high: 25, medium: 14, low: 6, info: 0 } as const;

function inspect(input: { to: string; data: string; value: string; chain: string }): ScanResult {
  const findings: Finding[] = [];
  let method = "Unknown / contract-specific call";
  let selector = input.data.slice(0, 10) || "No calldata";
  if (!isAddress(input.to)) findings.push({ level: "critical", title: "Invalid destination address", detail: "The destination is not a valid EVM address. Do not sign until it is verified." });
  else if (/^0x0{40}$/i.test(input.to)) findings.push({ level: "critical", title: "Zero address destination", detail: "The transaction targets the zero address, which is almost never a valid recipient." });
  if (!/^0x([0-9a-fA-F]{2})*$/.test(input.data)) findings.push({ level: "critical", title: "Malformed calldata", detail: "Calldata must be an even-length hexadecimal byte string." });
  else if (input.data.length > 2) {
    try {
      const parsed = iface.parseTransaction({ data: input.data });
      if (parsed) {
        method = parsed.name;
        selector = parsed.selector;
        if (parsed.name === "approve") {
          const spender = String(parsed.args[0]);
          const amount = BigInt(parsed.args[1]);
          const unlimited = amount >= (1n << 255n);
          findings.push({ level: unlimited ? "critical" : "high", title: unlimited ? "Potential unlimited token approval" : "Token spending approval", detail: `This call authorizes ${spender} to spend tokens from your wallet. ${unlimited ? "The amount is extremely large; prefer an exact, limited allowance." : "Confirm the spender and allowance amount on the token's official interface."}` });
        } else if (parsed.name === "setApprovalForAll") {
          findings.push({ level: parsed.args[1] ? "critical" : "info", title: parsed.args[1] ? "NFT collection-wide approval" : "NFT approval being disabled", detail: parsed.args[1] ? `Operator ${String(parsed.args[0])} may manage all NFTs in this collection. Only approve a trusted marketplace or contract.` : "This call appears to revoke collection-wide operator approval." });
        } else if (parsed.name === "permit") {
          findings.push({ level: "high", title: "Signed token permit", detail: "Permit signatures can grant token spending rights without a conventional on-chain approval transaction. Verify spender, value and deadline in the wallet." });
        } else if (parsed.name === "transferFrom") {
          findings.push({ level: "high", title: "Asset transfer call", detail: "This function moves an asset from one address to another. Confirm the from, to and token ID against your intended action." });
        } else {
          findings.push({ level: "medium", title: "Allowance increase", detail: "This call increases an existing token allowance. Check the resulting total allowance, not only this increment." });
        }
      } else {
        findings.push({ level: "medium", title: "Unrecognized contract method", detail: "The selector does not match the built-in ABI signatures. This is not proof of malicious behavior; inspect verified source code and decoded parameters." });
      }
    } catch {
      findings.push({ level: "medium", title: "Unable to decode calldata", detail: "The data does not match a supported function signature. Treat unknown calls cautiously and decode them with a trusted explorer." });
    }
  } else {
    findings.push({ level: "info", title: "No contract calldata", detail: "This appears to be a plain native-token transfer. Verify the recipient and amount." });
  }
  const amount = Number(input.value);
  if (!Number.isFinite(amount) || amount < 0) findings.push({ level: "high", title: "Invalid native value", detail: "Enter a valid non-negative native-token amount." });
  else if (amount > 0) findings.push({ level: "info", title: "Native asset is attached", detail: `${amount} native token(s) will be sent with this call on ${input.chain}.` });
  if (!findings.length) findings.push({ level: "low", title: "No built-in red flags detected", detail: "This limited local check found no known risky pattern. It is not an audit or a guarantee of safety." });
  const score = Math.max(0, 100 - findings.reduce((sum, item) => sum + severityWeight[item.level], 0));
  const verdict = findings.some(x => x.level === "critical") ? "High risk" : findings.some(x => x.level === "high") ? "Caution" : findings.some(x => x.level === "medium") ? "Needs review" : "No obvious flags";
  return { score, verdict, findings, selector, method };
}

const demoData = "0x095ea7b3000000000000000000000000eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff";
type Eip1193Provider = {
  request(args: { method: string; params?: unknown[] | object }): Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
};
declare global {
  interface Window { ethereum?: Eip1193Provider; }
}
type WalletState = { address: string; chainId: number; balance: string; connector: string };
const CHAIN_NAMES: Record<number, string> = { 1: "Ethereum", 56: "BNB Chain", 137: "Polygon", 42161: "Arbitrum", 8453: "Base", 10: "Optimism", 11155111: "Sepolia" };


export default function App() {
  const [network, setNetwork] = useState("Ethereum");
  const [to, setTo] = useState("0x1111111111111111111111111111111111111111");
  const [data, setData] = useState(demoData);
  const [value, setValue] = useState("0");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [active, setActive] = useState("scanner");
  const [, setCopied] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [history, setHistory] = useState<{ method: string; verdict: string; time: string }[]>([]);
  const [wallet, setWallet] = useState<WalletState | null>(null);
  const [walletError, setWalletError] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [demoScan, setDemoScan] = useState(false);
  const refreshWallet = async (provider = window.ethereum) => {
    if (!provider) return;
    const accounts = await provider.request({ method: "eth_accounts" }) as string[];
    if (!accounts?.length) { setWallet(null); return; }
    const browserProvider = new BrowserProvider(provider as never);
    const networkInfo = await browserProvider.getNetwork();
    const address = accounts[0];
    const [balance, connectorName] = await Promise.all([
      browserProvider.getBalance(address),
      Promise.resolve("Browser wallet"),
    ]);
    setWallet({ address, chainId: Number(networkInfo.chainId), balance: Number(formatEther(balance)).toFixed(5), connector: connectorName });
  };
  const connectWallet = async () => {
    if (!window.ethereum) { setWalletError("No injected wallet found. Install MetaMask, Rabby or Coinbase Wallet, then try again."); return; }
    setConnecting(true); setWalletError("");
    try {
      await window.ethereum.request({ method: "eth_requestAccounts" });
      await refreshWallet(window.ethereum);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Wallet connection was not completed.";
      setWalletError(message);
    } finally { setConnecting(false); }
  };
  const disconnectWallet = () => { setWallet(null); setWalletError("Disconnected in this app. To revoke this site's wallet permission, use your wallet's connected-sites settings."); };
  useEffect(() => {
    if (!window.ethereum) return;
    const onAccountsChanged = () => { void refreshWallet(); };
    const onChainChanged = () => { void refreshWallet(); };
    window.ethereum.on?.("accountsChanged", onAccountsChanged);
    window.ethereum.on?.("chainChanged", onChainChanged);
    return () => {
      window.ethereum?.removeListener?.("accountsChanged", onAccountsChanged);
      window.ethereum?.removeListener?.("chainChanged", onChainChanged);
    };
  }, []);

  const scan = () => {
    const next = inspect({ to, data, value, chain: network });
    setResult(next);
    setHistory(old => [{ method: next.method, verdict: next.verdict, time: new Date().toLocaleTimeString() }, ...old].slice(0, 5));
  };
  const riskColor = result?.verdict === "High risk" ? "red" : result?.verdict === "Caution" || result?.verdict === "Needs review" ? "amber" : "green";
  const stats = useMemo(() => ({ scans: history.length, alerts: history.filter(x => x.verdict === "High risk" || x.verdict === "Caution").length }), [history]);
  const copy = async (text: string) => { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 1500); };
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><ShieldCheck size={22}/></div><div><b>WALLET<span>GUARD</span></b><small>AI SECURITY SUITE</small></div></div>
      <div className="workspace-label">WORKSPACE</div>
      <button className={active === "scanner" ? "nav-item selected" : "nav-item"} onClick={() => setActive("scanner")}><FileSearch size={17}/> Transaction scanner <span className="nav-dot"/></button>
      <button className={active === "approvals" ? "nav-item selected" : "nav-item"} onClick={() => { setActive("approvals"); setShowGuide(true); }}><LockKeyhole size={17}/> Approval safety</button>
      <button className={active === "activity" ? "nav-item selected" : "nav-item"} onClick={() => setActive("activity")}><Activity size={17}/> Scan activity</button>
      <div className="sidebar-bottom"><div className="status-card"><span className="pulse"/><div><b>Local analysis active</b><small>No wallet connected</small></div></div><div className="side-foot"><Shield size={14}/> Your inputs stay in this browser</div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="breadcrumb">Security <span>/</span> <b>{active === "scanner" ? "Transaction scanner" : active === "approvals" ? "Approval safety" : "Scan activity"}</b></div><div className="top-actions"><button className={wallet ? "wallet-connect connected" : "wallet-connect"} onClick={wallet ? disconnectWallet : connectWallet} disabled={connecting}>{wallet ? <><Wallet size={15}/> {wallet.address.slice(0,6)}…{wallet.address.slice(-4)} <span className="wallet-action">Disconnect</span></> : <><Wallet size={15}/> {connecting ? "Connecting…" : "Connect wallet"}</>}</button><span className="network-pill"><span className="network-icon"/> EVM ANALYSIS</span><button className="icon-btn" onClick={() => setShowGuide(v => !v)} title="Safety guide"><CircleHelp size={18}/></button><a className="github-link" href="https://github.com/syedtayyabdev01/wallet-guard-ai" target="_blank" rel="noreferrer"><Github size={16}/> Repo <ExternalLink size={12}/></a></div></header>
      <div className="content">
        <div className="page-heading"><div><div className="eyebrow"><Sparkles size={13}/> WALLET DEFENSE CENTER</div><h1>Transaction <span>intelligence.</span></h1><p>Inspect what a smart contract call is asking your wallet to do — before you sign.</p></div><div className="heading-shield"><ShieldCheck size={29}/><span>DEFENSE MODE</span></div></div>
        {walletError && <div className="wallet-message"><span>{walletError}</span><button onClick={() => setWalletError("")}><X size={14}/></button></div>}{wallet && <div className="wallet-message success"><span>Connected {wallet.address} · {CHAIN_NAMES[wallet.chainId] || `Chain ${wallet.chainId}`} · {wallet.balance} native token. This app only reads account and balance data; it cannot sign or move funds.</span><button onClick={disconnectWallet}>Disconnect</button></div>}{showGuide && <div className="guide-banner"><div className="guide-icon"><BookOpen size={19}/></div><div><b>{active === "approvals" ? "Approval safety checklist" : "A safer signing habit"}</b><p>Never share your seed phrase. Verify the contract address on an official source. Treat unlimited approvals and unknown signatures as high risk. Revoke allowances you no longer need using a trusted wallet or explorer.</p></div><button onClick={() => setShowGuide(false)}><X size={16}/></button></div>}

        <section className="demo-scan-panel">
          <div className="demo-scan-copy">
            <span className="demo-label"><Sparkles size={12}/> TRANSPARENT DEMO MODE</span>
            <b>Preview a sample wallet scan</b>
            <p>This is illustrative sample data only. It does not scan a visitor’s wallet, request permissions, or represent real holdings.</p>
          </div>
          <button className="demo-scan-btn" onClick={() => setDemoScan(v => !v)}>{demoScan ? "Hide demo results" : "Run sample scan"}</button>
          {demoScan && <div className="demo-results">
            <div className="demo-result-head"><b>Sample portfolio · simulated</b><span>NOT LIVE WALLET DATA</span></div>
            <div className="demo-token-grid">
              <div><small>ETHEREUM · ETH</small><b>1.284 ETH</b><span>Example holding</span></div>
              <div><small>USD COIN · USDC</small><b>420.00 USDC</b><span>Example holding</span></div>
              <div><small>WRAPPED BITCOIN · WBTC</small><b>0.015 WBTC</b><span>Example holding</span></div>
            </div>
            <p className="demo-disclaimer">Simulation complete. Connect your wallet to view only the public account and native balance data your wallet exposes.</p>
          </div>}
        </section>
        <div className="metric-grid">
          <div className="metric-card"><div className="metric-top"><span>SCANS THIS SESSION</span><Activity size={16}/></div><strong>{stats.scans.toString().padStart(2,"0")}</strong><small><span className="green-text"><ArrowUpRight size={13}/> Live session</span> · local only</small></div>
          <div className="metric-card"><div className="metric-top"><span>RISK ALERTS</span><AlertTriangle size={16}/></div><strong>{stats.alerts.toString().padStart(2,"0")}</strong><small>High and caution findings</small></div>
          <div className="metric-card"><div className="metric-top"><span>WALLET CONNECTION</span><Wallet size={16}/></div><strong className="metric-status">{wallet ? "Connected" : "Not connected"}</strong><small>{wallet ? `${CHAIN_NAMES[wallet.chainId] || `Chain ${wallet.chainId}`} · ${wallet.balance} native` : "Read-only account access"}</small></div>
          <div className="metric-card"><div className="metric-top"><span>PROTECTION MODE</span><Fingerprint size={16}/></div><strong className="metric-status green-text">Read-only</strong><small>No signing · no transfers</small></div>
        </div>
        {active === "activity" ? <section className="panel activity-panel"><div className="panel-title"><div><span className="eyebrow">LOCAL SESSION</span><h2>Recent scans</h2></div><button className="text-button" onClick={() => setHistory([])}>Clear history</button></div>{history.length ? history.map((item,i)=><div className="history-row" key={i}><div className="history-icon"><FileSearch size={16}/></div><div className="history-main"><b>{item.method}</b><small>{item.time}</small></div><span className="history-verdict">{item.verdict}</span></div>) : <div className="empty-state"><Activity size={25}/><b>No scans yet</b><span>Your local scan history will appear here.</span></div>}</section> : <div className="work-grid">
          <section className="panel scanner-panel"><div className="panel-title"><div><span className="eyebrow">PRE-SIGNING INSPECTION</span><h2>Analyze a transaction</h2><p>Paste transaction details from your wallet or block explorer.</p></div><div className="panel-icon"><Search size={19}/></div></div>
            <label className="field-label">NETWORK</label><div className="select-wrap"><select value={network} onChange={e => setNetwork(e.target.value)}><option>Ethereum</option><option>BNB Chain</option><option>Polygon</option><option>Arbitrum</option><option>Base</option><option>Optimism</option><option>Sepolia testnet</option></select><ChevronDown size={16}/></div>
            <label className="field-label">CONTRACT / RECIPIENT ADDRESS</label><div className="input-wrap"><input value={to} onChange={e => setTo(e.target.value)} placeholder="0x…"/><button title="Copy address" onClick={() => copy(to)}><Clipboard size={15}/></button></div>
            <div className="field-row"><div className="field-grow"><label className="field-label">NATIVE VALUE</label><input className="text-input" value={value} onChange={e => setValue(e.target.value)} placeholder="0.0"/></div><div className="unit-box">{network === "BNB Chain" ? "BNB" : network === "Polygon" ? "POL" : "ETH"}</div></div>
            <div className="field-label data-label">TRANSACTION DATA <span>CALLDATA / HEX</span></div><textarea value={data} onChange={e => setData(e.target.value)} spellCheck={false} placeholder="0x… paste transaction input data here"/>
            <div className="form-note"><LockKeyhole size={14}/> Analysis runs locally in your browser. No wallet connection or signing.</div>
            <div className="form-actions"><button className="scan-btn" onClick={scan}><Search size={17}/> Analyze transaction <ArrowUpRight size={16}/></button><button className="reset-btn" onClick={() => {setTo("");setData("0x");setValue("0");setResult(null);}}>Reset</button></div>
          </section>
          <section className="panel result-panel"><div className="panel-title"><div><span className="eyebrow">SECURITY ASSESSMENT</span><h2>Risk report</h2></div><div className="live-indicator"><span/> LOCAL ENGINE</div></div>
            {!result ? <div className="result-empty"><div className="radar"><div/><div/><ShieldCheck size={30}/></div><b>Ready to inspect</b><p>Submit transaction data to generate a risk assessment and decoded method details.</p><div className="empty-hints"><span><Check size={13}/> Method decoding</span><span><Check size={13}/> Approval pattern checks</span><span><Check size={13}/> Address validation</span></div></div> : <div className="report"><div className="score-area"><div className={"score-ring "+riskColor}><div><strong>{result.score}</strong><small>/ 100</small></div></div><div><span className="eyebrow">SAFETY INDICATOR</span><h3>{result.verdict}</h3><p>Heuristic score · not an audit</p></div></div><div className="decoded"><div><small>DECODED METHOD</small><b>{result.method}</b></div><div><small>FUNCTION SELECTOR</small><b>{result.selector}</b></div></div><div className="finding-head"><b>Findings</b><span>{result.findings.length} checks</span></div>{result.findings.map((f,i)=><div className={"finding "+f.level} key={i}><div className="finding-symbol">{f.level === "critical" || f.level === "high" ? <AlertTriangle size={16}/> : f.level === "info" || f.level === "low" ? <BadgeCheck size={16}/> : <Eye size={16}/>}</div><div><b>{f.title}</b><p>{f.detail}</p></div><span className="severity">{f.level}</span></div>)}<div className="disclaimer"><AlertTriangle size={14}/> A heuristic result cannot prove a transaction is safe. Verify independently before signing.</div></div>}
          </section>
        </div>}
        <div className="bottom-note"><div><Network size={16}/><span><b>Built for EVM transaction awareness</b><small>Ethereum · BNB Chain · Polygon · Arbitrum · Base</small></span></div><span>WALLET GUARD AI <i>·</i> v0.1.0</span></div>
      </div>
    </main>
  </div>;
}
