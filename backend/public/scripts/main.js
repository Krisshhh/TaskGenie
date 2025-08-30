// Main JavaScript File - Universal Assignment Tracker

// Global app state
window.AssignmentTracker = {
  currentUser: null,
  assignments: [],
  platforms: {
    teams: { connected: true, lastSync: new Date() },
    classroom: { connected: true, lastSync: new Date() },
    moodle: { connected: false, lastSync: null }
  },
  settings: {
    theme: 'light',
    notifications: true,
    syncFrequency: 30
  }
};

// Utility functions
const utils = {
  // Format date to readable string
  formatDate: (date) => {
    if (!date) return '';
    const now = new Date();
    const diff = now - new Date(date);
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days === -1) return 'Tomorrow';
    if (days > 0) return `${days} days ago`;
    return `In ${Math.abs(days)} days`;
  },

  // Format time to readable string
  formatTime: (date) => {
    if (!date) return '';
    return new Date(date).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  },

  // Get due date status
  getDueDateStatus: (dueDate) => {
    if (!dueDate) return 'no-date';
    
    const now = new Date();
    const due = new Date(dueDate);
    const diff = due - now;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    if (diff < 0) return 'overdue';
    if (days === 0) return 'due-today';
    if (days <= 7) return 'due-soon';
    return 'upcoming';
  },

  // Generate unique ID
  generateId: () => {
    return 'id-' + Math.random().toString(36).substr(2, 9);
  },

  // Debounce function
  debounce: (func, wait) => {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  },

  // Show notification
  showNotification: (message, type = 'info') => {
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
      <div class="notification-content">
        <span class="notification-icon">${type === 'success' ? '✓' : type === 'error' ? '✗' : 'ℹ'}</span>
        <span class="notification-message">${message}</span>
      </div>
      <button class="notification-close">&times;</button>
    `;
    
    document.body.appendChild(notification);
    
    // Auto remove after 5 seconds
    setTimeout(() => {
      if (notification.parentNode) {
        notification.remove();
      }
    }, 5000);
    
    // Remove on click
    notification.querySelector('.notification-close').addEventListener('click', () => {
      notification.remove();
    });
    
    // Animate in
    setTimeout(() => {
      notification.classList.add('show');
    }, 100);
  },

  // Local storage helpers
  storage: {
    get: (key, defaultValue = null) => {
      try {
        const item = localStorage.getItem(key);
        return item ? JSON.parse(item) : defaultValue;
      } catch (error) {
        console.error('Error reading from localStorage:', error);
        return defaultValue;
      }
    },
    
    set: (key, value) => {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (error) {
        console.error('Error writing to localStorage:', error);
      }
    },
    
    remove: (key) => {
      try {
        localStorage.removeItem(key);
      } catch (error) {
        console.error('Error removing from localStorage:', error);
      }
    }
  }
};

// Demo data generator
const demoData = {
  generateAssignments: () => {
    const subjects = ['Mathematics', 'Physics', 'Chemistry', 'History', 'Literature', 'Computer Science'];
    const platforms = ['teams', 'classroom', 'manual'];
    const priorities = ['low', 'medium', 'high'];
    const statuses = ['not-started', 'in-progress', 'completed', 'overdue'];
    
    const assignments = [];
    
    for (let i = 0; i < 20; i++) {
      const dueDate = new Date();
      dueDate.setDate(dueDate.getDate() + Math.floor(Math.random() * 30) - 10);
      
      assignments.push({
        id: utils.generateId(),
        title: `Assignment ${i + 1}`,
        description: `Description for assignment ${i + 1}. This is a sample assignment with various details.`,
        subject: subjects[Math.floor(Math.random() * subjects.length)],
        platform: platforms[Math.floor(Math.random() * platforms.length)],
        priority: priorities[Math.floor(Math.random() * priorities.length)],
        status: statuses[Math.floor(Math.random() * statuses.length)],
        dueDate: dueDate.toISOString(),
        progress: Math.floor(Math.random() * 101),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    }
    
    return assignments;
  }
};

// Initialize demo data if not exists
if (!utils.storage.get('assignments')) {
  utils.storage.set('assignments', demoData.generateAssignments());
}

// Load assignments from storage
window.AssignmentTracker.assignments = utils.storage.get('assignments', []);

// Navigation handling
const navigation = {
  init: () => {
    // Handle mobile menu toggle
    const menuToggle = document.querySelector('.menu-toggle');
    const sidebar = document.querySelector('.sidebar');
    
    if (menuToggle && sidebar) {
      menuToggle.addEventListener('click', () => {
        sidebar.classList.toggle('active');
      });
    }
    
    // Handle sidebar link clicks on mobile
    const navLinks = document.querySelectorAll('.nav-link');
    navLinks.forEach(link => {
      link.addEventListener('click', () => {
        if (window.innerWidth <= 1024 && sidebar) {
          sidebar.classList.remove('active');
        }
      });
    });
    
    // Close sidebar when clicking outside on mobile
    document.addEventListener('click', (e) => {
      if (window.innerWidth <= 1024 && sidebar && sidebar.classList.contains('active')) {
        if (!sidebar.contains(e.target) && !menuToggle?.contains(e.target)) {
          sidebar.classList.remove('active');
        }
      }
    });
  },
  
  // Update active navigation item
  setActive: (path) => {
    const navLinks = document.querySelectorAll('.nav-link, .mobile-nav-item');
    navLinks.forEach(link => {
      link.classList.remove('active');
      if (link.getAttribute('href') === path) {
        link.classList.add('active');
      }
    });
  }
};

// Search functionality
const search = {
  init: () => {
    const searchInput = document.querySelector('#searchInput');
    if (!searchInput) return;
    
    const debouncedSearch = utils.debounce((query) => {
      search.performSearch(query);
    }, 300);
    
    searchInput.addEventListener('input', (e) => {
      debouncedSearch(e.target.value);
    });
  },
  
  performSearch: (query) => {
    if (!query.trim()) {
      search.clearResults();
      return;
    }
    
    const assignments = window.AssignmentTracker.assignments;
    const results = assignments.filter(assignment => 
      assignment.title.toLowerCase().includes(query.toLowerCase()) ||
      assignment.description.toLowerCase().includes(query.toLowerCase()) ||
      assignment.subject.toLowerCase().includes(query.toLowerCase())
    );
    
    search.displayResults(results, query);
  },
  
  displayResults: (results, query) => {
    // This would be implemented based on the current page
    console.log(`Search results for "${query}":`, results);
  },
  
  clearResults: () => {
    // Clear search results
    console.log('Clearing search results');
  }
};

// Modal handling
const modal = {
  open: (modalId) => {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('active');
      document.body.style.overflow = 'hidden';
      
      // Focus trap
      const focusableElements = modal.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusableElements.length > 0) {
        focusableElements[0].focus();
      }
    }
  },
  
  close: (modalId) => {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('active');
      document.body.style.overflow = '';
    }
  },
  
  init: () => {
    // Handle modal close buttons
    document.addEventListener('click', (e) => {
      if (e.target.classList.contains('modal-close')) {
        const modal = e.target.closest('.modal');
        if (modal) {
          modal.classList.remove('active');
          document.body.style.overflow = '';
        }
      }
    });
    
    // Handle modal backdrop clicks
    document.addEventListener('click', (e) => {
      if (e.target.classList.contains('modal')) {
        e.target.classList.remove('active');
        document.body.style.overflow = '';
      }
    });
    
    // Handle escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const activeModal = document.querySelector('.modal.active');
        if (activeModal) {
          activeModal.classList.remove('active');
          document.body.style.overflow = '';
        }
      }
    });
  }
};

// Form validation
const validation = {
  rules: {
    required: (value) => value.trim() !== '',
    email: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    minLength: (value, length) => value.length >= length,
    maxLength: (value, length) => value.length <= length,
    url: (value) => {
      try {
        new URL(value);
        return true;
      } catch {
        return false;
      }
    }
  },
  
  validateField: (field, rules) => {
    const value = field.value;
    const errors = [];
    
    for (const rule of rules) {
      const [ruleName, ...params] = rule.split(':');
      if (!validation.rules[ruleName](value, ...params)) {
        errors.push(validation.getErrorMessage(ruleName, params));
      }
    }
    
    validation.displayFieldErrors(field, errors);
    return errors.length === 0;
  },
  
  getErrorMessage: (rule, params) => {
    const messages = {
      required: 'This field is required',
      email: 'Please enter a valid email address',
      minLength: `Minimum length is ${params[0]} characters`,
      maxLength: `Maximum length is ${params[0]} characters`,
      url: 'Please enter a valid URL'
    };
    return messages[rule] || 'Invalid value';
  },
  
  displayFieldErrors: (field, errors) => {
    const formGroup = field.closest('.form-group');
    if (!formGroup) return;
    
    // Remove existing error messages
    const existingError = formGroup.querySelector('.error-message');
    if (existingError) {
      existingError.remove();
    }
    
    // Remove error class
    formGroup.classList.remove('error');
    
    if (errors.length > 0) {
      // Add error class
      formGroup.classList.add('error');
      
      // Add error message
      const errorElement = document.createElement('span');
      errorElement.className = 'error-message';
      errorElement.textContent = errors[0];
      formGroup.appendChild(errorElement);
    }
  },
  
  validateForm: (form) => {
    const fields = form.querySelectorAll('[data-validate]');
    let isValid = true;
    
    fields.forEach(field => {
      const rules = field.getAttribute('data-validate').split('|');
      if (!validation.validateField(field, rules)) {
        isValid = false;
      }
    });
    
    return isValid;
  }
};

// Theme handling
const theme = {
  init: () => {
    const savedTheme = utils.storage.get('theme', 'light');
    theme.apply(savedTheme);
  },
  
  apply: (themeName) => {
    document.documentElement.setAttribute('data-theme', themeName);
    utils.storage.set('theme', themeName);
    window.AssignmentTracker.settings.theme = themeName;
  },
  
  toggle: () => {
    const current = window.AssignmentTracker.settings.theme;
    const newTheme = current === 'light' ? 'dark' : 'light';
    theme.apply(newTheme);
  }
};

// Notification system
const notifications = {
  permission: null,
  
  init: () => {
    if ('Notification' in window) {
      notifications.permission = Notification.permission;
      
      if (notifications.permission === 'default') {
        Notification.requestPermission().then(permission => {
          notifications.permission = permission;
        });
      }
    }
  },
  
  show: (title, options = {}) => {
    if (notifications.permission === 'granted') {
      const notification = new Notification(title, {
        icon: '/favicon.ico',
        badge: '/favicon.ico',
        ...options
      });
      
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
      
      // Auto close after 5 seconds
      setTimeout(() => {
        notification.close();
      }, 5000);
    }
  }
};

// Service Worker registration
const serviceWorker = {
  init: () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js')
        .then(registration => {
          console.log('Service Worker registered:', registration);
        })
        .catch(error => {
          console.log('Service Worker registration failed:', error);
        });
    }
  }
};

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
  // Initialize core modules
  navigation.init();
  search.init();
  modal.init();
  theme.init();
  notifications.init();
  serviceWorker.init();
  
  // Set active navigation based on current page
  const currentPath = window.location.pathname.split('/').pop() || 'dashboard.html';
  navigation.setActive(currentPath);
  
  // Initialize page-specific functionality
  const pageName = currentPath.replace('.html', '');
  if (window[pageName] && typeof window[pageName].init === 'function') {
    window[pageName].init();
  }
  
  // Handle form submissions
  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (form.hasAttribute('data-validate-form')) {
      e.preventDefault();
      if (validation.validateForm(form)) {
        // Form is valid, proceed with submission
        console.log('Form is valid, submitting...');
      }
    }
  });
  
  // Handle real-time validation
  document.addEventListener('blur', (e) => {
    const field = e.target;
    if (field.hasAttribute('data-validate')) {
      const rules = field.getAttribute('data-validate').split('|');
      validation.validateField(field, rules);
    }
  }, true);
  
  // Handle FAB clicks
  const fab = document.querySelector('.fab');
  if (fab) {
    fab.addEventListener('click', () => {
      window.location.href = 'add-assignment.html';
    });
  }
  
  console.log('Universal Assignment Tracker initialized');
});

// Export utilities for use in other scripts
window.utils = utils;
window.modal = modal;
window.validation = validation;
window.theme = theme;
window.notifications = notifications;