const { readData, writeData } = require('./fileStorage');

function redistributeTasksForRemovedMember(removedMemberId) {
  const members = readData('members.json');
  if (members.length === 0) {
    return false;
  }
  
  const schedule = readData('schedule.json');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  let hasChanges = false;
  
  schedule.forEach(week => {
    week.assignments.forEach(assignment => {
      if (assignment.memberId === removedMemberId && assignment.status !== 'completed') {
        const taskDate = new Date(assignment.date);
        taskDate.setHours(0, 0, 0, 0);
        
        if (taskDate.getTime() >= today.getTime()) {
          const randomIndex = Math.floor(Math.random() * members.length);
          const newMember = members[randomIndex];
          
          assignment.memberId = newMember.id;
          assignment.memberName = newMember.name;
          hasChanges = true;
          
          console.log(`重新分配任务: ${assignment.taskName} -> ${newMember.name}`);
        }
      }
    });
  });
  
  if (hasChanges) {
    writeData('schedule.json', schedule);
  }
  
  return hasChanges;
}

function generateWeekSchedule(weekStartDate) {
  const members = readData('members.json');
  const tasks = readData('tasks.json');
  
  if (members.length === 0) {
    throw new Error('没有成员，无法生成排班表');
  }
  
  if (tasks.length === 0) {
    throw new Error('没有任务，无法生成排班表');
  }
  
  const schedule = readData('schedule.json');
  const weekStart = new Date(weekStartDate);
  weekStart.setHours(0, 0, 0, 0);
  
  const existingSchedule = schedule.find(s => {
    const sDate = new Date(s.weekStartDate);
    sDate.setHours(0, 0, 0, 0);
    return sDate.getTime() === weekStart.getTime();
  });
  
  if (existingSchedule) {
    return existingSchedule;
  }
  
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  
  const weekSchedule = {
    id: Date.now(),
    weekStartDate: weekStart.toISOString(),
    weekEndDate: weekEnd.toISOString(),
    assignments: []
  };
  
  const lastSchedule = [...schedule].sort((a, b) => 
    new Date(b.weekStartDate) - new Date(a.weekStartDate)
  )[0];
  
  let memberStartIndex = 0;
  if (lastSchedule && lastSchedule.assignments.length > 0) {
    const lastAssignment = lastSchedule.assignments[lastSchedule.assignments.length - 1];
    const lastMemberIndex = members.findIndex(m => m.id === lastAssignment.memberId);
    memberStartIndex = (lastMemberIndex + 1) % members.length;
  }
  
  const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  
  for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
    const currentDate = new Date(weekStart);
    currentDate.setDate(weekStart.getDate() + dayIndex);
    
    tasks.forEach((task, taskIndex) => {
      const memberIndex = (memberStartIndex + dayIndex * tasks.length + taskIndex) % members.length;
      const member = members[memberIndex];
      
      weekSchedule.assignments.push({
        id: Date.now() + Math.random(),
        day: days[dayIndex],
        date: currentDate.toISOString(),
        taskId: task.id,
        taskName: task.name,
        taskWeight: task.weight,
        memberId: member.id,
        memberName: member.name,
        status: 'pending',
        completedAt: null
      });
    });
  }
  
  schedule.push(weekSchedule);
  writeData('schedule.json', schedule);
  
  return weekSchedule;
}

function getCurrentWeekSchedule() {
  const today = new Date();
  const dayOfWeek = today.getDay();
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - dayOfWeek);
  
  return generateWeekSchedule(weekStart);
}

function getNextWeekSchedule() {
  const today = new Date();
  const dayOfWeek = today.getDay();
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - dayOfWeek + 7);
  
  return generateWeekSchedule(weekStart);
}

module.exports = { 
  generateWeekSchedule, 
  getCurrentWeekSchedule, 
  getNextWeekSchedule,
  redistributeTasksForRemovedMember
};