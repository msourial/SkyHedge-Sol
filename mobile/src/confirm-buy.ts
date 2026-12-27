/** Primary action on the Protect confirm sheet. Starts the wallet signing path. */
export function handleConfirmApprove(input: { close: () => void; signOpenPosition: () => void }): void {
  input.close();
  input.signOpenPosition();
}

export function approveInWalletLabel(pay: string): string {
  return `Approve in wallet · pay ${pay} SKYT`;
}
