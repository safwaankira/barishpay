// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

/// Test double for the Reactive system contract (0x8888…8888) and for a callback proxy.
/// Records subscriptions and callback requests so tests can assert on them.
contract MockSystem {
    struct Cfg { uint256 chainId; address recipient; uint64 gasLimit; bytes payload; }
    event Subscribed(uint256 chainId, address contract_, uint256 topic0);
    event CallbackRequested(uint256 chainId, address recipient, bytes payload);
    uint256 public requests;
    bytes public lastPayload;

    receive() external payable {}
    function debt(address) external pure returns (uint256) { return 0; }
    function subscribe(uint256 c, address a, uint256 t0, uint256, uint256, uint256) external { emit Subscribed(c, a, t0); }
    function unsubscribe(uint256, address, uint256, uint256, uint256, uint256) external {}
    function requestCallbackV_1_0(Cfg memory cfg) external {
        requests++;
        lastPayload = cfg.payload;
        emit CallbackRequested(cfg.chainId, cfg.recipient, cfg.payload);
    }
    /// Acts as the callback proxy: forwards a payload to the recipient, putting `sender` in the first argument.
    function deliver(address recipient, address sender, bytes calldata payload) external {
        bytes memory p = payload;
        assembly { mstore(add(p, 36), sender) }
        (bool ok, bytes memory ret) = recipient.call(p);
        if (!ok) { assembly { revert(add(ret, 32), mload(ret)) } }
    }
}
