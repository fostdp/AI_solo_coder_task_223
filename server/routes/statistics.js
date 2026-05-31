const express = require('express');
const router = express.Router();
const { readData } = require('../utils/fileStorage');

function getQuarterDateRange(year, quarter) {
  const quarterStartMonths = [0, 3, 6, 9];
  const startMonth = quarterStartMonths[quarter - 1];
  const endMonth = startMonth + 3;
  
  const startDate = new Date(year, startMonth, 1);
  const endDate = new Date(year, endMonth, 0, 23, 59, 59, 999);
  
  return { startDate, endDate };
}

function getCurrentQuarter() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const quarter = Math.floor(month / 3) + 1;
  return { year, quarter };
}

router.get('/quarter/current', (req, res) => {
  const current = getCurrentQuarter();
  res.json(current);
});

router.get('/quarter/:year/:quarter', (req, res) => {
  const { year, quarter } = req.params;
  const { startDate, endDate } = getQuarterDateRange(parseInt(year), parseInt(quarter));
  
  const records = readData('records.json');
  const members = readData('members.json');
  const schedule = readData('schedule.json');
  const points = readData('points.json');
  const coupons = readData('coupons.json');
  
  const quarterRecords = records.filter(r => {
    const completedDate = new Date(r.completedAt);
    return completedDate >= startDate && completedDate <= endDate;
  });
  
  const memberStats = members.map(member => {
    const memberRecords = quarterRecords.filter(r => r.memberId === member.id);
    
    const onTimeRecords = memberRecords.filter(r => r.isOnTime);
    const lateRecords = memberRecords.filter(r => !r.isOnTime);
    
    const totalWeight = memberRecords.reduce((sum, r) => sum + r.taskWeight, 0);
    const onTimeWeight = onTimeRecords.reduce((sum, r) => sum + r.taskWeight, 0);
    
    const memberPoints = points.find(p => p.memberId === member.id);
    const memberCoupons = coupons.filter(c => c.memberId === member.id);
    
    const couponsUsed = memberCoupons.filter(c => c.status === 'used').length;
    const couponsRedeemed = memberCoupons.length;
    
    let totalAssigned = 0;
    let totalCompleted = 0;
    
    schedule.forEach(week => {
      week.assignments.forEach(assignment => {
        if (assignment.memberId === member.id) {
          const taskDate = new Date(assignment.date);
          if (taskDate >= startDate && taskDate <= endDate) {
            totalAssigned++;
            if (assignment.status === 'completed' || assignment.status === 'exempted') {
              totalCompleted++;
            }
          }
        }
      });
    });
    
    const completionRate = totalAssigned > 0 ? (totalCompleted / totalAssigned * 100).toFixed(1) : 0;
    const onTimeRate = memberRecords.length > 0 ? (onTimeRecords.length / memberRecords.length * 100).toFixed(1) : 0;
    
    return {
      memberId: member.id,
      memberName: member.name,
      totalTasks: memberRecords.length,
      totalAssigned,
      totalCompleted,
      completionRate: parseFloat(completionRate),
      onTimeTasks: onTimeRecords.length,
      lateTasks: lateRecords.length,
      onTimeRate: parseFloat(onTimeRate),
      totalPoints: totalWeight,
      onTimePoints: onTimeWeight,
      currentPoints: memberPoints ? memberPoints.totalPoints : 0,
      couponsRedeemed,
      couponsUsed
    };
  });
  
  memberStats.sort((a, b) => b.totalPoints - a.totalPoints);
  memberStats.forEach((stat, index) => stat.rank = index + 1);
  
  const totalTasks = quarterRecords.length;
  const totalWeight = quarterRecords.reduce((sum, r) => sum + r.taskWeight, 0);
  const onTimeTasks = quarterRecords.filter(r => r.isOnTime).length;
  const onTimeRate = totalTasks > 0 ? (onTimeTasks / totalTasks * 100).toFixed(1) : 0;
  
  const weeklyStats = [];
  const weekStart = new Date(startDate);
  while (weekStart <= endDate) {
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    
    const weekRecords = quarterRecords.filter(r => {
      const completed = new Date(r.completedAt);
      return completed >= weekStart && completed <= weekEnd;
    });
    
    if (weekRecords.length > 0) {
      const weekMemberStats = {};
      weekRecords.forEach(r => {
        if (!weekMemberStats[r.memberName]) {
          weekMemberStats[r.memberName] = 0;
        }
        weekMemberStats[r.memberName] += r.taskWeight;
      });
      
      weeklyStats.push({
        weekStart: weekStart.toISOString(),
        weekEnd: weekEnd.toISOString(),
        weekLabel: `${weekStart.getMonth() + 1}/${weekStart.getDate()}-${weekEnd.getMonth() + 1}/${weekEnd.getDate()}`,
        totalTasks: weekRecords.length,
        totalPoints: weekRecords.reduce((sum, r) => sum + r.taskWeight, 0),
        memberStats: weekMemberStats
      });
    }
    
    weekStart.setDate(weekStart.getDate() + 7);
  }
  
  const fairnessAnalysis = calculateFairness(memberStats, totalTasks, totalWeight);
  
  const statistics = {
    year: parseInt(year),
    quarter: parseInt(quarter),
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    summary: {
      totalTasks,
      totalWeight,
      onTimeTasks,
      onTimeRate: parseFloat(onTimeRate),
      lateTasks: totalTasks - onTimeTasks,
      totalMembers: members.length,
      activeMembers: memberStats.filter(m => m.totalTasks > 0).length
    },
    memberStats,
    weeklyStats,
    fairnessAnalysis
  };
  
  res.json(statistics);
});

function calculateFairness(memberStats, totalTasks, totalWeight) {
  const memberCount = memberStats.length;
  if (memberCount === 0) {
    return { score: 100, level: 'perfect', issues: [] };
  }
  
  const expectedTasksPerMember = totalTasks / memberCount;
  const expectedPointsPerMember = totalWeight / memberCount;
  
  const taskDeviations = memberStats.map(m => 
    Math.abs((m.totalTasks - expectedTasksPerMember) / Math.max(expectedTasksPerMember, 1))
  );
  const pointDeviations = memberStats.map(m => 
    Math.abs((m.totalPoints - expectedPointsPerMember) / Math.max(expectedPointsPerMember, 1))
  );
  
  const avgTaskDeviation = taskDeviations.reduce((a, b) => a + b, 0) / memberCount;
  const avgPointDeviation = pointDeviations.reduce((a, b) => a + b, 0) / memberCount;
  
  const avgDeviation = (avgTaskDeviation + avgPointDeviation) / 2;
  
  let fairnessScore = Math.max(0, 100 - avgDeviation * 50);
  fairnessScore = Math.round(fairnessScore * 10) / 10;
  
  let level = 'fair';
  let color = 'green';
  if (fairnessScore >= 90) {
    level = 'excellent';
    color = 'green';
  } else if (fairnessScore >= 70) {
    level = 'good';
    color = 'blue';
  } else if (fairnessScore >= 50) {
    level = 'fair';
    color = 'yellow';
  } else {
    level = 'poor';
    color = 'red';
  }
  
  const issues = [];
  const maxTaskMember = memberStats.reduce((a, b) => a.totalTasks > b.totalTasks ? a : b);
  const minTaskMember = memberStats.reduce((a, b) => a.totalTasks < b.totalTasks ? a : b);
  
  if (maxTaskMember.totalTasks > minTaskMember.totalTasks * 2 && minTaskMember.totalTasks > 0) {
    issues.push({
      type: 'task_imbalance',
      severity: 'high',
      message: `任务分配不均：${maxTaskMember.memberName}完成了${maxTaskMember.totalTasks}个任务，而${minTaskMember.memberName}只完成了${minTaskMember.totalTasks}个`
    });
  }
  
  const maxPointMember = memberStats.reduce((a, b) => a.totalPoints > b.totalPoints ? a : b);
  const minPointMember = memberStats.reduce((a, b) => a.totalPoints < b.totalPoints ? a : b);
  
  if (maxPointMember.totalPoints > minPointMember.totalPoints * 2 && minPointMember.totalPoints > 0) {
    issues.push({
      type: 'point_imbalance',
      severity: 'medium',
      message: `积分分配不均：${maxPointMember.memberName}获得了${maxPointMember.totalPoints}积分，而${minPointMember.memberName}只获得了${minPointMember.totalPoints}积分`
    });
  }
  
  const lowCompletionMembers = memberStats.filter(m => m.completionRate < 70 && m.totalAssigned > 0);
  lowCompletionMembers.forEach(m => {
    issues.push({
      type: 'low_completion',
      severity: 'medium',
      message: `${m.memberName}的任务完成率仅为${m.completionRate}%`
    });
  });
  
  const lowOnTimeMembers = memberStats.filter(m => m.onTimeRate < 80 && m.totalTasks > 5);
  lowOnTimeMembers.forEach(m => {
    issues.push({
      type: 'low_ontime',
      severity: 'low',
      message: `${m.memberName}的按时完成率为${m.onTimeRate}%，建议关注`
    });
  });
  
  const suggestions = [];
  if (issues.length > 0) {
    suggestions.push('建议召开室友会议，讨论任务分配问题');
    suggestions.push('可以考虑调整排班算法，让任务分配更均衡');
    suggestions.push('设置奖励机制，鼓励完成率低的成员');
  }
  
  return {
    score: fairnessScore,
    level,
    color,
    levelLabel: {
      excellent: '非常公平',
      good: '较好',
      fair: '一般',
      poor: '需要改进'
    }[level],
    issues,
    suggestions,
    expectedTasksPerMember: Math.round(expectedTasksPerMember * 10) / 10,
    expectedPointsPerMember: Math.round(expectedPointsPerMember * 10) / 10
  };
}

router.get('/quarter/:year/:quarter/comparison', (req, res) => {
  const { year, quarter } = req.params;
  const members = readData('members.json');
  const records = readData('records.json');
  const { startDate, endDate } = getQuarterDateRange(parseInt(year), parseInt(quarter));
  
  const quarterRecords = records.filter(r => {
    const completedDate = new Date(r.completedAt);
    return completedDate >= startDate && completedDate <= endDate;
  });
  
  const comparisonData = members.map(member => {
    const memberRecords = quarterRecords.filter(r => r.memberId === member.id);
    
    const taskDistribution = {};
    memberRecords.forEach(r => {
      if (!taskDistribution[r.taskName]) {
        taskDistribution[r.taskName] = { count: 0, points: 0 };
      }
      taskDistribution[r.taskName].count++;
      taskDistribution[r.taskName].points += r.taskWeight;
    });
    
    const weeklyData = [];
    for (let w = 0; w < 13; w++) {
      const weekStart = new Date(startDate);
      weekStart.setDate(startDate.getDate() + w * 7);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);
      
      const weekRecords = memberRecords.filter(r => {
        const completed = new Date(r.completedAt);
        return completed >= weekStart && completed <= weekEnd;
      });
      
      weeklyData.push({
        week: w + 1,
        tasks: weekRecords.length,
        points: weekRecords.reduce((sum, r) => sum + r.taskWeight, 0)
      });
    }
    
    return {
      memberId: member.id,
      memberName: member.name,
      totalTasks: memberRecords.length,
      totalPoints: memberRecords.reduce((sum, r) => sum + r.taskWeight, 0),
      onTimeRate: memberRecords.length > 0 
        ? Math.round(memberRecords.filter(r => r.isOnTime).length / memberRecords.length * 100) 
        : 0,
      taskDistribution,
      weeklyData: weeklyData.filter(w => w.tasks > 0)
    };
  });
  
  comparisonData.sort((a, b) => b.totalPoints - a.totalPoints);
  
  const maxPoints = Math.max(...comparisonData.map(m => m.totalPoints), 1);
  comparisonData.forEach(m => {
    m.percentage = Math.round(m.totalPoints / maxPoints * 100);
  });
  
  res.json({
    year: parseInt(year),
    quarter: parseInt(quarter),
    data: comparisonData,
    maxPoints
  });
});

router.get('/monthly', (req, res) => {
  const now = new Date();
  const records = readData('records.json');
  const members = readData('members.json');
  
  const months = [];
  for (let m = 5; m >= 0; m--) {
    const date = new Date(now.getFullYear(), now.getMonth() - m, 1);
    const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
    const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59);
    
    const monthRecords = records.filter(r => {
      const completed = new Date(r.completedAt);
      return completed >= monthStart && completed <= monthEnd;
    });
    
    const memberStats = {};
    members.forEach(member => {
      memberStats[member.name] = monthRecords
        .filter(r => r.memberId === member.id)
        .reduce((sum, r) => sum + r.taskWeight, 0);
    });
    
    months.push({
      month: `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`,
      monthLabel: `${date.getMonth() + 1}月`,
      totalTasks: monthRecords.length,
      totalPoints: monthRecords.reduce((sum, r) => sum + r.taskWeight, 0),
      memberStats
    });
  }
  
  res.json(months);
});

module.exports = router;
