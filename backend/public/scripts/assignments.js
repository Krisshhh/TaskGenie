// Assignments Page JavaScript

const assignments = {
  currentView: 'grid',
  currentFilters: {
    platform: '',
    status: '',
    priority: '',
    sort: 'due-date'
  },
  selectedAssignments: new Set(),

  init: () => {
    assignments.loadAssignments();
    assignments.bindEvents();
    assignments.setupFilters();
  },

  bindEvents: () => {
    // Add assignment button
    const addBtn = document.getElementById('addAssignmentBtn');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        window.location.href = 'add-assignment.html';
      });
    }

    // View toggle buttons
    const viewBtns = document.querySelectorAll('.view-btn');
    viewBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const view = e.target.dataset.view;
        assignments.setView(view);
      });
    });

    // Filter dropdowns
    const filterSelects = document.querySelectorAll('.filter-select');
    filterSelects.forEach(select => {
      select.addEventListener('change', assignments.applyFilters);
    });

    // Search input
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
      const debouncedSearch = utils.debounce((query) => {
        assignments.searchAssignments(query);
      }, 300);
      
      searchInput.addEventListener('input', (e) => {
        debouncedSearch(e.target.value);
      });
    }

    // Assignment card clicks
    document.addEventListener('click', (e) => {
      const assignmentCard = e.target.closest('.assignment-card');
      if (assignmentCard && !e.target.closest('input[type="checkbox"]') && !e.target.closest('.action-btn')) {
        const assignmentId = assignmentCard.dataset.assignmentId;
        if (assignmentId) {
          window.location.href = `assignment-details.html?id=${assignmentId}`;
        }
      }
    });

    // Bulk selection
    document.addEventListener('change', (e) => {
      if (e.target.classList.contains('assignment-checkbox')) {
        const assignmentId = e.target.closest('.assignment-card').dataset.assignmentId;
        if (e.target.checked) {
          assignments.selectedAssignments.add(assignmentId);
        } else {
          assignments.selectedAssignments.delete(assignmentId);
        }
        assignments.updateBulkActions();
      }
    });

    // Action buttons
    document.addEventListener('click', (e) => {
      if (e.target.classList.contains('action-btn')) {
        e.stopPropagation();
        const action = e.target.dataset.action;
        const assignmentCard = e.target.closest('.assignment-card');
        const assignmentId = assignmentCard.dataset.assignmentId;
        
        assignments.handleAction(action, assignmentId);
      }
    });
  },

  setupFilters: () => {
    // Initialize filter dropdowns with current values
    const platformFilter = document.getElementById('platformFilter');
    const statusFilter = document.getElementById('statusFilter');
    const priorityFilter = document.getElementById('priorityFilter');
    const sortFilter = document.getElementById('sortFilter');

    if (platformFilter) platformFilter.value = assignments.currentFilters.platform;
    if (statusFilter) statusFilter.value = assignments.currentFilters.status;
    if (priorityFilter) priorityFilter.value = assignments.currentFilters.priority;
    if (sortFilter) sortFilter.value = assignments.currentFilters.sort;
  },

  loadAssignments: () => {
    const assignmentData = utils.storage.get('assignments', []);
    window.AssignmentTracker.assignments = assignmentData;
    assignments.renderAssignments();
  },

  renderAssignments: () => {
    const assignmentsGrid = document.getElementById('assignmentsGrid');
    const emptyState = document.getElementById('emptyState');
    
    if (!assignmentsGrid) return;

    let filteredAssignments = assignments.getFilteredAssignments();
    
    if (filteredAssignments.length === 0) {
      assignmentsGrid.style.display = 'none';
      if (emptyState) emptyState.style.display = 'block';
      return;
    }

    assignmentsGrid.style.display = 'grid';
    if (emptyState) emptyState.style.display = 'none';

    // Apply current view class
    assignmentsGrid.className = `assignments-grid ${assignments.currentView}-view`;

    assignmentsGrid.innerHTML = filteredAssignments.map(assignment => 
      assignments.createAssignmentCard(assignment)
    ).join('');

    assignments.updatePagination(filteredAssignments.length);
  },

  createAssignmentCard: (assignment) => {
    const dueDateStatus = utils.getDueDateStatus(assignment.dueDate);
    const dueDateText = assignments.getDueDateText(assignment.dueDate, dueDateStatus);
    const isCompleted = assignment.status === 'completed';
    
    return `
      <div class="assignment-card" data-status="${dueDateStatus}" data-assignment-id="${assignment.id}">
        <div class="card-header">
          <input type="checkbox" class="assignment-checkbox" ${assignments.selectedAssignments.has(assignment.id) ? 'checked' : ''}>
          <div class="platform-badge ${assignment.platform}">${assignments.getPlatformName(assignment.platform)}</div>
          <div class="priority-badge ${assignment.priority}">${assignment.priority}</div>
          ${isCompleted ? '<div class="completed-badge">✓</div>' : ''}
        </div>
        <div class="card-body">
          <h3>${assignment.title}</h3>
          <p class="description">${assignment.description}</p>
          <div class="assignment-meta">
            <span class="subject">${assignment.subject}</span>
            <span class="course">${assignment.courseCode || 'N/A'}</span>
          </div>
        </div>
        <div class="card-footer">
          <div class="due-date ${dueDateStatus}">${dueDateText}</div>
          <div class="progress-section">
            <div class="progress-bar">
              <div class="progress" style="width: ${assignment.progress}%"></div>
            </div>
            <span class="progress-text">${assignment.progress}%</span>
          </div>
          <div class="card-actions">
            <button class="action-btn" data-action="edit" title="Edit">✏️</button>
            <button class="action-btn" data-action="attachments" title="Attachments">📎</button>
            <button class="action-btn" data-action="more" title="More">⋯</button>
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
      day: 'numeric',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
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

  getFilteredAssignments: () => {
    let filtered = [...window.AssignmentTracker.assignments];

    // Apply platform filter
    if (assignments.currentFilters.platform) {
      filtered = filtered.filter(a => a.platform === assignments.currentFilters.platform);
    }

    // Apply status filter
    if (assignments.currentFilters.status) {
      if (assignments.currentFilters.status === 'overdue') {
        filtered = filtered.filter(a => utils.getDueDateStatus(a.dueDate) === 'overdue');
      } else if (assignments.currentFilters.status === 'due-today') {
        filtered = filtered.filter(a => utils.getDueDateStatus(a.dueDate) === 'due-today');
      } else {
        filtered = filtered.filter(a => a.status === assignments.currentFilters.status);
      }
    }

    // Apply priority filter
    if (assignments.currentFilters.priority) {
      filtered = filtered.filter(a => a.priority === assignments.currentFilters.priority);
    }

    // Apply sorting
    filtered.sort((a, b) => {
      switch (assignments.currentFilters.sort) {
        case 'due-date':
          return new Date(a.dueDate || '9999-12-31') - new Date(b.dueDate || '9999-12-31');
        case 'priority':
          const priorityOrder = { high: 3, medium: 2, low: 1 };
          return priorityOrder[b.priority] - priorityOrder[a.priority];
        case 'title':
          return a.title.localeCompare(b.title);
        case 'created':
          return new Date(b.createdAt) - new Date(a.createdAt);
        default:
          return 0;
      }
    });

    return filtered;
  },

  applyFilters: () => {
    // Update current filters
    const platformFilter = document.getElementById('platformFilter');
    const statusFilter = document.getElementById('statusFilter');
    const priorityFilter = document.getElementById('priorityFilter');
    const sortFilter = document.getElementById('sortFilter');

    assignments.currentFilters = {
      platform: platformFilter?.value || '',
      status: statusFilter?.value || '',
      priority: priorityFilter?.value || '',
      sort: sortFilter?.value || 'due-date'
    };

    // Re-render assignments
    assignments.renderAssignments();
  },

  searchAssignments: (query) => {
    if (!query.trim()) {
      assignments.renderAssignments();
      return;
    }

    const assignmentsGrid = document.getElementById('assignmentsGrid');
    if (!assignmentsGrid) return;

    const searchResults = window.AssignmentTracker.assignments.filter(assignment =>
      assignment.title.toLowerCase().includes(query.toLowerCase()) ||
      assignment.description.toLowerCase().includes(query.toLowerCase()) ||
      assignment.subject.toLowerCase().includes(query.toLowerCase())
    );

    if (searchResults.length === 0) {
      assignmentsGrid.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🔍</div>
          <h3>No results found</h3>
          <p>Try adjusting your search terms</p>
        </div>
      `;
      return;
    }

    assignmentsGrid.innerHTML = searchResults.map(assignment => 
      assignments.createAssignmentCard(assignment)
    ).join('');
  },

  setView: (view) => {
    assignments.currentView = view;
    
    // Update button states
    const viewBtns = document.querySelectorAll('.view-btn');
    viewBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });

    // Re-render with new view
    assignments.renderAssignments();
  },

  updateBulkActions: () => {
    const selectedCount = assignments.selectedAssignments.size;
    const bulkActionsBar = document.querySelector('.bulk-actions-bar');
    
    if (selectedCount > 0) {
      if (!bulkActionsBar) {
        assignments.createBulkActionsBar();
      } else {
        bulkActionsBar.classList.add('active');
        bulkActionsBar.querySelector('.bulk-actions-info').textContent = 
          `${selectedCount} assignment${selectedCount > 1 ? 's' : ''} selected`;
      }
    } else if (bulkActionsBar) {
      bulkActionsBar.classList.remove('active');
    }
  },

  createBulkActionsBar: () => {
    const container = document.querySelector('.assignments-container');
    if (!container) return;

    const bulkActionsBar = document.createElement('div');
    bulkActionsBar.className = 'bulk-actions-bar active';
    bulkActionsBar.innerHTML = `
      <div class="bulk-actions-info">${assignments.selectedAssignments.size} assignment${assignments.selectedAssignments.size > 1 ? 's' : ''} selected</div>
      <div class="bulk-actions-buttons">
        <button class="btn btn-outline" data-bulk-action="mark-complete">Mark Complete</button>
        <button class="btn btn-outline" data-bulk-action="delete">Delete</button>
        <button class="btn btn-text" data-bulk-action="clear">Clear Selection</button>
      </div>
    `;

    container.insertBefore(bulkActionsBar, container.firstChild);

    // Bind bulk action events
    bulkActionsBar.addEventListener('click', (e) => {
      const action = e.target.dataset.bulkAction;
      if (action) {
        assignments.handleBulkAction(action);
      }
    });
  },

  handleAction: (action, assignmentId) => {
    switch (action) {
      case 'edit':
        window.location.href = `add-assignment.html?edit=${assignmentId}`;
        break;
      case 'attachments':
        // Open attachments modal or page
        utils.showNotification('Attachments feature coming soon', 'info');
        break;
      case 'more':
        // Show context menu
        assignments.showContextMenu(assignmentId);
        break;
    }
  },

  handleBulkAction: (action) => {
    const selectedIds = Array.from(assignments.selectedAssignments);
    
    switch (action) {
      case 'mark-complete':
        assignments.markAssignmentsComplete(selectedIds);
        break;
      case 'delete':
        assignments.deleteAssignments(selectedIds);
        break;
      case 'clear':
        assignments.clearSelection();
        break;
    }
  },

  markAssignmentsComplete: (assignmentIds) => {
    const assignments_data = utils.storage.get('assignments', []);
    
    assignmentIds.forEach(id => {
      const assignment = assignments_data.find(a => a.id === id);
      if (assignment) {
        assignment.status = 'completed';
        assignment.progress = 100;
        assignment.updatedAt = new Date().toISOString();
      }
    });

    utils.storage.set('assignments', assignments_data);
    window.AssignmentTracker.assignments = assignments_data;
    
    utils.showNotification(`${assignmentIds.length} assignment${assignmentIds.length > 1 ? 's' : ''} marked as complete`, 'success');
    
    assignments.clearSelection();
    assignments.renderAssignments();
  },

  deleteAssignments: (assignmentIds) => {
    if (!confirm(`Are you sure you want to delete ${assignmentIds.length} assignment${assignmentIds.length > 1 ? 's' : ''}?`)) {
      return;
    }

    const assignments_data = utils.storage.get('assignments', []);
    const filtered = assignments_data.filter(a => !assignmentIds.includes(a.id));
    
    utils.storage.set('assignments', filtered);
    window.AssignmentTracker.assignments = filtered;
    
    utils.showNotification(`${assignmentIds.length} assignment${assignmentIds.length > 1 ? 's' : ''} deleted`, 'success');
    
    assignments.clearSelection();
    assignments.renderAssignments();
  },

  clearSelection: () => {
    assignments.selectedAssignments.clear();
    
    // Uncheck all checkboxes
    const checkboxes = document.querySelectorAll('.assignment-checkbox');
    checkboxes.forEach(cb => cb.checked = false);
    
    assignments.updateBulkActions();
  },

  showContextMenu: (assignmentId) => {
    // Simple context menu implementation
    const actions = [
      { label: 'View Details', action: () => window.location.href = `assignment-details.html?id=${assignmentId}` },
      { label: 'Edit', action: () => window.location.href = `add-assignment.html?edit=${assignmentId}` },
      { label: 'Mark Complete', action: () => assignments.markAssignmentsComplete([assignmentId]) },
      { label: 'Delete', action: () => assignments.deleteAssignments([assignmentId]) }
    ];

    // For now, just show a simple alert with options
    const choice = prompt('Choose action:\n1. View Details\n2. Edit\n3. Mark Complete\n4. Delete\n\nEnter number:');
    
    if (choice && actions[parseInt(choice) - 1]) {
      actions[parseInt(choice) - 1].action();
    }
  },

  updatePagination: (totalCount) => {
    const paginationInfo = document.querySelector('.pagination-info');
    if (paginationInfo) {
      paginationInfo.innerHTML = `
        <span>Page 1 of 1</span>
        <span class="separator">•</span>
        <span>${totalCount} assignment${totalCount !== 1 ? 's' : ''}</span>
      `;
    }
  }
};

// Initialize assignments page when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  if (window.location.pathname.includes('assignments.html')) {
    assignments.init();
  }
});

// Export assignments for global use
window.assignments = assignments;