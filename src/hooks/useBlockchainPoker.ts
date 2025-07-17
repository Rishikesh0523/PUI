'use client';

import { useSignAndExecuteTransaction, useSuiClient } from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { PokerTransactions } from '../lib/poker-transactions';
import { formatSui } from '../lib/format';

export function useBlockchainPoker() {
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const suiClient = useSuiClient();
  const [isTransacting, setIsTransacting] = useState(false);
  const pokerTx = new PokerTransactions();

  const executeTransaction = async (transaction: Transaction, description: string) => {
    return new Promise((resolve, reject) => {
      setIsTransacting(true);
      
      console.log(`🔄 Executing: ${description}`);
      
      signAndExecute(
        {
          transaction,
        },
        {
          onSuccess: async (result: any) => {
            console.log(`✅ ${description} successful:`, result);
            
            // Get the full transaction result with object changes
            try {
              // Add a small delay to ensure transaction is fully processed
              await new Promise(resolve => setTimeout(resolve, 1000));
              
              const fullResult = await suiClient.getTransactionBlock({
                digest: result.digest,
                options: {
                  showEffects: true,
                  showEvents: true,
                  showObjectChanges: true,
                  showBalanceChanges: true,
                  showInput: true,
                },
              });
              
              console.log('🔍 Full transaction result received:');
              console.log('📊 Digest:', fullResult.digest);
              console.log('📊 ObjectChanges exists:', !!fullResult.objectChanges);
              console.log('📊 ObjectChanges length:', fullResult.objectChanges?.length || 0);
              console.log('📊 Events length:', fullResult.events?.length || 0);
              console.log('📊 Effects exists:', !!fullResult.effects);
              console.log('📊 Full result structure:', Object.keys(fullResult));
              
              // If no objectChanges, try again after another delay
              if (!fullResult.objectChanges || fullResult.objectChanges.length === 0) {
                console.log('⏳ No objectChanges found, retrying after delay...');
                await new Promise(resolve => setTimeout(resolve, 2000));
                
                const retryResult = await suiClient.getTransactionBlock({
                  digest: result.digest,
                  options: {
                    showEffects: true,
                    showEvents: true,
                    showObjectChanges: true,
                    showBalanceChanges: true,
                    showInput: true,
                  },
                });
                
                console.log('🔄 Retry result objectChanges:', retryResult.objectChanges?.length || 0);
                setIsTransacting(false);
                resolve(retryResult);
              } else {
                console.log('📊 Complete full result:', JSON.stringify(fullResult, null, 2));
                setIsTransacting(false);
                resolve(fullResult);
              }
            } catch (error) {
              console.error('Error getting full transaction result:', error);
              setIsTransacting(false);
              // Fall back to the original result if we can't get the full one
              resolve(result);
            }
          },
          onError: (error: any) => {
            console.error(`❌ ${description} failed:`, error);
            setIsTransacting(false);
            reject(error);
          },
        }
      );
    });
  };

  const createBlockchainRoom = async (roomSettings: {
    name: string;
    minBuyIn: number;
  }) => {
    try {
      const roomCode = pokerTx.generateRoomCode();
      const minBuyInMist = roomSettings.minBuyIn.toString();
      
      console.log('Creating room with:', { roomCode, minBuyInMist, roomSettings });
      
      const transaction = pokerTx.createRoom(roomCode, minBuyInMist);
      
      const result = await executeTransaction(
        transaction,
        `Creating room "${roomSettings.name}" with code ${roomCode}`
      );

      console.log('Full transaction result:', JSON.stringify(result, null, 2));

      // Parse events and get room object ID
      const events = pokerTx.parseEvents(result);
      console.log('Parsed events:', events);
      
      const roomObjectId = pokerTx.getCreatedRoomObject(result);
      console.log('Extracted room object ID:', roomObjectId);
      
      if (!roomObjectId) {
        console.error('Failed to extract room object ID. Full result:', result);
        console.error('Object changes:', (result as any).objectChanges);
        throw new Error('Failed to get room object ID from transaction result');
      }

      toast.success(`Room created! Code: ${roomCode}`);
      
      return {
        roomCode,
        roomObjectId,
        events,
        transactionDigest: (result as any).digest,
      };
      
    } catch (error: any) {
      console.error('Full error in createBlockchainRoom:', error);
      const message = error.message || 'Failed to create room';
      toast.error(message);
      throw error;
    }
  };

  const joinBlockchainRoom = async (roomObjectId: string, buyInAmount: number) => {
    try {
      const buyInMist = buyInAmount.toString();
      
      console.log('Joining room with:', { roomObjectId, buyInMist });
      
