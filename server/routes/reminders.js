const express = require('express');
const router = express.Router();
const { readData, writeData } = require('../utils/fileStorage');

router.get('/', (req, res) => {
  const reminders = readData('reminders.json');
  res.json(reminders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
});

router.get('/pending', (req, res) => {
  const reminders = readData('reminders.json');
  const pending = reminders.filter(r => r.status === 'pending');
  res.json(pending.sort((a, b) => new Date(a.reminderTime) - new Date(b.reminderTime)));
});

router.get('/member/:memberId', (req, res) => {
  const { memberId } = req.params;
  const reminders = readData('reminders.json');
  
  const memberReminders = reminders.filter(r => r.memberId === parseInt(memberId));
  res.json(memberReminders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
});

router.post('/send/:assignmentId', (req, res) => {
  const { assignmentId } = req.params;
  const schedule = readData('schedule.json');
  const reminders = readData('reminders.json');
  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  
  let foundAssignment = null;
  for (let i = 0; i < schedule.length; i++) {
    const week = schedule[i];
    const assignment = week.assignments.find(a => a.id == assignmentId);
    if (assignment) {
      foundAssignment = assignment;
      break;
    }
  }
  
  if (!foundAssignment) {
    return res.status(404).json({ error: '任务不存在' });
  }
  
  const recentReminder = reminders.find(r => {
    if (r.assignmentId != assignmentId) return false;
    
    const reminderCreated = new Date(r.createdAt);
    const diffMinutes = (now - reminderCreated) / 60000;
    
    return diffMinutes < 30;
  });
  
  if (recentReminder) {
    return res.status(400).json({ error: '30分钟内已发送过提醒，请稍后再试' });
  }
  
  const reminder = {
    id: Date.now(),
    assignmentId: parseFloat(assignmentId),
    memberId: foundAssignment.memberId,
    memberName: foundAssignment.memberName,
    taskName: foundAssignment.taskName,
    message: `提醒：您有清洁任务【${foundAssignment.taskName}】即将到期，请及时完成！`,
    reminderTime: now.toISOString(),
    status: 'sent',
    createdAt: now.toISOString(),
    type: 'manual'
  };
  
  reminders.push(reminder);
  writeData('reminders.json', reminders);
  
  console.log(`\n========== 手动提醒 ==========`);
  console.log(`收件人: ${reminder.memberName}`);
  console.log(`任务: ${reminder.taskName}`);
  console.log(`消息: ${reminder.message}`);
  console.log(`时间: ${reminder.reminderTime}`);
  console.log(`==============================\n`);
  
  res.json(reminder);
});

router.put('/:reminderId/read', (req, res) => {
  const { reminderId } = req.params;
  let reminders = readData('reminders.json');
  
  const index = reminders.findIndex(r => r.id === parseInt(reminderId));
  
  if (index === -1) {
    return res.status(404).json({ error: '提醒不存在' });
  }
  
  reminders[index].status = 'read';
  reminders[index].readAt = new Date().toISOString();
  writeData('reminders.json', reminders);
  
  res.json(reminders[index]);
});

router.delete('/:reminderId', (req, res) => {
  let reminders = readData('reminders.json');
  const { reminderId } = req.params;
  
  const index = reminders.findIndex(r => r.id === parseInt(reminderId));
  
  if (index === -1) {
    return res.status(404).json({ error: '提醒不存在' });
  }
  
  reminders = reminders.filter(r => r.id !== parseInt(reminderId));
  writeData('reminders.json', reminders);
  
  res.json({ success: true });
});

module.exports = router;