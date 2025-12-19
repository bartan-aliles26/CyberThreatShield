import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface ThreatData {
  id: string;
  name: string;
  threatLevel: number;
  encryptedValue: number;
  publicValue1: number;
  publicValue2: number;
  description: string;
  creator: string;
  timestamp: number;
  isVerified: boolean;
  decryptedValue: number;
  category: string;
  status: string;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [threats, setThreats] = useState<ThreatData[]>([]);
  const [filteredThreats, setFilteredThreats] = useState<ThreatData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingThreat, setCreatingThreat] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newThreatData, setNewThreatData] = useState({ 
    name: "", 
    threatLevel: 0, 
    encryptedValue: 0, 
    description: "", 
    category: "Malware",
    status: "Active"
  });
  const [selectedThreat, setSelectedThreat] = useState<ThreatData | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedStatus, setSelectedStatus] = useState("All");
  const [stats, setStats] = useState({
    total: 0,
    highRisk: 0,
    verified: 0,
    active: 0
  });
  const [updateLogs, setUpdateLogs] = useState<string[]>([
    "System initialized with FHE encryption layer",
    "Threat intelligence database connected",
    "Real-time monitoring activated"
  ]);
  const [userHistory, setUserHistory] = useState<string[]>([]);

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting } = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  const categories = ["All", "Malware", "Phishing", "DDoS", "APT", "Ransomware", "Zero-Day"];
  const statuses = ["All", "Active", "Contained", "Resolved", "False Positive"];

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) return;
      if (isInitialized) return;
      if (fhevmInitializing) return;
      
      try {
        setFhevmInitializing(true);
        await initialize();
        addUserHistory("FHEVM initialized successfully");
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  useEffect(() => {
    let filtered = threats;
    
    if (searchTerm) {
      filtered = filtered.filter(t => 
        t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.creator.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }
    
    if (selectedCategory !== "All") {
      filtered = filtered.filter(t => t.category === selectedCategory);
    }
    
    if (selectedStatus !== "All") {
      filtered = filtered.filter(t => t.status === selectedStatus);
    }
    
    setFilteredThreats(filtered);
  }, [threats, searchTerm, selectedCategory, selectedStatus]);

  useEffect(() => {
    const highRisk = threats.filter(t => t.threatLevel >= 8).length;
    const verified = threats.filter(t => t.isVerified).length;
    const active = threats.filter(t => t.status === "Active").length;
    
    setStats({
      total: threats.length,
      highRisk,
      verified,
      active
    });
  }, [threats]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        console.warn('No contract available');
        setThreats([]);
        return;
      }
      
      const isAvailable = await contract.isAvailable();
      if (!isAvailable) throw new Error("Contract not available");
      
      const businessIds = await contract.getAllBusinessIds();
      const threatsList: ThreatData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          threatsList.push({
            id: businessId,
            name: businessData.name,
            threatLevel: Number(businessData.publicValue1) || 0,
            encryptedValue: Number(businessData.publicValue2) || 0,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0,
            category: "Malware",
            status: "Active"
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setThreats(threatsList);
      addUserHistory(`Loaded ${threatsList.length} threat records`);
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data from blockchain" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setThreats([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const addUserHistory = (action: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setUserHistory(prev => [`${timestamp}: ${action}`, ...prev.slice(0, 9)]);
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createThreat = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingThreat(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating threat with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract");
      
      const encryptedValue = parseInt(String(newThreatData.encryptedValue)) || 0;
      const businessId = `threat-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, encryptedValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newThreatData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(String(newThreatData.threatLevel)) || 0,
        0,
        newThreatData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for confirmation..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Threat created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewThreatData({ 
        name: "", 
        threatLevel: 0, 
        encryptedValue: 0, 
        description: "", 
        category: "Malware",
        status: "Active"
      });
      addUserHistory(`Created threat: ${newThreatData.name}`);
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Creation failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingThreat(false); 
    }
  };

  const handleDecryptClick = async (threatId: string) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(threatId);
  };

  const decryptData = async (threatId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(threatId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        addUserHistory(`Verified threat ${threatId}: ${storedValue}`);
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(threatId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(threatId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      addUserHistory(`Decrypted threat ${threatId}: ${clearValue}`);
      
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed: " + (e.message || "Unknown error") 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleCheckAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("No contract");
      
      const isAvailable = await contract.isAvailable();
      
      if (isAvailable) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Contract is available" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        addUserHistory("Checked contract availability: Available");
      }
    } catch (error) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Contract check failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const renderFHEProcess = () => {
    return (
      <div className="fhe-flow">
        <div className="flow-step">
          <div className="step-icon">🔐</div>
          <div className="step-content">
            <h4>Input Data</h4>
            <p>Threat data entered as integer</p>
          </div>
        </div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">
          <div className="step-icon">⚡</div>
          <div className="step-content">
            <h4>FHE Encryption</h4>
            <p>Client-side encryption with Zama FHE</p>
          </div>
        </div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">
          <div className="step-icon">🔗</div>
          <div className="step-content">
            <h4>On-chain Storage</h4>
            <p>Encrypted data stored on blockchain</p>
          </div>
        </div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">
          <div className="step-icon">🔍</div>
          <div className="step-content">
            <h4>Offline Decryption</h4>
            <p>Client decrypts with zero-knowledge proof</p>
          </div>
        </div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">
          <div className="step-icon">✓</div>
          <div className="step-content">
            <h4>On-chain Verification</h4>
            <p>Proof verified via FHE.checkSignatures</p>
          </div>
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Initializing CyberThreatShield...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>CyberThreatShield</h1>
          <p>FHE-Powered Threat Intelligence</p>
        </div>
        
        <div className="header-actions">
          <div className="header-buttons">
            <button onClick={handleCheckAvailability} className="check-btn">Check Contract</button>
            <button onClick={loadData} disabled={isRefreshing} className="refresh-btn">
              {isRefreshing ? "..." : "Refresh"}
            </button>
            <button 
              onClick={handleCreateClick} 
              className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            >
              + New Threat
            </button>
          </div>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>

      <div className="main-content">
        <div className="sidebar">
          <div className="stats-panel">
            <h3>Threat Statistics</h3>
            <div className="stat-item">
              <span>Total Threats</span>
              <strong>{stats.total}</strong>
            </div>
            <div className="stat-item">
              <span>High Risk</span>
              <strong className="high-risk">{stats.highRisk}</strong>
            </div>
            <div className="stat-item">
              <span>Verified</span>
              <strong className="verified">{stats.verified}</strong>
            </div>
            <div className="stat-item">
              <span>Active</span>
              <strong className="active">{stats.active}</strong>
            </div>
          </div>

          <div className="user-history">
            <h3>User History</h3>
            <div className="history-list">
              {userHistory.map((entry, idx) => (
                <div key={idx} className="history-item">{entry}</div>
              ))}
            </div>
          </div>

          <div className="update-log">
            <h3>System Updates</h3>
            <div className="log-list">
              {updateLogs.map((log, idx) => (
                <div key={idx} className="log-item">
                  <span className="log-time">[{new Date().getHours().toString().padStart(2, '0')}:{new Date().getMinutes().toString().padStart(2, '0')}]</span>
                  {log}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="content-area">
          <div className="controls-row">
            <div className="search-box">
              <input
                type="text"
                placeholder="Search threats..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="filters">
              <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)}>
                {categories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
              <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)}>
                {statuses.map(status => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="fhe-process-panel">
            <h3>FHE Encryption Process</h3>
            {renderFHEProcess()}
          </div>

          <div className="threats-grid">
            {filteredThreats.length === 0 ? (
              <div className="empty-state">
                <p>No threat data found</p>
                <button 
                  className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                  onClick={handleCreateClick}
                >
                  {!isConnected ? "Connect to Create" : "Create First Threat"}
                </button>
              </div>
            ) : filteredThreats.map((threat) => (
              <div 
                className={`threat-card ${threat.isVerified ? 'verified' : ''} ${threat.threatLevel >= 8 ? 'high-risk' : ''}`} 
                key={threat.id}
                onClick={() => setSelectedThreat(threat)}
              >
                <div className="card-header">
                  <h4>{threat.name}</h4>
                  <span className={`threat-level level-${threat.threatLevel}`}>
                    Level {threat.threatLevel}
                  </span>
                </div>
                <div className="card-content">
                  <p>{threat.description}</p>
                  <div className="card-meta">
                    <span>Category: {threat.category}</span>
                    <span>Status: {threat.status}</span>
                  </div>
                  <div className="encryption-status">
                    {threat.isVerified ? (
                      <span className="verified-badge">✅ Decrypted: {threat.decryptedValue}</span>
                    ) : (
                      <span className="encrypted-badge">🔐 FHE Encrypted</span>
                    )}
                  </div>
                </div>
                <div className="card-actions">
                  <button 
                    className="decrypt-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDecryptClick(threat.id);
                    }}
                    disabled={!isConnected || threat.isVerified}
                  >
                    {threat.isVerified ? 'Verified' : 'Decrypt'}
                  </button>
                  <span className="creator">
                    {threat.creator.substring(0, 6)}...{threat.creator.substring(38)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {showCreateModal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h2>New Threat Intelligence</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-btn">&times;</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Threat Name</label>
                <input 
                  type="text" 
                  value={newThreatData.name}
                  onChange={(e) => setNewThreatData({...newThreatData, name: e.target.value})}
                  placeholder="Enter threat name..."
                />
              </div>
              <div className="form-group">
                <label>Threat Level (1-10)</label>
                <input 
                  type="range" 
                  min="1" 
                  max="10" 
                  value={newThreatData.threatLevel}
                  onChange={(e) => setNewThreatData({...newThreatData, threatLevel: parseInt(e.target.value)})}
                />
                <span>{newThreatData.threatLevel}</span>
              </div>
              <div className="form-group">
                <label>Encrypted Value (Integer)</label>
                <input 
                  type="number" 
                  value={newThreatData.encryptedValue}
                  onChange={(e) => setNewThreatData({...newThreatData, encryptedValue: parseInt(e.target.value) || 0})}
                  placeholder="Enter integer value..."
                />
                <div className="data-type-label">FHE Encrypted Integer</div>
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea 
                  value={newThreatData.description}
                  onChange={(e) => setNewThreatData({...newThreatData, description: e.target.value})}
                  placeholder="Enter description..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createThreat} 
                disabled={creatingThreat || !newThreatData.name || !newThreatData.description}
                className="submit-btn"
              >
                {creatingThreat ? "Encrypting..." : "Create Threat"}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedThreat && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h2>Threat Details</h2>
              <button onClick={() => setSelectedThreat(null)} className="close-btn">&times;</button>
            </div>
            <div className="modal-body">
              <div className="detail-section">
                <h3>{selectedThreat.name}</h3>
                <div className="detail-grid">
                  <div className="detail-item">
                    <span>Threat Level:</span>
                    <strong>{selectedThreat.threatLevel}/10</strong>
                  </div>
                  <div className="detail-item">
                    <span>Category:</span>
                    <strong>{selectedThreat.category}</strong>
                  </div>
                  <div className="detail-item">
                    <span>Status:</span>
                    <strong>{selectedThreat.status}</strong>
                  </div>
                  <div className="detail-item">
                    <span>Created:</span>
                    <strong>{new Date(selectedThreat.timestamp * 1000).toLocaleString()}</strong>
                  </div>
                  <div className="detail-item">
                    <span>Creator:</span>
                    <strong>{selectedThreat.creator}</strong>
                  </div>
                </div>
                <div className="description">
                  <h4>Description</h4>
                  <p>{selectedThreat.description}</p>
                </div>
                <div className="encryption-data">
                  <h4>FHE Encryption Status</h4>
                  <div className="data-row">
                    <span>Encrypted Value:</span>
                    <strong>{selectedThreat.isVerified ? `${selectedThreat.decryptedValue} (Decrypted)` : '🔐 FHE Encrypted'}</strong>
                    <button 
                      className={`decrypt-btn ${selectedThreat.isVerified ? 'verified' : ''}`}
                      onClick={() => handleDecryptClick(selectedThreat.id)}
                      disabled={!isConnected || selectedThreat.isVerified}
                    >
                      {selectedThreat.isVerified ? 'Verified' : 'Decrypt with FHE'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setSelectedThreat(null)} className="cancel-btn">Close</button>
            </div>
          </div>
        </div>
      )}

      {transactionStatus.visible && (
        <div className="notification">
          <div className={`notification-content ${transactionStatus.status}`}>
            {transactionStatus.status === "pending" && <div className="spinner"></div>}
            {transactionStatus.status === "success" && <span>✓</span>}
            {transactionStatus.status === "error" && <span>✗</span>}
            {transactionStatus.message}
          </div>
        </div>
      )}
    </div>
  );
};

export default App;