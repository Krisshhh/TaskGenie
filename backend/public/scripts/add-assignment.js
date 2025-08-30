// Add Assignment JavaScript

const addAssignment = {
  isEditMode: false,
  editingId: null,
  uploadedFiles: [],

  init: () => {
    addAssignment.checkEditMode();
    addAssignment.bindEvents();
    addAssignment.setupFileUpload();
    addAssignment.setDefaultValues();
  },

  checkEditMode: () => {
    const urlParams = new URLSearchParams(window.location.search);
    const editId = urlParams.get('edit');
    
    if (editId) {
      addAssignment.isEditMode = true;
      addAssignment.editingId = editId;
      addAssignment.loadAssignmentForEdit(editId);
      
      // Update page title and header
      document.title = 'Edit Assignment - Universal Assignment Tracker';
      const headerTitle = document.querySelector('.form-header h1');
      if (headerTitle) {
        headerTitle.textContent = 'Edit Assignment';
      }
      
      const headerSubtitle = document.querySelector('.form-header p');
      if (headerSubtitle) {
        headerSubtitle.textContent = 'Update your assignment details';
      }
    }
  },

  loadAssignmentForEdit: (assignmentId) => {
    const assignments = utils.storage.get('assignments', []);
    const assignment = assignments.find(a => a.id === assignmentId);
    
    if (!assignment) {
      utils.showNotification('Assignment not found', 'error');
      window.location.href = 'assignments.html';
      return;
    }

    // Populate form fields
    addAssignment.populateForm(assignment);
  },

  populateForm: (assignment) => {
    // Basic information
    const titleField = document.getElementById('title');
    const descriptionField = document.getElementById('description');
    const subjectField = document.getElementById('subject');
    const courseCodeField = document.getElementById('courseCode');

    if (titleField) titleField.value = assignment.title || '';
    if (descriptionField) descriptionField.value = assignment.description || '';
    if (subjectField) subjectField.value = assignment.subject || '';
    if (courseCodeField) courseCodeField.value = assignment.courseCode || '';

    // Due date and time
    if (assignment.dueDate) {
      const dueDate = new Date(assignment.dueDate);
      const dueDateField = document.getElementById('dueDate');
      const dueTimeField = document.getElementById('dueTime');
      
      if (dueDateField) {
        dueDateField.value = dueDate.toISOString().split('T')[0];
      }
      
      if (dueTimeField) {
        dueTimeField.value = dueDate.toTimeString().slice(0, 5);
      }
    }

    // Priority
    const priorityRadios = document.querySelectorAll('input[name="priority"]');
    priorityRadios.forEach(radio => {
      radio.checked = radio.value === assignment.priority;
    });

    // Platform
    const platformRadios = document.querySelectorAll('input[name="platform"]');
    platformRadios.forEach(radio => {
      radio.checked = radio.value === assignment.platform;
    });

    // Estimated time
    const estimatedTimeField = document.getElementById('estimatedTime');
    if (estimatedTimeField) {
      estimatedTimeField.value = assignment.estimatedTime || '';
    }

    // Assignment URL
    const urlField = document.getElementById('assignmentUrl');
    if (urlField) {
      urlField.value = assignment.url || '';
    }

    // Notes
    const notesField = document.getElementById('notes');
    if (notesField) {
      notesField.value = assignment.notes || '';
    }
  },

  bindEvents: () => {
    // Form submission
    const form = document.getElementById('assignmentForm');
    if (form) {
      form.addEventListener('submit', addAssignment.handleSubmit);
    }

    // Save draft button
    const saveDraftBtn = document.getElementById('saveDraft');
    if (saveDraftBtn) {
      saveDraftBtn.addEventListener('click', addAssignment.saveDraft);
    }

    // Save assignment button (header)
    const saveAssignmentBtn = document.getElementById('saveAssignment');
    if (saveAssignmentBtn) {
      saveAssignmentBtn.addEventListener('click', addAssignment.handleSubmit);
    }

    // Priority selection
    const priorityOptions = document.querySelectorAll('.priority-option');
    priorityOptions.forEach(option => {
      option.addEventListener('click', () => {
        const radio = option.querySelector('input[type="radio"]');
        if (radio) {
          radio.checked = true;
          addAssignment.updatePrioritySelection();
        }
      });
    });

    // Platform selection
    const platformOptions = document.querySelectorAll('.platform-option');
    platformOptions.forEach(option => {
      option.addEventListener('click', () => {
        const radio = option.querySelector('input[type="radio"]');
        if (radio) {
          radio.checked = true;
          addAssignment.updatePlatformSelection();
        }
      });
    });

    // File upload browse button
    const uploadBtn = document.querySelector('.upload-btn');
    if (uploadBtn) {
      uploadBtn.addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('fileInput').click();
      });
    }

    // Real-time validation
    const requiredFields = document.querySelectorAll('input[required], textarea[required]');
    requiredFields.forEach(field => {
      field.addEventListener('blur', () => {
        addAssignment.validateField(field);
      });
    });
  },

  setupFileUpload: () => {
    const fileInput = document.getElementById('fileInput');
    const uploadArea = document.getElementById('fileUploadArea');

    if (fileInput) {
      fileInput.addEventListener('change', addAssignment.handleFileSelect);
    }

    if (uploadArea) {
      // Drag and drop events
      uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('dragover');
      });

      uploadArea.addEventListener('dragleave', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
      });

      uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
        
        const files = Array.from(e.dataTransfer.files);
        addAssignment.processFiles(files);
      });

      // Click to upload
      uploadArea.addEventListener('click', () => {
        fileInput.click();
      });
    }
  },

  handleFileSelect: (e) => {
    const files = Array.from(e.target.files);
    addAssignment.processFiles(files);
  },

  processFiles: (files) => {
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg',
      'image/png',
      'image/gif'
    ];

    const maxSize = 10 * 1024 * 1024; // 10MB

    files.forEach(file => {
      if (!allowedTypes.includes(file.type)) {
        utils.showNotification(`File type not supported: ${file.name}`, 'error');
        return;
      }

      if (file.size > maxSize) {
        utils.showNotification(`File too large: ${file.name}`, 'error');
        return;
      }

      addAssignment.addFile(file);
    });
  },

  addFile: (file) => {
    const fileId = utils.generateId();
    const fileData = {
      id: fileId,
      name: file.name,
      size: file.size,
      type: file.type,
      file: file
    };

    addAssignment.uploadedFiles.push(fileData);
    addAssignment.renderUploadedFiles();
  },

  renderUploadedFiles: () => {
    const uploadedFilesContainer = document.getElementById('uploadedFiles');
    const fileList = uploadedFilesContainer?.querySelector('.file-list');

    if (!uploadedFilesContainer || !fileList) return;

    if (addAssignment.uploadedFiles.length === 0) {
      uploadedFilesContainer.style.display = 'none';
      return;
    }

    uploadedFilesContainer.style.display = 'block';
    
    fileList.innerHTML = addAssignment.uploadedFiles.map(file => `
      <div class="file-item" data-file-id="${file.id}">
        <div class="file-icon">${addAssignment.getFileIcon(file.type)}</div>
        <div class="file-info">
          <div class="file-name">${file.name}</div>
          <div class="file-size">${addAssignment.formatFileSize(file.size)}</div>
        </div>
        <button type="button" class="file-remove" onclick="addAssignment.removeFile('${file.id}')">×</button>
      </div>
    `).join('');
  },

  removeFile: (fileId) => {
    addAssignment.uploadedFiles = addAssignment.uploadedFiles.filter(f => f.id !== fileId);
    addAssignment.renderUploadedFiles();
  },

  getFileIcon: (fileType) => {
    if (fileType.includes('pdf')) return '📄';
    if (fileType.includes('word')) return '📝';
    if (fileType.includes('image')) return '🖼️';
    return '📎';
  },

  formatFileSize: (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  },

  setDefaultValues: () => {
    // Set default due date to tomorrow
    const dueDateField = document.getElementById('dueDate');
    if (dueDateField && !dueDateField.value) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      dueDateField.value = tomorrow.toISOString().split('T')[0];
    }

    // Set default due time
    const dueTimeField = document.getElementById('dueTime');
    if (dueTimeField && !dueTimeField.value) {
      dueTimeField.value = '23:59';
    }
  },

  updatePrioritySelection: () => {
    const priorityOptions = document.querySelectorAll('.priority-option');
    priorityOptions.forEach(option => {
      const radio = option.querySelector('input[type="radio"]');
      const badge = option.querySelector('.priority-badge');
      
      if (radio.checked) {
        badge.style.transform = 'scale(1.05)';
        badge.style.boxShadow = '0 0 0 2px var(--color-primary)';
      } else {
        badge.style.transform = 'scale(1)';
        badge.style.boxShadow = 'none';
      }
    });
  },

  updatePlatformSelection: () => {
    const platformOptions = document.querySelectorAll('.platform-option');
    platformOptions.forEach(option => {
      const radio = option.querySelector('input[type="radio"]');
      const card = option.querySelector('.platform-card');
      
      if (radio.checked) {
        card.style.transform = 'translateY(-2px)';
        card.style.boxShadow = '0 4px 12px rgba(37, 99, 235, 0.15)';
      } else {
        card.style.transform = 'translateY(0)';
        card.style.boxShadow = 'none';
      }
    });
  },

  validateField: (field) => {
    const value = field.value.trim();
    const fieldName = field.name || field.id;
    let isValid = true;
    let errorMessage = '';

    // Required field validation
    if (field.hasAttribute('required') && !value) {
      isValid = false;
      errorMessage = 'This field is required';
    }

    // Email validation
    if (field.type === 'email' && value && !utils.validation?.rules?.email(value)) {
      isValid = false;
      errorMessage = 'Please enter a valid email address';
    }

    // URL validation
    if (field.type === 'url' && value && !addAssignment.isValidUrl(value)) {
      isValid = false;
      errorMessage = 'Please enter a valid URL';
    }

    // Date validation (not in the past)
    if (field.type === 'date' && value) {
      const selectedDate = new Date(value);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      if (selectedDate < today) {
        isValid = false;
        errorMessage = 'Due date cannot be in the past';
      }
    }

    addAssignment.displayFieldValidation(field, isValid, errorMessage);
    return isValid;
  },

  isValidUrl: (string) => {
    try {
      new URL(string);
      return true;
    } catch (_) {
      return false;
    }
  },

  displayFieldValidation: (field, isValid, errorMessage) => {
    const formGroup = field.closest('.form-group');
    if (!formGroup) return;

    // Remove existing validation
    const existingError = formGroup.querySelector('.field-error');
    if (existingError) {
      existingError.remove();
    }
    
    formGroup.classList.remove('error', 'success');

    if (!isValid) {
      formGroup.classList.add('error');
      
      const errorElement = document.createElement('div');
      errorElement.className = 'field-error';
      errorElement.textContent = errorMessage;
      formGroup.appendChild(errorElement);
    } else if (field.value.trim()) {
      formGroup.classList.add('success');
    }
  },

  validateForm: () => {
    const requiredFields = document.querySelectorAll('input[required], textarea[required]');
    let isValid = true;

    requiredFields.forEach(field => {
      if (!addAssignment.validateField(field)) {
        isValid = false;
      }
    });

    // Additional validations
    const dueDate = document.getElementById('dueDate').value;
    const dueTime = document.getElementById('dueTime').value;
    
    if (dueDate && dueTime) {
      const dueDatetime = new Date(`${dueDate}T${dueTime}`);
      const now = new Date();
      
      if (dueDatetime <= now) {
        utils.showNotification('Due date and time must be in the future', 'error');
        isValid = false;
      }
    }

    return isValid;
  },

  collectFormData: () => {
    const formData = new FormData(document.getElementById('assignmentForm'));
    
    const assignmentData = {
      id: addAssignment.isEditMode ? addAssignment.editingId : utils.generateId(),
      title: formData.get('title'),
      description: formData.get('description'),
      subject: formData.get('subject'),
      courseCode: formData.get('courseCode'),
      priority: formData.get('priority'),
      platform: formData.get('platform'),
      estimatedTime: parseFloat(formData.get('estimatedTime')) || null,
      url: formData.get('assignmentUrl'),
      notes: formData.get('notes'),
      status: 'not-started',
      progress: 0,
      attachments: addAssignment.uploadedFiles.map(f => ({
        id: f.id,
        name: f.name,
        size: f.size,
        type: f.type
      }))
    };

    // Combine date and time
    const dueDate = formData.get('dueDate');
    const dueTime = formData.get('dueTime');
    
    if (dueDate) {
      const dueDatetime = dueTime 
        ? new Date(`${dueDate}T${dueTime}`)
        : new Date(`${dueDate}T23:59`);
      
      assignmentData.dueDate = dueDatetime.toISOString();
    }

    // Set timestamps
    if (addAssignment.isEditMode) {
      assignmentData.updatedAt = new Date().toISOString();
    } else {
      assignmentData.createdAt = new Date().toISOString();
      assignmentData.updatedAt = new Date().toISOString();
    }

    return assignmentData;
  },

  handleSubmit: async (e) => {
    e.preventDefault();

    if (!addAssignment.validateForm()) {
      utils.showNotification('Please fix the errors before submitting', 'error');
      return;
    }

    const submitBtn = e.target.type === 'submit' ? e.target : document.querySelector('button[type="submit"]');
    const originalText = submitBtn.textContent;
    
    submitBtn.disabled = true;
    submitBtn.textContent = addAssignment.isEditMode ? 'Updating...' : 'Creating...';

    try {
      const assignmentData = addAssignment.collectFormData();
      
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Save to storage
      const assignments = utils.storage.get('assignments', []);
      
      if (addAssignment.isEditMode) {
        const index = assignments.findIndex(a => a.id === addAssignment.editingId);
        if (index !== -1) {
          assignments[index] = { ...assignments[index], ...assignmentData };
        }
      } else {
        assignments.push(assignmentData);
      }
      
      utils.storage.set('assignments', assignments);

      const action = addAssignment.isEditMode ? 'updated' : 'created';
      utils.showNotification(`Assignment ${action} successfully!`, 'success');

      // Redirect to assignments page
      setTimeout(() => {
        window.location.href = 'assignments.html';
      }, 1500);

    } catch (error) {
      const action = addAssignment.isEditMode ? 'update' : 'create';
      utils.showNotification(`Failed to ${action} assignment`, 'error');
      console.error('Assignment submission error:', error);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
  },

  saveDraft: async () => {
    const saveDraftBtn = document.getElementById('saveDraft');
    const originalText = saveDraftBtn.textContent;
    
    saveDraftBtn.disabled = true;
    saveDraftBtn.textContent = 'Saving...';

    try {
      const assignmentData = addAssignment.collectFormData();
      assignmentData.status = 'draft';
      
      // Save to drafts in storage
      const drafts = utils.storage.get('assignmentDrafts', []);
      
      if (addAssignment.isEditMode) {
        const index = drafts.findIndex(d => d.id === addAssignment.editingId);
        if (index !== -1) {
          drafts[index] = assignmentData;
        } else {
          drafts.push(assignmentData);
        }
      } else {
        drafts.push(assignmentData);
      }
      
      utils.storage.set('assignmentDrafts', drafts);
      
      utils.showNotification('Draft saved successfully', 'success');

    } catch (error) {
      utils.showNotification('Failed to save draft', 'error');
    } finally {
      saveDraftBtn.disabled = false;
      saveDraftBtn.textContent = originalText;
    }
  }
};

// Initialize add assignment when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  if (window.location.pathname.includes('add-assignment.html')) {
    addAssignment.init();
  }
});

// Export addAssignment for global use
window.addAssignment = addAssignment;