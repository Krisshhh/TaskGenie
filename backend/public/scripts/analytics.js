// Analytics JavaScript

const analytics = {
  currentPeriod: 30,
  assignments: [],
  charts: {},

  init: () => {
    analytics.loadData();
    analytics.bindEvents();
    analytics.renderMetrics();
    analytics.renderCharts();
    analytics.renderPlatformAnalytics();
    analytics.renderTimeAnalysis();
    analytics.renderAchievements();
  },

  bindEvents: () => {
    // Period selector
    const periodSelect = document.getElementById('periodSelect');
    if (periodSelect) {
      periodSelect.addEventListener('change', (e) => {
        analytics.currentPeriod = parseInt(e.target.value);
        analytics.refreshAnalytics();
      });
    }

    // Export button
    const exportBtn = document.getElementById('exportBtn');
    if (exportBtn) {
      exportBtn.addEventListener('click', analytics.exportReport);
    }

    // Chart controls
    const chartBtns = document.querySelectorAll('.chart-btn');
    chartBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const chartType = e.target.dataset.chart;
        analytics.switchChart(chartType);
      });
    });
  },

  loadData: () => {
    analytics.assignments = utils.storage.get('assignments', []);
  },

  refreshAnalytics: () => {
    analytics.renderMetrics();
    analytics.renderCharts();
    analytics.renderPlatformAnalytics();
    analytics.renderTimeAnalysis();
  },

  renderMetrics: () => {
    const metrics = analytics.calculateMetrics();
    
    // Update metric cards
    const metricCards = document.querySelectorAll('.metric-card');
    metricCards.forEach((card, index) => {
      const valueElement = card.querySelector('.metric-value');
      const changeElement = card.querySelector('.metric-change');
      
      if (valueElement && metrics[index]) {
        valueElement.textContent = metrics[index].value;
        if (changeElement && metrics[index].change) {
          changeElement.textContent = metrics[index].change;
          changeElement.className = `metric-change ${metrics[index].changeType}`;
        }
      }
    });
  },

  calculateMetrics: () => {
    const assignments = analytics.getAssignmentsInPeriod();
    const completedAssignments = assignments.filter(a => a.status === 'completed');
    
    // Completion Rate
    const completionRate = assignments.length > 0 
      ? Math.round((completedAssignments.length / assignments.length) * 100)
      : 0;

    // Total Assignments
    const totalAssignments = assignments.length;

    // Average Time per Assignment (mock data)
    const avgTime = analytics.calculateAverageTime(assignments);

    // Current Streak (mock data)
    const currentStreak = utils.storage.get('currentStreak', 12);

    return [
      {
        value: `${completionRate}%`,
        change: '+5% from last month',
        changeType: 'positive'
      },
      {
        value: totalAssignments,
        change: `+${Math.floor(totalAssignments * 0.2)} this month`,
        changeType: 'positive'
      },
      {
        value: `${avgTime}h`,
        change: '-0.5h from last month',
        changeType: 'positive'
      },
      {
        value: currentStreak,
        change: 'Personal best!',
        changeType: 'positive'
      }
    ];
  },

  calculateAverageTime: (assignments) => {
    // Mock calculation - in real app would use actual time tracking data
    const totalHours = assignments.reduce((sum, assignment) => {
      const estimatedTime = assignment.estimatedTime || 2;
      return sum + estimatedTime;
    }, 0);
    
    return assignments.length > 0 ? (totalHours / assignments.length).toFixed(1) : 0;
  },

  getAssignmentsInPeriod: () => {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - analytics.currentPeriod);
    
    return analytics.assignments.filter(assignment => {
      const createdDate = new Date(assignment.createdAt);
      return createdDate >= cutoffDate;
    });
  },

  renderCharts: () => {
    analytics.renderCompletionChart();
    analytics.renderSubjectChart();
  },

  renderCompletionChart: () => {
    const canvas = document.getElementById('completionChart');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const data = analytics.generateCompletionTrendData();

    // Simple chart implementation (in real app would use Chart.js or similar)
    analytics.drawLineChart(ctx, data, 'Completion Trend');
  },

  renderSubjectChart: () => {
    const canvas = document.getElementById('subjectChart');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const data = analytics.generateSubjectPerformanceData();

    // Simple chart implementation
    analytics.drawBarChart(ctx, data, 'Subject Performance');
  },

  generateCompletionTrendData: () => {
    // Generate mock trend data
    const days = [];
    const completions = [];
    
    for (let i = 29; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      days.push(date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
      
      // Mock completion data with some variation
      const baseCompletion = 70 + Math.sin(i * 0.2) * 20 + Math.random() * 10;
      completions.push(Math.max(0, Math.min(100, baseCompletion)));
    }
    
    return { labels: days, values: completions };
  },

  generateSubjectPerformanceData: () => {
    const subjects = {};
    
    analytics.assignments.forEach(assignment => {
      if (!subjects[assignment.subject]) {
        subjects[assignment.subject] = { total: 0, completed: 0, overdue: 0 };
      }
      
      subjects[assignment.subject].total++;
      
      if (assignment.status === 'completed') {
        subjects[assignment.subject].completed++;
      } else if (utils.getDueDateStatus(assignment.dueDate) === 'overdue') {
        subjects[assignment.subject].overdue++;
      }
    });
    
    return subjects;
  },

  drawLineChart: (ctx, data, title) => {
    const canvas = ctx.canvas;
    const width = canvas.width;
    const height = canvas.height;
    const padding = 40;
    
    // Clear canvas
    ctx.clearRect(0, 0, width, height);
    
    // Set up drawing context
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    ctx.fillStyle = 'rgba(37, 99, 235, 0.1)';
    
    // Calculate points
    const maxValue = Math.max(...data.values);
    const minValue = Math.min(...data.values);
    const range = maxValue - minValue || 1;
    
    const points = data.values.map((value, index) => ({
      x: padding + (index * (width - 2 * padding)) / (data.values.length - 1),
      y: height - padding - ((value - minValue) / range) * (height - 2 * padding)
    }));
    
    // Draw line
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    points.forEach(point => ctx.lineTo(point.x, point.y));
    ctx.stroke();
    
    // Draw area under curve
    ctx.lineTo(points[points.length - 1].x, height - padding);
    ctx.lineTo(points[0].x, height - padding);
    ctx.closePath();
    ctx.fill();
    
    // Draw points
    ctx.fillStyle = '#2563eb';
    points.forEach(point => {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 3, 0, 2 * Math.PI);
      ctx.fill();
    });
  },

  drawBarChart: (ctx, data, title) => {
    const canvas = ctx.canvas;
    const width = canvas.width;
    const height = canvas.height;
    const padding = 40;
    
    // Clear canvas
    ctx.clearRect(0, 0, width, height);
    
    const subjects = Object.keys(data);
    const barWidth = (width - 2 * padding) / subjects.length * 0.8;
    const barSpacing = (width - 2 * padding) / subjects.length * 0.2;
    
    subjects.forEach((subject, index) => {
      const x = padding + index * (barWidth + barSpacing);
      const total = data[subject].total;
      const completed = data[subject].completed;
      const overdue = data[subject].overdue;
      const pending = total - completed - overdue;
      
      const maxHeight = height - 2 * padding;
      const completedHeight = (completed / total) * maxHeight;
      const overdueHeight = (overdue / total) * maxHeight;
      const pendingHeight = (pending / total) * maxHeight;
      
      // Draw completed (blue)
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(x, height - padding - completedHeight, barWidth, completedHeight);
      
      // Draw overdue (red)
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(x, height - padding - completedHeight - overdueHeight, barWidth, overdueHeight);
      
      // Draw pending (gray)
      ctx.fillStyle = '#64748b';
      ctx.fillRect(x, height - padding - completedHeight - overdueHeight - pendingHeight, barWidth, pendingHeight);
    });
  },

  renderPlatformAnalytics: () => {
    const platformStats = document.querySelector('.platform-stats');
    if (!platformStats) return;

    const platforms = analytics.calculatePlatformStats();
    
    platformStats.innerHTML = Object.entries(platforms).map(([platform, stats]) => `
      <div class="platform-stat">
        <div class="platform-info">
          <div class="platform-badge ${platform}">${analytics.getPlatformName(platform)}</div>
          <span class="platform-name">${analytics.getPlatformDisplayName(platform)}</span>
        </div>
        <div class="platform-metrics">
          <div class="platform-count">${stats.total} assignments</div>
          <div class="platform-rate">${stats.completionRate}% completion</div>
          <div class="progress-bar">
            <div class="progress" style="width: ${stats.completionRate}%"></div>
          </div>
        </div>
      </div>
    `).join('');
  },

  calculatePlatformStats: () => {
    const platforms = {};
    
    analytics.assignments.forEach(assignment => {
      if (!platforms[assignment.platform]) {
        platforms[assignment.platform] = { total: 0, completed: 0 };
      }
      
      platforms[assignment.platform].total++;
      if (assignment.status === 'completed') {
        platforms[assignment.platform].completed++;
      }
    });
    
    // Calculate completion rates
    Object.keys(platforms).forEach(platform => {
      const stats = platforms[platform];
      stats.completionRate = stats.total > 0 
        ? Math.round((stats.completed / stats.total) * 100)
        : 0;
    });
    
    return platforms;
  },

  getPlatformName: (platform) => {
    const names = {
      teams: 'microsoft',
      classroom: 'classroom',
      manual: 'manual',
      moodle: 'moodle',
      canvas: 'canvas'
    };
    return names[platform] || platform;
  },

  getPlatformDisplayName: (platform) => {
    const names = {
      teams: 'Microsoft Teams',
      classroom: 'Google Classroom',
      manual: 'Manual Entry',
      moodle: 'Moodle',
      canvas: 'Canvas'
    };
    return names[platform] || platform;
  },

  renderTimeAnalysis: () => {
    const timeCards = document.querySelectorAll('.time-card');
    const timeData = analytics.calculateTimeAnalysis();
    
    timeCards.forEach((card, index) => {
      const valueElement = card.querySelector('.time-value');
      if (valueElement && timeData[index]) {
        valueElement.textContent = timeData[index];
      }
    });
  },

  calculateTimeAnalysis: () => {
    // Mock time analysis data
    return [
      'Tuesday',      // Most productive day
      '2-4 PM',       // Peak hours
      '45 min',       // Average session
      '8/10'          // Weekly goals
    ];
  },

  renderAchievements: () => {
    const achievementsGrid = document.querySelector('.achievements-grid');
    if (!achievementsGrid) return;

    const achievements = analytics.getRecentAchievements();
    
    achievementsGrid.innerHTML = achievements.map(achievement => `
      <div class="achievement-card">
        <div class="achievement-icon">${achievement.icon}</div>
        <div class="achievement-content">
          <h4>${achievement.title}</h4>
          <p>${achievement.description}</p>
          <div class="achievement-date">${achievement.date}</div>
        </div>
      </div>
    `).join('');
  },

  getRecentAchievements: () => {
    return [
      {
        icon: '🏆',
        title: 'Perfect Week',
        description: 'Completed all assignments this week',
        date: '2 days ago'
      },
      {
        icon: '⚡',
        title: 'Speed Runner',
        description: 'Completed 5 assignments in one day',
        date: '1 week ago'
      },
      {
        icon: '🔥',
        title: 'Streak Master',
        description: '10-day completion streak',
        date: '2 weeks ago'
      },
      {
        icon: '📈',
        title: 'Improvement',
        description: '20% increase in completion rate',
        date: '1 month ago'
      }
    ];
  },

  switchChart: (chartType) => {
    // Update chart button states
    const chartBtns = document.querySelectorAll('.chart-btn');
    chartBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.chart === chartType);
    });

    // Switch chart display
    if (chartType === 'completion') {
      analytics.renderCompletionChart();
    } else if (chartType === 'submissions') {
      analytics.renderSubmissionsChart();
    }
  },

  renderSubmissionsChart: () => {
    const canvas = document.getElementById('completionChart');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    
    // Mock submissions data
    const data = {
      labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'],
      values: [8, 12, 6, 15]
    };

    analytics.drawBarChart(ctx, { 
      'Week 1': { total: 8, completed: 8, overdue: 0 },
      'Week 2': { total: 12, completed: 12, overdue: 0 },
      'Week 3': { total: 6, completed: 6, overdue: 0 },
      'Week 4': { total: 15, completed: 15, overdue: 0 }
    }, 'Weekly Submissions');
  },

  exportReport: () => {
    const reportData = {
      period: analytics.currentPeriod,
      generatedAt: new Date().toISOString(),
      metrics: analytics.calculateMetrics(),
      platformStats: analytics.calculatePlatformStats(),
      assignments: analytics.getAssignmentsInPeriod(),
      achievements: analytics.getRecentAchievements()
    };

    const dataStr = JSON.stringify(reportData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    
    const link = document.createElement('a');
    link.href = URL.createObjectURL(dataBlob);
    link.download = `analytics-report-${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    
    utils.showNotification('Analytics report exported successfully', 'success');
  }
};

// Initialize analytics when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  if (window.location.pathname.includes('analytics.html')) {
    analytics.init();
  }
});

// Export analytics for global use
window.analytics = analytics;