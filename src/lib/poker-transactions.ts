'use client';

import { Transaction } from '@mysten/sui/transactions';
import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';

export class PokerTransactions {
  private packageId: string;
  private client: SuiClient;

  constructor(packageId?: string) {
    // Use the deployed contract package ID
    this.packageId = packageId || process.env.NEXT_PUBLIC_SIMPLE_POKER_PACKAGE_ID || '0x2144f73a43408ad963eec8d6e64a07ec00ca5469581d293c92506472cc1427d1';
    this.client = new SuiClient({ url: getFullnodeUrl('testnet') });
    
    console.log('🔧 PokerTransactions initialized with package ID:', this.packageId);
  }

  // Create a new poker room
  createRoom(roomCode: string, minBuyInMist: string) {
    const tx = new Transaction();
    
    console.log('🔧 Creating room transaction with:', { roomCode, minBuyInMist, packageId: this.packageId });
    
    tx.moveCall({
      target: `${this.packageId}::simple_poker::create_room`,
      arguments: [
        tx.pure.vector('u8', Array.from(new TextEncoder().encode(roomCode))), // Convert string to vector<u8>
        tx.pure.u64(minBuyInMist),
      ],
    });

    return tx;
  }

  // Join an existing room with SUI payment
  joinRoom(roomObjectId: string, paymentAmount: string) {
    const tx = new Transaction();
    
    // Split coins for the exact payment amount
    const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(paymentAmount)]);
    
    tx.moveCall({
      target: `${this.packageId}::simple_poker::join_room`,
      arguments: [
        tx.object(roomObjectId),
        payment,
      ],
    });

    return tx;
  }

  // Start the game (only room creator)
  startGame(roomObjectId: string) {
    const tx = new Transaction();
    
    tx.moveCall({
      target: `${this.packageId}::simple_poker::start_game`,
      arguments: [
        tx.object(roomObjectId),
      ],
    });

    return tx;
  }

  // Distribute winnings to winners
  distributeWinnings(roomObjectId: string, winners: string[], amounts: string[]) {
    const tx = new Transaction();
    
    tx.moveCall({
      target: `${this.packageId}::simple_poker::distribute_winnings`,
      arguments: [
        tx.object(roomObjectId),
        tx.pure.vector('address', winners),
        tx.pure.vector('u64', amounts),
      ],
    });

    return tx;
  }

  // Emergency withdrawal (only room creator)
  emergencyWithdraw(roomObjectId: string) {
    const tx = new Transaction();
    
    tx.moveCall({
      target: `${this.packageId}::simple_poker::emergency_withdraw`,
      arguments: [
        tx.object(roomObjectId),
      ],
    });

    return tx;
  }

  // Withdraw winnings from a room (deprecated - use distributeWinnings instead)
  withdrawWinnings(roomObjectId: string, amountMist: string) {
    const tx = new Transaction();
    
    tx.moveCall({
      target: `${this.packageId}::simple_poker::withdraw_winnings`,
      arguments: [
        tx.object(roomObjectId),
        tx.pure.u64(amountMist),
      ],
    });

    return tx;
  }

  // Utility: Convert SUI to MIST (1 SUI = 1,000,000,000 MIST)
  suiToMist(suiAmount: number): string {
    return (suiAmount * 1000000000).toString();
  }

  // Utility: Convert MIST to SUI
  mistToSui(mistAmount: string): number {
    return parseFloat(mistAmount) / 1000000000;
  }

  // Get SUI coins for payment (utility function)
  async getSuiCoins(address: string, requiredAmount: bigint) {
    try {
      const coins = await this.client.getCoins({
        owner: address,
        coinType: '0x2::sui::SUI',
      });

      let totalAmount = BigInt(0);
      const selectedCoins = [];

      for (const coin of coins.data) {
        selectedCoins.push(coin.coinObjectId);
        totalAmount += BigInt(coin.balance);
        
        if (totalAmount >= requiredAmount) {
          break;
        }
      }

      if (totalAmount < requiredAmount) {
        throw new Error(`Insufficient SUI balance. Required: ${this.mistToSui(requiredAmount.toString())} SUI`);
      }

      return selectedCoins;
    } catch (error) {
      console.error('Error getting SUI coins:', error);
      throw error;
    }
  }

  // Utility: Generate random room code
  generateRoomCode(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  // Parse events from transaction result
  parseEvents(txResult: any) {
    const events = txResult.events || [];
    const parsedEvents = [];

    for (const event of events) {
      if (event.type.includes('RoomCreated')) {
        parsedEvents.push({
          type: 'RoomCreated',
          roomCode: event.parsedJson?.room_code,
          creator: event.parsedJson?.creator,
          minBuyIn: event.parsedJson?.min_buy_in,
        });
      } else if (event.type.includes('PlayerJoined')) {
        parsedEvents.push({
          type: 'PlayerJoined',
          roomCode: event.parsedJson?.room_code,
          player: event.parsedJson?.player,
          amount: event.parsedJson?.amount,
        });
      } else if (event.type.includes('GameStarted')) {
        parsedEvents.push({
          type: 'GameStarted',
          roomCode: event.parsedJson?.room_code,
        });
      } else if (event.type.includes('WinningsDistributed')) {
        parsedEvents.push({
          type: 'WinningsDistributed',
          roomCode: event.parsedJson?.room_code,
          winner: event.parsedJson?.winner,
          amount: event.parsedJson?.amount,
        });
      }
    }

    return parsedEvents;
  }

  // Get created room object from transaction result
  getCreatedRoomObject(txResult: any): string | null {
    console.log('🔍 Looking for created room object in transaction result');
    console.log('📦 Transaction digest:', txResult.digest);
    console.log('📊 Transaction structure:', {
      hasObjectChanges: !!txResult.objectChanges,
      hasEffects: !!txResult.effects,
      hasEvents: !!txResult.events,
      objectChangesLength: txResult.objectChanges?.length || 0,
      eventsLength: txResult.events?.length || 0
    });
    
    // Method 1: Check objectChanges (most reliable)
    if (txResult.objectChanges && txResult.objectChanges.length > 0) {
      console.log('📝 Object changes found:', JSON.stringify(txResult.objectChanges, null, 2));
      
      // Look for created objects - shared objects show up as created with Shared owner
      const createdObjects = txResult.objectChanges.filter(
        (change: any) => change.type === 'created'
      );
      
      console.log('🆕 Created objects:', createdObjects);
      
      // Find the GameRoom object by checking object type
      for (const obj of createdObjects) {
        const objectType = obj.objectType || '';
        const isFromOurPackage = objectType.includes(this.packageId.replace('0x', ''));
        const isGameRoom = objectType.includes('GameRoom') || objectType.includes('simple_poker');
        
        console.log(`🎯 Checking created object:`, {
          objectId: obj.objectId,
          objectType,
          owner: obj.owner,
          isFromOurPackage,
          isGameRoom,
          packageId: this.packageId
        });
        
        if (isFromOurPackage) {
          console.log('✅ Found object from our package:', obj);
          return obj.objectId;
        }
      }
    }
    
    // Method 2: Check transaction effects (fallback)
    if (txResult.effects) {
      console.log('🔍 Checking transaction effects:', JSON.stringify(txResult.effects, null, 2));
      
      // Check created objects in effects
      if (txResult.effects.created) {
        console.log('📦 Created objects in effects:', txResult.effects.created);
        
        for (const created of txResult.effects.created) {
          console.log('🎯 Effect created object:', {
            objectId: created.reference?.objectId,
            owner: created.owner,
            isShared: created.owner?.Shared !== undefined
          });
          
          // If it's a shared object, it's likely our GameRoom
          if (created.owner && created.owner.Shared !== undefined) {
            console.log('✅ Found shared object in effects:', created);
            return created.reference.objectId;
          }
        }
      }
      
      // Check mutated objects in effects (sometimes shared objects appear here)
      if (txResult.effects.mutated) {
        console.log('� Mutated objects in effects:', txResult.effects.mutated);
        
        for (const mutated of txResult.effects.mutated) {
          console.log('🎯 Effect mutated object:', {
            objectId: mutated.reference?.objectId,
            owner: mutated.owner,
          });
        }
      }
    }
    
    // Method 3: Check events for clues (last resort)
    if (txResult.events && txResult.events.length > 0) {
      console.log('📢 Checking events for room creation:');
      txResult.events.forEach((event: any, index: number) => {
        console.log(`  Event ${index}:`, {
          type: event.type,
          packageId: event.packageId,
          hasRoomCode: event.parsedJson?.room_code ? 'YES' : 'NO',
          parsedJson: event.parsedJson
        });
        
        // If we find a RoomCreated event from our package, we know the transaction worked
        if (event.type && event.type.includes('RoomCreated') && event.packageId === this.packageId) {
          console.log('✅ Found RoomCreated event from our package');
        }
      });
    }
    
    console.error('❌ Could not find room object ID in transaction result');
    console.log('📋 Summary of what we searched:', {
      totalObjectChanges: txResult.objectChanges?.length || 0,
      createdInChanges: txResult.objectChanges?.filter((c: any) => c.type === 'created').length || 0,
      createdInEffects: txResult.effects?.created?.length || 0,
      mutatedInEffects: txResult.effects?.mutated?.length || 0,
      totalEvents: txResult.events?.length || 0,
      packageId: this.packageId
    });
    
    // Last resort: if we have exactly one created object, use it
    if (txResult.objectChanges) {
      const allCreated = txResult.objectChanges.filter((c: any) => c.type === 'created');
      if (allCreated.length === 1) {
        console.log('🆘 Using single created object as last resort:', allCreated[0]);
        return allCreated[0].objectId;
      }
    }
    
    return null;
  }
}
