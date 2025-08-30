// Calendar JavaScript

const calendar = {
  currentDate: new Date(),
  currentView: 'month',
  assignments: [],

  init: () => {
    calendar.loadAssignments();
    calendar.bindEvents();
    calendar.renderCalendar();
    calendar.renderSidebar();
  },

  bindEvents: () => {
    // Month navigation
    const prevBtn = document.getElementById('prevMonth');
    const nextBtn = document.getElementById('nextMonth');

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        calendar.currentDate.setMonth(calendar.currentDate.getMonth() - 1);
        calendar.renderCalendar();
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        calendar.currentDate.setMonth(calendar.currentDate.getMonth() + 1);
        calendar.renderCalendar();
      });
    }

    // View controls
    const viewBtns = document.querySelectorAll('.view-btn');
    viewBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const view = e.target.dataset.view;
        calendar.setView(view);
      });
    });

    // Calendar day clicks
    document.addEventListener('click', (e) => {
      if (e.target.classList.contains('calendar-day')) {
        calendar.selectDay(e.target);
      }
    });

    // Assignment item clicks
    document.addEventListener('click', (e) => {
      if (e.target.closest('.assignment-item')) {
        const assignmentId = e.target.closest('.assignment-item').dataset.assignmentId;
        if (assignmentId) {
          calendar.showAssignmentDetails(assignmentId);
        }
      }
    });

    // Quick action buttons
    const quickActionBtns = document.querySelectorAll('.quick-actions .btn');
    quickActionBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const action = e.target.textContent.trim();
        calendar.handleQuickAction(action);
      });
    });
  },

  loadAssignments: () => {
    calendar.assignments = utils.storage.get('assignments', []);
  },

  renderCalendar: () => {
    calendar.updateMonthHeader();
    calendar.renderCalendarGrid();
  },

  updateMonthHeader: () => {
    const monthHeader = document.getElementById('currentMonth');
    if (monthHeader) {
      monthHeader.textContent = calendar.currentDate.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric'
      });
    }
  },

  renderCalendarGrid: () => {
    const calendarBody = document.getElementById('calendarBody');
    if (!calendarBody) return;

    const year = calendar.currentDate.getFullYear();
    const month = calendar.currentDate.getMonth();
    
    // Get first day of month and number of days
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    // Get previous month's last days
    const prevMonth = new Date(year, month - 1, 0);
    const daysInPrevMonth = prevMonth.getDate();

    let html = '';
    let dayCount = 1;
    let nextMonthDay = 1;

    // Generate 6 weeks (42 days)
    for (let week = 0; week < 6; week++) {
      for (let day = 0; day < 7; day++) {
        const cellIndex = week * 7 + day;
        let dayNumber, cellDate, isCurrentMonth = true, isToday = false;

        if (cellIndex < startingDayOfWeek) {
          // Previous month days
          dayNumber = daysInPrevMonth - startingDayOfWeek + cellIndex + 1;
          cellDate = new Date(year, month - 1, dayNumber);
          isCurrentMonth = false;
        } else if (dayCount <= daysInMonth) {
          // Current month days
          dayNumber = dayCount;
          cellDate = new Date(year, month, dayNumber);
          dayCount++;
          
          // Check if today
          const today = new Date();
          isToday = cellDate.toDateString() === today.toDateString();
        } else {
          // Next month days
          dayNumber = nextMonthDay;
          cellDate = new Date(year, month + 1, dayNumber);
          nextMonthDay++;
          isCurrentMonth = false;
        }

        // Get assignments for this day
        const dayAssignments = calendar.getAssignmentsForDate(cellDate);
        
        html += calendar.createCalendarDay(dayNumber, cellDate, isCurrentMonth, isToday, dayAssignments);
      }
    }

    calendarBody.innerHTML = html;
  },

  createCalendarDay: (dayNumber, date, isCurrentMonth, isToday, assignments) => {
    const classes = ['calendar-day'];
    if (!isCurrentMonth) classes.push('other-month');
    if (isToday) classes.push('today');

    const assignmentDots = assignments.map(assignment => {
      const status = utils.getDueDateStatus(assignment.dueDate);
      return `<div class="assignment-dot ${status}"></div>`;
    }).join('');

    const assignmentCount = assignments.length > 3 ? `<span class="assignment-count">+${assignments.length - 3}</span>` : '';

    return `
      <div class="${classes.join(' ')}" data-date="${date.toISOString()}">
        <div class="day-number">${dayNumber}</div>
        <div class="day-assignments">
          ${assignmentDots}
          ${assignmentCount}
        </div>
      </div>
    `;
  },

  getAssignmentsForDate: (date) => {
    const dateStr = date.toDateString();
    return calendar.assignments.filter(assignment => {
      if (!assignment.dueDate) return false;
      const assignmentDate = new Date(assignment.dueDate);
      return assignmentDate.toDateString() === dateStr;
    });
  },

  selectDay: (dayElement) => {
    // Remove previous selection
    const prevSelected = document.querySelector('.calendar-day.selected');
    if (prevSelected) {
      prevSelected.classList.remove('selected');
    }

    // Select new day
    dayElement.classList.add('selected');

    // Get date and assignments for selected day
    const dateStr = dayElement.dataset.date;
    const selectedDate = new Date(dateStr);
    const dayAssignments = calendar.getAssignmentsForDate(selectedDate);

    // Update sidebar with selected day info
    calendar.updateSelectedDayInfo(selectedDate, dayAssignments);
  },

  updateSelectedDayInfo: (date, assignments) => {
    // This could update a sidebar section with selected day details
    console.log('Selected date:', date, 'Assignments:', assignments);
  },

  renderSidebar: () => {
    calendar.renderTodayAssignments();
    calendar.renderUpcomingAssignments();
  },

  renderTodayAssignments: () => {
    const todayContainer = document.querySelector('.today-assignments');
    if (!todayContainer) return;

    const today = new Date();
    const todayAssignments = calendar.getAssignmentsForDate(today);

    if (todayAssignments.length === 0) {
      todayContainer.innerHTML = `
        <div class="empty-state">
          <p>No assignments due today</p>
        </div>
      `;
      return;
    }

    todayContainer.innerHTML = todayAssignments.map(assignment => 
      calendar.createAssignmentItem(assignment, true)
    ).join('');
  },

  renderUpcomingAssignments: () => {
    const upcomingContainer = document.querySelector('.upcoming-assignments');
    if (!upcomingContainer) return;

    const today = new Date();
    const nextWeek = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);

    const upcomingAssignments = calendar.assignments
      .filter(assignment => {
        if (!assignment.dueDate) return false;
        const dueDate = new Date(assignment.dueDate);
        return dueDate > today && dueDate <= nextWeek;
      })
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
      .slice(0, 5);

    if (upcomingAssignments.length === 0) {
      upcomingContainer.innerHTML = `
        <div class="empty-state">
          <p>No upcoming assignments</p>
        </div>
      `;
      return;
    }

    upcomingContainer.innerHTML = upcomingAssignments.map(assignment => 
      calendar.createAssignmentItem(assignment, false)
    ).join('');
  },

  createAssignmentItem: (assignment, showTime = false) => {
    const dueDate = new Date(assignment.dueDate);
    const status = utils.getDueDateStatus(assignment.dueDate);
    
    const timeDisplay = showTime 
      ? utils.formatTime(assignment.dueDate)
      : dueDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

    return `
      <div class="assignment-item ${status}" data-assignment-id="${assignment.id}">
        <div class="${showTime ? 'assignment-time' : 'assignment-date'}">${timeDisplay}</div>
        <div class="assignment-info">
          <h4>${assignment.title}</h4>
          <div class="assignment-meta">
            <span class="platform-badge ${assignment.platform}">${calendar.getPlatformName(assignment.platform)}</span>
            <span class="priority-badge ${assignment.priority}">${assignment.priority}</span>
          </div>
        </div>
      </div>
    `;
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

  setView: (view) => {
    calendar.currentView = view;
    
    // Update button states
    const viewBtns = document.querySelectorAll('.view-btn');
    viewBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });

    // Update calendar display based on view
    const calendarGrid = document.querySelector('.calendar-grid');
    if (calendarGrid) {
      calendarGrid.className = `calendar-grid ${view}-view`;
    }

    // Re-render calendar for different views
    if (view === 'week') {
      calendar.renderWeekView();
    } else if (view === 'day') {
      calendar.renderDayView();
    } else {
      calendar.renderCalendar();
    }
  },

  renderWeekView: () => {
    // Simplified week view - would need more complex implementation
    console.log('Week view not fully implemented');
    utils.showNotification('Week view coming soon', 'info');
  },

  renderDayView: () => {
    // Simplified day view - would need more complex implementation
    console.log('Day view not fully implemented');
    utils.showNotification('Day view coming soon', 'info');
  },

  showAssignmentDetails: (assignmentId) => {
    const assignment = calendar.assignments.find(a => a.id === assignmentId);
    if (!assignment) return;

    // Show assignment details in modal
    const modalBody = document.getElementById('assignmentModalBody');
    if (modalBody) {
      modalBody.innerHTML = `
        <div class="assignment-details">
          <h4>${assignment.title}</h4>
          <p class="description">${assignment.description}</p>
          <div class="meta-info">
            <div class="meta-item">
              <div class="meta-label">Subject</div>
              <div class="meta-value">${assignment.subject}</div>
            </div>
            <div class="meta-item">
              <div class="meta-label">Due Date</div>
              <div class="meta-value">${utils.formatDate(assignment.dueDate)} at ${utils.formatTime(assignment.dueDate)}</div>
            </div>
            <div class="meta-item">
              <div class="meta-label">Priority</div>
              <div class="meta-value">
                <span class="priority-badge ${assignment.priority}">${assignment.priority}</span>
              </div>
            </div>
            <div class="meta-item">
              <div class="meta-label">Platform</div>
              <div class="meta-value">
                <span class="platform-badge ${assignment.platform}">${calendar.getPlatformName(assignment.platform)}</span>
              </div>
            </div>
          </div>
          <div class="modal-actions">
            <button class="btn btn-outline" onclick="modal.close('assignmentModal')">Close</button>
            <button class="btn btn-primary" onclick="window.location.href='assignment-details.html?id=${assignmentId}'">View Details</button>
          </div>
        </div>
      `;
      
      modal.open('assignmentModal');
    }
  },

  handleQuickAction: (action) => {
    switch (action) {
      case 'Add Assignment':
        window.location.href = 'add-assignment.html';
        break;
      case 'Sync Platforms':
        calendar.syncPlatforms();
        break;
      case 'Export Calendar':
        calendar.exportCalendar();
        break;
    }
  },

  syncPlatforms: async () => {
    utils.showNotification('Syncing platforms...', 'info');
    
    try {
      // Simulate sync
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Reload assignments
      calendar.loadAssignments();
      calendar.renderCalendar();
      calendar.renderSidebar();
      
      utils.showNotification('Platforms synced successfully', 'success');
    } catch (error) {
      utils.showNotification('Sync failed. Please try again.', 'error');
    }
  },

  exportCalendar: () => {
    // Simple calendar export (would need more sophisticated implementation)
    const calendarData = {
      assignments: calendar.assignments,
      exportDate: new Date().toISOString()
    };
    
    const dataStr = JSON.stringify(calendarData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    
    const link = document.createElement('a');
    link.href = URL.createObjectURL(dataBlob);
    link.download = 'assignment-calendar.json';
    link.click();
    
    utils.showNotification('Calendar exported successfully', 'success');
  }
};

// Initialize calendar when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  if (window.location.pathname.includes('calendar.html')) {
    calendar.init();
  }
});

// Export calendar for global use
window.calendar = calendar;