// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { IPayable } from "./lib-reactive/interfaces/IPayable.sol";
import { AbstractCallback } from "./lib-reactive/base/AbstractCallback.sol";

/// @title RiderPool (Base Sepolia)
/// @notice Riders start a shift in a zone. When BarishReactive reports a storm hour in
/// that zone, every rider on shift there is paid a fixed cover amount, with no claim.
/// Guardrails live here, in code: fixed cover per rider, a rider cap per event,
/// one payout per zone-hour, staleness and future-date checks, a reserve kept for
/// callback fees, a re-entry guard, and a sponsor-only withdraw for unspent money.
/// Each rider payment gets 10,000 gas, so riders that are smart contracts needing
/// more gas are skipped, not paid.
contract RiderPool is AbstractCallback {
    uint256 public constant MAX_RIDERS_PER_EVENT = 25;
    uint256 public constant MAX_READING_AGE = 3 hours;
    uint256 public constant MAX_FUTURE_SKEW = 5 minutes;
    uint256 private _locked = 1;

    address public immutable sponsor;
    uint256 public immutable coverPerRider;   // wei paid to each on-shift rider per storm hour
    uint256 public immutable feeReserve;      // kept back for Reactive callback fees

    mapping(address => bytes32) public shiftZone;          // 0 = off shift
    mapping(bytes32 => address[]) private _onShift;
    mapping(address => uint256) private _slot;             // index + 1 in _onShift[zone]
    mapping(bytes32 => mapping(uint256 => bool)) public paidHour; // zone => hour => paid

    uint256 public totalPaid;
    uint256 public payoutEvents;

    event ShiftStarted(address indexed rider, bytes32 indexed zone);
    event ShiftEnded(address indexed rider, bytes32 indexed zone);
    event Funded(address indexed from, uint256 amount);
    event RiderPaid(address indexed rider, bytes32 indexed zone, uint256 amount, uint256 mmPerHrX10);
    event StormPayout(bytes32 indexed zone, uint256 mmPerHrX10, uint256 observedAt, uint256 riders, uint256 total, uint256 originTxHash);
    event PayoutSkipped(bytes32 indexed zone, uint256 observedAt, string reason);
    event Withdrawn(address indexed to, uint256 amount);

    error AlreadyOnShift();
    error NotOnShift();
    error BadZone();
    error NotSponsor();
    error Reentrant();

    modifier nonReentrant() {
        if (_locked != 1) revert Reentrant();
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor(IPayable callbackProxy_, address reactive_, uint256 coverPerRider_, uint256 feeReserve_)
        payable
        AbstractCallback(callbackProxy_, reactive_)
    {
        sponsor = msg.sender;
        coverPerRider = coverPerRider_;
        feeReserve = feeReserve_;
    }

    // ---------- riders ----------

    function startShift(bytes32 zone) external nonReentrant {
        if (zone == bytes32(0)) revert BadZone();
        if (shiftZone[msg.sender] != bytes32(0)) revert AlreadyOnShift();
        shiftZone[msg.sender] = zone;
        _onShift[zone].push(msg.sender);
        _slot[msg.sender] = _onShift[zone].length;
        emit ShiftStarted(msg.sender, zone);
    }

    function endShift() external nonReentrant {
        bytes32 zone = shiftZone[msg.sender];
        if (zone == bytes32(0)) revert NotOnShift();
        address[] storage list = _onShift[zone];
        uint256 i = _slot[msg.sender] - 1;
        address last = list[list.length - 1];
        list[i] = last;
        _slot[last] = i + 1;
        list.pop();
        delete _slot[msg.sender];
        delete shiftZone[msg.sender];
        emit ShiftEnded(msg.sender, zone);
    }

    function ridersOnShift(bytes32 zone) external view returns (address[] memory) {
        return _onShift[zone];
    }

    // ---------- money in ----------

    function fund() external payable {
        emit Funded(msg.sender, msg.value);
    }

    function coverDebt() external {
        _coverDebt();
    }

    /// @notice The sponsor can take back money that has not been paid out.
    function withdraw(uint256 amount) external nonReentrant {
        if (msg.sender != sponsor) revert NotSponsor();
        _pay(payable(sponsor), amount);
        emit Withdrawn(sponsor, amount);
    }

    // ---------- Reactive callback ----------

    function payout(address reactive_, bytes32 zone, uint256 mmPerHrX10, uint256 observedAt, uint256 originTxHash)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive_)
        nonReentrant
    {
        uint256 hour = observedAt / 3600;
        if (paidHour[zone][hour]) { emit PayoutSkipped(zone, observedAt, "already paid"); return; }
        if (observedAt + MAX_READING_AGE < block.timestamp) { emit PayoutSkipped(zone, observedAt, "stale reading"); return; }
        if (observedAt > block.timestamp + MAX_FUTURE_SKEW) { emit PayoutSkipped(zone, observedAt, "future reading"); return; }
        paidHour[zone][hour] = true;

        address[] storage list = _onShift[zone];
        uint256 n = list.length < MAX_RIDERS_PER_EVENT ? list.length : MAX_RIDERS_PER_EVENT;
        uint256 paid;
        uint256 total;
        for (uint256 i = 0; i < n; i++) {
            if (address(this).balance < coverPerRider + feeReserve) {
                emit PayoutSkipped(zone, observedAt, "pool low");
                break;
            }
            address rider = list[i];
            (bool ok,) = payable(rider).call{ value: coverPerRider, gas: 10_000 }("");
            if (ok) {
                paid++;
                total += coverPerRider;
                emit RiderPaid(rider, zone, coverPerRider, mmPerHrX10);
            }
        }
        totalPaid += total;
        payoutEvents++;
        emit StormPayout(zone, mmPerHrX10, observedAt, paid, total, originTxHash);
    }
}
