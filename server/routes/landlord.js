const express = require('express');
const router = express.Router();
const { readData } = require('../utils/fileStorage');

router.get('/dashboard', async (req, res) => {
  const members = readData('members.json');
  const tasks = readData('tasks.json');
  const schedule = readData('schedule.json');
  const records = readData('records.json');
  const points = readData('points.json');
  const reminders = readData('reminders.json');
  const coupons = readData('coupons.json');
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - today.getDay());
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  
  let thisWeekTasks = 0;
  let thisWeekCompleted = 0;
  let todayTasks = 0;
  let todayCompleted = 0;
  
  let allTasks = 0;
  let allCompleted = 0;
  let allExempted = 0;
  
  schedule.forEach(week => {
    week.assignments.forEach(assignment => {
      const taskDate = new Date(assignment.date);
      taskDate.setHours(0, 0, 0, 0);
      
      allTasks++;
      
      if (assignment.status === 'completed') allCompleted++;
      if (assignment.status === 'exempted') allExempted++;
      
      if (taskDate.getTime() >= weekStart.getTime() && taskDate.getTime() <= weekEnd.getTime()) {
        thisWeekTasks++;
        if (assignment.status === 'completed' || assignment.status === 'exempted') thisWeekCompleted++;
      }
      
      if (taskDate.getTime() === today.getTime()) {
        todayTasks++;
        if (assignment.status === 'completed' || assignment.status === 'exempted') todayCompleted++;
      }
    });
  });
  
  const last7DaysStart = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
  const recentRecords = records.filter(r => {
    const completed = new Date(r.completedAt);
    return completed >= last7DaysStart && completed <= today;
  });
  
  const memberActivity = members.map(member => {
    const memberRecords = recentRecords.filter(r => r.memberId === member.id);
    const memberPoints = points.find(p => p.memberId === member.id);
    const memberCoupons = coupons.filter(c => c.memberId === member.id);
    
    const lastRecord = memberRecords.length > 0 
      ? new Date(memberRecords[0].completedAt) 
      : null;
    
    const daysSinceLastActivity = lastRecord 
      ? Math.floor((today - lastRecord) / (1000 * 60 * 60 * 24))
      : null;
    
    let activityLevel = 'inactive';
    if (memberRecords.length >= 5) activityLevel = 'very_active';
    else if (memberRecords.length >= 3) activityLevel = 'active';
    else if (memberRecords.length >= 1) activityLevel = 'moderate';
    
    return {
      memberId: member.id,
      memberName: member.name,
      lastActivity: lastRecord ? lastRecord.toISOString() : null,
      daysSinceLastActivity,
      lastWeekTasks: memberRecords.length,
      lastWeekPoints: memberRecords.reduce((sum, r) => sum + r.taskWeight, 0),
      totalPoints: memberPoints ? memberPoints.totalPoints : 0,
      couponsRedeemed: memberCoupons.length,
      couponsUsed: memberCoupons.filter(c => c.status === 'used').length,
      activityLevel,
      activityLabel: {
        very_active: '非常活跃',
        active: '活跃',
        moderate: '一般',
        inactive: '不活跃'
      }[activityLevel]
    };
  });
  
  memberActivity.sort((a, b) => {
    const levelOrder = { very_active: 4, active: 3, moderate: 2, inactive: 1 };
    return levelOrder[b.activityLevel] - levelOrder[a.activityLevel];
  });
  
  const pendingTasks = schedule.reduce((sum, week) => {
    return sum + week.assignments.filter(a => a.status === 'pending').length;
  }, 0);
  
  const overdueTasks = schedule.reduce((sum, week) => {
    return sum + week.assignments.filter(a => {
      if (a.status !== 'pending') return false;
      const taskDate = new Date(a.date);
      taskDate.setHours(0, 0, 0, 0);
      return taskDate < today;
    }).length;
  }, 0);
  
  const recentReminders = reminders.slice(0, 10);
  
  const healthStatus = calculateHouseHealth(memberActivity, allTasks, allCompleted, pendingTasks, overdueTasks);
  
  const dashboard = {
    generatedAt: new Date().toISOString(),
    summary: {
      totalMembers: members.length,
      totalTasks: tasks.length,
      allTasks,
      allCompleted,
      allExempted,
      completionRate: allTasks > 0 ? Math.round(allCompleted / allTasks * 100) : 0
    },
    today: {
      totalTasks: todayTasks,
      completedTasks: todayCompleted,
      pendingTasks: todayTasks - todayCompleted,
      completionRate: todayTasks > 0 ? Math.round(todayCompleted / todayTasks * 100) : 0
    },
    thisWeek: {
      totalTasks: thisWeekTasks,
      completedTasks: thisWeekCompleted,
      pendingTasks: thisWeekTasks - thisWeekCompleted,
      completionRate: thisWeekTasks > 0 ? Math.round(thisWeekCompleted / thisWeekTasks * 100) : 0
    },
    pendingTasks,
    overdueTasks,
    memberActivity,
    recentReminders,
    healthStatus
  };
  
  res.json(dashboard);
});

function calculateHouseHealth(memberActivity, allTasks, allCompleted, pendingTasks, overdueTasks) {
  let score = 100;
  let issues = [];
  let strengths = [];
  
  const completionRate = allTasks > 0 ? allCompleted / allTasks : 0;
  
  if (completionRate < 0.5) {
    score -= 30;
    issues.push({ type: 'completion', severity: 'high', message: '任务完成率过低，需要关注' });
  } else if (completionRate < 0.7) {
    score -= 15;
    issues.push({ type: 'completion', severity: 'medium', message: '任务完成率一般，建议提升' });
  } else {
    strengths.push('任务完成率良好');
  }
  
  if (overdueTasks > 0) {
    score -= Math.min(20, overdueTasks * 5);
    issues.push({ type: 'overdue', severity: 'high', message: `有${overdueTasks}个逾期任务` });
  }
  
  const inactiveMembers = memberActivity.filter(m => m.activityLevel === 'inactive').length;
  const moderateMembers = memberActivity.filter(m => m.activityLevel === 'moderate').length;
  
  if (inactiveMembers > memberActivity.length * 0.3) {
    score -= 20;
    issues.push({ type: 'activity', severity: 'high', message: '部分成员活跃度低' });
  } else if (moderateMembers > memberActivity.length * 0.3) {
    score -= 10;
    issues.push({ type: 'activity', severity: 'medium', message: '部分成员活跃度一般' });
  }
  
  if (memberActivity.every(m => m.activityLevel === 'very_active' || m.activityLevel === 'active')) {
    strengths.push('所有成员都很活跃');
  }
  
  score = Math.max(0, score);
  
  let level = 'good';
  let color = 'green';
  if (score >= 80) {
    level = 'excellent';
    color = 'green';
  } else if (score >= 60) {
    level = 'good';
    color = 'blue';
  } else if (score >= 40) {
    level = 'fair';
    color = 'yellow';
  } else {
    level = 'poor';
    color = 'red';
  }
  
  return {
    score,
    level,
    color,
    levelLabel: {
      excellent: '优秀',
      good: '良好',
      fair: '一般',
      poor: '需要关注'
    }[level],
    issues,
    strengths,
    recommendations: generateRecommendations(issues)
  };
}

function generateRecommendations(issues) {
  const recommendations = [];
  
  const hasCompletionIssue = issues.some(i => i.type === 'completion');
  const hasOverdueIssue = issues.some(i => i.type === 'overdue');
  const hasActivityIssue = issues.some(i => i.type === 'activity');
  
  if (hasCompletionIssue) {
    recommendations.push('建议检查任务分配是否合理，可以考虑调整排班');
    recommendations.push('设置每周固定时间提醒大家完成任务');
  }
  
  if (hasOverdueIssue) {
    recommendations.push('优先处理逾期任务，可以考虑使用免做券');
    recommendations.push('检查提醒频率是否足够');
  }
  
  if (hasActivityIssue) {
    recommendations.push('可以考虑设置激励机制');
    recommendations.push('定期组织室友会议了解情况');
  }
  
  if (recommendations.length === 0) {
    recommendations.push('继续保持当前良好的协作氛围');
    recommendations.push('可以考虑增加奖励优秀成员');
  }
  
  return recommendations;
}

router.get('/activity/:memberId', (req, res) => {
  const { memberId } = req.params;
  const members = readData('members.json');
  const records = readData('records.json');
  const points = readData('points.json');
  const coupons = readData('coupons.json');
  
  const member = members.find(m => m.id === parseInt(memberId));
  
  if (!member) {
    return res.status(404).json({ error: '成员不存在' });
  }
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const memberRecords = records.filter(r => r.memberId === parseInt(memberId));
  const memberPoints = points.find(p => p.memberId === parseInt(memberId));
  const memberCoupons = coupons.filter(c => c.memberId === parseInt(memberId));
  
  const last30Days = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
  const last30DaysRecords = memberRecords.filter(r => {
    const completed = new Date(r.completedAt);
    return completed >= last30Days;
  });
  
  const last7Days = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
  const last7DaysRecords = memberRecords.filter(r => {
    const completed = new Date(r.completedAt);
    return completed >= last7Days;
  });
  
  const lastRecord = memberRecords.length > 0 
    ? memberRecords.sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt))[0]
    : null;
  
  const dailyStats = [];
  for (let d = 6; d >= 0; d--) {
    const day = new Date(today);
    day.setDate(today.getDate() - d);
    day.setHours(0, 0, 0, 0);
    const dayEnd = new Date(day);
    dayEnd.setHours(23, 59, 59, 999);
    
    const dayRecords = last30DaysRecords.filter(r => {
      const completed = new Date(r.completedAt);
      return completed >= day && completed <= dayEnd;
    });
    
    dailyStats.push({
      date: day.toISOString(),
      dateLabel: `${day.getMonth() + 1}/${day.getDate()}`,
      tasks: dayRecords.length,
      points: dayRecords.reduce((sum, r) => sum + r.taskWeight, 0)
    });
  }
  
  const onTimeRate = last30DaysRecords.length > 0 
    ? Math.round(last30DaysRecords.filter(r => r.isOnTime).length / last30DaysRecords.length * 100)
    : 0;
  
  const activity = {
    memberId: member.id,
    memberName: member.name,
    currentPoints: memberPoints ? memberPoints.totalPoints : 0,
    totalTasks: memberRecords.length,
    totalPoints: memberRecords.reduce((sum, r) => sum + r.taskWeight, 0),
    last30Days: {
      tasks: last30DaysRecords.length,
      points: last30DaysRecords.reduce((sum, r) => sum + r.taskWeight, 0),
      onTimeRate
    },
    last7Days: {
      tasks: last7DaysRecords.length,
      points: last7DaysRecords.reduce((sum, r) => sum + r.taskWeight, 0)
    },
    lastActivity: lastRecord ? lastRecord.completedAt : null,
    coupons: {
      total: memberCoupons.length,
      available: memberCoupons.filter(c => c.status === 'available').length,
      used: memberCoupons.filter(c => c.status === 'used').length,
      expired: memberCoupons.filter(c => c.status === 'expired').length
    },
    dailyStats,
    recentRecords: memberRecords.slice(0, 10)
  };
  
  res.json(activity);
});

router.get('/tasks/overview', (req, res) => {
  const schedule = readData('schedule.json');
  const tasks = readData('tasks.json');
  const records = readData('records.json');
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const taskStats = tasks.map(task => {
    const taskRecords = records.filter(r => r.taskId === task.id);
    const totalAssigned = schedule.reduce((sum, week) => {
      return sum + week.assignments.filter(a => a.taskId === task.id).length;
    }, 0);
    
    const pendingCount = schedule.reduce((sum, week) => {
      return sum + week.assignments.filter(a => a.taskId === task.id && a.status === 'pending').length;
    }, 0);
    
    return {
      taskId: task.id,
      taskName: task.name,
      taskWeight: task.weight,
      totalAssigned,
      totalCompleted: taskRecords.length,
      pending: pendingCount,
      totalPoints: taskRecords.reduce((sum, r) => sum + r.taskWeight, 0)
    };
  });
  
  taskStats.sort((a, b) => b.totalAssigned - a.totalAssigned);
  
  const last14Days = new Date(today.getTime() - 14 * 24 * 60 * 60 * 1000);
  const recentTasks = {};
  for (let d = 13; d >= 0; d--) {
    const day = new Date(today);
    day.setDate(today.getDate() - d);
    const dayEnd = new Date(day);
    dayEnd.setHours(23, 59, 59, 999);
    
    const dayStr = `${day.getMonth() + 1}/${day.getDate()}`;
    const dayRecords = records.filter(r => {
      const completed = new Date(r.completedAt);
      return completed >= last14Days;
    });
    
    recentTasks[dayStr] = dayRecords.length;
  }
  
  res.json({
    taskStats,
    recentTasks,
    generatedAt: new Date().toISOString()
  });
});

router.get('/alerts', (req, res) => {
  const schedule = readData('schedule.json');
  const members = readData('members.json');
  const reminders = readData('reminders.json');
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const alerts = [];
  
  const overdueAssignments = [];
  schedule.forEach(week => {
    week.assignments.forEach(assignment => {
      if (assignment.status === 'pending') {
        const taskDate = new Date(assignment.date);
        taskDate.setHours(0, 0, 0, 0);
        
        const daysOverdue = Math.floor((today - taskDate) / (1000 * 60 * 60 * 24));
        
        if (daysOverdue > 0) {
          const member = members.find(m => m.id === assignment.memberId);
          overdueAssignments.push({
            type: 'overdue_task',
            severity: 'high',
            message: `${member ? member.name : '未知成员'}的任务【${assignment.taskName}】已逾期${daysOverdue}天`,
            assignment,
            daysOverdue
          });
        }
      }
    });
  });
  
  alerts.push(...overdueAssignments);
  
  const todayStart = new Date(today);
  const todayEnd = new Date(today);
  todayEnd.setHours(23, 59, 59, 999);
  
  const todayReminders = reminders.filter(r => {
    const created = new Date(r.createdAt);
    return created >= todayStart && created <= todayEnd;
  });
  
  if (todayReminders.length > 0) {
    alerts.push({
      type: 'reminder_count',
      severity: 'info',
      message: `今日已发送${todayReminders.length}条任务提醒`,
      count: todayReminders.length
    });
  }
  
  const memberActivity = [];
  const sevenDaysAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
  
  members.forEach(member => {
    const memberReminders = reminders.filter(r => r.memberId === member.id && new Date(r.createdAt) >= sevenDaysAgo);
    const hasRecentReminders = memberReminders.length;
    
    if (hasRecentReminders >= 5) {
      memberActivity.push({
        type: 'member_reminder_high',
        severity: 'medium',
        message: `${member.name}近7天收到${hasRecentReminders}条提醒，可能需要关注`,
        memberId: member.id,
        memberName: member.name,
        reminderCount: hasRecentReminders
      });
    }
  });
  
  alerts.push(...memberActivity);
  
  alerts.sort((a, b) => {
    const severityOrder = { high: 3, medium: 2, low: 1, info: 0 };
    return severityOrder[b.severity] - severityOrder[a.severity];
  });
  
  res.json({
    alerts,
    total: alerts.length,
    highPriority: alerts.filter(a => a.severity === 'high').length,
    generatedAt: new Date().toISOString()
  });
});

module.exports = router;
