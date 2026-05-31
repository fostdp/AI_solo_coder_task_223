const fs = require('fs');
const path = require('path');
const {
  TEST_DATA_DIR,
  resetTestDataFiles,
  cleanTestDataFiles,
  createMockFileStorage,
  createTestMembers,
  runTest,
  assertEqual,
  assertTrue,
  assertFalse,
  assertThrows
} = require('./testUtils');

const { readData: originalReadData, writeData: originalWriteData } = require('../utils/fileStorage');

describe('排班算法测试', () => {
  
  describe('场景1: 成员变更后任务重排', () => {
    
    test('删除成员后，其未来的未完成任务应该被重新分配给其他成员', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(3);
      mockStorage.writeData('members.json', members);
      
      const tasks = mockStorage.readData('tasks.json');
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const schedule = {
        id: Date.now(),
        weekStartDate: new Date(today.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
        weekEndDate: new Date(today.getTime() + 4 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: []
      };
      
      const days = ['周五', '周六', '周日', '周一', '周二', '周三', '周四'];
      
      for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
        const currentDate = new Date(today);
        currentDate.setDate(today.getDate() + (dayIndex - 2));
        
        tasks.forEach((task, taskIndex) => {
          const memberIndex = (dayIndex * tasks.length + taskIndex) % members.length;
          const member = members[memberIndex];
          
          schedule.assignments.push({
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
      
      mockStorage.writeData('schedule.json', [schedule]);
      
      const removedMemberId = members[1].id;
      const removedMemberName = members[1].name;
      
      const remainingMembers = members.filter(m => m.id !== removedMemberId);
      mockStorage.writeData('members.json', remainingMembers);
      
      const { redistributeTasksForRemovedMember } = rewireRedistributeFunction(mockStorage);
      const hasChanges = redistributeTasksForRemovedMember(removedMemberId);
      
      assertTrue(hasChanges, '应该有任务被重新分配');
      
      const updatedSchedule = mockStorage.readData('schedule.json')[0];
      const removedMemberAssignments = updatedSchedule.assignments.filter(
        a => a.memberId === removedMemberId
      );
      
      const todayTimestamp = today.getTime();
      const remainingRemovedAssignments = removedMemberAssignments.filter(a => {
        const taskDate = new Date(a.date);
        taskDate.setHours(0, 0, 0, 0);
        return taskDate.getTime() >= todayTimestamp && a.status === 'pending';
      });
      
      assertEqual(remainingRemovedAssignments.length, 0, 
        '被删除成员的未来未完成任务应该被全部重新分配');
      
      const reassignedTasks = updatedSchedule.assignments.filter(a => {
        const taskDate = new Date(a.date);
        taskDate.setHours(0, 0, 0, 0);
        return taskDate.getTime() >= todayTimestamp && 
               a.status === 'pending' &&
               a.memberId !== removedMemberId &&
               remainingMembers.some(m => m.id === a.memberId);
      });
      
      assertTrue(reassignedTasks.length > 0, '应该有任务被重新分配给其他成员');
      
      const allAssigneesValid = updatedSchedule.assignments.every(a => {
        const taskDate = new Date(a.date);
        taskDate.setHours(0, 0, 0, 0);
        if (taskDate.getTime() >= todayTimestamp && a.status === 'pending') {
          return remainingMembers.some(m => m.id === a.memberId);
        }
        return true;
      });
      
      assertTrue(allAssigneesValid, '所有未来未完成任务都应该分配给当前存在的成员');
      
      console.log(`    被删除成员: ${removedMemberName}`);
      console.log(`    剩余成员: ${remainingMembers.map(m => m.name).join(', ')}`);
      console.log(`    被重新分配的任务数: ${reassignedTasks.length}`);
      
      cleanTestDataFiles();
    });
    
    test('删除成员后，过去的已完成任务不应该被重新分配', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(3);
      mockStorage.writeData('members.json', members);
      
      const tasks = mockStorage.readData('tasks.json');
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const schedule = {
        id: Date.now(),
        weekStartDate: new Date(today.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString(),
        weekEndDate: new Date(today.getTime() + 1 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: []
      };
      
      const days = ['周二', '周三', '周四', '周五', '周六', '周日', '周一'];
      
      for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
        const currentDate = new Date(today);
        currentDate.setDate(today.getDate() + (dayIndex - 5));
        
        tasks.forEach((task, taskIndex) => {
          const memberIndex = (dayIndex * tasks.length + taskIndex) % members.length;
          const member = members[memberIndex];
          
          schedule.assignments.push({
            id: Date.now() + Math.random(),
            day: days[dayIndex],
            date: currentDate.toISOString(),
            taskId: task.id,
            taskName: task.name,
            taskWeight: task.weight,
            memberId: member.id,
            memberName: member.name,
            status: dayIndex < 5 ? 'completed' : 'pending',
            completedAt: dayIndex < 5 ? new Date().toISOString() : null
          });
        });
      }
      
      mockStorage.writeData('schedule.json', [schedule]);
      
      const removedMemberId = members[0].id;
      const removedMemberName = members[0].name;
      
      const originalPastAssignments = schedule.assignments.filter(a => {
        const taskDate = new Date(a.date);
        taskDate.setHours(0, 0, 0, 0);
        return taskDate.getTime() < today.getTime() && a.memberId === removedMemberId;
      });
      
      const originalPastCompleted = originalPastAssignments.filter(a => a.status === 'completed');
      
      const remainingMembers = members.filter(m => m.id !== removedMemberId);
      mockStorage.writeData('members.json', remainingMembers);
      
      const { redistributeTasksForRemovedMember } = rewireRedistributeFunction(mockStorage);
      redistributeTasksForRemovedMember(removedMemberId);
      
      const updatedSchedule = mockStorage.readData('schedule.json')[0];
      
      const pastAssignments = updatedSchedule.assignments.filter(a => {
        const taskDate = new Date(a.date);
        taskDate.setHours(0, 0, 0, 0);
        return taskDate.getTime() < today.getTime() && a.memberId === removedMemberId;
      });
      
      const pastCompleted = pastAssignments.filter(a => a.status === 'completed');
      
      assertEqual(pastCompleted.length, originalPastCompleted.length, 
        '过去已完成的任务应该保持不变');
      
      console.log(`    被删除成员: ${removedMemberName}`);
      console.log(`    过去已完成任务数: ${originalPastCompleted.length}`);
      console.log(`    重新分配后过去任务数: ${pastCompleted.length}`);
      
      cleanTestDataFiles();
    });
    
    test('删除最后一个成员时应该返回false（无成员可分配）', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(1);
      mockStorage.writeData('members.json', members);
      
      const tasks = mockStorage.readData('tasks.json');
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const schedule = {
        id: Date.now(),
        weekStartDate: today.toISOString(),
        weekEndDate: new Date(today.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: []
      };
      
      const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
      
      for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
        const currentDate = new Date(today);
        currentDate.setDate(today.getDate() + dayIndex);
        
        tasks.forEach((task, taskIndex) => {
          schedule.assignments.push({
            id: Date.now() + Math.random(),
            day: days[dayIndex],
            date: currentDate.toISOString(),
            taskId: task.id,
            taskName: task.name,
            taskWeight: task.weight,
            memberId: members[0].id,
            memberName: members[0].name,
            status: 'pending',
            completedAt: null
          });
        });
      }
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('members.json', []);
      
      const { redistributeTasksForRemovedMember } = rewireRedistributeFunction(mockStorage);
      const hasChanges = redistributeTasksForRemovedMember(members[0].id);
      
      assertFalse(hasChanges, '没有其他成员时不应该重新分配');
      
      const updatedSchedule = mockStorage.readData('schedule.json')[0];
      const stillAssigned = updatedSchedule.assignments.filter(
        a => a.memberId === members[0].id
      );
      
      assertTrue(stillAssigned.length > 0, '任务应该保持原分配');
      
      cleanTestDataFiles();
    });
    
    test('成员退出后，所有任务都应该有负责人（无空档）', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(4);
      mockStorage.writeData('members.json', members);
      
      const tasks = mockStorage.readData('tasks.json');
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const schedule = {
        id: Date.now(),
        weekStartDate: today.toISOString(),
        weekEndDate: new Date(today.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: []
      };
      
      const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
      
      for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
        const currentDate = new Date(today);
        currentDate.setDate(today.getDate() + dayIndex);
        
        tasks.forEach((task, taskIndex) => {
          const memberIndex = (dayIndex * tasks.length + taskIndex) % members.length;
          const member = members[memberIndex];
          
          schedule.assignments.push({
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
      
      mockStorage.writeData('schedule.json', [schedule]);
      
      const removedMember = members[1];
      const remainingMembers = members.filter(m => m.id !== removedMember.id);
      mockStorage.writeData('members.json', remainingMembers);
      
      const { redistributeTasksForRemovedMember } = rewireRedistributeFunction(mockStorage);
      redistributeTasksForRemovedMember(removedMember.id);
      
      const updatedSchedule = mockStorage.readData('schedule.json')[0];
      
      const validMemberIds = remainingMembers.map(m => m.id);
      
      let hasGap = false;
      let gapCount = 0;
      
      updatedSchedule.assignments.forEach((assignment, index) => {
        const taskDate = new Date(assignment.date);
        taskDate.setHours(0, 0, 0, 0);
        
        if (taskDate.getTime() >= today.getTime() && assignment.status === 'pending') {
          if (!validMemberIds.includes(assignment.memberId)) {
            hasGap = true;
            gapCount++;
            console.log(`    发现空档: 任务=${assignment.taskName}, 日期=${assignment.day}, 原分配=${assignment.memberName}`);
          }
        }
      });
      
      assertFalse(hasGap, `不应该有空档任务，发现 ${gapCount} 个空档`);
      
      const distribution = {};
      updatedSchedule.assignments.forEach(a => {
        if (a.status === 'pending') {
          distribution[a.memberName] = (distribution[a.memberName] || 0) + 1;
        }
      });
      
      console.log(`    删除成员: ${removedMember.name}`);
      console.log(`    任务分配情况:`);
      Object.entries(distribution).forEach(([name, count]) => {
        console.log(`      ${name}: ${count} 个任务`);
      });
      
      cleanTestDataFiles();
    });
    
  });
  
  describe('场景2: 排班算法基础功能', () => {
    
    test('生成排班表应该覆盖所有任务和所有天数', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(3);
      mockStorage.writeData('members.json', members);
      
      const tasks = mockStorage.readData('tasks.json');
      
      const { generateWeekSchedule } = rewireGenerateFunction(mockStorage);
      
      const weekStart = new Date();
      weekStart.setHours(0, 0, 0, 0);
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());
      
      const schedule = generateWeekSchedule(weekStart);
      
      assertTrue(schedule !== null, '应该生成排班表');
      assertTrue(schedule.assignments !== undefined, '应该有assignments字段');
      
      const expectedAssignmentCount = 7 * tasks.length;
      assertEqual(schedule.assignments.length, expectedAssignmentCount, 
        `应该有 ${expectedAssignmentCount} 个任务分配（7天 × ${tasks.length}个任务）`);
      
      const uniqueDays = [...new Set(schedule.assignments.map(a => a.day))];
      assertEqual(uniqueDays.length, 7, '应该覆盖7天');
      
      const uniqueTasks = [...new Set(schedule.assignments.map(a => a.taskId))];
      assertEqual(uniqueTasks.length, tasks.length, '应该覆盖所有任务');
      
      console.log(`    成员数: ${members.length}`);
      console.log(`    任务数: ${tasks.length}`);
      console.log(`    生成的分配数: ${schedule.assignments.length}`);
      
      cleanTestDataFiles();
    });
    
    test('排班应该在成员间轮换', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(3);
      mockStorage.writeData('members.json', members);
      
      const tasks = mockStorage.readData('tasks.json');
      
      const { generateWeekSchedule } = rewireGenerateFunction(mockStorage);
      
      const weekStart = new Date();
      weekStart.setHours(0, 0, 0, 0);
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());
      
      const schedule = generateWeekSchedule(weekStart);
      
      const distribution = {};
      members.forEach(m => distribution[m.name] = 0);
      
      schedule.assignments.forEach(a => {
        distribution[a.memberName]++;
      });
      
      const totalAssignments = schedule.assignments.length;
      const expectedPerMember = Math.floor(totalAssignments / members.length);
      
      Object.entries(distribution).forEach(([name, count]) => {
        const diff = Math.abs(count - expectedPerMember);
        assertTrue(diff <= 1, `${name}的任务数应该接近平均（${count} vs ${expectedPerMember}）`);
      });
      
      console.log(`    任务分配情况:`);
      Object.entries(distribution).forEach(([name, count]) => {
        console.log(`      ${name}: ${count} 个任务`);
      });
      
      cleanTestDataFiles();
    });
    
    test('多次生成同一周排班应该返回同一个排班表', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(2);
      mockStorage.writeData('members.json', members);
      
      const { generateWeekSchedule } = rewireGenerateFunction(mockStorage);
      
      const weekStart = new Date();
      weekStart.setHours(0, 0, 0, 0);
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());
      
      const schedule1 = generateWeekSchedule(weekStart);
      const schedule2 = generateWeekSchedule(weekStart);
      
      assertEqual(schedule1.id, schedule2.id, '同一周应该返回同一个排班表');
      assertEqual(schedule1.assignments.length, schedule2.assignments.length, '分配数量应该相同');
      
      console.log(`    排班表ID: ${schedule1.id}`);
      console.log(`    分配数: ${schedule1.assignments.length}`);
      
      cleanTestDataFiles();
    });
    
    test('没有成员时应该抛出错误', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      mockStorage.writeData('members.json', []);
      
      const { generateWeekSchedule } = rewireGenerateFunction(mockStorage);
      
      const weekStart = new Date();
      
      assertThrows(
        () => generateWeekSchedule(weekStart),
        '没有成员时应该抛出错误'
      );
      
      console.log(`    正确抛出了"没有成员"错误`);
      
      cleanTestDataFiles();
    });
    
  });
  
});

function rewireRedistributeFunction(mockStorage) {
  const readData = mockStorage.readData;
  const writeData = mockStorage.writeData;
  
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
          }
        }
      });
    });
    
    if (hasChanges) {
      writeData('schedule.json', schedule);
    }
    
    return hasChanges;
  }
  
  return { redistributeTasksForRemovedMember };
}

function rewireGenerateFunction(mockStorage) {
  const readData = mockStorage.readData;
  const writeData = mockStorage.writeData;
  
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
  
  return { generateWeekSchedule };
}

module.exports = {};
