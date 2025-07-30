'use client';

import { useState } from 'react';
import { X, Wallet, ExternalLink } from 'lucide-react';

interface WalletSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectWallet: (walletName: string) => void;
  availableWallets: Array<{
    name: string;
    features?: any;
    icon?: string;
  }>;
  isLoading: boolean;
}

const WALLET_INFO = {
  'Suiet': {
    description: 'Popular Sui wallet with great user experience',
    url: 'https://suiet.app/',
    icon: '🔵'
  },
  'Sui Wallet': {
    description: 'Official Sui wallet extension',
    url: 'https://chromewebstore.google.com/detail/sui-wallet/opcgpfmipidbgpenhmajoajpbobppdil',
    icon: '🟦'
  },
  'Slush': {
    description: 'Feature-rich Sui wallet',
    url: 'https://slush.cool/',
    icon: '🟢'
  }
};

export function WalletSelectionModal({ 
  isOpen, 
  onClose, 
  onSelectWallet, 
  availableWallets, 
  isLoading 
}: WalletSelectionModalProps) {
  if (!isOpen) return null;

  const handleSelectWallet = (walletName: string) => {
    onSelectWallet(walletName);
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-gray-900 border border-green-500/20 rounded-xl p-6 w-full max-w-md mx-4 max-h-[80vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-xl font-semibold text-white flex items-center">
            <Wallet className="w-5 h-5 mr-2 text-green-400" />
            Select Wallet
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          {availableWallets.length > 0 ? (
            availableWallets.map((wallet) => {
              const walletInfo = WALLET_INFO[wallet.name as keyof typeof WALLET_INFO];
              
              return (
                <button
                  key={wallet.name}
                  onClick={() => handleSelectWallet(wallet.name)}
                  disabled={isLoading}
                  className="w-full p-4 bg-black/50 hover:bg-black/70 border border-green-500/20 hover:border-green-400/40 rounded-lg transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed text-left"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="text-2xl">
                        {walletInfo?.icon || '🔑'}
                      </div>
                      <div>
                        <div className="text-white font-medium">
                          {wallet.name}
                        </div>
                        <div className="text-sm text-gray-400">
                          {walletInfo?.description || 'Sui-compatible wallet'}
                        </div>
                      </div>
                    </div>
                    <div className="text-green-400">
                      {isLoading ? '⏳' : '→'}
                    </div>
                  </div>
                </button>
              );
            })
          ) : (
            <div className="text-center py-8">
              <div className="text-6xl mb-4">😕</div>
              <h4 className="text-white font-medium mb-2">No Wallets Found</h4>
              <p className="text-gray-400 text-sm mb-6">
                You need to install a Sui wallet extension to play.
              </p>
              
              <div className="space-y-3">
                <h5 className="text-white font-medium text-sm">Recommended Wallets:</h5>
                {Object.entries(WALLET_INFO).map(([name, info]) => (
                  <a
                    key={name}
                    href={info.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 hover:border-blue-400/40 rounded-lg transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <span className="text-xl">{info.icon}</span>
                      <div>
                        <div className="text-white font-medium text-sm">{name}</div>
                        <div className="text-xs text-gray-400">{info.description}</div>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-blue-400" />
                  </a>
                ))}
              </div>
              
              <p className="text-xs text-gray-500 mt-4">
                After installing, refresh this page and try again.
              </p>
            </div>
          )}
        </div>

        {availableWallets.length > 0 && (
          <div className="mt-6 pt-4 border-t border-gray-700">
            <p className="text-xs text-gray-400 text-center">
              Don't see your wallet? Make sure it's installed and refresh the page.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
