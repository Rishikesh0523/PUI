/// Simple Poker Game Module for Sui Blockchain
module sui_poker::simple_poker {
    use sui::coin::{Self, Coin};
    use sui::sui::SUI;
    use sui::balance::{Self, Balance};
    use sui::event;
    use std::string::{Self, String};

    // Error codes
    const EInvalidBuyIn: u64 = 1;
    const EInsufficientBalance: u64 = 2;
    const EGameNotActive: u64 = 3;
    const EUnauthorized: u64 = 4;

    // Simple Game Room
    public struct GameRoom has key {
        id: UID,
        room_code: String,
        creator: address,
        min_buy_in: u64,
        pot: Balance<SUI>,
        player_count: u8,
        is_active: bool,
    }

    // Events
    public struct RoomCreated has copy, drop {
        room_code: String,
        creator: address,
        min_buy_in: u64,
    }

    public struct PlayerJoined has copy, drop {
        room_code: String,
        player: address,
        amount: u64,
    }

    public struct GameStarted has copy, drop {
        room_code: String,
    }

    public struct WinningsDistributed has copy, drop {
        room_code: String,
        winner: address,
        amount: u64,
    }

    // Create a poker room
    public entry fun create_room(
        room_code: vector<u8>,
        min_buy_in: u64,
        ctx: &mut TxContext
    ) {
        assert!(min_buy_in > 0, EInvalidBuyIn);

        let room = GameRoom {
            id: object::new(ctx),
            room_code: string::utf8(room_code),
            creator: tx_context::sender(ctx),
            min_buy_in,
            pot: balance::zero(),
            player_count: 0,
            is_active: false,
        };

        event::emit(RoomCreated {
            room_code: room.room_code,
            creator: room.creator,
            min_buy_in,
        });

        transfer::share_object(room);
    }

    // Join room with SUI
    public entry fun join_room(
        room: &mut GameRoom,
        payment: Coin<SUI>,
        ctx: &mut TxContext
    ) {
        let buy_in_amount = coin::value(&payment);
        assert!(buy_in_amount >= room.min_buy_in, EInsufficientBalance);
        assert!(room.player_count < 8, EGameNotActive);

        // Add payment to pot
        let payment_balance = coin::into_balance(payment);
        balance::join(&mut room.pot, payment_balance);
        
        room.player_count = room.player_count + 1;

        event::emit(PlayerJoined {
            room_code: room.room_code,
            player: tx_context::sender(ctx),
            amount: buy_in_amount,
        });
    }

    // Start game
    public entry fun start_game(
        room: &mut GameRoom,
        ctx: &mut TxContext
    ) {
        assert!(tx_context::sender(ctx) == room.creator, EUnauthorized);
        assert!(room.player_count >= 2, EGameNotActive);
        
        room.is_active = true;

        event::emit(GameStarted {
            room_code: room.room_code,
        });
    }

    // Distribute winnings to winners
    public entry fun distribute_winnings(
        room: &mut GameRoom,
        winners: vector<address>,
        amounts: vector<u64>,
        ctx: &mut TxContext
    ) {
        assert!(tx_context::sender(ctx) == room.creator, EUnauthorized);
        assert!(vector::length(&winners) == vector::length(&amounts), EInvalidBuyIn);
        
        let mut total_amount = 0u64;
        let mut i = 0;
        while (i < vector::length(&amounts)) {
            total_amount = total_amount + *vector::borrow(&amounts, i);
            i = i + 1;
        };
        
        assert!(total_amount <= balance::value(&room.pot), EInsufficientBalance);

        i = 0;
        while (i < vector::length(&winners)) {
            let winner = *vector::borrow(&winners, i);
            let amount = *vector::borrow(&amounts, i);
            
            if (amount > 0) {
                let winnings = coin::take(&mut room.pot, amount, ctx);
                transfer::public_transfer(winnings, winner);
                
                event::emit(WinningsDistributed {
                    room_code: room.room_code,
                    winner,
                    amount,
                });
            };
            
            i = i + 1;
        };
    }

    // Emergency withdrawal by room creator
    public entry fun emergency_withdraw(
        room: &mut GameRoom,
        ctx: &mut TxContext
    ) {
        assert!(tx_context::sender(ctx) == room.creator, EUnauthorized);
        
        let total_amount = balance::value(&room.pot);
        if (total_amount > 0) {
            let winnings = coin::take(&mut room.pot, total_amount, ctx);
            transfer::public_transfer(winnings, tx_context::sender(ctx));
        };
    }

    // View functions
    public fun get_pot_amount(room: &GameRoom): u64 {
        balance::value(&room.pot)
    }

    public fun get_player_count(room: &GameRoom): u8 {
        room.player_count
    }

    public fun is_game_active(room: &GameRoom): bool {
        room.is_active
    }
}
