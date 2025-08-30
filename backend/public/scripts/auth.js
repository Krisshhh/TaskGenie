// Authentication JavaScript

const auth = {
  init: () => {
    auth.bindEvents();
    auth.checkAuthState();
  },

  bindEvents: () => {
    // Login form
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
      loginForm.addEventListener('submit', auth.handleLogin);
    }

    // Register form
    const registerForm = document.getElementById('registerForm');
    if (registerForm) {
      registerForm.addEventListener('submit', auth.handleRegister);
    }

    // Forgot password form
    const forgotPasswordForm = document.getElementById('forgotPasswordForm');
    if (forgotPasswordForm) {
      forgotPasswordForm.addEventListener('submit', auth.handleForgotPassword);
    }

    // Social login buttons
    const microsoftBtn = document.getElementById('microsoftBtn');
    const googleBtn = document.getElementById('googleBtn');

    if (microsoftBtn) {
      microsoftBtn.addEventListener('click', () => auth.handleSocialLogin('microsoft'));
    }

    if (googleBtn) {
      googleBtn.addEventListener('click', () => auth.handleSocialLogin('google'));
    }
  },

  checkAuthState: async () => {
    // Skip auth check to reduce server noise during debugging
    // This will be re-enabled after debugging is complete
    return;
    
    // Wait a moment for API client to be ready
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Check if user is authenticated (session-based)
    try {
      if (window.api) {
        const isAuth = await window.api.checkAuthStatus();
        const currentPage = window.location.pathname;
        
        if (isAuth && (currentPage.includes('login.html') || currentPage.includes('register.html'))) {
          window.location.href = '/dashboard.html';
        } else if (!isAuth && !currentPage.includes('login.html') && !currentPage.includes('register.html') && currentPage !== '/' && currentPage !== '/index.html') {
          window.location.href = '/login.html';
        }
      }
    } catch (error) {
      console.error('Auth check failed:', error);
    }
  },

  handleLogin: async (e) => {
    e.preventDefault();
    
    const form = e.target;
    const formData = new FormData(form);
    const email = formData.get('email');
    const password = formData.get('password');
    const remember = formData.get('remember') === 'on'; // Checkbox value

    console.log('Login attempt:', { email, remember }); // Debug log

    // Show loading state
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in...';

    try {
      // Check if API is available
      if (!window.authAPI) {
        throw new Error('API client not loaded');
      }

      // Call real API with remember me option
      console.log('Calling authAPI.login...'); // Debug log
      const response = await window.authAPI.login({ email, password, remember });
      console.log('Login response:', response); // Debug log
      
      if (response.status === 'success') {
        // Show success message
        const rememberText = remember ? ' (Session will be remembered for 1 week)' : ' (Session expires when browser closes)';
        if (window.utils && window.utils.showNotification) {
          utils.showNotification('Login successful! Redirecting...' + rememberText, 'success');
        }

        // Redirect to dashboard
        setTimeout(() => {
          window.location.href = '/dashboard.html';
        }, 1500);
      }

    } catch (error) {
      console.error('Login error details:', error); // Debug log
      const errorMessage = error.message || 'Login failed. Please check your credentials.';
      
      if (window.utils && window.utils.showNotification) {
        utils.showNotification(errorMessage, 'error');
      } else {
        alert(errorMessage); // Fallback if utils not available
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
  },

  handleRegister: async (e) => {
    e.preventDefault();
    
    const form = e.target;
    const formData = new FormData(form);
    const name = formData.get('fullName');
    const email = formData.get('email');
    const password = formData.get('password');
    const confirmPassword = formData.get('confirmPassword');
    const userType = formData.get('userType');
    const terms = formData.get('terms');

    console.log('Register attempt:', { name, email, userType, terms, passwordLength: password.length }); // Debug log

    // Validate required fields
    if (!name) {
      const errorMsg = 'Full name is required';
      if (window.utils && window.utils.showNotification) {
        utils.showNotification(errorMsg, 'error');
      } else {
        alert(errorMsg);
      }
      return;
    }

    if (!email) {
      const errorMsg = 'Email is required';
      if (window.utils && window.utils.showNotification) {
        utils.showNotification(errorMsg, 'error');
      } else {
        alert(errorMsg);
      }
      return;
    }

    // Validate password length
    if (password.length < 6) {
      const errorMsg = 'Password must be at least 6 characters long';
      if (window.utils && window.utils.showNotification) {
        utils.showNotification(errorMsg, 'error');
      } else {
        alert(errorMsg);
      }
      return;
    }

    // Validate passwords match
    if (password !== confirmPassword) {
      const errorMsg = 'Passwords do not match';
      if (window.utils && window.utils.showNotification) {
        utils.showNotification(errorMsg, 'error');
      } else {
        alert(errorMsg);
      }
      return;
    }

    // Validate terms acceptance
    if (!terms) {
      const errorMsg = 'Please accept the terms and conditions';
      if (window.utils && window.utils.showNotification) {
        utils.showNotification(errorMsg, 'error');
      } else {
        alert(errorMsg);
      }
      return;
    }

    // Show loading state
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Creating account...';

    try {
      // Check if API is available
      if (!window.authAPI) {
        throw new Error('API client not loaded');
      }

      // Call real API
      console.log('Calling authAPI.register...'); // Debug log
      const response = await window.authAPI.register({
        name,
        email,
        password,
        userType: userType || 'student'
      });
      console.log('Register response:', response); // Debug log

      if (response.status === 'success') {
        // Show success message
        if (window.utils && window.utils.showNotification) {
          utils.showNotification('Account created successfully! Redirecting...', 'success');
        }

        // Redirect to dashboard
        setTimeout(() => {
          window.location.href = '/dashboard.html';
        }, 1500);
      }

    } catch (error) {
      console.error('Registration error details:', error); // Debug log
      let errorMessage = error.message || 'Registration failed. Please try again.';
      
      // Provide more specific error messages
      if (errorMessage.includes('duplicate key') || errorMessage.includes('email')) {
        errorMessage = 'An account with this email already exists. Please use a different email or try logging in.';
      } else if (errorMessage.includes('validation')) {
        errorMessage = 'Please check your input. Make sure password is at least 6 characters and email is valid.';
      }
      
      if (window.utils && window.utils.showNotification) {
        utils.showNotification(errorMessage, 'error');
      } else {
        alert(errorMessage); // Fallback if utils not available
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
  },

  handleForgotPassword: async (e) => {
    e.preventDefault();
    
    const form = e.target;
    const formData = new FormData(form);
    const email = formData.get('email');

    // Show loading state
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending...';

    try {
      // Simulate API call
      await auth.simulateApiCall();

      // Hide form and show success message
      form.style.display = 'none';
      const successMessage = document.getElementById('successMessage');
      if (successMessage) {
        successMessage.style.display = 'block';
      }

    } catch (error) {
      utils.showNotification('Failed to send reset email. Please try again.', 'error');
      console.error('Forgot password error:', error);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
  },

  handleSocialLogin: async (provider) => {
    try {
      utils.showNotification(`Connecting to ${provider}...`, 'info');
      
      // Simulate OAuth flow
      await auth.simulateApiCall(2000);

      // Store user data
      const userData = {
        id: 'user-' + provider + '-123',
        email: `user@${provider}.com`,
        name: 'John Student',
        provider: provider,
        avatar: 'https://images.pexels.com/photos/220453/pexels-photo-220453.jpeg?auto=compress&cs=tinysrgb&w=40&h=40&fit=crop&crop=face',
        loginTime: new Date().toISOString()
      };

      utils.storage.set('user', userData);

      // Show success message
      utils.showNotification(`${provider} login successful! Redirecting...`, 'success');

      // Redirect to dashboard
      setTimeout(() => {
        window.location.href = 'dashboard.html';
      }, 1500);

    } catch (error) {
      utils.showNotification(`${provider} login failed. Please try again.`, 'error');
      console.error('Social login error:', error);
    }
  },

  logout: async () => {
    try {
      // Call logout API to destroy session
      await window.authAPI.logout();
      
      // Show logout message
      utils.showNotification('Logged out successfully', 'success');
    } catch (error) {
      console.error('Logout error:', error);
      // Still redirect even if API call fails
      window.location.href = '/login.html';
    }
  },

  getCurrentUser: async () => {
    try {
      if (window.authAPI) {
        const response = await window.authAPI.getProfile();
        return response.data.user;
      }
      return null;
    } catch (error) {
      console.error('Get current user error:', error);
      return null;
    }
  }
};

// Initialize auth when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  auth.init();
});

// Export auth for global use
window.auth = auth;