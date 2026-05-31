const express = require('express');
const router = express.Router();
const { readData, writeData } = require('../utils/fileStorage');

router.post('/complete/:assignmentId', (req, res) => {
  const { assignmentId } = req.params;
  const schedule = readData('schedule.json');
  const records = readData('records.json');
  const points = readData('points.json');
  
  let foundAssignment = null;
  let foundWeekIndex = -1;
  let foundAssignmentIndex = -1;
  
  for (let i = 0; i < schedule.length; i++) {
    const week = schedule[i];
    const index = week.assignments.findIndex(a => a.id == assignmentId);
    if (index !== -1) {
      foundAssignment = week.assignments[index];
      foundWeekIndex = i;
      foundAssignmentIndex = index;
      break;
    }
  }
  
  if (!foundAssignment) {
    return res.status(404).json({ error: '任务不存在' });
  }
  
  if (foundAssignment.status === 'completed') {
    return res.status(400).json({ error: '任务已经完成' });
  }
  
  const now = new Date();
  const completedAt = now.toISOString();
  
  const taskDate = new Date(foundAssignment.date);
  taskDate.setHours(0, 0, 0, 0);
  
  const serverDate = new Date(now);
  serverDate.setHours(0, 0, 0, 0);
  
  const isOnTime = serverDate.getTime() <= taskDate.getTime();
  
  schedule[foundWeekIndex].assignments[foundAssignmentIndex].status = 'completed';
  schedule[foundWeekIndex].assignments[foundAssignmentIndex].completedAt = completedAt;
  schedule[foundWeekIndex].assignments[foundAssignmentIndex].isOnTime = isOnTime;
  writeData('schedule.json', schedule);
  
  const newRecord = {
    id: Date.now(),
    assignmentId: parseFloat(assignmentId),
    memberId: foundAssignment.memberId,
    memberName: foundAssignment.memberName,
    taskId: foundAssignment.taskId,
    taskName: foundAssignment.taskName,
    taskWeight: foundAssignment.taskWeight,
    date: foundAssignment.date,
    completedAt: completedAt,
    isOnTime: isOnTime,
    serverTime: now.toISOString(),
    taskDueDate: taskDate.toISOString()
  };
  records.push(newRecord);
  writeData('records.json', records);
  
  const pointIndex = points.findIndex(p => p.memberId === foundAssignment.memberId);
  if (pointIndex !== -1) {
    points[pointIndex].totalTasks += 1;
    points[pointIndex].totalPoints += foundAssignment.taskWeight;
    writeData('points.json', points);
  }
  
  res.json({
    success: true,
    isOnTime: isOnTime,
    serverTime: now.toISOString(),
    assignment: schedule[foundWeekIndex].assignments[foundAssignmentIndex],
    record: newRecord,
    points: pointIndex !== -1 ? points[pointIndex] : null
  });
});

router.get('/records', (req, res) => {
  const records = readData('records.json');
  res.json(records.sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt)));
});

router.get('/records/member/:memberId', (req, res) => {
  const { memberId } = req.params;
  const records = readData('records.json');
  
  const memberRecords = records.filter(r => r.memberId === parseInt(memberId));
  res.json(memberRecords.sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt)));
});

router.get('/today', (req, res) => {
  const schedule = readData('schedule.json');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const todayAssignments = [];
  schedule.forEach(week => {
    week.assignments.forEach(assignment => {
      const taskDate = new Date(assignment.date);
      taskDate.setHours(0, 0, 0, 0);
      if (taskDate.getTime() === today.getTime()) {
        todayAssignments.push(assignment);
      }
    });
  });
  
  res.json(todayAssignments);
});

module.exports = router;