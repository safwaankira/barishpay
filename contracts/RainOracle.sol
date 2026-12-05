// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

/// @title RainOracle (Ethereum Sepolia)
/// @notice A rain gauge feed. One trusted reporter posts hourly rainfall per zone.
/// In this demo the reporter replays real Open-Meteo hourly rainfall for Mumbai;
/// in production it would be an IMD / municipal AWS gauge feed.
contract RainOracle {
    address public immutable reporter;

    /// @param zone        keccak256 of the zone id, e.g. keccak256("MUM-ANDHERI-E")
    /// @param mmPerHrX10  rainfall in tenths of a millimetre per hour (153 = 15.3 mm/hr)
    /// @param observedAt  unix time the reading was taken
    event RainReported(bytes32 indexed zone, uint256 indexed mmPerHrX10, uint256 indexed observedAt, string source);

    error NotReporter();

    constructor() {
        reporter = msg.sender;
    }

    function report(bytes32 zone, uint256 mmPerHrX10, uint256 observedAt, string calldata source) external {
        if (msg.sender != reporter) revert NotReporter();
        emit RainReported(zone, mmPerHrX10, observedAt, source);
    }
}
