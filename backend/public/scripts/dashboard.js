// Dashboard JavaScript

const dashboard = {
  init: () => {
    dashboard.loadData();
    dashboard.bindEvents();
    dashboard.updateStats();
    dashboard.checkUrgentAssignments();
  },

  loadData: async () => {
    try {
      // Load assignments from API
      const response = await fetch('/api/assignments?limit=50&sort=-dueDate', {
        method: 'GET',
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        const assignments = data.data?.assignments || [];
        
        // Store in global object and localStorage
        window.AssignmentTracker.assignments = assignments;
        utils.storage.set('assignments', assignments);
        
        // Update dashboard with current data
        dashboard.renderUrgentAssignments();
        dashboard.renderUpcomingAssignments();
        dashboard.renderRecentActivity();
      } else {
        // Fallback to stored data if API fails
        const assignments = utils.storage.get('assignments', []);
        window.AssignmentTracker.assignments = assignments;
        
        dashboard.renderUrgentAssignments();
        dashboard.renderUpcomingAssignments();
        dashboard.renderRecentActivity();
        
        console.warn('Failed to load assignments from API, using cached data');
      }
    } catch (error) {
      // Fallback to stored data on error
      console.error('Error loading assignments:', error);
      const assignments = utils.storage.get('assignments', []);
      window.AssignmentTracker.assignments = assignments;
      
      dashboard.renderUrgentAssignments();
      dashboard.renderUpcomingAssignments();
      dashboard.renderRecentActivity();
    }
  },

  bindEvents: () => {
    // Add assignment FAB
    const addAssignmentFab = document.getElementById('addAssignmentFab');
    if (addAssignmentFab) {
      addAssignmentFab.addEventListener('click', () => {
        window.location.href = 'add-assignment.html';
      });
    }

    // Assignment card clicks
    document.addEventListener('click', (e) => {
      const assignmentCard = e.target.closest('.assignment-card');
      if (assignmentCard && !e.target.closest('button')) {
        const assignmentId = assignmentCard.dataset.assignmentId;
        if (assignmentId) {
          window.location.href = `assignment-details.html?id=${assignmentId}`;
        }
      }
    });

    // Sync button (if exists)
    const syncBtn = document.querySelector('[data-action="sync"]');
    if (syncBtn) {
      syncBtn.addEventListener('click', dashboard.syncPlatforms);
    }
  },

  renderUrgentAssignments: () => {
    const urgentGrid = document.querySelector('.urgent-grid');
    if (!urgentGrid) return;

    const assignments = window.AssignmentTracker.assignments;
    const urgentAssignments = assignments.filter(assignment => {
      const status = utils.getDueDateStatus(assignment.dueDate);
      return status === 'overdue' || status === 'due-today';
    });

    // Update count
    const countElement = document.querySelector('.section-header.urgent .count');
    if (countElement) {
      countElement.textContent = urgentAssignments.length;
    }

    if (urgentAssignments.length === 0) {
      urgentGrid.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🎉</div>
          <h3>All caught up!</h3>
          <p>No urgent assignments at the moment.</p>
        </div>
      `;
      return;
    }

    urgentGrid.innerHTML = urgentAssignments.map(assignment => 
      dashboard.createAssignmentCard(assignment, true)
    ).join('');
  },

  renderUpcomingAssignments: () => {
    const upcomingGrid = document.querySelector('.upcoming-section .assignments-grid');
    if (!upcomingGrid) return;

    const assignments = window.AssignmentTracker.assignments;
    const upcomingAssignments = assignments
      .filter(assignment => {
        const status = utils.getDueDateStatus(assignment.dueDate);
        return status === 'due-soon' || status === 'upcoming';
      })
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
      .slice(0, 6); // Show only first 6

    if (upcomingAssignments.length === 0) {
      upcomingGrid.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📅</div>
          <h3>No upcoming assignments</h3>
          <p>You're all set for the week!</p>
        </div>
      `;
      return;
    }

    upcomingGrid.innerHTML = upcomingAssignments.map(assignment => 
      dashboard.createAssignmentCard(assignment)
    ).join('');
  },

  createAssignmentCard: (assignment, isUrgent = false) => {
    const dueDateStatus = utils.getDueDateStatus(assignment.dueDate);
    const dueDateText = dashboard.getDueDateText(assignment.dueDate, dueDateStatus);
    
    return `
      <div class="assignment-card ${isUrgent ? 'urgent' : ''}" data-assignment-id="${assignment.id}">
        <div class="card-header">
          <div class="platform-badge ${assignment.platform}">${dashboard.getPlatformName(assignment.platform)}</div>
          <div class="priority-badge ${assignment.priority}">${assignment.priority}</div>
        </div>
        <div class="card-body">
          <h3>${assignment.title}</h3>
          <p class="description">${assignment.description}</p>
        </div>
        <div class="card-footer">
          <div class="due-date ${dueDateStatus}">${dueDateText}</div>
          <div class="progress-bar">
            <div class="progress" style="width: ${assignment.progress}%"></div>
          </div>
        </div>
      </div>
    `;
  },

  getDueDateText: (dueDate, status) => {
    if (!dueDate) return 'No due date';
    
    const date = new Date(dueDate);
    const now = new Date();
    const diff = date - now;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    if (status === 'overdue') {
      return days === -1 ? 'Due yesterday' : `${Math.abs(days)} days overdue`;
    }
    if (status === 'due-today') return 'Due today';
    if (days === 1) return 'Due tomorrow';
    if (days <= 7) return `Due in ${days} days`;
    
    return date.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric' 
    });
  },

  getPlatformName: (platform) => {
    const names = {
      teams: 'Teams',
      classroom: 'Classroom',
      manual: 'Manual',
      moodle: 'Moodle',
      canvas: 'Canvas'
    };
    return names[platform] || platform;
  },

  renderRecentActivity: () => {
    const activityContainer = document.querySelector('.recent-activity .activity-item');
    if (!activityContainer) return;

    // Generate some recent activity based on assignments
    const activities = dashboard.generateRecentActivity();
    const activityList = document.querySelector('.recent-activity');
    
    if (activityList) {
      const existingItems = activityList.querySelectorAll('.activity-item');
      existingItems.forEach(item => item.remove());

      activities.forEach(activity => {
        const activityElement = document.createElement('div');
        activityElement.className = 'activity-item';
        activityElement.innerHTML = `
          <div class="activity-icon ${activity.type}">${activity.icon}</div>
          <div>
            <p>${activity.title}</p>
            <span class="activity-time">${activity.time}</span>
          </div>
        `;
        activityList.appendChild(activityElement);
      });
    }
  },

  generateRecentActivity: () => {
    const activities = [
      {
        type: 'completed',
        icon: '✓',
        title: 'Completed English Essay',
        time: '2 hours ago'
      },
      {
        type: 'added',
        icon: '+',
        title: 'Added Math Homework',
        time: '4 hours ago'
      },
      {
        type: 'synced',
        icon: '🔄',
        title: 'Synced with Teams',
        time: '6 hours ago'
      }
    ];

    return activities;
  },

  updateStats: () => {
    const assignments = window.AssignmentTracker.assignments;
    
    // Calculate completion rate
    const completedCount = assignments.filter(a => a.status === 'completed').length;
    const totalCount = assignments.length;
    const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
    
    // Calculate active assignments
    const activeCount = assignments.filter(a => a.status !== 'completed').length;
    
    // Update stat displays
    const completionRateElement = document.querySelector('.stat-item .stat-value');
    if (completionRateElement && completionRateElement.textContent.includes('%')) {
      completionRateElement.textContent = `${completionRate}%`;
    }
    
    const activeAssignmentsElement = document.querySelectorAll('.stat-item .stat-value')[1];
    if (activeAssignmentsElement) {
      activeAssignmentsElement.textContent = activeCount;
    }
    
    // Update streak (mock data)
    const streakElement = document.querySelectorAll('.stat-item .stat-value')[2];
    if (streakElement) {
      const streak = utils.storage.get('currentStreak', 7);
      streakElement.textContent = streak;
    }
  },

  checkUrgentAssignments: () => {
    const assignments = window.AssignmentTracker.assignments;
    const urgentAssignments = assignments.filter(assignment => {
      const status = utils.getDueDateStatus(assignment.dueDate);
      return status === 'overdue' || status === 'due-today';
    });

    // Show notification for urgent assignments
    if (urgentAssignments.length > 0) {
      const message = urgentAssignments.length === 1 
        ? `You have 1 urgent assignment: ${urgentAssignments[0].title}`
        : `You have ${urgentAssignments.length} urgent assignments`;
      
      setTimeout(() => {
        utils.showNotification(message, 'warning');
      }, 2000);
    }
  },

  syncPlatforms: async () => {
    const syncBtn = document.querySelector('[data-action="sync"]');
    if (syncBtn) {
      const originalText = syncBtn.textContent;
      syncBtn.disabled = true;
      syncBtn.textContent = 'Syncing...';
      
      try {
        // Call the real sync API
        const response = await fetch('/api/assignments/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include'
        });

        const data = await response.json();
        
        if (data.status === 'success' || data.status === 'partial') {
          const { totalSynced, results } = data.data;
          
          let message = `Sync completed! ${totalSynced} assignments synced.`;
          
          if (results.google.synced) {
            message += ` Google Classroom: ${results.google.count} assignments.`;
          }
          
          if (results.microsoft.synced) {
            message += ` Microsoft Teams: ${results.microsoft.count} assignments.`;
          }
          
          if (results.google.error || results.microsoft.error) {
            message += ' Some platforms had errors.';
          }
          
          utils.showNotification(message, data.status === 'success' ? 'success' : 'warning');
          
          // Refresh dashboard data
          dashboard.loadData();
          dashboard.updateStats();
        } else {
          throw new Error(data.message || 'Sync failed');
        }
        
      } catch (error) {
        console.error('Sync error:', error);
        
        // If OAuth not connected, suggest connecting platforms
        if (error.message.includes('not connected') || error.message.includes('unauthorized')) {
          utils.showNotification('Please connect your learning platforms first in Settings > Connections', 'warning');
        } else {
          utils.showNotification('Sync failed. Please try again.', 'error');
        }
      } finally {
        syncBtn.disabled = false;
        syncBtn.textContent = originalText;
      }
    }
  }
};

// Initialize dashboard when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  // Check if we're on the dashboard page
  if (window.location.pathname.includes('dashboard.html') || window.location.pathname === '/') {
    dashboard.init();
  }
});

// Export dashboard for global use
window.dashboard = dashboard;