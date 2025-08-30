// Platform Connections JavaScript

const connections = {
  platforms: {},

  init: () => {
    connections.loadPlatformData();
    connections.bindEvents();
    connections.handleOAuthCallback();
    connections.loadOAuthStatus();
    connections.renderConnections();
    connections.renderSyncHistory();
  },

  bindEvents: () => {
    // Sync all button
    const syncAllBtn = document.getElementById('syncAllBtn');
    if (syncAllBtn) {
      syncAllBtn.addEventListener('click', connections.syncAllPlatforms);
    }

    // Individual platform actions
    document.addEventListener('click', (e) => {
      const action = e.target.id;
      
      if (action.startsWith('sync') && action !== 'syncAllBtn') {
        const platform = action.replace('sync', '').toLowerCase();
        connections.syncPlatform(platform);
      } else if (action.startsWith('test') && action.includes('Connection')) {
        const platform = action.replace('test', '').replace('Connection', '').toLowerCase();
        connections.testConnection(platform);
      } else if (action.startsWith('disconnect')) {
        const platform = action.replace('disconnect', '').toLowerCase();
        connections.disconnectPlatform(platform);
      } else if (action.startsWith('connect')) {
        const platform = action.replace('connect', '').toLowerCase();
        connections.connectPlatform(platform);
      }
    });

    // Platform settings changes
    document.addEventListener('change', (e) => {
      if (e.target.closest('.sync-settings')) {
        const platformCard = e.target.closest('.platform-card');
        const platform = platformCard.dataset.platform;
        connections.updatePlatformSettings(platform, e.target);
      }
    });
  },

  loadPlatformData: () => {
    // Initialize with disconnected state - will be updated by loadOAuthStatus
    connections.platforms = {
      teams: {
        connected: false,
        lastSync: null,
        autoSync: true,
        syncUpdates: true,
        syncFrequency: 30,
        assignmentCount: 0,
        classCount: 0,
        account: null
      },
      classroom: {
        connected: false,
        lastSync: null,
        autoSync: true,
        syncGrades: false,
        syncFrequency: 30,
        assignmentCount: 0,
        courseCount: 0,
        account: null
      },
      moodle: {
        connected: false,
        lastSync: null,
        autoSync: false,
        syncFrequency: 60,
        comingSoon: true
      },
      canvas: {
        connected: false,
        lastSync: null,
        autoSync: false,
        syncFrequency: 60,
        comingSoon: true
      },
      blackboard: {
        connected: false,
        lastSync: null,
        autoSync: false,
        syncFrequency: 60,
        comingSoon: true
      }
    };
  },

  renderConnections: () => {
    const platformCards = document.querySelectorAll('.platform-card');
    
    platformCards.forEach(card => {
      const platform = card.dataset.platform;
      const platformData = connections.platforms[platform];
      
      if (platformData) {
        connections.updatePlatformCard(card, platform, platformData);
      }
    });
  },

  updatePlatformCard: (card, platform, data) => {
    // Update connection status
    const statusIndicator = card.querySelector('.status-indicator');
    const statusText = card.querySelector('.status-text');
    
    if (statusIndicator && statusText) {
      if (data.comingSoon) {
        statusIndicator.className = 'status-indicator coming-soon';
        statusText.textContent = 'Coming Soon';
        card.classList.add('coming-soon');
        card.classList.remove('connected');
      } else if (data.connected) {
        statusIndicator.className = 'status-indicator connected';
        statusText.textContent = 'Connected';
        card.classList.add('connected');
        card.classList.remove('coming-soon');
      } else {
        statusIndicator.className = 'status-indicator disconnected';
        statusText.textContent = 'Not Connected';
        card.classList.remove('connected', 'coming-soon');
      }
    }

    // Update stats if connected
    if (data.connected && !data.comingSoon) {
      connections.updatePlatformStats(card, data);
      connections.updatePlatformDetails(card, data);
    }

    // Update last sync time
    if (data.lastSync && !data.comingSoon) {
      const lastSyncElement = card.querySelector('.stat-item:last-child .stat-value');
      if (lastSyncElement) {
        lastSyncElement.textContent = connections.getTimeAgo(data.lastSync);
      }
    }
  },

  updatePlatformStats: (card, data) => {
    const statValues = card.querySelectorAll('.stat-value');
    
    if (statValues.length >= 3) {
      statValues[0].textContent = data.assignmentCount || data.courseCount || 0;
      statValues[1].textContent = data.classCount || data.courseCount || 0;
    }
  },

  updatePlatformDetails: (card, data) => {
    const connectedAccount = card.querySelector('.connected-account');
    if (connectedAccount && data.account) {
      const avatar = connectedAccount.querySelector('.account-avatar');
      const name = connectedAccount.querySelector('.account-name');
      const type = connectedAccount.querySelector('.account-type');
      
      if (avatar) avatar.src = data.account.avatar;
      if (name) name.textContent = data.account.email;
      if (type) type.textContent = data.account.type;
    }

    // Update sync settings
    const autoSyncCheckbox = card.querySelector('input[type="checkbox"]');
    if (autoSyncCheckbox) {
      autoSyncCheckbox.checked = data.autoSync;
    }

    const syncFrequencySelect = card.querySelector('.form-select');
    if (syncFrequencySelect) {
      syncFrequencySelect.value = data.syncFrequency;
    }
  },

  getTimeAgo: (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffMinutes = Math.floor(diffMs / (1000 * 60));

    if (diffHours >= 24) {
      const diffDays = Math.floor(diffHours / 24);
      return `${diffDays}d`;
    } else if (diffHours >= 1) {
      return `${diffHours}h`;
    } else {
      return `${diffMinutes}m`;
    }
  },

  syncPlatform: async (platform) => {
    const btn = document.getElementById(`sync${platform.charAt(0).toUpperCase() + platform.slice(1)}`);
    if (!btn) return;

    const originalText = btn.textContent;
    btn.disabled = true;
    btn.classList.add('syncing');
    btn.textContent = 'Syncing...';

    try {
      // Check if platform is OAuth-enabled
      if (platform === 'classroom' || platform === 'teams') {
        const oauthPlatform = platform === 'classroom' ? 'google' : 'microsoft';
        
        // Fetch assignments from the platform
        const response = await fetch(`/api/auth/oauth/${oauthPlatform}/assignments`, {
          method: 'GET',
          credentials: 'include'
        });

        if (!response.ok) {
          throw new Error('Failed to fetch assignments');
        }

        const data = await response.json();
        
        if (data.success) {
          // Update last sync time
          connections.platforms[platform].lastSync = new Date().toISOString();
          
          // Update assignment count
          connections.platforms[platform].assignmentCount = data.count || 0;

          // Save updated data
          utils.storage.set('platformConnections', connections.platforms);

          // Update UI
          const platformCard = document.querySelector(`[data-platform="${platform}"]`);
          if (platformCard) {
            connections.updatePlatformCard(platformCard, platform, connections.platforms[platform]);
          }

          // Add to sync history
          connections.addSyncHistoryItem({
            platform: platform,
            status: 'success',
            message: `${data.count} assignments synchronized`,
            timestamp: new Date().toISOString()
          });

          utils.showNotification(`${connections.getPlatformDisplayName(platform)} synced successfully - ${data.count} assignments found`, 'success');
        } else {
          throw new Error(data.message || 'Sync failed');
        }
      } else {
        // For other platforms, simulate sync process
        await new Promise(resolve => setTimeout(resolve, 2000 + Math.random() * 2000));

        // Update last sync time
        connections.platforms[platform].lastSync = new Date().toISOString();
        
        // Simulate getting new assignments
        const newAssignments = Math.floor(Math.random() * 3);
        const updatedAssignments = Math.floor(Math.random() * 2);

        // Update platform data
        if (connections.platforms[platform].assignmentCount) {
          connections.platforms[platform].assignmentCount += newAssignments;
        }

        // Save updated data
        utils.storage.set('platformConnections', connections.platforms);

        // Update UI
        const platformCard = document.querySelector(`[data-platform="${platform}"]`);
        if (platformCard) {
          connections.updatePlatformCard(platformCard, platform, connections.platforms[platform]);
        }

        // Add to sync history
        connections.addSyncHistoryItem({
          platform: platform,
          status: 'success',
          message: `${newAssignments} new assignments added, ${updatedAssignments} updated`,
          timestamp: new Date().toISOString()
        });

        utils.showNotification(`${connections.getPlatformDisplayName(platform)} synced successfully`, 'success');
      }

    } catch (error) {
      connections.addSyncHistoryItem({
        platform: platform,
        status: 'error',
        message: 'Sync failed - please try again',
        timestamp: new Date().toISOString()
      });

      utils.showNotification(`${connections.getPlatformDisplayName(platform)} sync failed`, 'error');
    } finally {
      btn.disabled = false;
      btn.classList.remove('syncing');
      btn.textContent = originalText;
    }
  },

  syncAllPlatforms: async () => {
    const connectedPlatforms = Object.keys(connections.platforms)
      .filter(platform => connections.platforms[platform].connected);

    if (connectedPlatforms.length === 0) {
      utils.showNotification('No platforms connected', 'warning');
      return;
    }

    const syncAllBtn = document.getElementById('syncAllBtn');
    const originalText = syncAllBtn.textContent;
    syncAllBtn.disabled = true;
    syncAllBtn.textContent = 'Syncing All...';

    try {
      // Sync all connected platforms
      const syncPromises = connectedPlatforms.map(platform => 
        connections.syncPlatform(platform)
      );

      await Promise.all(syncPromises);

      connections.addSyncHistoryItem({
        platform: 'all',
        status: 'success',
        message: 'All platforms synchronized successfully',
        timestamp: new Date().toISOString()
      });

      utils.showNotification('All platforms synced successfully', 'success');

    } catch (error) {
      utils.showNotification('Some platforms failed to sync', 'warning');
    } finally {
      syncAllBtn.disabled = false;
      syncAllBtn.textContent = originalText;
    }
  },

  testConnection: async (platform) => {
    const btn = document.getElementById(`test${platform.charAt(0).toUpperCase() + platform.slice(1)}Connection`);
    if (!btn) return;

    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Testing...';

    try {
      // Check if platform is OAuth-enabled
      if (platform === 'classroom' || platform === 'teams') {
        const oauthPlatform = platform === 'classroom' ? 'google' : 'microsoft';
        
        const response = await fetch(`/api/auth/oauth/${oauthPlatform}/test`, {
          method: 'GET',
          credentials: 'include'
        });

        const data = await response.json();
        
        if (data.success) {
          utils.showNotification(`${connections.getPlatformDisplayName(platform)} connection successful`, 'success');
          
          // Show additional info if available
          if (data.classesFound !== undefined) {
            utils.showNotification(`Found ${data.classesFound} classes/courses`, 'info');
          }
        } else {
          throw new Error(data.message || 'Connection test failed');
        }
      } else {
        // For other platforms, simulate connection test
        await new Promise(resolve => setTimeout(resolve, 1500));

        // 90% success rate for demo
        if (Math.random() > 0.1) {
          utils.showNotification(`${connections.getPlatformDisplayName(platform)} connection successful`, 'success');
        } else {
          throw new Error('Connection test failed');
        }
      }

    } catch (error) {
      utils.showNotification(`${connections.getPlatformDisplayName(platform)} connection failed`, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = originalText;
    }
  },

  connectPlatform: async (platform) => {
    // Check if platform is in coming soon state
    const platformCard = document.querySelector(`[data-platform="${platform}"]`);
    if (platformCard && platformCard.classList.contains('coming-soon')) {
      utils.showNotification(`${connections.getPlatformDisplayName(platform)} integration is coming soon!`, 'info');
      return;
    }

    const btn = document.getElementById(`connect${platform.charAt(0).toUpperCase() + platform.slice(1)}`);
    if (!btn) return;

    // For Google Classroom and Microsoft Teams, use real OAuth
    if (platform === 'classroom' || platform === 'teams') {
      await connections.connectOAuthPlatform(platform);
      return;
    }

    // For other platforms, show connection modal
    connections.showConnectionModal(platform);
  },

  connectOAuthPlatform: async (platform) => {
    try {
      const oauthPlatform = platform === 'classroom' ? 'google' : 'microsoft';
      
      // Get OAuth URL from backend
      const response = await fetch(`/api/auth/oauth/${oauthPlatform}`, {
        method: 'GET',
        credentials: 'include'
      });

      const data = await response.json();
      
      if (data.status === 'success') {
        // Store platform info for callback handling
        sessionStorage.setItem('connecting_platform', platform);
        
        // Show connecting message
        utils.showNotification(`Redirecting to ${connections.getPlatformDisplayName(platform)} for authentication...`, 'info');
        
        // Redirect to OAuth provider
        window.location.href = data.data.authUrl;
      } else {
        throw new Error(data.message || 'Failed to initiate OAuth');
      }
    } catch (error) {
      console.error('OAuth connection error:', error);
      utils.showNotification(`Failed to connect ${connections.getPlatformDisplayName(platform)}: ${error.message}`, 'error');
    }
  },

  showConnectionModal: (platform) => {
    const modalTitle = document.getElementById('modalTitle');
    const modalBody = document.getElementById('modalBody');

    if (modalTitle) {
      modalTitle.textContent = `Connect ${connections.getPlatformDisplayName(platform)}`;
    }

    if (modalBody) {
      modalBody.innerHTML = connections.getConnectionModalContent(platform);
    }

    modal.open('connectionModal');

    // Bind connect button
    const connectBtn = modalBody.querySelector('.btn-primary');
    if (connectBtn) {
      connectBtn.addEventListener('click', () => {
        connections.performConnection(platform);
      });
    }
  },

  getConnectionModalContent: (platform) => {
    const platformName = connections.getPlatformDisplayName(platform);
    
    return `
      <div class="connection-form">
        <h4>Connect to ${platformName}</h4>
        <p>Follow these steps to connect your ${platformName} account:</p>
        
        <ol class="connection-steps">
          <li><span>Click the "Connect Account" button below</span></li>
          <li><span>You'll be redirected to ${platformName} to sign in</span></li>
          <li><span>Grant permission to access your assignments</span></li>
          <li><span>You'll be redirected back to complete the setup</span></li>
        </ol>
        
        <div class="modal-actions">
          <button class="btn btn-outline" onclick="modal.close('connectionModal')">Cancel</button>
          <button class="btn btn-primary">Connect Account</button>
        </div>
      </div>
    `;
  },

  performConnection: async (platform) => {
    const connectBtn = document.querySelector('#connectionModal .btn-primary');
    const originalText = connectBtn.textContent;
    connectBtn.disabled = true;
    connectBtn.textContent = 'Connecting...';

    try {
      // Simulate OAuth flow
      await new Promise(resolve => setTimeout(resolve, 3000));

      // Update platform data
      connections.platforms[platform] = {
        ...connections.platforms[platform],
        connected: true,
        lastSync: new Date().toISOString(),
        autoSync: true,
        account: {
          email: `user@${platform}.com`,
          type: `${connections.getPlatformDisplayName(platform)} Account`,
          avatar: 'https://images.pexels.com/photos/220453/pexels-photo-220453.jpeg?auto=compress&cs=tinysrgb&w=32&h=32&fit=crop&crop=face'
        },
        assignmentCount: Math.floor(Math.random() * 20) + 5,
        classCount: Math.floor(Math.random() * 8) + 2
      };

      // Save updated data
      utils.storage.set('platformConnections', connections.platforms);

      // Update UI
      const platformCard = document.querySelector(`[data-platform="${platform}"]`);
      if (platformCard) {
        connections.updatePlatformCard(platformCard, platform, connections.platforms[platform]);
      }

      // Close modal
      modal.close('connectionModal');

      // Add to sync history
      connections.addSyncHistoryItem({
        platform: platform,
        status: 'success',
        message: `${connections.getPlatformDisplayName(platform)} connected successfully`,
        timestamp: new Date().toISOString()
      });

      utils.showNotification(`${connections.getPlatformDisplayName(platform)} connected successfully`, 'success');

      // Trigger initial sync
      setTimeout(() => {
        connections.syncPlatform(platform);
      }, 1000);

    } catch (error) {
      utils.showNotification(`Failed to connect ${connections.getPlatformDisplayName(platform)}`, 'error');
    } finally {
      connectBtn.disabled = false;
      connectBtn.textContent = originalText;
    }
  },

  disconnectPlatform: async (platform) => {
    const platformName = connections.getPlatformDisplayName(platform);
    
    if (!confirm(`Are you sure you want to disconnect ${platformName}? This will stop syncing assignments from this platform.`)) {
      return;
    }

    try {
      // For OAuth platforms, call the backend disconnect API
      if (platform === 'classroom' || platform === 'teams') {
        const oauthPlatform = platform === 'classroom' ? 'google' : 'microsoft';
        
        const response = await fetch(`/api/auth/oauth/${oauthPlatform}`, {
          method: 'DELETE',
          credentials: 'include'
        });

        const data = await response.json();
        
        if (data.status !== 'success') {
          throw new Error(data.message || 'Failed to disconnect platform');
        }
      }

      // Update platform data
      connections.platforms[platform] = {
        ...connections.platforms[platform],
        connected: false,
        lastSync: null,
        account: null,
        assignmentCount: 0,
        classCount: 0
      };

      // Save updated data
      utils.storage.set('platformConnections', connections.platforms);

      // Update UI
      const platformCard = document.querySelector(`[data-platform="${platform}"]`);
      if (platformCard) {
        connections.updatePlatformCard(platformCard, platform, connections.platforms[platform]);
      }

      // Add to sync history
      connections.addSyncHistoryItem({
        platform: platform,
        status: 'warning',
        message: `${platformName} disconnected`,
        timestamp: new Date().toISOString()
      });

      utils.showNotification(`${platformName} disconnected`, 'success');

    } catch (error) {
      console.error('Disconnect error:', error);
      utils.showNotification(`Failed to disconnect ${platformName}: ${error.message}`, 'error');
    }
  },

  updatePlatformSettings: (platform, settingElement) => {
    const setting = settingElement.name || settingElement.id;
    const value = settingElement.type === 'checkbox' ? settingElement.checked : settingElement.value;

    // Update platform data
    if (connections.platforms[platform]) {
      connections.platforms[platform][setting] = value;
      utils.storage.set('platformConnections', connections.platforms);
      
      utils.showNotification('Settings updated', 'success');
    }
  },

  renderSyncHistory: () => {
    const activityList = document.querySelector('.activity-list');
    if (!activityList) return;

    const history = utils.storage.get('syncHistory', [
      {
        platform: 'teams',
        status: 'success',
        message: '3 new assignments added, 2 updated',
        timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
      },
      {
        platform: 'classroom',
        status: 'success',
        message: '1 new assignment added',
        timestamp: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString()
      },
      {
        platform: 'teams',
        status: 'warning',
        message: 'Authentication token expired, reconnection needed',
        timestamp: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
      },
      {
        platform: 'all',
        status: 'success',
        message: 'All platforms synchronized successfully',
        timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString()
      }
    ]);

    activityList.innerHTML = history.slice(0, 10).map(item => `
      <div class="activity-item">
        <div class="activity-icon ${item.status}">${connections.getStatusIcon(item.status)}</div>
        <div class="activity-content">
          <div class="activity-title">${connections.getActivityTitle(item)}</div>
          <div class="activity-details">${item.message}</div>
          <div class="activity-time">${connections.getTimeAgo(item.timestamp)}</div>
        </div>
      </div>
    `).join('');
  },

  addSyncHistoryItem: (item) => {
    const history = utils.storage.get('syncHistory', []);
    history.unshift(item);
    
    // Keep only last 50 items
    if (history.length > 50) {
      history.splice(50);
    }
    
    utils.storage.set('syncHistory', history);
    connections.renderSyncHistory();
  },

  getStatusIcon: (status) => {
    const icons = {
      success: '✓',
      warning: '⚠',
      error: '✗'
    };
    return icons[status] || 'ℹ';
  },

  getActivityTitle: (item) => {
    if (item.platform === 'all') {
      return 'Full sync completed';
    }
    
    const platformName = connections.getPlatformDisplayName(item.platform);
    
    if (item.status === 'success') {
      return `${platformName} sync completed`;
    } else if (item.status === 'warning') {
      return `${platformName} connection issue`;
    } else {
      return `${platformName} sync failed`;
    }
  },

  getPlatformDisplayName: (platform) => {
    const names = {
      teams: 'Microsoft Teams',
      classroom: 'Google Classroom',
      moodle: 'Moodle',
      canvas: 'Canvas',
      blackboard: 'Blackboard'
    };
    return names[platform] || platform;
  },

  handleOAuthCallback: () => {
    const urlParams = new URLSearchParams(window.location.search);
    const connected = urlParams.get('connected');
    const error = urlParams.get('error');
    
    if (connected) {
      const connectingPlatform = sessionStorage.getItem('connecting_platform');
      sessionStorage.removeItem('connecting_platform');
      
      const platformName = connections.getPlatformDisplayName(connectingPlatform || connected);
      utils.showNotification(`${platformName} connected successfully!`, 'success');
      
      // Clear URL parameters
      window.history.replaceState({}, document.title, window.location.pathname);
      
      // Reload OAuth status
      setTimeout(() => {
        connections.loadOAuthStatus();
      }, 1000);
    } else if (error) {
      let errorMessage = 'Connection failed';
      
      switch (error) {
        case 'access_denied':
          errorMessage = 'Access was denied. Please try again and grant the necessary permissions.';
          break;
        case 'invalid_session':
          errorMessage = 'Session expired. Please try connecting again.';
          break;
        case 'auth_failed':
          errorMessage = 'Authentication failed. Please try again.';
          break;
        case 'no_code':
          errorMessage = 'No authorization code received. Please try again.';
          break;
        default:
          errorMessage = `Connection failed: ${error}`;
      }
      
      utils.showNotification(errorMessage, 'error');
      
      // Clear URL parameters
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  },

  loadOAuthStatus: async () => {
    try {
      const response = await fetch('/api/auth/oauth/status', {
        method: 'GET',
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        const platforms = data.data.platforms;
        
        // Update platform connection status based on real API data
        if (platforms.google && platforms.google.connected) {
          connections.platforms.classroom.connected = true;
          connections.platforms.classroom.account = {
            email: platforms.google.email,
            type: 'Google Account',
            avatar: 'https://ui-avatars.com/api/?name=G&background=4285f4&color=ffffff&size=32'
          };
          connections.platforms.classroom.lastSync = platforms.google.lastConnected;
        } else {
          // Ensure disconnected state
          connections.platforms.classroom.connected = false;
          connections.platforms.classroom.account = null;
          connections.platforms.classroom.lastSync = null;
        }
        
        if (platforms.microsoft && platforms.microsoft.connected) {
          connections.platforms.teams.connected = true;
          connections.platforms.teams.account = {
            email: platforms.microsoft.email,
            type: 'Microsoft Account',
            avatar: 'https://ui-avatars.com/api/?name=M&background=0078d4&color=ffffff&size=32'
          };
          connections.platforms.teams.lastSync = platforms.microsoft.lastConnected;
        } else {
          // Ensure disconnected state
          connections.platforms.teams.connected = false;
          connections.platforms.teams.account = null;
          connections.platforms.teams.lastSync = null;
        }
        
        // Save updated data (but don't rely on storage for connection status)
        utils.storage.set('platformConnections', connections.platforms);
        
        // Re-render connections to show real status
        connections.renderConnections();
      }
    } catch (error) {
      console.error('Failed to load OAuth status:', error);
    }
  }
};

// Initialize connections when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  if (window.location.pathname.includes('connections.html')) {
    connections.init();
  }
});

// Export connections for global use
window.connections = connections;