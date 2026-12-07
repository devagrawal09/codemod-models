import { Wallet } from "ethers";

export function pay(wallet: Wallet, message: string): string {
  return wallet.signMessage(message);
}
