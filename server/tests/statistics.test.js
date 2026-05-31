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

function getQuarterRange(year, quarter) {
  const startMonth = (quarter - 1) * 3;
  const startDate = new Date(year, startMonth, 1);
  const endDate = new Date(year, startMonth + 3, 0);
  return { startDate, endDate };
}

function getCurrentQuarter(date = new Date()) {
  return {
    year: date.getFullYear(),
    quarter: Math.floor(date.getMonth() / 3) + 1
  };
}

function calculateCompletionRate(completed, total) {
  if (total === 0) return 0;
  return Math.round((completed / total) * 100);
}

function calculateFairnessScore(taskDistribution, memberCount) {
  if (memberCount === 0) return 100;
  
  const tasks = taskDistribution.map(t => t.totalTasks || 0);
  const avg = tasks.reduce((a, b) => a + b, 0) / memberCount;
  
  if (avg === 0) return 100;
  
  const deviations = tasks.map(t => Math.abs(t - avg) / avg);
  const avgDeviation = deviations.reduce((a, b) => a + b, 0) / memberCount;
  
  const score = Math.max(0, 100 - avgDeviation * 50);
  return Math.round(score);
}

function getFairnessLevel(score) {
  if (score >= 80) return { level: 'excellent', label: '优秀', color: 'green' };
  if (score >= 60) return { level: 'good', label: '良好', color: 'blue' };
  if (score >= 40) return { level: 'fair', label: '一般', color: 'yellow' };
  return { level: 'poor', label: '需要关注', color: 'red' };
}

function identifyIssues(taskDistribution, memberCount) {
  const issues = [];
  
  if (memberCount < 2) return issues;
  
  const tasks = taskDistribution.map(t => t.totalTasks || 0);
  const avg = tasks.reduce((a, b) => a + b, 0) / memberCount;
  
  const taskVariance = Math.max(...tasks) - Math.min(...tasks);
  if (taskVariance > avg * 0.5 && avg > 0) {
    issues.push({
      type: 'tasks',
      severity: taskVariance > avg ? 'high' : 'medium',
      message: '任务分配存在较大差异'
    });
  }
  
  const weights = taskDistribution.map(t => t.totalWeight || 0);
  const avgWeight = weights.reduce((a, b) => a + b, 0) / memberCount;
  const weightVariance = Math.max(...weights) - Math.min(...weights);
  
  if (weightVariance > avgWeight * 0.5 && avgWeight > 0) {
    issues.push({
      type: 'points',
      severity: weightVariance > avgWeight ? 'high' : 'medium',
      message: '积分分配存在较大差异'
    });
  }
  
  const lowCompletion = taskDistribution.filter(t => 
    (t.completedTasks || 0) / Math.max(t.totalTasks || 1, 1) < 0.5
  );
  
  if (lowCompletion.length > 0) {
    issues.push({
      type: 'completion',
      severity: lowCompletion.length > memberCount * 0.3 ? 'high' : 'medium',
      message: `有${lowCompletion.length}个成员完成率低于50%`
    });
  }
  
  return issues;
}

function generateRecommendations(issues) {
  const recommendations = [];
  
  const hasTaskIssue = issues.some(i => i.type === 'tasks');
  const hasPointIssue = issues.some(i => i.type === 'points');
  const hasCompletionIssue = issues.some(i => i.type === 'completion');
  
  if (hasTaskIssue) {
    recommendations.push('建议检查任务分配是否合理，可以考虑重新排班');
    recommendations.push('可以考虑轮换较累的任务');
  }
  
  if (hasPointIssue) {
    recommendations.push('建议检查任务权重设置是否合理');
    recommendations.push('可以考虑设置额外的激励机制');
  }
  
  if (hasCompletionIssue) {
    recommendations.push('建议关注完成率低的成员，了解原因');
    recommendations.push('可以考虑使用免做券或调整任务量');
  }
  
  if (recommendations.length === 0) {
    recommendations.push('继续保持当前良好的协作氛围');
    recommendations.push('可以考虑增加奖励优秀成员的机制');
  }
  
  return recommendations;
}

describe('季度统计模块测试', () => {
  
  describe('季度范围计算', () => {
    
    test('Q1应该是1-3月', () => {
      const { startDate, endDate } = getQuarterRange(2026, 1);
      assertEqual(startDate.getMonth(), 0);
      assertEqual(endDate.getMonth(), 2);
    });
    
    test('Q2应该是4-6月', () => {
      const { startDate, endDate } = getQuarterRange(2026, 2);
      assertEqual(startDate.getMonth(), 3);
      assertEqual(endDate.getMonth(), 5);
    });
    
    test('Q3应该是7-9月', () => {
      const { startDate, endDate } = getQuarterRange(2026, 3);
      assertEqual(startDate.getMonth(), 6);
      assertEqual(endDate.getMonth(), 8);
    });
    
    test('Q4应该是10-12月', () => {
      const { startDate, endDate } = getQuarterRange(2026, 4);
      assertEqual(startDate.getMonth(), 9);
      assertEqual(endDate.getMonth(), 11);
    });
  });
  
  describe('完成率计算', () => {
    
    test('完全完成时完成率应该是100%', () => {
      assertEqual(calculateCompletionRate(10, 10), 100);
    });
    
    test('完成一半时完成率应该是50%', () => {
      assertEqual(calculateCompletionRate(5, 10), 50);
    });
    
    test('没有任务时完成率应该是0%', () => {
      assertEqual(calculateCompletionRate(0, 0), 0);
    });
    
    test('完成3/7时应该是43%', () => {
      assertEqual(calculateCompletionRate(3, 7), 43);
    });
    
    test('完成率应该取整数', () => {
      assertEqual(calculateCompletionRate(1, 3), 33);
      assertEqual(calculateCompletionRate(2, 3), 67);
    });
  });
  
  describe('公平性评分', () => {
    
    test('所有成员任务数相同时公平性应该是100分', () => {
      const distribution = [
        { totalTasks: 10, totalWeight: 20 },
        { totalTasks: 10, totalWeight: 20 },
        { totalTasks: 10, totalWeight: 20 }
      ];
      const score = calculateFairnessScore(distribution, 3);
      assertEqual(score, 100);
    });
    
    test('只有1个成员时公平性应该是100分', () => {
      const distribution = [
        { totalTasks: 10, totalWeight: 20 }
      ];
      const score = calculateFairnessScore(distribution, 1);
      assertEqual(score, 100);
    });
    
    test('任务差异较大时公平性应该较低', () => {
      const distribution = [
        { totalTasks: 25, totalWeight: 50 },
        { totalTasks: 5, totalWeight: 10 }
      ];
      const score = calculateFairnessScore(distribution, 2);
      assertTrue(score < 70, `任务差异大时公平性应该低于70分，实际是${score}分`);
    });
    
    test('没有任务时公平性应该是100分', () => {
      const distribution = [
        { totalTasks: 0, totalWeight: 0 },
        { totalTasks: 0, totalWeight: 0 }
      ];
      const score = calculateFairnessScore(distribution, 2);
      assertEqual(score, 100);
    });
  });
  
  describe('公平性等级', () => {
    
    test('80分及以上应该是优秀', () => {
      const level = getFairnessLevel(90);
      assertEqual(level.level, 'excellent');
      assertEqual(level.label, '优秀');
      assertEqual(level.color, 'green');
    });
    
    test('60-79分应该是良好', () => {
      const level = getFairnessLevel(70);
      assertEqual(level.level, 'good');
      assertEqual(level.label, '良好');
      assertEqual(level.color, 'blue');
    });
    
    test('40-59分应该是一般', () => {
      const level = getFairnessLevel(50);
      assertEqual(level.level, 'fair');
      assertEqual(level.label, '一般');
      assertEqual(level.color, 'yellow');
    });
    
    test('40分以下应该是需要关注', () => {
      const level = getFairnessLevel(30);
      assertEqual(level.level, 'poor');
      assertEqual(level.label, '需要关注');
      assertEqual(level.color, 'red');
    });
  });
  
  describe('问题诊断', () => {
    
    test('成员少于2人时不应该有问题', () => {
      const issues = identifyIssues([{ totalTasks: 10 }], 1);
      assertEqual(issues.length, 0);
    });
    
    test('任务差异大时应该有任务不均问题', () => {
      const distribution = [
        { totalTasks: 10, totalWeight: 20 },
        { totalTasks: 2, totalWeight: 4 }
      ];
      const issues = identifyIssues(distribution, 2);
      const taskIssue = issues.find(i => i.type === 'tasks');
      assertTrue(taskIssue !== undefined, '应该有任务不均问题');
    });
    
    test('积分差异大时应该有积分不均问题', () => {
      const distribution = [
        { totalTasks: 6, totalWeight: 20 },
        { totalTasks: 6, totalWeight: 5 }
      ];
      const issues = identifyIssues(distribution, 2);
      const pointIssue = issues.find(i => i.type === 'points');
      assertTrue(pointIssue !== undefined, '应该有积分不均问题');
    });
    
    test('成员完成率低时应该有完成率问题', () => {
      const distribution = [
        { totalTasks: 10, completedTasks: 3 },
        { totalTasks: 10, completedTasks: 9 }
      ];
      const issues = identifyIssues(distribution, 2);
      const completionIssue = issues.find(i => i.type === 'completion');
      assertTrue(completionIssue !== undefined, '应该有完成率问题');
    });
    
    test('任务均衡时不应该有任务不均问题', () => {
      const distribution = [
        { totalTasks: 5, totalWeight: 10 },
        { totalTasks: 5, totalWeight: 10 },
        { totalTasks: 5, totalWeight: 10 }
      ];
      const issues = identifyIssues(distribution, 3);
      const taskIssue = issues.find(i => i.type === 'tasks');
      assertTrue(taskIssue === undefined, '任务均衡时不应该有任务不均问题');
    });
  });
  
  describe('改进建议', () => {
    
    test('没有问题时应该有通用建议', () => {
      const recs = generateRecommendations([]);
      assertTrue(recs.length > 0);
    });
    
    test('有任务不均时应该有排班相关建议', () => {
      const recs = generateRecommendations([{ type: 'tasks' }]);
      const scheduleAdvice = recs.find(r => r.includes('排班') || r.includes('轮换'));
      assertTrue(scheduleAdvice !== undefined, '应该有排班相关建议');
    });
    
    test('有完成率问题时应该有成员关注建议', () => {
      const recs = generateRecommendations([{ type: 'completion' }]);
      const memberAdvice = recs.find(r => r.includes('成员') || r.includes('免做券'));
      assertTrue(memberAdvice !== undefined, '应该有成员关注建议');
    });
    
    test('多种问题时应该有多种建议', () => {
      const recs = generateRecommendations([
        { type: 'tasks' },
        { type: 'points' },
        { type: 'completion' }
      ]);
      assertTrue(recs.length >= 4, '多种问题时应该有多种建议');
    });
  });
  
  describe('当前季度计算', () => {
    
    test('5月应该属于Q2', () => {
      const may = new Date(2026, 4, 11);
      const quarter = getCurrentQuarter(may);
      assertEqual(quarter.year, 2026);
      assertEqual(quarter.quarter, 2);
    });
    
    test('1月应该属于Q1', () => {
      const jan = new Date(2026, 0, 1);
      const quarter = getCurrentQuarter(jan);
      assertEqual(quarter.quarter, 1);
    });
    
    test('12月应该属于Q4', () => {
      const dec = new Date(2026, 11, 31);
      const quarter = getCurrentQuarter(dec);
      assertEqual(quarter.quarter, 4);
    });
  });
});
