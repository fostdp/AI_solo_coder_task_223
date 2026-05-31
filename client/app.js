const API_BASE = '/api';

let currentWeek = 'current';
let notifications = [];

async function apiRequest(url, options = {}) {
  try {
    const response = await fetch(API_BASE + url, {
      headers: {
        'Content-Type': 'application/json',
      },
      ...options
    });
    const data = await response.json();
    return data;
  } catch (error) {
    console.error('API请求失败:', error);
    showToast('网络请求失败', 'error');
    return null;
  }
}

function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  
  setTimeout(() => {
    toast.className = 'toast';
  }, 3000);
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

function formatDateTime(dateStr) {
  const date = new Date(dateStr);
  return `${date.getMonth() + 1}月${date.getDate()}日 ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
}

document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    
    const tab = btn.dataset.tab;
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.getElementById(tab).classList.add('active');
    
    loadTabData(tab);
  });
});

async function loadTabData(tab) {
  switch(tab) {
    case 'dashboard':
      await loadDashboard();
      break;
    case 'members':
      await loadMembers();
      break;
    case 'tasks':
      await loadTasks();
      break;
    case 'schedule':
      await loadSchedule();
      break;
    case 'checkin':
      await loadPendingTasks();
      break;
    case 'ranking':
      await loadRanking();
      break;
    case 'coupons':
      await loadCoupons();
      break;
    case 'statistics':
      await initStatistics();
      break;
    case 'landlord':
      await loadLandlord();
      break;
  }
}

async function loadDashboard() {
  const members = await apiRequest('/members');
  const tasks = await apiRequest('/tasks');
  const records = await apiRequest('/checkin/records');
  const points = await apiRequest('/points');
  const todayTasks = await apiRequest('/checkin/today');
  
  document.getElementById('memberCount').textContent = members ? members.length : 0;
  document.getElementById('taskCount').textContent = tasks ? tasks.length : 0;
  document.getElementById('completedTasks').textContent = records ? records.length : 0;
  document.getElementById('totalPoints').textContent = points ? points.reduce((sum, p) => sum + p.totalPoints, 0) : 0;
  
  const todayList = document.getElementById('todayTasksList');
  if (!todayTasks || todayTasks.length === 0) {
    todayList.innerHTML = '<p class="empty-text">今天没有任务</p>';
  } else {
    todayList.innerHTML = todayTasks.map(task => `
      <div class="task-item">
        <div class="task-info">
          <h4>${task.taskName}</h4>
          <p>负责人: ${task.memberName}</p>
        </div>
        <span class="status-badge ${task.status === 'completed' ? 'status-completed' : 'status-pending'}">
          ${task.status === 'completed' ? '已完成' : '待完成'}
        </span>
      </div>
    `).join('');
  }
  
  try {
    const schedule = await apiRequest('/schedule/current');
    const preview = document.getElementById('weekSchedulePreview');
    
    if (!schedule || !schedule.assignments) {
      preview.innerHTML = '<p class="empty-text">请先添加成员和任务</p>';
      return;
    }
    
    const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const grouped = {};
    days.forEach(d => grouped[d] = []);
    
    schedule.assignments.forEach(a => {
      grouped[a.day].push(a);
    });
    
    preview.innerHTML = days.map(day => {
      const dayTasks = grouped[day] || [];
      const completed = dayTasks.filter(t => t.status === 'completed').length;
      return `
        <div class="day-preview">
          <h4>${day}</h4>
          ${dayTasks.length > 0 ? `
            <p>${completed}/${dayTasks.length} 完成</p>
            ${dayTasks.slice(0, 2).map(t => `<p style="font-size:11px">${t.taskName}</p>`).join('')}
            ${dayTasks.length > 2 ? `<p style="color:#999">...+${dayTasks.length - 2}</p>` : ''}
          ` : '<p style="color:#999">无任务</p>'}
        </div>
      `;
    }).join('');
  } catch (e) {
    document.getElementById('weekSchedulePreview').innerHTML = '<p class="empty-text">请先添加成员和任务</p>';
  }
}

async function loadMembers() {
  const members = await apiRequest('/members');
  const list = document.getElementById('membersList');
  
  if (!members || members.length === 0) {
    list.innerHTML = '<p class="empty-text">暂无成员，请添加成员</p>';
    return;
  }
  
  list.innerHTML = members.map(member => `
    <div class="member-card">
      <h4>👤 ${member.name}</h4>
      <p>${member.email || '未设置邮箱'}</p>
      <p>加入时间: ${formatDate(member.joinDate)}</p>
      <div class="card-actions">
        <button class="btn-secondary" onclick="editMember(${member.id})">编辑</button>
        <button class="btn-danger" onclick="deleteMember(${member.id})">删除</button>
      </div>
    </div>
  `).join('');
}

function openMemberModal(member = null) {
  document.getElementById('memberModal').classList.add('active');
  document.getElementById('memberModalTitle').textContent = member ? '编辑成员' : '添加成员';
  document.getElementById('memberId').value = member ? member.id : '';
  document.getElementById('memberName').value = member ? member.name : '';
  document.getElementById('memberEmail').value = member ? member.email : '';
}

function closeMemberModal() {
  document.getElementById('memberModal').classList.remove('active');
}

function editMember(id) {
  apiRequest('/members').then(members => {
    const member = members.find(m => m.id === id);
    if (member) openMemberModal(member);
  });
}

async function deleteMember(id) {
  if (!confirm('确定要删除该成员吗？')) return;
  
  await apiRequest(`/members/${id}`, { method: 'DELETE' });
  showToast('成员已删除');
  await loadMembers();
  await loadDashboard();
}

document.getElementById('memberForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const id = document.getElementById('memberId').value;
  const data = {
    name: document.getElementById('memberName').value,
    email: document.getElementById('memberEmail').value
  };
  
  if (id) {
    await apiRequest(`/members/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
    showToast('成员已更新');
  } else {
    await apiRequest('/members', {
      method: 'POST',
      body: JSON.stringify(data)
    });
    showToast('成员已添加');
  }
  
  closeMemberModal();
  await loadMembers();
  await loadDashboard();
});

async function loadTasks() {
  const tasks = await apiRequest('/tasks');
  const list = document.getElementById('tasksList');
  
  if (!tasks || tasks.length === 0) {
    list.innerHTML = '<p class="empty-text">暂无任务，请添加任务</p>';
    return;
  }
  
  list.innerHTML = tasks.map(task => `
    <div class="task-card">
      <h4>📋 ${task.name}</h4>
      <p>${task.description || '暂无描述'}</p>
      <p>权重: <strong>${task.weight}</strong> 积分</p>
      <div class="card-actions">
        <button class="btn-secondary" onclick="editTask(${task.id})">编辑</button>
        <button class="btn-danger" onclick="deleteTask(${task.id})">删除</button>
      </div>
    </div>
  `).join('');
}

function openTaskModal(task = null) {
  document.getElementById('taskModal').classList.add('active');
  document.getElementById('taskModalTitle').textContent = task ? '编辑任务' : '添加任务';
  document.getElementById('taskId').value = task ? task.id : '';
  document.getElementById('taskName').value = task ? task.name : '';
  document.getElementById('taskDescription').value = task ? task.description : '';
  document.getElementById('taskWeight').value = task ? task.weight : 1;
}

function closeTaskModal() {
  document.getElementById('taskModal').classList.remove('active');
}

function editTask(id) {
  apiRequest('/tasks').then(tasks => {
    const task = tasks.find(t => t.id === id);
    if (task) openTaskModal(task);
  });
}

async function deleteTask(id) {
  if (!confirm('确定要删除该任务吗？')) return;
  
  await apiRequest(`/tasks/${id}`, { method: 'DELETE' });
  showToast('任务已删除');
  await loadTasks();
  await loadDashboard();
}

document.getElementById('taskForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const id = document.getElementById('taskId').value;
  const data = {
    name: document.getElementById('taskName').value,
    description: document.getElementById('taskDescription').value,
    weight: parseInt(document.getElementById('taskWeight').value)
  };
  
  if (id) {
    await apiRequest(`/tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
    showToast('任务已更新');
  } else {
    await apiRequest('/tasks', {
      method: 'POST',
      body: JSON.stringify(data)
    });
    showToast('任务已添加');
  }
  
  closeTaskModal();
  await loadTasks();
  await loadDashboard();
});

document.querySelectorAll('.schedule-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.schedule-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentWeek = btn.dataset.week;
    loadSchedule();
  });
});

async function loadSchedule() {
  const schedule = await apiRequest(`/schedule/${currentWeek}`);
  const content = document.getElementById('scheduleContent');
  
  if (!schedule || schedule.error) {
    content.innerHTML = '<p class="empty-text">请先添加成员和任务以生成排班表</p>';
    return;
  }
  
  const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const grouped = {};
  days.forEach(d => grouped[d] = []);
  
  schedule.assignments.forEach(a => {
    grouped[a.day].push(a);
  });
  
  content.innerHTML = `
    <p style="margin-bottom:15px;color:#666">
      排班周期: ${formatDate(schedule.weekStartDate)} - ${formatDate(schedule.weekEndDate)}
    </p>
    <table class="schedule-table">
      <thead>
        <tr>
          <th>日期</th>
          <th>任务</th>
          <th>负责人</th>
          <th>积分</th>
          <th>状态</th>
        </tr>
      </thead>
      <tbody>
        ${days.map(day => {
          const dayTasks = grouped[day] || [];
          if (dayTasks.length === 0) {
            return `
              <tr>
                <td>${day}</td>
                <td colspan="4" style="text-align:center;color:#999">无任务</td>
              </tr>
            `;
          }
          return dayTasks.map((task, index) => `
            <tr>
              ${index === 0 ? `<td rowspan="${dayTasks.length}">${day}</td>` : ''}
              <td>${task.taskName}</td>
              <td>${task.memberName}</td>
              <td>${task.taskWeight}</td>
              <td>
                <span class="status-badge ${task.status === 'completed' ? 'status-completed' : 'status-pending'}">
                  ${task.status === 'completed' ? '已完成' : '待完成'}
                </span>
              </td>
            </tr>
          `).join('');
        }).join('')}
      </tbody>
    </table>
  `;
}

async function loadPendingTasks() {
  const schedule = await apiRequest('/schedule/current');
  const list = document.getElementById('pendingTasks');
  
  if (!schedule || schedule.error) {
    list.innerHTML = '<p class="empty-text">请先添加成员和任务</p>';
    return;
  }
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const pending = schedule.assignments.filter(a => {
    if (a.status === 'completed') return false;
    const taskDate = new Date(a.date);
    taskDate.setHours(0, 0, 0, 0);
    return taskDate.getTime() >= today.getTime();
  });
  
  if (pending.length === 0) {
    list.innerHTML = '<p class="empty-text">没有待完成的任务 🎉</p>';
    return;
  }
  
  pending.sort((a, b) => new Date(a.date) - new Date(b.date));
  
  list.innerHTML = pending.map(task => `
    <div class="task-item">
      <div class="task-info">
        <h4>${task.taskName}</h4>
        <p>负责人: ${task.memberName} | 日期: ${formatDate(task.date)} (${task.day})</p>
      </div>
      <div style="display:flex;gap:10px">
        <button class="btn-secondary" onclick="sendReminder(${task.id})">提醒</button>
        <button class="btn-success" onclick="completeTask(${task.id})">完成打卡</button>
      </div>
    </div>
  `).join('');
}

async function completeTask(assignmentId) {
  if (!confirm('确认完成该任务？')) return;
  
  const result = await apiRequest(`/checkin/complete/${assignmentId}`, {
    method: 'POST'
  });
  
  if (result && result.success) {
    showToast('打卡成功！+ ' + result.record.taskWeight + ' 积分');
    await loadPendingTasks();
    await loadDashboard();
    await loadSchedule();
    await loadRanking();
    await loadNotifications();
  } else {
    showToast(result ? result.error : '操作失败', 'error');
  }
}

async function sendReminder(assignmentId) {
  const result = await apiRequest(`/reminders/send/${assignmentId}`, {
    method: 'POST'
  });
  
  if (result && !result.error) {
    showToast('提醒已发送');
    await loadNotifications();
  } else {
    showToast(result ? result.error : '发送失败', 'error');
  }
}

async function loadRanking() {
  const ranking = await apiRequest('/points/ranking');
  const list = document.getElementById('rankingList');
  
  if (!ranking || ranking.length === 0) {
    list.innerHTML = '<p class="empty-text">暂无数据，请先添加成员</p>';
    return;
  }
  
  list.innerHTML = ranking.map(item => `
    <div class="ranking-item">
      <div class="rank-number ${item.rank <= 3 ? 'rank-' + item.rank : 'rank-other'}">
        ${item.rank <= 3 ? ['🥇', '🥈', '🥉'][item.rank - 1] : item.rank}
      </div>
      <div class="ranking-info">
        <h4>${item.memberName}</h4>
        <p>完成 ${item.totalTasks} 个任务</p>
      </div>
      <div class="ranking-points">
        <div class="points">${item.totalPoints}</div>
        <div class="tasks">积分</div>
      </div>
    </div>
  `).join('');
}

async function loadNotifications() {
  notifications = await apiRequest('/reminders') || [];
  const unread = notifications.filter(n => n.status === 'sent').length;
  document.getElementById('notificationBadge').textContent = unread || '';
}

function openNotificationModal() {
  document.getElementById('notificationModal').classList.add('active');
  renderNotifications();
}

function closeNotificationModal() {
  document.getElementById('notificationModal').classList.remove('active');
}

function renderNotifications() {
  const list = document.getElementById('notificationList');
  
  if (!notifications || notifications.length === 0) {
    list.innerHTML = '<p class="empty-text">暂无通知</p>';
    return;
  }
  
  list.innerHTML = notifications.map(n => `
    <div class="notification-item ${n.status === 'sent' ? 'unread' : ''}">
      <h4>🔔 ${n.taskName}</h4>
      <p>${n.message}</p>
      <p class="time">收件人: ${n.memberName} | ${formatDateTime(n.createdAt)}</p>
    </div>
  `).join('');
}

document.getElementById('notificationBtn').addEventListener('click', openNotificationModal);

// ============ 免做券系统 ============

async function loadCoupons() {
  await loadCouponTypes();
  await loadMembersForCoupons();
  await loadRedeemLogs();
}

async function loadMembersForCoupons() {
  const members = await apiRequest('/members');
  const select = document.getElementById('selectMemberForCoupons');
  
  if (!members || members.length === 0) {
    select.innerHTML = '<option value="">暂无成员</option>';
    return;
  }
  
  select.innerHTML = '<option value="">选择成员</option>' + 
    members.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
}

async function loadCouponTypes() {
  const types = await apiRequest('/coupons/types');
  const grid = document.getElementById('couponTypesGrid');
  
  if (!types || types.length === 0) {
    grid.innerHTML = '<p class="empty-text">暂无免做券类型</p>';
    return;
  }
  
  grid.innerHTML = types.map(type => `
    <div class="coupon-type-card">
      <div class="coupon-header">
        <h4>${type.name}</h4>
        <span class="coupon-cost">${type.cost} 积分</span>
      </div>
      <p class="coupon-desc">${type.description}</p>
      <button class="btn-primary btn-redeem" 
        onclick="redeemCoupon('${type.id}')">
        立即兑换
      </button>
    </div>
  `).join('');
}

async function loadMemberCoupons(memberId) {
  if (!memberId) {
    document.getElementById('myCouponsList').innerHTML = '<p class="empty-text">请选择成员</p>';
    return;
  }
  
  const coupons = await apiRequest(`/coupons/member/${memberId}`);
  const list = document.getElementById('myCouponsList');
  const members = await apiRequest('/members');
  const member = members.find(m => m.id === parseInt(memberId));
  
  if (member) {
    document.getElementById('myPoints').textContent = member.totalPoints || 0;
  }
  
  if (!coupons || coupons.length === 0) {
    list.innerHTML = '<p class="empty-text">该成员暂无免做券</p>';
    document.getElementById('myCoupons').textContent = 0;
    document.getElementById('usedCoupons').textContent = 0;
    return;
  }
  
  const available = coupons.filter(c => c.status === 'available').length;
  const used = coupons.filter(c => c.status === 'used').length;
  
  document.getElementById('myCoupons').textContent = available;
  document.getElementById('usedCoupons').textContent = used;
  
  list.innerHTML = coupons.map(coupon => {
    const statusLabels = {
      available: '<span class="status-badge status-pending">可用</span>',
      used: '<span class="status-badge status-completed">已使用</span>',
      expired: '<span class="status-badge" style="background:#e74c3c">已过期</span>'
    };
    
    return `
      <div class="coupon-item">
        <div class="coupon-info">
          <h4>${coupon.couponName}</h4>
          <p>兑换时间: ${formatDateTime(coupon.redeemedAt)}</p>
          ${coupon.usedAt ? `<p>使用时间: ${formatDateTime(coupon.usedAt)}</p>` : ''}
        </div>
        ${statusLabels[coupon.status]}
        ${coupon.status === 'available' ? `
          <button class="btn-secondary" onclick="useCoupon(${coupon.id})">使用</button>
        ` : ''}
      </div>
    `;
  }).join('');
}

async function loadRedeemLogs() {
  const logs = await apiRequest('/coupons/logs');
  const list = document.getElementById('redeemLogsList');
  
  if (!logs || logs.length === 0) {
    list.innerHTML = '<p class="empty-text">暂无兑换记录</p>';
    return;
  }
  
  list.innerHTML = logs.slice(0, 10).map(log => `
    <div class="log-item">
      <div>
        <strong>${log.memberName}</strong> 兑换了 <strong>${log.couponName}</strong>
      </div>
      <div class="log-time">消费 ${log.cost} 积分 | ${formatDateTime(log.redeemedAt)}</div>
    </div>
  `).join('');
}

async function redeemCoupon(couponTypeId) {
  const members = await apiRequest('/members');
  
  if (!members || members.length === 0) {
    showToast('请先添加成员', 'error');
    return;
  }
  
  const memberName = prompt('请输入兑换成员的名字:');
  if (!memberName) return;
  
  const member = members.find(m => m.name === memberName);
  if (!member) {
    showToast('成员不存在', 'error');
    return;
  }
  
  const result = await apiRequest('/coupons/redeem', {
    method: 'POST',
    body: JSON.stringify({
      memberId: member.id,
      couponTypeId
    })
  });
  
  if (result && !result.error) {
    showToast('兑换成功！');
    await loadRedeemLogs();
  } else {
    showToast(result ? result.error : '兑换失败', 'error');
  }
}

async function useCoupon(couponId) {
  if (!confirm('确定要使用这张免做券吗？使用后不可撤销。')) return;
  
  const result = await apiRequest(`/coupons/use/${couponId}`, {
    method: 'POST'
  });
  
  if (result && !result.error) {
    showToast('免做券已使用！');
    const memberId = document.getElementById('selectMemberForCoupons').value;
    await loadMemberCoupons(memberId);
    await loadRedeemLogs();
  } else {
    showToast(result ? result.error : '使用失败', 'error');
  }
}

// ============ 季度统计 ============

function getCurrentQuarter() {
  const now = new Date();
  return {
    year: now.getFullYear(),
    quarter: Math.floor(now.getMonth() / 3) + 1
  };
}

async function initStatistics() {
  const yearSelect = document.getElementById('statYearSelect');
  const current = getCurrentQuarter();
  
  const years = [];
  for (let y = current.year; y >= current.year - 2; y--) {
    years.push(y);
  }
  
  yearSelect.innerHTML = years.map(y => 
    `<option value="${y}" ${y === current.year ? 'selected' : ''}>${y}年</option>`
  ).join('');
  
  document.getElementById('statQuarterSelect').value = current.quarter;
  
  await loadQuarterStatistics(current.year, current.quarter);
  await loadMonthlyTrends();
}

document.getElementById('loadQuarterStatsBtn').addEventListener('click', async () => {
  const year = document.getElementById('statYearSelect').value;
  const quarter = document.getElementById('statQuarterSelect').value;
  
  if (!year || !quarter) {
    showToast('请选择年份和季度', 'error');
    return;
  }
  
  await loadQuarterStatistics(parseInt(year), parseInt(quarter));
});

async function loadQuarterStatistics(year, quarter) {
  const stats = await apiRequest(`/statistics/quarter/${year}/${quarter}`);
  
  if (!stats || stats.error) {
    showToast('加载统计数据失败', 'error');
    return;
  }
  
  document.getElementById('quarterPeriod').textContent = 
    `${year}年 Q${quarter}`;
  document.getElementById('quarterCompleted').textContent = stats.totalCompleted;
  document.getElementById('quarterPoints').textContent = stats.totalWeight;
  document.getElementById('quarterFairness').textContent = stats.fairnessScore;
  
  renderMemberContribution(stats.memberStats);
  renderMemberStatsTable(stats.memberStats);
  renderFairnessReport(stats);
}

function renderMemberContribution(memberStats) {
  const container = document.getElementById('memberContributionChart');
  
  if (!memberStats || memberStats.length === 0) {
    container.innerHTML = '<p class="empty-text">暂无数据</p>';
    return;
  }
  
  const maxWeight = Math.max(...memberStats.map(m => m.totalWeight || 0), 1);
  
  container.innerHTML = memberStats.map(stat => {
    const percentage = maxWeight > 0 ? (stat.totalWeight / maxWeight * 100) : 0;
    return `
      <div class="contribution-bar">
        <div class="contribution-label">
          <span class="contribution-name">${stat.memberName}</span>
          <span class="contribution-value">${stat.totalWeight} 积分</span>
        </div>
        <div class="contribution-progress">
          <div class="contribution-bar-fill" style="width: ${percentage}%"></div>
        </div>
      </div>
    `;
  }).join('');
}

function renderMemberStatsTable(memberStats) {
  const container = document.getElementById('memberStatsTable');
  
  if (!memberStats || memberStats.length === 0) {
    container.innerHTML = '<p class="empty-text">暂无数据</p>';
    return;
  }
  
  container.innerHTML = `
    <table class="stats-table">
      <thead>
        <tr>
          <th>成员</th>
          <th>完成任务</th>
          <th>总积分</th>
          <th>按时完成率</th>
          <th>免做券使用</th>
        </tr>
      </thead>
      <tbody>
        ${memberStats.map(stat => `
          <tr>
            <td>${stat.memberName}</td>
            <td>${stat.completedTasks}</td>
            <td>${stat.totalWeight}</td>
            <td>${stat.onTimeRate}%</td>
            <td>${stat.couponsUsed} 张</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function renderFairnessReport(stats) {
  const container = document.getElementById('fairnessReport');
  const fairness = stats.fairness || {};
  
  let scoreColor = '#27ae60';
  if (fairness.score < 40) scoreColor = '#e74c3c';
  else if (fairness.score < 60) scoreColor = '#f39c12';
  
  container.innerHTML = `
    <div class="fairness-header">
      <div class="fairness-score-display" style="color: ${scoreColor}">
        <span class="big-score">${fairness.score}</span>
        <span class="score-label">/100</span>
      </div>
      <div class="fairness-info">
        <h3>${fairness.levelLabel || '评估中'}</h3>
        <p class="fairness-desc">
          ${fairness.level === 'excellent' ? '任务分配非常公平，每个人的贡献相当。' :
            fairness.level === 'good' ? '任务分配较为公平，整体情况良好。' :
            fairness.level === 'fair' ? '任务分配存在一些不平衡，建议关注。' :
            '任务分配严重不平衡，需要及时调整。'}
        </p>
      </div>
    </div>
    
    ${fairness.issues && fairness.issues.length > 0 ? `
      <div class="issues-section">
        <h4>⚠️ 问题诊断</h4>
        <ul class="issues-list">
          ${fairness.issues.map(issue => `
            <li class="issue-${issue.severity}">
              <strong>${issue.type === 'tasks' ? '任务不均' : 
                issue.type === 'points' ? '积分不均' : 
                issue.type === 'completion' ? '完成率低' : issue.type}</strong>
              <br>
              ${issue.message}
            </li>
          `).join('')}
        </ul>
      </div>
    ` : ''}
    
    ${fairness.recommendations && fairness.recommendations.length > 0 ? `
      <div class="recommendations-section">
        <h4>💡 改进建议</h4>
        <ul class="recommendations-list">
          ${fairness.recommendations.map(rec => `<li>${rec}</li>`).join('')}
        </ul>
      </div>
    ` : ''}
  `;
}

async function loadMonthlyTrends() {
  const trends = await apiRequest('/statistics/monthly');
  const container = document.getElementById('monthlyTrends');
  
  if (!trends || trends.length === 0) {
    container.innerHTML = '<p class="empty-text">暂无数据</p>';
    return;
  }
  
  container.innerHTML = trends.slice(0, 6).map(month => `
    <div class="month-trend">
      <div class="month-header">
        <h4>${month.monthLabel}</h4>
        <span class="month-completed">${month.totalCompleted}/${month.totalAssigned} 完成</span>
      </div>
      <div class="month-progress">
        <div class="month-progress-bar" 
          style="width: ${month.completionRate}%;
          background: ${month.completionRate >= 80 ? '#27ae60' : 
            month.completionRate >= 50 ? '#f39c12' : '#e74c3c'}"></div>
      </div>
      <div class="month-stats">
        <span>总积分: ${month.totalWeight}</span>
        <span>完成率: ${month.completionRate}%</span>
      </div>
    </div>
  `).join('');
}

// ============ 房东视角 ============

async function loadLandlord() {
  const dashboard = await apiRequest('/landlord/dashboard');
  
  if (!dashboard) {
    showToast('加载失败', 'error');
    return;
  }
  
  renderHouseHealth(dashboard.healthStatus);
  
  document.getElementById('todayTaskCount').textContent = dashboard.today.totalTasks;
  document.getElementById('todayCompleted').textContent = dashboard.today.completedTasks;
  document.getElementById('pendingCount').textContent = dashboard.pendingTasks;
  document.getElementById('overdueCount').textContent = dashboard.overdueTasks;
  
  renderMemberActivity(dashboard.memberActivity);
  renderRecentReminders(dashboard.recentReminders);
  await loadLandlordAlerts();
}

function renderHouseHealth(health) {
  const scoreEl = document.getElementById('healthScore');
  const levelEl = document.getElementById('healthLevel');
  const statusEl = document.getElementById('healthStatus');
  const circleEl = document.getElementById('healthScoreCircle');
  
  if (!health) {
    scoreEl.textContent = '-';
    levelEl.textContent = '暂无数据';
    statusEl.textContent = '';
    return;
  }
  
  scoreEl.textContent = health.score;
  levelEl.textContent = health.levelLabel;
  
  const colorMap = {
    green: '#27ae60',
    blue: '#3498db',
    yellow: '#f39c12',
    red: '#e74c3c'
  };
  circleEl.style.borderColor = colorMap[health.color] || '#95a5a6';
  
  const statusText = health.strengths && health.strengths.length > 0 
    ? health.strengths[0] 
    : '请查看建议以改善房屋状况';
  statusEl.textContent = statusText;
  
  const recContainer = document.getElementById('healthRecommendations');
  if (health.recommendations) {
    recContainer.innerHTML = health.recommendations.map(rec => 
      `<p class="recommendation-item">• ${rec}</p>`
    ).join('');
  }
}

function renderMemberActivity(activity) {
  const container = document.getElementById('memberActivityList');
  
  if (!activity || activity.length === 0) {
    container.innerHTML = '<p class="empty-text">暂无数据</p>';
    return;
  }
  
  container.innerHTML = activity.map(member => {
    const levelColors = {
      very_active: '#27ae60',
      active: '#2ecc71',
      moderate: '#f39c12',
      inactive: '#e74c3c'
    };
    const levelEmojis = {
      very_active: '🔥',
      active: '✅',
      moderate: '⏳',
      inactive: '⚠️'
    };
    
    return `
      <div class="activity-item">
        <div class="activity-icon" style="background: ${levelColors[member.activityLevel]}">
          ${levelEmojis[member.activityLevel]}
        </div>
        <div class="activity-info">
          <h4>${member.memberName}</h4>
          <p>活跃度: ${member.activityLabel}</p>
          <p>近7天: ${member.lastWeekTasks} 个任务 | ${member.lastWeekPoints} 积分</p>
          ${member.lastActivity ? `<p>最后活跃: ${formatDateTime(member.lastActivity)}</p>` : '<p>暂无活动记录</p>'}
        </div>
        <div class="activity-points">
          <span class="big-points">${member.totalPoints}</span>
          <span class="small-label">总积分</span>
        </div>
      </div>
    `;
  }).join('');
}

async function loadLandlordAlerts() {
  const alertsData = await apiRequest('/landlord/alerts');
  const container = document.getElementById('landlordAlerts');
  
  if (!alertsData || alertsData.total === 0) {
    container.innerHTML = '<p class="empty-text">✓ 一切正常，没有预警</p>';
    return;
  }
  
  const severityStyles = {
    high: 'alert-high',
    medium: 'alert-medium',
    low: 'alert-low',
    info: 'alert-info'
  };
  
  container.innerHTML = alertsData.alerts.map(alert => `
    <div class="alert-item ${severityStyles[alert.severity] || 'alert-info'}">
      <div class="alert-icon">
        ${alert.severity === 'high' ? '🚨' : 
          alert.severity === 'medium' ? '⚠️' : 
          alert.severity === 'info' ? 'ℹ️' : '📋'}
      </div>
      <div class="alert-content">
        <p>${alert.message}</p>
        ${alert.daysOverdue ? `<small>逾期 ${alert.daysOverdue} 天</small>` : ''}
      </div>
    </div>
  `).join('');
}

function renderRecentReminders(reminders) {
  const container = document.getElementById('recentRemindersList');
  
  if (!reminders || reminders.length === 0) {
    container.innerHTML = '<p class="empty-text">暂无提醒记录</p>';
    return;
  }
  
  container.innerHTML = reminders.map(r => `
    <div class="reminder-item">
      <div class="reminder-info">
        <h5>🔔 ${r.taskName}</h5>
        <p>${r.memberName} - ${r.message}</p>
      </div>
      <span class="reminder-time">${formatDateTime(r.createdAt)}</span>
    </div>
  `).join('');
}

// ============ 事件监听 ============

document.getElementById('selectMemberForCoupons').addEventListener('change', (e) => {
  loadMemberCoupons(e.target.value);
});

async function init() {
  await loadNotifications();
  await loadDashboard();
  
  setInterval(() => {
    loadNotifications();
  }, 30000);
}

init();
