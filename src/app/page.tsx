"use client";

import { useState, useEffect } from "react";
import { ethers } from "ethers";
import { 
  WETH_ADDRESS, 
  USDC_ADDRESS, 
  DEX_ADDRESS, 
  WETH_ABI, 
  USDC_ABI,
  DEX_ABI
} from "./constants/contracts";

export default function Home() {
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);

  // DEX Swap States
  const [swapSellAmount, setSwapSellAmount] = useState("");
  const [swapBuyAmount, setSwapBuyAmount] = useState("");
  const [sellToken, setSellToken] = useState("WETH");
  const [buyToken, setBuyToken] = useState("USDC");
  const [isSwapping, setIsSwapping] = useState(false);

  // Liquidity Provision States
  const [liqWethAmount, setLiqWethAmount] = useState("");
  const [liqUsdcAmount, setLiqUsdcAmount] = useState("");
  const [isAddingLiquidity, setIsAddingLiquidity] = useState(false);

  // Real Blockchain Balances
  const [wethBalance, setWethBalance] = useState("0.00");
  const [usdcBalance, setUsdcBalance] = useState("0.00");
  const [poolWeth, setPoolWeth] = useState("0.00");
  const [poolUsdc, setPoolUsdc] = useState("0.00");
  const [isLoadingBalances, setIsLoadingBalances] = useState(false);
  const [isMinting, setIsMinting] = useState(false);

  useEffect(() => {
    checkWalletConnected();
  }, []);

  useEffect(() => {
    if (walletAddress) {
      fetchBalances(walletAddress);
    }
  }, [walletAddress]);

  // LIVE PRICE ESTIMATION FOR SWAPS
  useEffect(() => {
    const fetchQuote = async () => {
      if (!swapSellAmount || Number(swapSellAmount) <= 0 || !window || !(window as any).ethereum) {
        setSwapBuyAmount("");
        return;
      }
      
      try {
        const provider = new ethers.BrowserProvider((window as any).ethereum);
        const dexContract = new ethers.Contract(DEX_ADDRESS, DEX_ABI, provider);

        const resWeth = await dexContract.reserveWETH();
        const resUsdc = await dexContract.reserveUSDC();

        if (resWeth === 0n || resUsdc === 0n) {
          setSwapBuyAmount("Pool Empty");
          return;
        }

        const isWethIn = sellToken === "WETH";
        const resIn = isWethIn ? resWeth : resUsdc;
        const resOut = isWethIn ? resUsdc : resWeth;

        const amountInParsed = ethers.parseUnits(swapSellAmount, 18);
        const amountOut = await dexContract.getSwapAmountOut(amountInParsed, resIn, resOut);

        setSwapBuyAmount(Number(ethers.formatUnits(amountOut, 18)).toFixed(4));
      } catch (error) {
        console.error("Error fetching price quote:", error);
      }
    };

    fetchQuote();
  }, [swapSellAmount, sellToken]);

  const checkWalletConnected = async () => {
    if (typeof window !== "undefined" && (window as any).ethereum) {
      try {
        const accounts = await (window as any).ethereum.request({ method: "eth_accounts" });
        if (accounts.length > 0) {
          setWalletAddress(accounts[0]);
        }
      } catch (error) {
        console.error("Error checking wallet connection:", error);
      }
    }
  };

  const connectWallet = async () => {
    if (typeof window !== "undefined" && (window as any).ethereum) {
      setIsConnecting(true);
      try {
        const accounts = await (window as any).ethereum.request({
          method: "eth_requestAccounts",
        });
        setWalletAddress(accounts[0]);
      } catch (error) {
        console.error("User rejected wallet connection:", error);
      } finally {
        setIsConnecting(false);
      }
    } else {
      alert("MetaMask not detected!");
    }
  };

  const fetchBalances = async (account: string) => {
    if (!window || !(window as any).ethereum) return;
    
    setIsLoadingBalances(true);
    try {
      const provider = new ethers.BrowserProvider((window as any).ethereum);
      const wethContract = new ethers.Contract(WETH_ADDRESS, WETH_ABI, provider);
      const usdcContract = new ethers.Contract(USDC_ADDRESS, USDC_ABI, provider);
      const dexContract = new ethers.Contract(DEX_ADDRESS, DEX_ABI, provider);

      // Fetch User & Pool Balances concurrently
      const [rawWeth, rawUsdc, resWeth, resUsdc] = await Promise.all([
        wethContract.balanceOf(account),
        usdcContract.balanceOf(account),
        dexContract.reserveWETH(),
        dexContract.reserveUSDC()
      ]);

      setWethBalance(Number(ethers.formatUnits(rawWeth, 18)).toFixed(4));
      setUsdcBalance(Number(ethers.formatUnits(rawUsdc, 18)).toFixed(4));
      setPoolWeth(Number(ethers.formatUnits(resWeth, 18)).toFixed(2));
      setPoolUsdc(Number(ethers.formatUnits(resUsdc, 18)).toFixed(2));
    } catch (error) {
      console.error("Error fetching onchain data:", error);
    } finally {
      setIsLoadingBalances(false);
    }
  };

  const mintTestTokens = async () => {
    if (!window || !(window as any).ethereum || !walletAddress) return;

    setIsMinting(true);
    try {
      const provider = new ethers.BrowserProvider((window as any).ethereum);
      const signer = await provider.getSigner();

      const wethContract = new ethers.Contract(WETH_ADDRESS, WETH_ABI, signer);
      const usdcContract = new ethers.Contract(USDC_ADDRESS, USDC_ABI, signer);

      const amountToMint = ethers.parseUnits("1000", 18);

      const txWeth = await wethContract.mint(walletAddress, amountToMint);
      await txWeth.wait();

      const txUsdc = await usdcContract.mint(walletAddress, amountToMint);
      await txUsdc.wait();
      
      await fetchBalances(walletAddress);
    } catch (error) {
      console.error("Error minting test tokens:", error);
    } finally {
      setIsMinting(false);
    }
  };

  // SWAP EXECUTION ENGINE
  const executeSwap = async () => {
    if (!window || !(window as any).ethereum || !walletAddress) return;
    if (!swapSellAmount || Number(swapSellAmount) <= 0 || swapBuyAmount === "Pool Empty") return;

    setIsSwapping(true);
    try {
      const provider = new ethers.BrowserProvider((window as any).ethereum);
      const signer = await provider.getSigner();

      const tokenInAddress = sellToken === "WETH" ? WETH_ADDRESS : USDC_ADDRESS;
      const tokenAbi = sellToken === "WETH" ? WETH_ABI : USDC_ABI;

      const tokenContract = new ethers.Contract(tokenInAddress, tokenAbi, signer);
      const dexContract = new ethers.Contract(DEX_ADDRESS, DEX_ABI, signer);

      const parsedAmountIn = ethers.parseUnits(swapSellAmount, 18);

      console.log(`Approving DEX to spend ${sellToken}...`);
      const txApprove = await tokenContract.approve(DEX_ADDRESS, parsedAmountIn);
      await txApprove.wait();

      console.log(`Executing Swap...`);
      const txSwap = await dexContract.swap(tokenInAddress, parsedAmountIn);
      await txSwap.wait();

      setSwapSellAmount("");
      setSwapBuyAmount("");
      await fetchBalances(walletAddress);
    } catch (error) {
      console.error("Error executing swap:", error);
    } finally {
      setIsSwapping(false);
    }
  };

  // ADD LIQUIDITY EXECUTION ENGINE (Dual Asset Deposit)
  const executeAddLiquidity = async () => {
    if (!window || !(window as any).ethereum || !walletAddress) return;
    if (!liqWethAmount || !liqUsdcAmount) return;

    setIsAddingLiquidity(true);
    try {
      const provider = new ethers.BrowserProvider((window as any).ethereum);
      const signer = await provider.getSigner();

      const wethContract = new ethers.Contract(WETH_ADDRESS, WETH_ABI, signer);
      const usdcContract = new ethers.Contract(USDC_ADDRESS, USDC_ABI, signer);
      const dexContract = new ethers.Contract(DEX_ADDRESS, DEX_ABI, signer);

      const parsedWeth = ethers.parseUnits(liqWethAmount, 18);
      const parsedUsdc = ethers.parseUnits(liqUsdcAmount, 18);

      // Step 1: Approve WETH
      console.log("Approving WETH allowance...");
      const txAppWeth = await wethContract.approve(DEX_ADDRESS, parsedWeth);
      await txAppWeth.wait();

      // Step 2: Approve USDC
      console.log("Approving USDC allowance...");
      const txAppUsdc = await usdcContract.approve(DEX_ADDRESS, parsedUsdc);
      await txAppUsdc.wait();

      // Step 3: Call addLiquidity on the DEX
      console.log("Depositing liquidity to pool...");
      const txAdd = await dexContract.addLiquidity(parsedWeth, parsedUsdc);
      await txAdd.wait();

      console.log("Liquidity provided successfully!");
      setLiqWethAmount("");
      setLiqUsdcAmount("");
      await fetchBalances(walletAddress);
    } catch (error) {
      console.error("Error providing liquidity:", error);
    } finally {
      setIsAddingLiquidity(false);
    }
  };

  const handleFlipTokens = () => {
    const prevSell = sellToken;
    setSellToken(buyToken);
    setBuyToken(prevSell);
    setSwapSellAmount("");
    setSwapBuyAmount("");
  };

  const formatAddress = (addr: string) => {
    return `${addr.substring(0, 6)}...${addr.substring(addr.length - 4)}`;
  };

  return (
    <main className="min-h-screen bg-slate-950 text-white p-4 md:p-8 font-sans">
      <div className="max-w-6xl mx-auto">
        
        {/* Header */}
        <header className="flex justify-between items-center mb-12 border-b border-slate-800 pb-6">
          <div>
            <h1 className="text-3xl font-black tracking-tight bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent">
              Megafirm DeFi Terminal
            </h1>
            <p className="text-xs text-slate-500 mt-1">v1.0.0 // Local Anvil Testnet</p>
          </div>
          
          <div className="flex items-center gap-3">
            {walletAddress && (
              <button
                onClick={mintTestTokens}
                disabled={isMinting}
                className="px-4 py-2.5 text-xs font-semibold text-blue-400 bg-blue-950/40 border border-blue-900/60 rounded-xl hover:bg-blue-900/40 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isMinting ? "🚰 Minting..." : "🚰 Get 1,000 Test Tokens"}
              </button>
            )}

            <button 
              onClick={connectWallet}
              disabled={isConnecting}
              className={`px-6 py-2.5 rounded-xl font-semibold text-sm transition-all shadow-lg ${
                walletAddress 
                  ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20" 
                  : "bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/20 hover:shadow-blue-500/30"
              }`}
            >
              {isConnecting && "Connecting..."}
              {!isConnecting && walletAddress && `💳 ${formatAddress(walletAddress)}`}
              {!isConnecting && !walletAddress && "Connect Wallet"}
            </button>
          </div>
        </header>

        {/* Dashboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* LEFT SIDE: MARKET MAKER (DEX) */}
          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-lg font-bold text-slate-200">Automated Market Maker</h2>
              <span className="text-xs font-semibold px-2 py-1 bg-blue-500/10 text-blue-400 rounded-md border border-blue-500/20">
                Constant Product
              </span>
            </div>

            {/* Input 1: Sell Box */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 mb-2 transition-all focus-within:border-slate-700">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs text-slate-400 font-medium">You Pay</span>
                <span className="text-xs text-slate-500">
                  Balance: {isLoadingBalances ? "..." : (sellToken === "WETH" ? wethBalance : usdcBalance)} {sellToken}
                </span>
              </div>
              <div className="flex items-center gap-4">
                <input 
                  type="number" 
                  placeholder="0.0"
                  value={swapSellAmount}
                  onChange={(e) => setSwapSellAmount(e.target.value)}
                  className="bg-transparent text-2xl font-bold w-full outline-none text-white placeholder-slate-700 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <select 
                  value={sellToken}
                  onChange={(e) => {
                    setSellToken(e.target.value);
                    setBuyToken(e.target.value === "WETH" ? "USDC" : "WETH");
                  }}
                  className="bg-slate-800 border border-slate-700 text-sm font-bold rounded-lg px-3 py-2 outline-none cursor-pointer hover:bg-slate-700 text-slate-200"
                >
                  <option value="WETH">WETH</option>
                  <option value="USDC">USDC</option>
                </select>
              </div>
            </div>

            {/* Flip Arrow */}
            <div className="flex justify-center -my-3 relative z-10">
              <button 
                onClick={handleFlipTokens}
                className="bg-slate-800 hover:bg-slate-700 border border-slate-700 p-2 rounded-xl transition-all group shadow-md"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-blue-400 group-hover:rotate-180 transition-transform duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                </svg>
              </button>
            </div>

            {/* Input 2: Buy Box */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 mt-2 mb-6 transition-all focus-within:border-slate-700">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs text-slate-400 font-medium">You Receive</span>
              </div>
              <div className="flex items-center gap-4">
                <input 
                  type="text" 
                  placeholder="0.0"
                  value={swapBuyAmount}
                  readOnly
                  className={`bg-transparent text-2xl font-bold w-full outline-none ${swapBuyAmount === 'Pool Empty' ? 'text-red-400 text-lg' : 'text-slate-400'} placeholder-slate-700`}
                />
                <span className="bg-slate-900 border border-slate-800 text-sm font-bold rounded-lg px-4 py-2 text-slate-400 select-none">
                  {buyToken}
                </span>
              </div>
            </div>

            <button 
              onClick={executeSwap}
              disabled={!walletAddress || isSwapping || swapBuyAmount === "Pool Empty"}
              className={`w-full py-4 rounded-xl font-bold transition-all shadow-md ${
                walletAddress && !isSwapping && swapBuyAmount !== "Pool Empty"
                  ? "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-indigo-600/10" 
                  : "bg-slate-800 text-slate-500 border border-slate-800 cursor-not-allowed"
              }`}
            >
              {isSwapping ? "Executing Swap..." : walletAddress ? `Swap ${sellToken} for ${buyToken}` : "Connect Wallet to Trade"}
            </button>
          </div>

          {/* RIGHT SIDE: LIQUIDITY ENGINE (UPDATED SECTION) */}
          <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-lg font-bold text-slate-200">Liquidity Provision Vault</h2>
              <div className="flex gap-4 text-xs text-slate-400">
                <span>Pool WETH: <strong className="text-blue-400">{poolWeth}</strong></span>
                <span>Pool USDC: <strong className="text-blue-400">{poolUsdc}</strong></span>
              </div>
            </div>

            <p className="text-xs text-slate-400 mb-6 leading-relaxed">
              Before users can trade, the contract needs initial funding. Provide an equal 1:1 ratio allocation below to initialize the pricing curve market liquidity.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              {/* WETH Liquidity Input */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                <label className="text-xs text-slate-500 block mb-1">Deposit WETH</label>
                <div className="flex items-center gap-2">
                  <input 
                    type="number" 
                    placeholder="0.0"
                    value={liqWethAmount}
                    onChange={(e) => setLiqWethAmount(e.target.value)}
                    className="bg-transparent text-xl font-bold w-full outline-none text-white placeholder-slate-800"
                  />
                  <span className="text-xs font-bold text-slate-400">WETH</span>
                </div>
              </div>

              {/* USDC Liquidity Input */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                <label className="text-xs text-slate-500 block mb-1">Deposit USDC</label>
                <div className="flex items-center gap-2">
                  <input 
                    type="number" 
                    placeholder="0.0"
                    value={liqUsdcAmount}
                    onChange={(e) => setLiqUsdcAmount(e.target.value)}
                    className="bg-transparent text-xl font-bold w-full outline-none text-white placeholder-slate-800"
                  />
                  <span className="text-xs font-bold text-slate-400">USDC</span>
                </div>
              </div>
            </div>

            <button
              onClick={executeAddLiquidity}
              disabled={!walletAddress || isAddingLiquidity || !liqWethAmount || !liqUsdcAmount}
              className={`w-full py-4 rounded-xl font-bold transition-all shadow-md ${
                walletAddress && !isAddingLiquidity && liqWethAmount && liqUsdcAmount
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-600/10"
                  : "bg-slate-800 text-slate-500 border border-slate-800 cursor-not-allowed"
              }`}
            >
              {isAddingLiquidity ? "Approving & Depositing Assets..." : walletAddress ? "Initialize Liquidity Pool" : "Connect Wallet to Deposit"}
            </button>
          </div>

        </div>

      </div>
    </main>
  );
}