const express = require('express');
const router = express.Router();
const { readData, writeData } = require('../utils/fileStorage');

const COUPON_TYPES = [
  { id: 'basic', name: '基础免做券', cost: 5, description: '免除1个基础任务（权重1）' },
  { id: 'standard', name: '标准免做券', cost: 10, description: '免除1个标准任务（权重2）' },
  { id: 'premium', name: '高级免做券', cost: 15, description: '免除1个高级任务（权重3）' },
  { id: 'any', name: '万能免做券', cost: 20, description: '免除任意任务（不限权重）' }
];

router.get('/types', (req, res) => {
  res.json(COUPON_TYPES);
});

router.get('/member/:memberId', (req, res) => {
  const { memberId } = req.params;
  const coupons = readData('coupons.json');
  
  const memberCoupons = coupons.filter(c => c.memberId === parseInt(memberId));
  
  const stats = {
    total: memberCoupons.length,
    available: memberCoupons.filter(c => c.status === 'available').length,
    used: memberCoupons.filter(c => c.status === 'used').length,
    expired: memberCoupons.filter(c => c.status === 'expired').length,
    coupons: memberCoupons.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  };
  
  res.json(stats);
});

router.post('/redeem', (req, res) => {
  const { memberId, couponTypeId } = req.body;
  
  const members = readData('members.json');
  const points = readData('points.json');
  const coupons = readData('coupons.json');
  const redeemLogs = readData('redeemLogs.json');
  
  const member = members.find(m => m.id === parseInt(memberId));
  if (!member) {
    return res.status(404).json({ error: '成员不存在' });
  }
  
  const couponType = COUPON_TYPES.find(t => t.id === couponTypeId);
  if (!couponType) {
    return res.status(400).json({ error: '免做券类型不存在' });
  }
  
  const memberPoints = points.find(p => p.memberId === parseInt(memberId));
  if (!memberPoints || memberPoints.totalPoints < couponType.cost) {
    return res.status(400).json({ 
      error: '积分不足',
      required: couponType.cost,
      current: memberPoints ? memberPoints.totalPoints : 0
    });
  }
  
  memberPoints.totalPoints -= couponType.cost;
  writeData('points.json', points);
  
  const newCoupon = {
    id: Date.now(),
    memberId: parseInt(memberId),
    memberName: member.name,
    typeId: couponType.id,
    typeName: couponType.name,
    cost: couponType.cost,
    weight: couponTypeId === 'any' ? 999 : 
            couponTypeId === 'premium' ? 3 :
            couponTypeId === 'standard' ? 2 : 1,
    status: 'available',
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
    usedAt: null,
    usedForAssignmentId: null
  };
  
  coupons.push(newCoupon);
  writeData('coupons.json', coupons);
  
  const log = {
    id: Date.now(),
    memberId: parseInt(memberId),
    memberName: member.name,
    couponType: couponType.name,
    cost: couponType.cost,
    action: 'redeem',
    timestamp: new Date().toISOString()
  };
  redeemLogs.push(log);
  writeData('redeemLogs.json', redeemLogs);
  
  console.log(`
========== 免做券兑换 ==========
成员: ${member.name}
券类型: ${couponType.name}
消耗积分: ${couponType.cost}
剩余积分: ${memberPoints.totalPoints}
==============================
  `);
  
  res.json({
    success: true,
    coupon: newCoupon,
    remainingPoints: memberPoints.totalPoints
  });
});

router.post('/use/:couponId', (req, res) => {
  const { couponId } = req.params;
  const { assignmentId } = req.body;
  
  const coupons = readData('coupons.json');
  const schedule = readData('schedule.json');
  const redeemLogs = readData('redeemLogs.json');
  
  const couponIndex = coupons.findIndex(c => c.id === parseInt(couponId));
  if (couponIndex === -1) {
    return res.status(404).json({ error: '免做券不存在' });
  }
  
  const coupon = coupons[couponIndex];
  
  if (coupon.status !== 'available') {
    return res.status(400).json({ error: `免做券状态为${coupon.status}，无法使用` });
  }
  
  const now = new Date();
  const expiresAt = new Date(coupon.expiresAt);
  if (now > expiresAt) {
    coupons[couponIndex].status = 'expired';
    writeData('coupons.json', coupons);
    return res.status(400).json({ error: '免做券已过期' });
  }
  
  if (assignmentId) {
    let assignment = null;
    for (let week of schedule) {
      assignment = week.assignments.find(a => a.id == assignmentId);
      if (assignment) break;
    }
    
    if (!assignment) {
      return res.status(404).json({ error: '任务不存在' });
    }
    
    if (assignment.status === 'completed') {
      return res.status(400).json({ error: '任务已完成，无需使用免做券' });
    }
    
    if (coupon.typeId !== 'any' && assignment.taskWeight > coupon.weight) {
      return res.status(400).json({ 
        error: '免做券权重不足',
        couponWeight: coupon.weight,
        taskWeight: assignment.taskWeight
      });
    }
    
    assignment.status = 'exempted';
    assignment.completedAt = now.toISOString();
    assignment.exemptedByCoupon = coupon.id;
    writeData('schedule.json', schedule);
  }
  
  coupons[couponIndex].status = 'used';
  coupons[couponIndex].usedAt = now.toISOString();
  coupons[couponIndex].usedForAssignmentId = assignmentId ? parseFloat(assignmentId) : null;
  writeData('coupons.json', coupons);
  
  const log = {
    id: Date.now(),
    memberId: coupon.memberId,
    memberName: coupon.memberName,
    couponType: coupon.typeName,
    cost: coupon.cost,
    action: 'use',
    timestamp: now.toISOString()
  };
  redeemLogs.push(log);
  writeData('redeemLogs.json', redeemLogs);
  
  console.log(`
========== 免做券使用 ==========
成员: ${coupon.memberName}
券类型: ${coupon.typeName}
使用时间: ${now.toLocaleString()}
==============================
  `);
  
  res.json({
    success: true,
    coupon: coupons[couponIndex]
  });
});

router.get('/logs', (req, res) => {
  const logs = readData('redeemLogs.json');
  res.json(logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)));
});

router.get('/member/:memberId/available', (req, res) => {
  const { memberId } = req.params;
  const coupons = readData('coupons.json');
  
  const available = coupons.filter(c => 
    c.memberId === parseInt(memberId) && 
    c.status === 'available' &&
    new Date(c.expiresAt) > new Date()
  );
  
  res.json(available);
});

module.exports = router;
