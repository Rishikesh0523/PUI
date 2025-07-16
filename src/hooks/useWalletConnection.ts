'use client';

import { 
  useCurrentAccount, 
  useConnectWallet, 
  useDisconnectWallet, 
  useSuiClient,
  useWallets 
} from '@mysten/dapp-kit';
import { useState, useEffect } from 'react';
import { formatSui } from '@/lib/format';
import toast from 'react-hot-toast';

export function useWalletConnection() {
  const currentAccount = useCurrentAccount();
  const { mutate: connect } = useConnectWallet();
  const { mutate: disconnect } = useDisconnectWallet();
  const suiClient = useSuiClient();
  const wallets = useWallets();
  const [balance, setBalance] = useState('0');
  const [isLoading, setIsLoading] = useState(false);

  const isConnected = !!currentAccount;

  const fetchBalance = async () => {
    if (!currentAccount?.address) return;
    
    try {
      const balance = await suiClient.getBalance({
        owner: currentAccount.address,
        coinType: '0x2::sui::SUI'
      });
      setBalance(formatSui(balance.totalBalance)); // Convert from MIST to SUI
    } catch (error) {
      console.error('Error fetching balance:', error);
    }
  };

  useEffect(() => {
    if (isConnected) {
      fetchBalance();
    }
  }, [isConnected, currentAccount?.address]);

  const handleConnect = () => {
    setIsLoading(true);
    
    console.log('Available wallets:', wallets.map(w => ({ name: w.name, installed: w.features })));
    
    try {
      // Find any available and installed wallet
      // Priority order: Suiet, Sui Wallet, Slush, others
      const availableWallet = wallets.find(wallet => 
        wallet.name.toLowerCase().includes('suiet')
      ) || wallets.find(wallet => 
        wallet.name.toLowerCase().includes('sui wallet') || 
        wallet.name.toLowerCase().includes('sui')
      ) || wallets.find(wallet =>
        wallet.name.toLowerCase().includes('slush')
      ) || wallets.find(wallet =>
        wallet.features && wallet.features['standard:connect']
      ) || wallets[0]; // Fallback to first available wallet

      if (!availableWallet) {
        console.error('No wallets available. Available wallets:', wallets.map(w => ({ name: w.name, features: w.features })));
        toast.error('No Sui wallet extensions found. Please install Suiet, Sui Wallet, or another compatible wallet.');
        setIsLoading(false);
        return;
      }

      console.log('Attempting to connect to wallet:', availableWallet.name);
      
      connect(
        { wallet: availableWallet },
        {
          onSuccess: () => {
            console.log('Wallet connected successfully:', availableWallet.name);
            toast.success(`Wallet connected: ${availableWallet.name}`);
            setIsLoading(false);
          },
          onError: (error: any) => {
            console.error('Wallet connection error:', error);
            console.error('Wallet details:', { name: availableWallet.name, features: availableWallet.features });
            toast.error(`Failed to connect ${availableWallet.name}. Please try again or use a different wallet.`);
            setIsLoading(false);
          },
        },
      );
    } catch (error) {
      console.error('Connect wallet error:', error);
      toast.error('Failed to connect wallet. Please make sure you have a Sui wallet extension installed.');
      setIsLoading(false);
    }
  };

  const handleDisconnect = () => {
    try {
      disconnect();
      setBalance('0');
      toast.success('Wallet disconnected successfully');
      console.log('Wallet disconnected, available wallets for reconnection:', wallets.map(w => w.name));
    } catch (error) {
      console.error('Disconnect error:', error);
      toast.error('Error disconnecting wallet');
    }
  };

  const connectSpecificWallet = (walletName: string) => {
    setIsLoading(true);
    
    try {
      const targetWallet = wallets.find(wallet => wallet.name === walletName);
      
      if (!targetWallet) {
        console.error(`Wallet "${walletName}" not found. Available wallets:`, wallets.map(w => w.name));
        toast.error(`Wallet "${walletName}" not found or not installed.`);
        setIsLoading(false);
        return;
      }

      console.log('Connecting to specific wallet:', targetWallet.name);
      
      connect(
        { wallet: targetWallet },
        {
          onSuccess: () => {
            console.log('Specific wallet connected successfully:', targetWallet.name);
            toast.success(`Connected to ${targetWallet.name}`);
            setIsLoading(false);
          },
          onError: (error: any) => {
            console.error('Specific wallet connection error:', error);
            toast.error(`Failed to connect to ${targetWallet.name}. Please try again.`);
            setIsLoading(false);
          },
        },
      );
    } catch (error) {
      console.error('Connect specific wallet error:', error);
      toast.error(`Failed to connect to ${walletName}.`);
      setIsLoading(false);
    }
  };

  return {
    currentAccount,
    isConnected,
    balance,
    isLoading,
    connect: handleConnect,
    connectSpecificWallet,
    disconnect: handleDisconnect,
    refreshBalance: fetchBalance,
    availableWallets: wallets,
  };
}
