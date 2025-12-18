// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { FHE, euint32, euint64, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract CyberThreatShieldFHE is ZamaEthereumConfig {

    struct EncryptedLog {
        bytes32 logId;
        euint32 severityScore;
        euint32 anomalyScore;
        uint256 receivedAt;
        address source;
        bool reviewed;
    }

    struct ThreatAggregate {
        bytes32 aggregateId;
        euint64 encryptedCount;
        uint256 lastUpdated;
        bool finalized;
    }

    mapping(bytes32 => EncryptedLog) private logs;
    mapping(bytes32 => ThreatAggregate) private aggregates;

    bytes32[] private logIndex;
    bytes32[] private aggregateIndex;

    event LogSubmitted(bytes32 indexed logId, address indexed source);
    event AggregateCreated(bytes32 indexed aggregateId);
    event AggregateFinalized(bytes32 indexed aggregateId);
    event LogReviewed(bytes32 indexed logId);

    constructor() ZamaEthereumConfig() {}

    function submitEncryptedLog(
        bytes32 logId,
        externalEuint32 severity,
        externalEuint32 anomaly,
        bytes calldata proofSeverity,
        bytes calldata proofAnomaly
    ) external {
        require(logs[logId].receivedAt == 0, "Exists");

        euint32 sev = FHE.fromExternal(severity, proofSeverity);
        euint32 ano = FHE.fromExternal(anomaly, proofAnomaly);

        require(FHE.isInitialized(sev), "Invalid");
        require(FHE.isInitialized(ano), "Invalid");

        logs[logId] = EncryptedLog({
            logId: logId,
            severityScore: sev,
            anomalyScore: ano,
            receivedAt: block.timestamp,
            source: msg.sender,
            reviewed: false
        });

        FHE.allowThis(logs[logId].severityScore);
        FHE.allowThis(logs[logId].anomalyScore);

        logIndex.push(logId);

        emit LogSubmitted(logId, msg.sender);
    }

    function createAggregate(bytes32 aggregateId) external {
        require(aggregates[aggregateId].lastUpdated == 0, "Exists");

        euint64 zero = FHE.asEuint64(0);

        aggregates[aggregateId] = ThreatAggregate({
            aggregateId: aggregateId,
            encryptedCount: zero,
            lastUpdated: block.timestamp,
            finalized: false
        });

        FHE.allowThis(aggregates[aggregateId].encryptedCount);

        aggregateIndex.push(aggregateId);

        emit AggregateCreated(aggregateId);
    }

    function addLogToAggregate(bytes32 aggregateId, bytes32 logId) external {
        require(aggregates[aggregateId].lastUpdated != 0, "Missing");
        require(!aggregates[aggregateId].finalized, "Finalized");
        require(logs[logId].receivedAt != 0, "Log missing");

        euint64 current = aggregates[aggregateId].encryptedCount;
        euint64 incremented = FHE.add(current, FHE.asEuint64(1));

        aggregates[aggregateId].encryptedCount = incremented;
        aggregates[aggregateId].lastUpdated = block.timestamp;

        FHE.allowThis(aggregates[aggregateId].encryptedCount);
    }

    function finalizeAggregate(bytes32 aggregateId) external {
        require(aggregates[aggregateId].lastUpdated != 0, "Missing");
        require(!aggregates[aggregateId].finalized, "Done");

        aggregates[aggregateId].finalized = true;

        FHE.makePubliclyDecryptable(aggregates[aggregateId].encryptedCount);

        emit AggregateFinalized(aggregateId);
    }

    function markLogReviewed(bytes32 logId) external {
        require(logs[logId].receivedAt != 0, "Missing");
        require(!logs[logId].reviewed, "Reviewed");

        logs[logId].reviewed = true;

        emit LogReviewed(logId);
    }

    function getEncryptedLog(bytes32 logId)
        external
        view
        returns (
            euint32 severityScore,
            euint32 anomalyScore,
            uint256 receivedAt,
            address source,
            bool reviewed
        )
    {
        require(logs[logId].receivedAt != 0, "Missing");
        EncryptedLog storage l = logs[logId];
        return (
            l.severityScore,
            l.anomalyScore,
            l.receivedAt,
            l.source,
            l.reviewed
        );
    }

    function getAggregate(bytes32 aggregateId)
        external
        view
        returns (
            euint64 encryptedCount,
            uint256 lastUpdated,
            bool finalized
        )
    {
        require(aggregates[aggregateId].lastUpdated != 0, "Missing");
        ThreatAggregate storage a = aggregates[aggregateId];
        return (
            a.encryptedCount,
            a.lastUpdated,
            a.finalized
        );
    }

    function getLogCount() external view returns (uint256) {
        return logIndex.length;
    }

    function getAggregateCount() external view returns (uint256) {
        return aggregateIndex.length;
    }

    function getLogIdAt(uint256 index) external view returns (bytes32) {
        require(index < logIndex.length, "Out of bounds");
        return logIndex[index];
    }

    function getAggregateIdAt(uint256 index) external view returns (bytes32) {
        require(index < aggregateIndex.length, "Out of bounds");
        return aggregateIndex[index];
    }

    function verifyAggregateDecryption(
        bytes32 aggregateId,
        bytes calldata clearValue,
        bytes calldata proof
    ) external view {
        require(aggregates[aggregateId].finalized, "Not finalized");

        bytes32;
        cts[0] = FHE.toBytes32(aggregates[aggregateId].encryptedCount);

        FHE.checkSignatures(cts, clearValue, proof);
    }

    function isOperational() external pure returns (bool) {
        return true;
    }
}
