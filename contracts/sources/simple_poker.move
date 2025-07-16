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

