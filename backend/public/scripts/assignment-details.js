// Assignment Details JavaScript

const assignmentDetails = {
  assignmentId: null,
  assignment: null,
  timer: {
    isRunning: false,
    startTime: null,
    elapsedTime: 0,
    interval: null
  },

  init: () => {
    assignmentDetails.getAssignmentId();
    assignmentDetails.loadAssignment();
    assignmentDetails.bindEvents();
  },

  getAssignmentId: () => {
    const urlParams = new URLSearchParams(window.location.search);
    assignmentDetails.assignmentId = urlParams.get('id');
    
    if (!assignmentDetails.assignmentId) {
      utils.showNotification('Assignment not found', 'error');
      window.location.href = 'assignments.html';
    }
  },

  loadAssignment: () => {
    const assignments = utils.storage.get('assignments', []);
    assignmentDetails.assignment = assignments.find(a => a.id === assignmentDetails.assignmentId);
    
    if (!assignmentDetails.assignment) {
      utils.showNotification('Assignment not found', 'error');
      window.location.href = 'assignments.html';
      return;
    }

    assignmentDetails.renderAssignment();
  },

  bindEvents: () => {
    // Edit assignment button
    const editBtn = document.getElementById('editAssignment');
    if (editBtn) {
      editBtn.addEventListener('click', () => {
        window.location.href = `add-assignment.html?edit=${assignmentDetails.assignmentId}`;
      });
    }

    // Mark complete button
    const markCompleteBtn = document.getElementById('markCompleteBtn');
    if (markCompleteBtn) {
      markCompleteBtn.addEventListener('click', assignmentDetails.markComplete);
    }

    // Delete button
    const deleteBtn = document.getElementById('deleteBtn');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', assignmentDetails.deleteAssignment);
    }

    // Timer button
    const startTimerBtn = document.getElementById('startTimerBtn');
    if (startTimerBtn) {
      startTimerBtn.addEventListener('click', assignmentDetails.showTimerModal);
    }

    // Timer controls
    document.addEventListener('click', (e) => {
      if (e.target.id === 'timerStart') {
        assignmentDetails.startTimer();
      } else if (e.target.id === 'timerPause') {
        assignmentDetails.pauseTimer();
      } else if (e.target.id === 'timerStop') {
        assignmentDetails.stopTimer();
      }
    });

    // Checklist items
    document.addEventListener('change', (e) => {
      if (e.target.closest('.checklist-item')) {
        assignmentDetails.updateProgress();
      }
    });

    // Add note button
    const addNoteBtn = document.getElementById('addNoteBtn');
    if (addNoteBtn) {
      addNoteBtn.addEventListener('click', assignmentDetails.showAddNoteForm);
    }

    // Note actions
    document.addEventListener('click', (e) => {
      if (e.target.closest('.note-action')) {
        const action = e.target.textContent;
        const noteItem = e.target.closest('.note-item');
        
        if (action === '✏️') {
          assignmentDetails.editNote(noteItem);
        } else if (action === '🗑️') {
          assignmentDetails.deleteNote(noteItem);
        }
      }
    });

    // Related assignment clicks
    document.addEventListener('click', (e) => {
      if (e.target.closest('.related-item')) {
        // For demo, just show notification
        utils.showNotification('Related assignment feature coming soon', 'info');
      }
    });
  },

  renderAssignment: () => {
    const assignment = assignmentDetails.assignment;
    
    // Update page title
    document.title = `${assignment.title} - Universal Assignment Tracker`;
    
    // Update breadcrumb
    const breadcrumbTitle = document.querySelector('.breadcrumb span:last-child');
    if (breadcrumbTitle) {
      breadcrumbTitle.textContent = assignment.title;
    }

    // Update assignment header
    assignmentDetails.renderHeader();
    assignmentDetails.renderDescription();
    assignmentDetails.renderProgress();
    assignmentDetails.renderAttachments();
    assignmentDetails.renderNotes();
    assignmentDetails.renderSidebar();
  },

  renderHeader: () => {
    const assignment = assignmentDetails.assignment;
    
    // Title
    const titleElement = document.querySelector('.assignment-title-section h1');
    if (titleElement) {
      titleElement.textContent = assignment.title;
    }

    // Badges
    const badgesContainer = document.querySelector('.assignment-badges');
    if (badgesContainer) {
      const dueDateStatus = utils.getDueDateStatus(assignment.dueDate);
      badgesContainer.innerHTML = `
        <div class="platform-badge ${assignment.platform}">${assignmentDetails.getPlatformName(assignment.platform)}</div>
        <div class="priority-badge ${assignment.priority}">${assignment.priority} Priority</div>
        <div class="status-badge ${dueDateStatus}">${assignmentDetails.getStatusText(dueDateStatus)}</div>
      `;
    }

    // Meta information
    const metaItems = document.querySelectorAll('.assignment-meta .meta-item');
    if (metaItems.length >= 4) {
      metaItems[0].querySelector('.meta-value').textContent = assignment.subject;
      metaItems[1].querySelector('.meta-value').textContent = assignment.courseCode || 'N/A';
      
      const dueDateElement = metaItems[2].querySelector('.meta-value');
      if (assignment.dueDate) {
        const dueDate = new Date(assignment.dueDate);
        dueDateElement.textContent = dueDate.toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true
        });
        
        if (utils.getDueDateStatus(assignment.dueDate) === 'overdue') {
          dueDateElement.classList.add('overdue');
        }
      } else {
        dueDateElement.textContent = 'No due date';
      }
      
      metaItems[3].querySelector('.meta-value').textContent = assignment.estimatedTime ? `${assignment.estimatedTime} hours` : 'Not specified';
    }
  },

  renderDescription: () => {
    const assignment = assignmentDetails.assignment;
    const descriptionContainer = document.querySelector('.description-content');
    
    if (descriptionContainer) {
      if (assignment.description) {
        // Convert line breaks to paragraphs
        const paragraphs = assignment.description.split('\n').filter(p => p.trim());
        descriptionContainer.innerHTML = paragraphs.map(p => `<p>${p}</p>`).join('');
      } else {
        descriptionContainer.innerHTML = '<p>No description provided.</p>';
      }
    }
  },

  renderProgress: () => {
    const assignment = assignmentDetails.assignment;
    
    // Update progress bar
    const progressBar = document.querySelector('.progress-bar .progress');
    const progressPercentage = document.querySelector('.progress-percentage');
    
    if (progressBar) {
      progressBar.style.width = `${assignment.progress}%`;
    }
    
    if (progressPercentage) {
      progressPercentage.textContent = `${assignment.progress}%`;
    }

    // Update checklist (mock data for demo)
    assignmentDetails.renderChecklist();
  },

  renderChecklist: () => {
    // Mock checklist based on progress
    const checklistContainer = document.querySelector('.progress-checklist');
    if (!checklistContainer) return;

    const checklistItems = [
      { text: 'Research pendulum theory', completed: true },
      { text: 'Analyze experimental data', completed: true },
      { text: 'Create graphs and charts', completed: true },
      { text: 'Write introduction and methodology', completed: assignmentDetails.assignment.progress >= 70 },
      { text: 'Complete analysis section', completed: assignmentDetails.assignment.progress >= 85 },
      { text: 'Final review and formatting', completed: assignmentDetails.assignment.progress >= 100 }
    ];

    checklistContainer.innerHTML = checklistItems.map((item, index) => `
      <div class="checklist-item ${item.completed ? 'completed' : ''}">
        <input type="checkbox" ${item.completed ? 'checked' : ''} data-index="${index}">
        <span class="checkmark"></span>
        <span class="item-text">${item.text}</span>
      </div>
    `).join('');
  },

  renderAttachments: () => {
    const assignment = assignmentDetails.assignment;
    const attachmentsGrid = document.querySelector('.attachments-grid');
    
    if (!attachmentsGrid) return;

    // Mock attachments for demo
    const mockAttachments = [
      { name: 'Lab_Instructions.pdf', size: '2.3 MB', type: 'pdf' },
      { name: 'Experimental_Data.xlsx', size: '156 KB', type: 'excel' },
      { name: 'Reference Material', size: 'External Link', type: 'link' }
    ];

    attachmentsGrid.innerHTML = mockAttachments.map(attachment => `
      <div class="attachment-item">
        <div class="attachment-icon">${assignmentDetails.getAttachmentIcon(attachment.type)}</div>
        <div class="attachment-info">
          <div class="attachment-name">${attachment.name}</div>
          <div class="attachment-size">${attachment.size}</div>
        </div>
        <button class="btn btn-outline btn-sm">${attachment.type === 'link' ? 'Open' : 'Download'}</button>
      </div>
    `).join('');
  },

  renderNotes: () => {
    const assignment = assignmentDetails.assignment;
    const notesContainer = document.querySelector('.notes-list');
    
    if (!notesContainer) return;

    // Mock notes for demo
    const mockNotes = [
      {
        id: '1',
        content: 'Remember to include error analysis section. Professor mentioned this is worth 20% of the grade.',
        timestamp: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
      },
      {
        id: '2',
        content: 'Found good reference paper on pendulum physics. Added to bibliography.',
        timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString()
      }
    ];

    notesContainer.innerHTML = mockNotes.map(note => `
      <div class="note-item" data-note-id="${note.id}">
        <div class="note-timestamp">${new Date(note.timestamp).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true
        })}</div>
        <div class="note-content">${note.content}</div>
        <div class="note-actions">
          <button class="note-action">✏️</button>
          <button class="note-action">🗑️</button>
        </div>
      </div>
    `).join('');
  },

  renderSidebar: () => {
    const assignment = assignmentDetails.assignment;
    
    // Time tracking stats (mock data)
    const timeStats = document.querySelectorAll('.time-stat .time-value');
    if (timeStats.length >= 3) {
      timeStats[0].textContent = '4h 30m'; // Time spent
      timeStats[1].textContent = assignment.estimatedTime ? `${assignment.estimatedTime}h 00m` : '3h 00m'; // Estimated
      timeStats[2].textContent = '1h 30m'; // Remaining
    }

    // Assignment info
    const infoItems = document.querySelectorAll('.info-item .info-value');
    if (infoItems.length >= 4) {
      infoItems[0].textContent = new Date(assignment.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      infoItems[1].textContent = new Date(assignment.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      infoItems[2].textContent = assignmentDetails.getPlatformName(assignment.platform);
      infoItems[3].textContent = `#ASG-${assignment.id.slice(-6).toUpperCase()}`;
    }
  },

  getPlatformName: (platform) => {
    const names = {
      teams: 'Microsoft Teams',
      classroom: 'Google Classroom',
      manual: 'Manual Entry',
      moodle: 'Moodle',
      canvas: 'Canvas'
    };
    return names[platform] || platform;
  },

  getStatusText: (status) => {
    const statusTexts = {
      overdue: 'Overdue',
      'due-today': 'Due Today',
      'due-soon': 'Due Soon',
      upcoming: 'Upcoming'
    };
    return statusTexts[status] || 'Unknown';
  },

  getAttachmentIcon: (type) => {
    const icons = {
      pdf: '📄',
      excel: '📊',
      word: '📝',
      image: '🖼️',
      link: '🔗'
    };
    return icons[type] || '📎';
  },

  updateProgress: () => {
    const checkboxes = document.querySelectorAll('.checklist-item input[type="checkbox"]');
    const checkedCount = Array.from(checkboxes).filter(cb => cb.checked).length;
    const totalCount = checkboxes.length;
    const newProgress = Math.round((checkedCount / totalCount) * 100);

    // Update assignment progress
    assignmentDetails.assignment.progress = newProgress;

    // Update UI
    const progressBar = document.querySelector('.progress-bar .progress');
    const progressPercentage = document.querySelector('.progress-percentage');
    
    if (progressBar) {
      progressBar.style.width = `${newProgress}%`;
    }
    
    if (progressPercentage) {
      progressPercentage.textContent = `${newProgress}%`;
    }

    // Save to storage
    assignmentDetails.saveAssignment();

    // Update checklist item states
    checkboxes.forEach((checkbox, index) => {
      const checklistItem = checkbox.closest('.checklist-item');
      if (checkbox.checked) {
        checklistItem.classList.add('completed');
      } else {
        checklistItem.classList.remove('completed');
      }
    });
  },

  markComplete: async () => {
    const markCompleteBtn = document.getElementById('markCompleteBtn');
    const originalText = markCompleteBtn.textContent;
    
    markCompleteBtn.disabled = true;
    markCompleteBtn.textContent = 'Marking Complete...';

    try {
      // Update assignment
      assignmentDetails.assignment.status = 'completed';
      assignmentDetails.assignment.progress = 100;
      assignmentDetails.assignment.completedAt = new Date().toISOString();
      assignmentDetails.assignment.updatedAt = new Date().toISOString();

      // Save to storage
      assignmentDetails.saveAssignment();

      // Update UI
      assignmentDetails.renderProgress();
      
      // Update button
      markCompleteBtn.textContent = 'Completed ✓';
      markCompleteBtn.classList.remove('btn-success');
      markCompleteBtn.classList.add('btn-outline');

      utils.showNotification('Assignment marked as complete!', 'success');

    } catch (error) {
      utils.showNotification('Failed to mark assignment as complete', 'error');
      markCompleteBtn.disabled = false;
      markCompleteBtn.textContent = originalText;
    }
  },

  deleteAssignment: () => {
    if (!confirm('Are you sure you want to delete this assignment? This action cannot be undone.')) {
      return;
    }

    try {
      const assignments = utils.storage.get('assignments', []);
      const filteredAssignments = assignments.filter(a => a.id !== assignmentDetails.assignmentId);
      
      utils.storage.set('assignments', filteredAssignments);
      
      utils.showNotification('Assignment deleted successfully', 'success');
      
      setTimeout(() => {
        window.location.href = 'assignments.html';
      }, 1500);

    } catch (error) {
      utils.showNotification('Failed to delete assignment', 'error');
    }
  },

  saveAssignment: () => {
    const assignments = utils.storage.get('assignments', []);
    const index = assignments.findIndex(a => a.id === assignmentDetails.assignmentId);
    
    if (index !== -1) {
      assignments[index] = assignmentDetails.assignment;
      utils.storage.set('assignments', assignments);
    }
  },

  showTimerModal: () => {
    modal.open('timerModal');
    assignmentDetails.updateTimerDisplay();
  },

  startTimer: () => {
    if (!assignmentDetails.timer.isRunning) {
      assignmentDetails.timer.isRunning = true;
      assignmentDetails.timer.startTime = Date.now() - assignmentDetails.timer.elapsedTime;
      
      assignmentDetails.timer.interval = setInterval(() => {
        assignmentDetails.timer.elapsedTime = Date.now() - assignmentDetails.timer.startTime;
        assignmentDetails.updateTimerDisplay();
      }, 1000);

      // Update button states
      document.getElementById('timerStart').disabled = true;
      document.getElementById('timerPause').disabled = false;
      document.getElementById('timerStop').disabled = false;
    }
  },

  pauseTimer: () => {
    if (assignmentDetails.timer.isRunning) {
      assignmentDetails.timer.isRunning = false;
      clearInterval(assignmentDetails.timer.interval);

      // Update button states
      document.getElementById('timerStart').disabled = false;
      document.getElementById('timerPause').disabled = true;
    }
  },

  stopTimer: () => {
    assignmentDetails.timer.isRunning = false;
    clearInterval(assignmentDetails.timer.interval);
    
    // Save time to assignment (mock implementation)
    const timeSpent = Math.floor(assignmentDetails.timer.elapsedTime / 1000 / 60); // minutes
    utils.showNotification(`Time logged: ${timeSpent} minutes`, 'success');
    
    // Reset timer
    assignmentDetails.timer.elapsedTime = 0;
    assignmentDetails.updateTimerDisplay();

    // Update button states
    document.getElementById('timerStart').disabled = false;
    document.getElementById('timerPause').disabled = true;
    document.getElementById('timerStop').disabled = true;

    // Close modal
    modal.close('timerModal');
  },

  updateTimerDisplay: () => {
    const timerDisplay = document.querySelector('.timer-time');
    if (timerDisplay) {
      const totalSeconds = Math.floor(assignmentDetails.timer.elapsedTime / 1000);
      const hours = Math.floor(totalSeconds / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;

      timerDisplay.textContent = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
  },

  showAddNoteForm: () => {
    const addNoteForm = document.querySelector('.add-note-form');
    if (addNoteForm) {
      addNoteForm.style.display = 'block';
      addNoteForm.querySelector('textarea').focus();
    }
  },

  editNote: (noteItem) => {
    const noteContent = noteItem.querySelector('.note-content');
    const currentText = noteContent.textContent;
    
    // Replace content with textarea
    noteContent.innerHTML = `
      <textarea rows="3" style="width: 100%; border: 1px solid var(--color-gray-300); border-radius: var(--border-radius); padding: var(--spacing-2);">${currentText}</textarea>
      <div style="margin-top: var(--spacing-2);">
        <button class="btn btn-sm btn-primary save-note">Save</button>
        <button class="btn btn-sm btn-outline cancel-edit">Cancel</button>
      </div>
    `;

    // Bind save/cancel events
    noteContent.querySelector('.save-note').addEventListener('click', () => {
      const newText = noteContent.querySelector('textarea').value;
      noteContent.innerHTML = newText;
      utils.showNotification('Note updated', 'success');
    });

    noteContent.querySelector('.cancel-edit').addEventListener('click', () => {
      noteContent.innerHTML = currentText;
    });
  },

  deleteNote: (noteItem) => {
    if (confirm('Are you sure you want to delete this note?')) {
      noteItem.remove();
      utils.showNotification('Note deleted', 'success');
    }
  }
};

// Initialize assignment details when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  if (window.location.pathname.includes('assignment-details.html')) {
    assignmentDetails.init();
  }
});

// Export assignmentDetails for global use
window.assignmentDetails = assignmentDetails;