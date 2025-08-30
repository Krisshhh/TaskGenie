// Settings JavaScript

const settings = {
  currentTab: 'profile',
  userSettings: {},

  init: () => {
    settings.loadSettings();
    settings.bindEvents();
    settings.renderCurrentTab();
  },

  bindEvents: () => {
    // Tab buttons
    const tabBtns = document.querySelectorAll('.tab-btn');
    tabBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const tab = e.target.dataset.tab;
        settings.switchTab(tab);
      });
    });

    // Save settings button
    const saveBtn = document.getElementById('saveSettings');
    if (saveBtn) {
      saveBtn.addEventListener('click', settings.saveAllSettings);
    }

    // Form inputs
    document.addEventListener('change', (e) => {
      if (e.target.closest('.settings-form') || e.target.closest('.settings-section')) {
        settings.handleSettingChange(e.target);
      }
    });

    // Password form
    const passwordForm = document.querySelector('.password-form');
    if (passwordForm) {
      passwordForm.addEventListener('submit', settings.handlePasswordChange);
    }

    // Photo upload
    const changePhotoBtn = document.querySelector('.photo-actions .btn-outline');
    if (changePhotoBtn) {
      changePhotoBtn.addEventListener('click', settings.handlePhotoUpload);
    }

    // Session revoke buttons
    document.addEventListener('click', (e) => {
      if (e.target.classList.contains('session-revoke')) {
        settings.revokeSession(e.target);
      }
    });

    // Data export button
    const exportBtn = document.querySelector('[data-action="export"]');
    if (exportBtn) {
      exportBtn.addEventListener('click', settings.exportData);
    }

    // Delete account button
    const deleteBtn = document.querySelector('.btn-danger');
    if (deleteBtn && deleteBtn.textContent.includes('Delete Account')) {
      deleteBtn.addEventListener('click', settings.handleDeleteAccount);
    }
  },

  loadSettings: () => {
    // Load user settings from storage
    settings.userSettings = utils.storage.get('userSettings', {
      profile: {
        firstName: 'John',
        lastName: 'Student',
        email: 'john.student@university.edu',
        studentId: 'ST2024001',
        institution: 'State University',
        major: 'Computer Science',
        year: 'sophomore',
        timezone: 'PST'
      },
      notifications: {
        emailReminders: true,
        emailNewAssignments: true,
        emailWeeklyReports: false,
        emailSyncNotifications: false,
        pushDeadlines24h: true,
        pushDeadlines1h: true,
        pushDailyDigest: false,
        reminderTime: '09:00',
        advanceReminder: 3
      },
      platforms: {
        teamsAutoSync: true,
        classroomAutoSync: true,
        syncFrequency: 30,
        syncDuringQuietHours: true
      },
      preferences: {
        theme: 'light',
        language: 'en',
        dateFormat: 'MM/DD/YYYY',
        startOfWeek: 'sunday',
        showCompleted: true,
        keyboardShortcuts: true,
        defaultPriority: 'medium',
        workingHoursStart: '09:00',
        workingHoursEnd: '17:00',
        trackTime: true
      }
    });
  },

  switchTab: (tab) => {
    settings.currentTab = tab;

    // Update tab button states
    const tabBtns = document.querySelectorAll('.tab-btn');
    tabBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    // Update tab content
    const tabContents = document.querySelectorAll('.tab-content');
    tabContents.forEach(content => {
      content.classList.toggle('active', content.id === `${tab}-tab`);
    });

    settings.renderCurrentTab();
  },

  renderCurrentTab: () => {
    switch (settings.currentTab) {
      case 'profile':
        settings.renderProfileTab();
        break;
      case 'notifications':
        settings.renderNotificationsTab();
        break;
      case 'platforms':
        settings.renderPlatformsTab();
        break;
      case 'preferences':
        settings.renderPreferencesTab();
        break;
      case 'account':
        settings.renderAccountTab();
        break;
    }
  },

  renderProfileTab: () => {
    const profileSettings = settings.userSettings.profile;
    
    // Update form fields
    const fields = ['firstName', 'lastName', 'email', 'studentId', 'institution', 'major', 'year', 'timezone'];
    fields.forEach(field => {
      const element = document.getElementById(field);
      if (element && profileSettings[field]) {
        element.value = profileSettings[field];
      }
    });
  },

  renderNotificationsTab: () => {
    const notificationSettings = settings.userSettings.notifications;
    
    // Update checkboxes
    Object.keys(notificationSettings).forEach(setting => {
      const element = document.querySelector(`input[name="${setting}"]`);
      if (element && element.type === 'checkbox') {
        element.checked = notificationSettings[setting];
      } else if (element) {
        element.value = notificationSettings[setting];
      }
    });
  },

  renderPlatformsTab: () => {
    const platformSettings = settings.userSettings.platforms;
    
    // Update platform sync settings
    Object.keys(platformSettings).forEach(setting => {
      const element = document.querySelector(`input[name="${setting}"], select[name="${setting}"]`);
      if (element) {
        if (element.type === 'checkbox') {
          element.checked = platformSettings[setting];
        } else {
          element.value = platformSettings[setting];
        }
      }
    });
  },

  renderPreferencesTab: () => {
    const preferences = settings.userSettings.preferences;
    
    // Update all preference controls
    Object.keys(preferences).forEach(setting => {
      const element = document.querySelector(`input[name="${setting}"], select[name="${setting}"]`);
      if (element) {
        if (element.type === 'checkbox') {
          element.checked = preferences[setting];
        } else if (element.type === 'radio') {
          const radioGroup = document.querySelectorAll(`input[name="${setting}"]`);
          radioGroup.forEach(radio => {
            radio.checked = radio.value === preferences[setting];
          });
        } else {
          element.value = preferences[setting];
        }
      }
    });
  },

  renderAccountTab: () => {
    // Account tab is mostly static, but we can update session info
    settings.renderActiveSessions();
  },

  renderActiveSessions: () => {
    const sessionsContainer = document.querySelector('.sessions-section');
    if (!sessionsContainer) return;

    // Mock session data
    const sessions = [
      {
        id: 'current',
        name: 'Current Session',
        device: 'Chrome on Windows',
        ip: '192.168.1.100',
        lastActive: 'now',
        isCurrent: true
      },
      {
        id: 'mobile',
        name: 'Mobile App',
        device: 'iPhone',
        location: 'Los Angeles, CA',
        lastActive: '2 hours ago',
        isCurrent: false
      }
    ];

    const existingItems = sessionsContainer.querySelectorAll('.session-item');
    existingItems.forEach(item => {
      if (!item.querySelector('.session-badge.current')) {
        // Update last active time for non-current sessions
        const lastActiveElement = item.querySelector('small');
        if (lastActiveElement) {
          lastActiveElement.textContent = 'Last active: 2 hours ago';
        }
      }
    });
  },

  handleSettingChange: (element) => {
    const settingName = element.name || element.id;
    const settingValue = element.type === 'checkbox' ? element.checked : element.value;
    
    // Determine which settings category this belongs to
    const tabContent = element.closest('.tab-content');
    if (!tabContent) return;

    const category = tabContent.id.replace('-tab', '');
    
    if (settings.userSettings[category]) {
      settings.userSettings[category][settingName] = settingValue;
      
      // Apply certain settings immediately
      if (settingName === 'theme') {
        theme.apply(settingValue);
      }
      
      // Show unsaved changes indicator
      settings.showUnsavedChanges();
    }
  },

  showUnsavedChanges: () => {
    const saveBtn = document.getElementById('saveSettings');
    if (saveBtn) {
      saveBtn.textContent = 'Save Changes *';
      saveBtn.classList.add('btn-warning');
      saveBtn.classList.remove('btn-primary');
    }
  },

  saveAllSettings: async () => {
    const saveBtn = document.getElementById('saveSettings');
    const originalText = saveBtn.textContent;
    
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Save to storage
      utils.storage.set('userSettings', settings.userSettings);

      // Update button state
      saveBtn.textContent = 'Saved!';
      saveBtn.classList.remove('btn-warning');
      saveBtn.classList.add('btn-success');

      utils.showNotification('Settings saved successfully', 'success');

      // Reset button after delay
      setTimeout(() => {
        saveBtn.textContent = 'Save Changes';
        saveBtn.classList.remove('btn-success');
        saveBtn.classList.add('btn-primary');
      }, 2000);

    } catch (error) {
      utils.showNotification('Failed to save settings', 'error');
      saveBtn.textContent = originalText;
    } finally {
      saveBtn.disabled = false;
    }
  },

  handlePasswordChange: async (e) => {
    e.preventDefault();
    
    const form = e.target;
    const formData = new FormData(form);
    const currentPassword = formData.get('currentPassword');
    const newPassword = formData.get('newPassword');
    const confirmPassword = formData.get('confirmPassword');

    // Validate passwords
    if (newPassword !== confirmPassword) {
      utils.showNotification('New passwords do not match', 'error');
      return;
    }

    if (newPassword.length < 8) {
      utils.showNotification('Password must be at least 8 characters', 'error');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Updating...';

    try {
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 1500));

      // Clear form
      form.reset();

      utils.showNotification('Password updated successfully', 'success');

    } catch (error) {
      utils.showNotification('Failed to update password', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
  },

  handlePhotoUpload: () => {
    // Create file input
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        settings.uploadPhoto(file);
      }
    });
    
    fileInput.click();
  },

  uploadPhoto: async (file) => {
    if (file.size > 5 * 1024 * 1024) { // 5MB limit
      utils.showNotification('File size must be less than 5MB', 'error');
      return;
    }

    try {
      // Create preview
      const reader = new FileReader();
      reader.onload = (e) => {
        const profileImg = document.querySelector('.profile-img');
        if (profileImg) {
          profileImg.src = e.target.result;
        }
      };
      reader.readAsDataURL(file);

      utils.showNotification('Profile photo updated', 'success');

    } catch (error) {
      utils.showNotification('Failed to upload photo', 'error');
    }
  },

  revokeSession: async (button) => {
    const sessionItem = button.closest('.session-item');
    const sessionName = sessionItem.querySelector('strong').textContent;

    if (!confirm(`Are you sure you want to revoke the session "${sessionName}"?`)) {
      return;
    }

    button.disabled = true;
    button.textContent = 'Revoking...';

    try {
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Remove session item
      sessionItem.remove();

      utils.showNotification('Session revoked successfully', 'success');

    } catch (error) {
      utils.showNotification('Failed to revoke session', 'error');
      button.disabled = false;
      button.textContent = 'Revoke';
    }
  },

  exportData: async () => {
    const exportBtn = document.querySelector('[data-action="export"]');
    const originalText = exportBtn.textContent;
    
    exportBtn.disabled = true;
    exportBtn.textContent = 'Exporting...';

    try {
      // Simulate data preparation
      await new Promise(resolve => setTimeout(resolve, 2000));

      // Prepare export data
      const exportData = {
        user: auth.getCurrentUser(),
        settings: settings.userSettings,
        assignments: utils.storage.get('assignments', []),
        platforms: utils.storage.get('platformConnections', {}),
        exportDate: new Date().toISOString(),
        version: '1.0'
      };

      // Create and download file
      const dataStr = JSON.stringify(exportData, null, 2);
      const dataBlob = new Blob([dataStr], { type: 'application/json' });
      
      const link = document.createElement('a');
      link.href = URL.createObjectURL(dataBlob);
      link.download = `assignment-tracker-data-${new Date().toISOString().split('T')[0]}.json`;
      link.click();

      utils.showNotification('Data exported successfully', 'success');

    } catch (error) {
      utils.showNotification('Failed to export data', 'error');
    } finally {
      exportBtn.disabled = false;
      exportBtn.textContent = originalText;
    }
  },

  handleDeleteAccount: () => {
    const confirmation = prompt(
      'This action cannot be undone. All your data will be permanently deleted.\n\n' +
      'Type "DELETE" to confirm account deletion:'
    );

    if (confirmation !== 'DELETE') {
      return;
    }

    const finalConfirmation = confirm(
      'Are you absolutely sure? This will permanently delete your account and all associated data.'
    );

    if (finalConfirmation) {
      settings.deleteAccount();
    }
  },

  deleteAccount: async () => {
    try {
      // Show loading state
      utils.showNotification('Deleting account...', 'info');

      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 2000));

      // Clear all local data
      localStorage.clear();
      sessionStorage.clear();

      utils.showNotification('Account deleted successfully', 'success');

      // Redirect to login after delay
      setTimeout(() => {
        window.location.href = 'login.html';
      }, 2000);

    } catch (error) {
      utils.showNotification('Failed to delete account', 'error');
    }
  }
};

// Initialize settings when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  if (window.location.pathname.includes('settings.html')) {
    settings.init();
  }
});

// Export settings for global use
window.settings = settings;