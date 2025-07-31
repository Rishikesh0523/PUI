'use client';

import { useState } from 'react';
import { X, Wallet, Download, Play, Zap, Users, DollarSign } from 'lucide-react';

interface GettingStartedModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GettingStartedModal({ isOpen, onClose }: GettingStartedModalProps) {
  const [currentStep, setCurrentStep] = useState(0);

  const steps = [
    {
      icon: <Download className="w-8 h-8 text-blue-400" />,
      title: "Install Sui Wallet",
      description: "First, you'll need the Sui Wallet browser extension to connect to the blockchain.",
      action: (
        <button
          onClick={() => window.open('https://chrome.google.com/webstore/detail/sui-wallet/opcgpfmipidbgpenhmajoajpbobppdil', '_blank')}
          className="px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white font-semibold rounded-lg hover:from-blue-700 hover:to-blue-800 transition-all"
        >
          📥 Install Sui Wallet
        </button>
      )
    },
    {
      icon: <Wallet className="w-8 h-8 text-green-400" />,
      title: "Get Test SUI Tokens",
      description: "For this demo, you'll get simulated SUI tokens when you connect your wallet.",
      action: (
        <div className="bg-green-500/10 p-4 rounded-lg border border-green-500/20">
          <p className="text-green-100 text-sm">
            💡 In the demo, connecting your wallet automatically gives you 10 test SUI tokens to play with!
          </p>
        </div>
      )
    },
    {
      icon: <Users className="w-8 h-8 text-purple-400" />,
      title: "Join or Create a Room",
      description: "Create your own poker room or join an existing one using a room code.",
      action: (
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-blue-500/10 p-3 rounded-lg border border-blue-500/20 text-center">
            <p className="text-blue-100 text-sm font-semibold">Create Room</p>
            <p className="text-blue-200 text-xs">Set your own rules</p>
          </div>
          <div className="bg-green-500/10 p-3 rounded-lg border border-green-500/20 text-center">
            <p className="text-green-100 text-sm font-semibold">Join Room</p>
            <p className="text-green-200 text-xs">Enter a room code</p>
          </div>
        </div>
      )
    },
    {
      icon: <Play className="w-8 h-8 text-yellow-400" />,
      title: "Start Playing!",
      description: "Buy-in with SUI tokens and enjoy Texas Hold'em poker on the blockchain.",
      action: (
        <div className="bg-yellow-500/10 p-4 rounded-lg border border-yellow-500/20">
          <p className="text-yellow-100 text-sm flex items-center">
            <Zap className="w-4 h-4 mr-2" />
            All game actions are verified on the Sui blockchain for fair play!
          </p>
        </div>
      )
    }
  ];

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 z-50">
      <div className="bg-gradient-to-br from-black/90 to-black/80 backdrop-blur-md rounded-xl border border-green-500/30 w-full max-w-2xl shadow-2xl">
        <div className="flex items-center justify-between p-6 border-b border-green-500/20">
          <h2 className="text-2xl font-bold text-white flex items-center">
            <div className="bg-green-500/20 w-10 h-10 rounded-full flex items-center justify-center mr-3">
              <Play className="w-5 h-5 text-green-400" />
            </div>
            🚀 Getting Started with Sui Poker
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-all duration-200 hover:scale-110 p-2 rounded-full hover:bg-red-500/20"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          {/* Step Progress */}
          <div className="flex justify-center mb-8">
            <div className="flex space-x-2">
              {steps.map((_, index) => (
                <div
                  key={index}
                  className={`w-3 h-3 rounded-full transition-colors ${
                    index <= currentStep ? 'bg-green-400' : 'bg-gray-600'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Current Step */}
          <div className="text-center mb-8">
            <div className="bg-green-500/10 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4">
              {steps[currentStep].icon}
            </div>
            <h3 className="text-2xl font-bold text-white mb-3">
              Step {currentStep + 1}: {steps[currentStep].title}
            </h3>
            <p className="text-green-100 text-lg mb-6">
              {steps[currentStep].description}
            </p>
            {steps[currentStep].action}
          </div>

          {/* Navigation */}
          <div className="flex justify-between items-center pt-6 border-t border-green-500/20">
            <button
              onClick={() => setCurrentStep(Math.max(0, currentStep - 1))}
              disabled={currentStep === 0}
              className="px-4 py-2 bg-gray-600 hover:bg-gray-700 disabled:bg-gray-800 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
            >
              ← Previous
            </button>
            
            <span className="text-green-100 text-sm">
              {currentStep + 1} of {steps.length}
            </span>

            {currentStep < steps.length - 1 ? (
              <button
                onClick={() => setCurrentStep(Math.min(steps.length - 1, currentStep + 1))}
                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors"
              >
                Next →
              </button>
            ) : (
              <button
                onClick={onClose}
                className="px-6 py-2 bg-gradient-to-r from-green-600 to-green-700 hover:from-green-700 hover:to-green-800 text-white font-semibold rounded-lg transition-all"
              >
                🎮 Start Playing!
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
