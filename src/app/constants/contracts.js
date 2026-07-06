// Contract Addresses on Local Anvil (Replace these with your actual deployed addresses later!)
export const WETH_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
export const USDC_ADDRESS = "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512";
export const DEX_ADDRESS = "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0";

// The updated ABI now includes the "mint" function!
export const WETH_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  "function transfer(address,uint256) returns (bool)",
  "function approve(address,uint256) returns (bool)",
  "function transferFrom(address,address,uint256) returns (bool)",
  "function mint(address to, uint256 amount)" // <-- The missing piece!
];

// Since USDC uses the exact same mock contract logic, we can use the same ABI
export const USDC_ABI = WETH_ABI;

export const DEX_ABI = [
  "function swap(address tokenIn, uint256 amountIn) external returns (uint256)",
  "function reserveWETH() view returns (uint256)",
  "function reserveUSDC() view returns (uint256)",
  "function getSwapAmountOut(uint256 amountIn, uint256 reserveIn, uint256 reserveOut) pure returns (uint256)",
  "function addLiquidity(uint256 amountWETH, uint256 amountUSDC) external returns (uint256)" // 👈 Add this line
];