// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { ISystemContract } from "./lib-reactive/interfaces/ISystemContract.sol";
import { AbstractReactive } from "./lib-reactive/base/AbstractReactive.sol";

/// @title BarishReactive (Reactive Lasna)
/// @notice Watches RainReported on Ethereum Sepolia. When a zone's rainfall crosses the
/// trigger, it asks for a payout callback on the rider pool on Base Sepolia.
/// It also keeps the trigger history per zone, so one storm hour pays once even if
/// the gauge reports it several times.
contract BarishReactive is AbstractReactive {
    uint64 private constant CALLBACK_GAS_LIMIT = 900_000;

    uint256 public immutable originChainId;
    address public immutable oracle;
    uint256 public immutable rainTopic0;
    uint256 public immutable destChainId;
    address public immutable owner;

    uint256 public constant MAX_FUTURE_SKEW = 5 minutes;  // reject readings dated in the future
    uint256 public constant MAX_READING_AGE = 3 hours;    // reject readings that are too old

    uint256 public triggerX10;      // e.g. 150 = 15.0 mm/hr
    address public pool;            // RiderPool on Base Sepolia, set once
    mapping(bytes32 => uint256) public lastTriggeredHour; // zone => (hour + 1)
    uint256 public readings;
    uint256 public triggers;

    event Reading(bytes32 indexed zone, uint256 mmPerHrX10, uint256 observedAt, bool triggered);
    event PoolSet(address pool);

    error NotOwner();
    error PoolAlreadySet();

    constructor(uint256 originChainId_, address oracle_, uint256 rainTopic0_, uint256 destChainId_, uint256 triggerX10_) payable {
        originChainId = originChainId_;
        oracle = oracle_;
        rainTopic0 = rainTopic0_;
        destChainId = destChainId_;
        triggerX10 = triggerX10_;
        owner = msg.sender;
        SYSTEM.subscribe(originChainId_, oracle_, rainTopic0_, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
    }

    function setPool(address pool_) external {
        if (msg.sender != owner) revert NotOwner();
        if (pool != address(0)) revert PoolAlreadySet();
        pool = pool_;
        emit PoolSet(pool_);
    }

    function coverDebt() external {
        _coverDebt();
    }

    function react(LogRecord memory log_) external onlySystem {
        // Only our oracle's RainReported (4 topics). Anything else falls through at no extra cost.
        if (log_.chainId != originChainId || log_.contractAddress != oracle || log_.topic0 != rainTopic0 || log_.opCode != 4) {
            return;
        }
        bytes32 zone = bytes32(log_.topic1);
        uint256 mm = log_.topic2;
        uint256 observedAt = log_.topic3;
        uint256 hourKey = observedAt / 3600 + 1;

        readings++;
        bool fresh = observedAt <= block.timestamp + MAX_FUTURE_SKEW && observedAt + MAX_READING_AGE >= block.timestamp;
        bool fire = fresh && pool != address(0) && mm >= triggerX10 && lastTriggeredHour[zone] < hourKey;
        emit Reading(zone, mm, observedAt, fire);
        if (!fire) return;

        lastTriggeredHour[zone] = hourKey;
        triggers++;
        bytes memory payload = abi.encodeWithSignature(
            "payout(address,bytes32,uint256,uint256,uint256)",
            address(0), // replaced by the network with this contract's address
            zone,
            mm,
            observedAt,
            log_.txHash
        );
        SYSTEM.requestCallbackV_1_0(ISystemContract.CallbackConfiguration_V_1_0({
            chainId: destChainId,
            recipient: pool,
            gasLimit: CALLBACK_GAS_LIMIT,
            payload: payload
        }));
    }
}
