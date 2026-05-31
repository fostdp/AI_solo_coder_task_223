const fs = require('fs');
const path = require('path');
const {
  TEST_DATA_DIR,
  getTestDataPath,
  createMockFileStorage,
  createTestMembers,
  runTest,
  assertEqual,
  assertTrue,
  assertFalse
} = require('./testUtils');

function getActivityLevel(last7DaysTasks) {
  if (last7DaysTasks >= 5) return 'very_active';
  if (last7DaysTasks >= 3) return 'active';
  if (last7DaysTasks >= 1) return 'moderate';
  return 'inactive';
}

function getActivityLabel(level) {
  const labels = {
    very_active: '非常活跃',
    active: '活跃',
    moderate: '一般',
    inactive: '不活跃'
  };
  return labels[level] || '未知';
}

function calculateHouseHealth(memberActivity, completionRate, overdueTasks, totalMembers) {
  let score = 100;
  const issues = [];
  const strengths = [];
  
  if (completionRate < 0.5) {
    score -= 30;
    issues.push({ type: 'completion', severity: 'high', message: '任务完成率过低' });
  } else if (completionRate < 0.7) {
    score -= 15;
    issues.push({ type: 'completion', severity: 'medium', message: '任务完成率一般' });
  } else {
    strengths.push('任务完成率良好');
  }
  
  if (overdueTasks > 0) {
    score -= Math.min(20, overdueTasks * 5);
    issues.push({ type: 'overdue', severity: 'high', message: `有${overdueTasks}个逾期任务` });
  }
  
  const inactiveMembers = memberActivity.filter(m => m.activityLevel === 'inactive').length;
  const moderateMembers = memberActivity.filter(m => m.activityLevel === 'moderate').length;
  
  if (totalMembers > 0) {
    if (inactiveMembers > totalMembers * 0.3) {
      score -= 20;
      issues.push({ type: 'activity', severity: 'high', message: '部分成员活跃度低' });
    } else if (moderateMembers > totalMembers * 0.3) {
      score -= 10;
      issues.push({ type: 'activity', severity: 'medium', message: '部分成员活跃度一般' });
    }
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
    issues,
    strengths
  };
}

function generateLandlordRecommendations(issues) {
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

function calculateOverdueTasks(assignments, today) {
  const todayDate = new Date(today);
  todayDate.setHours(0, 0, 0, 0);
  
  return assignments.filter(a => {
    if (a.status !== 'pending') return false;
    const taskDate = new Date(a.date);
    taskDate.setHours(0, 0, 0, 0);
    return taskDate < todayDate;
  }).length;
}

function getAlertSeverity(daysOverdue, reminderCount) {
  if (daysOverdue > 3) return 'high';
  if (daysOverdue > 0) return 'medium';
  if (reminderCount >= 5) return 'medium';
  return 'info';
}

describe('房东视角模块测试', () => {
  
  describe('活跃度等级', () => {
    
    test('近7天完成5个任务以上应该是非常活跃', () => {
      assertEqual(getActivityLevel(5), 'very_active');
      assertEqual(getActivityLevel(10), 'very_active');
    });
    
    test('近7天完成3-4个任务应该是活跃', () => {
      assertEqual(getActivityLevel(3), 'active');
      assertEqual(getActivityLevel(4), 'active');
    });
    
    test('近7天完成1-2个任务应该是一般', () => {
      assertEqual(getActivityLevel(1), 'moderate');
      assertEqual(getActivityLevel(2), 'moderate');
    });
    
    test('近7天没有完成任务应该是不活跃', () => {
      assertEqual(getActivityLevel(0), 'inactive');
    });
  });
  
  describe('活跃度标签', () => {
    
    test('very_active应该显示"非常活跃"', () => {
      assertEqual(getActivityLabel('very_active'), '非常活跃');
    });
    
    test('active应该显示"活跃"', () => {
      assertEqual(getActivityLabel('active'), '活跃');
    });
    
    test('moderate应该显示"一般"', () => {
      assertEqual(getActivityLabel('moderate'), '一般');
    });
    
    test('inactive应该显示"不活跃"', () => {
      assertEqual(getActivityLabel('inactive'), '不活跃');
    });
  });
  
  describe('房屋健康评分', () => {
    
    test('所有条件都很好时健康评分应该是100分', () => {
      const memberActivity = [
        { activityLevel: 'very_active' },
        { activityLevel: 'active' }
      ];
      const health = calculateHouseHealth(memberActivity, 0.9, 0, 2);
      assertEqual(health.score, 100);
      assertEqual(health.level, 'excellent');
      assertEqual(health.color, 'green');
    });
    
    test('完成率50%以下应该扣30分', () => {
      const memberActivity = [
        { activityLevel: 'very_active' },
        { activityLevel: 'active' }
      ];
      const health = calculateHouseHealth(memberActivity, 0.4, 0, 2);
      assertTrue(health.score <= 70);
      const completionIssue = health.issues.find(i => i.type === 'completion');
      assertTrue(completionIssue !== undefined);
      assertEqual(completionIssue.severity, 'high');
    });
    
    test('有逾期任务应该扣分', () => {
      const memberActivity = [
        { activityLevel: 'very_active' },
        { activityLevel: 'active' }
      ];
      const health = calculateHouseHealth(memberActivity, 0.9, 3, 2);
      assertTrue(health.score < 100);
      const overdueIssue = health.issues.find(i => i.type === 'overdue');
      assertTrue(overdueIssue !== undefined);
    });
    
    test('超过30%成员不活跃应该扣分', () => {
      const memberActivity = [
        { activityLevel: 'inactive' },
        { activityLevel: 'very_active' }
      ];
      const health = calculateHouseHealth(memberActivity, 0.9, 0, 2);
      assertTrue(health.score < 100);
      const activityIssue = health.issues.find(i => i.type === 'activity');
      assertTrue(activityIssue !== undefined);
    });
    
    test('健康评分不应该为负数', () => {
      const memberActivity = [
        { activityLevel: 'inactive' },
        { activityLevel: 'inactive' },
        { activityLevel: 'inactive' }
      ];
      const health = calculateHouseHealth(memberActivity, 0.1, 10, 3);
      assertTrue(health.score >= 0);
    });
    
    test('所有成员活跃时应该有优势项', () => {
      const memberActivity = [
        { activityLevel: 'very_active' },
        { activityLevel: 'active' }
      ];
      const health = calculateHouseHealth(memberActivity, 0.9, 0, 2);
      const allActive = health.strengths.find(s => s.includes('活跃'));
      assertTrue(allActive !== undefined);
    });
  });
  
  describe('健康等级', () => {
    
    test('80-100分应该是excellent', () => {
      const memberActivity = [
        { activityLevel: 'very_active' },
        { activityLevel: 'very_active' }
      ];
      const health = calculateHouseHealth(memberActivity, 0.95, 0, 2);
      assertEqual(health.level, 'excellent');
      assertEqual(health.color, 'green');
    });
    
    test('60-79分应该是good', () => {
      const memberActivity = [
        { activityLevel: 'moderate' },
        { activityLevel: 'inactive' },
        { activityLevel: 'active' }
      ];
      const health = calculateHouseHealth(memberActivity, 0.65, 1, 3);
      assertTrue(health.score >= 60 && health.score < 80, 
        `分数应该在60-79之间，实际是${health.score}分`);
      assertEqual(health.level, 'good');
    });
    
    test('40-59分应该是fair', () => {
      const memberActivity = [
        { activityLevel: 'inactive' },
        { activityLevel: 'moderate' }
      ];
      const health = calculateHouseHealth(memberActivity, 0.55, 2, 2);
      assertTrue(health.score >= 40 && health.score < 60);
      assertEqual(health.level, 'fair');
    });
    
    test('40分以下应该是poor', () => {
      const memberActivity = [
        { activityLevel: 'inactive' },
        { activityLevel: 'inactive' }
      ];
      const health = calculateHouseHealth(memberActivity, 0.2, 5, 2);
      assertTrue(health.score < 40);
      assertEqual(health.level, 'poor');
      assertEqual(health.color, 'red');
    });
  });
  
  describe('逾期任务计算', () => {
    
    test('应该正确计算逾期任务数量', () => {
      const today = new Date('2026-05-11');
      const assignments = [
        { status: 'pending', date: '2026-05-09' },
        { status: 'pending', date: '2026-05-10' },
        { status: 'pending', date: '2026-05-11' },
        { status: 'completed', date: '2026-05-01' }
      ];
      
      const overdue = calculateOverdueTasks(assignments, today);
      assertEqual(overdue, 2);
    });
    
    test('已完成任务不应该算逾期', () => {
      const today = new Date('2026-05-11');
      const assignments = [
        { status: 'completed', date: '2026-05-01' },
        { status: 'pending', date: '2026-05-12' }
      ];
      
      const overdue = calculateOverdueTasks(assignments, today);
      assertEqual(overdue, 0);
    });
    
    test('未来的任务不应该算逾期', () => {
      const today = new Date('2026-05-11');
      const assignments = [
        { status: 'pending', date: '2026-05-12' },
        { status: 'pending', date: '2026-05-15' }
      ];
      
      const overdue = calculateOverdueTasks(assignments, today);
      assertEqual(overdue, 0);
    });
  });
  
  describe('预警严重程度', () => {
    
    test('逾期超过3天应该是high', () => {
      const severity = getAlertSeverity(4, 0);
      assertEqual(severity, 'high');
    });
    
    test('逾期1-3天应该是medium', () => {
      assertEqual(getAlertSeverity(1, 0), 'medium');
      assertEqual(getAlertSeverity(3, 0), 'medium');
    });
    
    test('收到5个以上提醒应该是medium', () => {
      assertEqual(getAlertSeverity(0, 5), 'medium');
      assertEqual(getAlertSeverity(0, 10), 'medium');
    });
    
    test('其他情况应该是info', () => {
      assertEqual(getAlertSeverity(0, 2), 'info');
      assertEqual(getAlertSeverity(0, 0), 'info');
    });
  });
  
  describe('房东建议生成', () => {
    
    test('没有问题时应该有通用建议', () => {
      const recs = generateLandlordRecommendations([]);
      assertTrue(recs.length > 0);
    });
    
    test('有完成率问题时应该有排班建议', () => {
      const recs = generateLandlordRecommendations([{ type: 'completion' }]);
      const scheduleAdvice = recs.find(r => r.includes('排班') || r.includes('提醒'));
      assertTrue(scheduleAdvice !== undefined);
    });
    
    test('有逾期问题时应该有免做券建议', () => {
      const recs = generateLandlordRecommendations([{ type: 'overdue' }]);
      const couponAdvice = recs.find(r => r.includes('免做券') || r.includes('提醒频率'));
      assertTrue(couponAdvice !== undefined);
    });
    
    test('有活跃度问题时应该有激励建议', () => {
      const recs = generateLandlordRecommendations([{ type: 'activity' }]);
      const incentiveAdvice = recs.find(r => r.includes('激励') || r.includes('会议'));
      assertTrue(incentiveAdvice !== undefined);
    });
    
    test('多种问题时应该有多种建议', () => {
      const recs = generateLandlordRecommendations([
        { type: 'completion' },
        { type: 'overdue' },
        { type: 'activity' }
      ]);
      assertTrue(recs.length >= 4);
    });
  });
});
