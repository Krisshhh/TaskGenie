// Profile JavaScript

const profile = {
  user: null,
  achievements: [],
  activities: [],

  init: async () => {
    await profile.loadUserData();
    profile.bindEvents();
    profile.renderProfile();
    profile.renderAchievements();
    profile.renderActivity();
    profile.renderSidebar();
  },

  bindEvents: () => {
    // Edit profile button
    const editProfileBtn = document.getElementById('editProfileBtn');
    if (editProfileBtn) {
      editProfileBtn.addEventListener('click', () => {
        window.location.href = 'settings.html';
      });
    }

    // Achievement items (for future expansion)
    document.addEventListener('click', (e) => {
      if (e.target.closest('.achievement-item')) {
        const achievementItem = e.target.closest('.achievement-item');
        if (achievementItem.classList.contains('earned')) {
          profile.showAchievementDetails(achievementItem);
        }
      }
    });

    // Quick stat clicks
    document.addEventListener('click', (e) => {
      if (e.target.closest('.quick-stat')) {
        const statType = e.target.closest('.quick-stat').querySelector('.stat-label').textContent.toLowerCase();
        profile.handleStatClick(statType);
      }
    });

    // Platform connection management
    document.addEventListener('click', (e) => {
      if (e.target.textContent === 'Manage Connections') {
        window.location.href = 'connections.html';
      }
    });
  },

  loadUserData: async () => {
    // Load user data from auth
    profile.user = await auth.getCurrentUser();
    
    if (!profile.user) {
      // If no user, try to get from storage (fallback)
      profile.user = utils.storage.get('currentUser', {
        name: 'Student User',
        email: 'student@example.com',
        avatar: null,
        registrationTime: new Date().toISOString(),
        loginTime: new Date().toISOString()
      });
    }

    // Ensure avatar has a default value
    if (!profile.user.avatar) {
      profile.user.avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.user.name || 'Student')}&background=4f46e5&color=ffffff&size=120`;
    }

    // Load additional profile data
    const profileData = utils.storage.get('profileData', {
      stats: {
        totalAssignments: 47,
        completionRate: 85,
        activeCourses: 8,
        currentStreak: 12
      },
      achievements: profile.generateAchievements(),
      activities: profile.generateActivities()
    });

    profile.achievements = profileData.achievements;
    profile.activities = profileData.activities;
  },

  renderProfile: () => {
    // Update profile header
    const profileName = document.querySelector('.profile-details h1');
    const profileSubtitle = document.querySelector('.profile-subtitle');
    const profileMeta = document.querySelector('.profile-meta');
    const profileAvatar = document.querySelector('.profile-avatar img');

    if (profileName) {
      profileName.textContent = profile.user.name || 'Student';
    }

    if (profileSubtitle) {
      const userSettings = utils.storage.get('userSettings', {});
      const major = userSettings.profile?.major || 'Computer Science';
      const institution = userSettings.profile?.institution || 'State University';
      profileSubtitle.textContent = `${major} • ${institution}`;
    }

    if (profileMeta) {
      const joinDate = profile.user.registrationTime 
        ? new Date(profile.user.registrationTime).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
        : 'December 2023';

      profileMeta.innerHTML = `
        <span class="meta-item">📧 ${profile.user.email}</span>
        <span class="meta-item">📅 Joined ${joinDate}</span>
        <span class="meta-item">⚡ 12-day streak</span>
      `;
    }

    if (profileAvatar) {
      profileAvatar.src = profile.user.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.user.name || 'Student')}&background=4f46e5&color=ffffff&size=120`;
      profileAvatar.onerror = function() {
        this.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.user.name || 'Student')}&background=4f46e5&color=ffffff&size=120`;
      };
    }

    // Update profile stats
    profile.renderStats();
  },

  renderStats: () => {
    const assignments = utils.storage.get('assignments', []);
    const completedCount = assignments.filter(a => a.status === 'completed').length;
    const completionRate = assignments.length > 0 ? Math.round((completedCount / assignments.length) * 100) : 0;
    
    // Get unique courses
    const courses = new Set(assignments.map(a => a.subject)).size;

    const statCards = document.querySelectorAll('.stat-card');
    if (statCards.length >= 3) {
      statCards[0].querySelector('.stat-value').textContent = assignments.length;
      statCards[1].querySelector('.stat-value').textContent = `${completionRate}%`;
      statCards[2].querySelector('.stat-value').textContent = courses;
    }
  },

  renderAchievements: () => {
    const achievementsGrid = document.querySelector('.achievements-grid');
    if (!achievementsGrid) return;

    achievementsGrid.innerHTML = profile.achievements.map(achievement => `
      <div class="achievement-item ${achievement.earned ? 'earned' : ''}" data-achievement-id="${achievement.id}">
        <div class="achievement-icon ${achievement.earned ? '' : 'locked'}">${achievement.earned ? achievement.icon : '🔒'}</div>
        <div class="achievement-info">
          <h4>${achievement.title}</h4>
          <p>${achievement.description}</p>
          ${achievement.earned 
            ? `<div class="achievement-date">Earned ${achievement.earnedDate}</div>`
            : `<div class="achievement-progress">${achievement.progress}</div>`
          }
        </div>
      </div>
    `).join('');

    // Update achievement count
    const achievementCount = document.querySelector('.achievement-count');
    if (achievementCount) {
      const earnedCount = profile.achievements.filter(a => a.earned).length;
      achievementCount.textContent = `${earnedCount} earned`;
    }
  },

  renderActivity: () => {
    const activityTimeline = document.querySelector('.activity-timeline');
    if (!activityTimeline) return;

    activityTimeline.innerHTML = profile.activities.map(activity => `
      <div class="activity-item">
        <div class="activity-dot ${activity.type}"></div>
        <div class="activity-content">
          <div class="activity-title">${activity.title}</div>
          <div class="activity-meta">
            <span class="activity-time">${activity.time}</span>
            ${activity.platform ? `<span class="activity-platform">${activity.platform}</span>` : ''}
            ${activity.count ? `<span class="activity-count">${activity.count}</span>` : ''}
            ${activity.progress ? `<span class="activity-progress">${activity.progress}</span>` : ''}
          </div>
        </div>
      </div>
    `).join('');
  },

  renderSidebar: () => {
    profile.renderQuickStats();
    profile.renderConnectedPlatforms();
    profile.renderScheduleInfo();
    profile.renderAccountInfo();
  },

  renderQuickStats: () => {
    const assignments = utils.storage.get('assignments', []);
    const activeCount = assignments.filter(a => a.status !== 'completed').length;
    const completedCount = assignments.filter(a => a.status === 'completed').length;
    const overdueCount = assignments.filter(a => utils.getDueDateStatus(a.dueDate) === 'overdue').length;

    const quickStats = document.querySelectorAll('.quick-stat');
    if (quickStats.length >= 3) {
      quickStats[0].querySelector('.stat-value').textContent = activeCount;
      quickStats[1].querySelector('.stat-value').textContent = completedCount;
      quickStats[2].querySelector('.stat-value').textContent = overdueCount;
    }
  },

  renderConnectedPlatforms: () => {
    const platformsContainer = document.querySelector('.connected-platforms');
    if (!platformsContainer) return;

    const platforms = utils.storage.get('platformConnections', {});
    const platformList = [
      { key: 'teams', name: 'Microsoft Teams' },
      { key: 'classroom', name: 'Google Classroom' },
      { key: 'moodle', name: 'Moodle' }
    ];

    platformsContainer.innerHTML = platformList.map(platform => {
      const isConnected = platforms[platform.key]?.connected || false;
      return `
        <div class="platform-item ${isConnected ? 'connected' : ''}">
          <div class="platform-badge ${platform.key}">${platform.key}</div>
          <div class="platform-status">
            <div class="status-indicator ${isConnected ? 'connected' : 'disconnected'}"></div>
            <span>${isConnected ? 'Connected' : 'Not connected'}</span>
          </div>
        </div>
      `;
    }).join('');
  },

  renderScheduleInfo: () => {
    const userSettings = utils.storage.get('userSettings', {});
    const preferences = userSettings.preferences || {};

    const scheduleItems = document.querySelectorAll('.schedule-item');
    if (scheduleItems.length >= 3) {
      const startTime = preferences.workingHoursStart || '9:00';
      const endTime = preferences.workingHoursEnd || '17:00';
      
      scheduleItems[0].querySelector('.schedule-value').textContent = `${startTime} AM - ${endTime} PM`;
      scheduleItems[1].querySelector('.schedule-value').textContent = '45 min average';
      scheduleItems[2].querySelector('.schedule-value').textContent = 'Tuesday afternoons';
    }
  },

  renderAccountInfo: () => {
    const accountItems = document.querySelectorAll('.account-item');
    if (accountItems.length >= 3) {
      const joinDate = profile.user.registrationTime 
        ? new Date(profile.user.registrationTime).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
        : 'December 2023';

      const lastLogin = profile.user.loginTime 
        ? new Date(profile.user.loginTime).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
        : 'Today, 2:30 PM';

      accountItems[0].querySelector('.account-value').textContent = joinDate;
      accountItems[1].querySelector('.account-value').textContent = 'Student';
      accountItems[2].querySelector('.account-value').textContent = lastLogin;
    }
  },

  generateAchievements: () => {
    return [
      {
        id: 'perfect-week',
        title: 'Perfect Week',
        description: 'Complete all assignments in a week',
        icon: '🎯',
        earned: true,
        earnedDate: '2 days ago'
      },
      {
        id: 'speed-runner',
        title: 'Speed Runner',
        description: 'Complete 5 assignments in one day',
        icon: '⚡',
        earned: true,
        earnedDate: '1 week ago'
      },
      {
        id: 'streak-master',
        title: 'Streak Master',
        description: 'Maintain a 10-day completion streak',
        icon: '🔥',
        earned: true,
        earnedDate: '2 weeks ago'
      },
      {
        id: 'century-club',
        title: 'Century Club',
        description: 'Complete 100 assignments',
        icon: '💯',
        earned: false,
        progress: '47/100'
      },
      {
        id: 'early-bird',
        title: 'Early Bird',
        description: 'Submit 10 assignments early',
        icon: '🐦',
        earned: false,
        progress: '3/10'
      },
      {
        id: 'platform-master',
        title: 'Platform Master',
        description: 'Connect all supported platforms',
        icon: '🌐',
        earned: false,
        progress: '2/5'
      }
    ];
  },

  generateActivities: () => {
    return [
      {
        type: 'completed',
        title: 'Completed English Literature Essay',
        time: '2 hours ago',
        platform: 'Manual'
      },
      {
        type: 'added',
        title: 'Added Math Homework Ch. 5',
        time: '4 hours ago',
        platform: 'Google Classroom'
      },
      {
        type: 'synced',
        title: 'Synced with Microsoft Teams',
        time: '6 hours ago',
        count: '3 assignments updated'
      },
      {
        type: 'updated',
        title: 'Updated Programming Project progress',
        time: '1 day ago',
        progress: '75% complete'
      },
      {
        type: 'completed',
        title: 'Completed Chemistry Quiz',
        time: '2 days ago',
        platform: 'Microsoft Teams'
      }
    ];
  },

  showAchievementDetails: (achievementItem) => {
    const achievementId = achievementItem.dataset.achievementId;
    const achievement = profile.achievements.find(a => a.id === achievementId);
    
    if (achievement && achievement.earned) {
      utils.showNotification(`🏆 ${achievement.title}: ${achievement.description}`, 'success');
    }
  },

  handleStatClick: (statType) => {
    switch (statType) {
      case 'active':
        window.location.href = 'assignments.html?filter=active';
        break;
      case 'completed':
        window.location.href = 'assignments.html?filter=completed';
        break;
      case 'overdue':
        window.location.href = 'assignments.html?filter=overdue';
        break;
    }
  }
};

// Initialize profile when DOM is loaded
document.addEventListener('DOMContentLoaded', async () => {
  if (window.location.pathname.includes('profile.html')) {
    await profile.init();
  }
});

// Export profile for global use
window.profile = profile;